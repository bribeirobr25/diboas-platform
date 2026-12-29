/**
 * AFTER-RESPONSE-1 · every route that answers before its emails and records are done keeps the
 * server alive for each of them (5.1045).
 *
 * The real routes, service, store and audit code run inside a real request scope. The inserts into
 * `audit_logs` and `email_delivery_logs` hang until released: the answer must arrive anyway, and
 * one kept promise must be pending per piece of work.
 */
// First: it sets up what `next/server` reads when it loads.
import { createRequestScope } from '@/test/requestScope';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const db = vi.hoisted(() => ({
  hanging: [] as string[],
  release: [] as Array<() => void>,
  row: {} as Record<string, unknown>,
  checked: [] as Headers[],
}));
vi.mock('@/lib/database/client', () => ({
  sql: (strings: TemplateStringsArray, ...values: unknown[]) => {
    const table = /INSERT INTO\s+(audit_logs|email_delivery_logs)/.exec(strings.join('?'))?.[1];
    if (!table) return Promise.resolve([db.row]);
    /* An audit row starts with its event type; a delivery row's fourth value is its template. */
    db.hanging.push(`${table}:${String(table === 'audit_logs' ? values[0] : values[3])}`);
    return new Promise((resolve) => db.release.push(() => resolve([])));
  },
}));

const state = vi.hoisted(() => ({ known: false, optedOut: false }));
vi.mock('@/lib/waitingList/store', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/waitingList/store')>();
  return {
    ...actual,
    exists: async () => state.known,
    addEntry: () => actual.getByEmail('ana@example.com'),
    checkEmailOptOut: async () => state.optedOut,
    resetEmailOptOut: async () => true,
    getFoundingMemberCount: async () => ({ count: 1, cap: 1200 }),
  };
});
vi.mock('@/lib/api/routeHelpers', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api/routeHelpers')>()),
  applyCsrf: () => null,
  applyRateLimit: async () => null,
}));
vi.mock('@/lib/security', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/security')>()),
  getIdempotentResponse: async () => null,
  cacheIdempotentResponse: async () => undefined,
}));
vi.mock('@/lib/security/rateLimiter', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/security/rateLimiter')>()),
  checkOutboundEmailRateLimit: async () => ({ success: true, reset: 0 }),
}));
vi.mock('@/lib/security/verifyHuman', () => ({
  classifyRequest: (_surface: string, headers: Headers) => {
    db.checked.push(headers);
    return new Promise((resolve) => db.release.push(() => resolve(undefined)));
  },
}));
vi.mock('@/lib/email/emailLinkToken', () => ({
  extractEmailLinkId: () => ({ id: 'hash-ana', token: 't' }),
  verifyEmailLinkToken: () => true,
}));
vi.mock('@diboas/email', () => {
  const sent = async () => ({ success: true, messageId: 'm1' });
  return {
    createEmailService: () => ({
      sendWelcome: sent,
      sendReferralSuccess: sent,
      sendDeletionConfirmation: sent,
      /* Never recorded, so the send itself is what hangs. */
      sendDeletionComplete: () =>
        new Promise((resolve) => db.release.push(() => resolve({ success: true }))),
    }),
    sendViaResend: vi.fn(),
  };
});

import { POST as signup } from '../waitlist/signup/route';
import { POST as requestDeletion, DELETE as confirmDeletion } from '../waitlist/delete/route';
import { POST as removeNote } from '../waitlist/note-removal/route';
import { POST as unsubscribe } from '../email/unsubscribe/route';
import { POST as consent } from '../consent/route';
import { encrypt } from '@/lib/security/encryption';

const NOW = '2026-01-01T00:00:00.000Z';
const request = (body: unknown, method = 'POST') =>
  new NextRequest('http://localhost:3000/api/x', {
    method,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
const JOIN = { email: 'ana@example.com', gdprAccepted: true, locale: 'en' };

type Handler = (request: NextRequest) => Promise<Response>;
interface Case {
  name: string;
  handler: Handler;
  body: unknown;
  method?: string;
  status: number;
  /** The writes that must be waiting while the answer is already out. */
  writes: string[];
  /** Kept promises, all pending: one per piece of work (an email and its row are one). */
  kept: number;
  known?: boolean;
  optedOut?: boolean;
}

const CASES: Case[] = [
  {
    name: 'signup: bot check, audit row, welcome email',
    handler: signup,
    body: JOIN,
    status: 200,
    writes: ['audit_logs:waitlist.signup', 'email_delivery_logs:welcome'],
    kept: 3,
  },
  {
    name: "signup with a referral code: also the referrer's audit row and email",
    handler: signup,
    body: { ...JOIN, referredBy: 'REFABC123' },
    status: 200,
    writes: [
      'audit_logs:waitlist.referral.processed',
      'audit_logs:waitlist.signup',
      'email_delivery_logs:referral-success',
      'email_delivery_logs:welcome',
    ],
    kept: 5,
  },
  {
    name: 'signup of a known, unsubscribed address: bot check and re-subscribe row',
    handler: signup,
    body: JOIN,
    status: 200,
    writes: ['audit_logs:EMAIL_RESUBSCRIBED'],
    kept: 2,
    known: true,
    optedOut: true,
  },
  {
    name: 'deletion request: audit row and confirmation email',
    handler: requestDeletion,
    body: { email: 'ana@example.com' },
    status: 202,
    writes: ['audit_logs:gdpr.deletion.request', 'email_delivery_logs:deletion-confirmation'],
    kept: 2,
  },
  {
    name: 'deletion confirmed: audit row and the last email, which is never recorded',
    handler: confirmDeletion,
    body: { token: 'token' },
    method: 'DELETE',
    status: 200,
    writes: ['audit_logs:gdpr.deletion.completed'],
    kept: 2,
  },
  {
    name: 'unsubscribe',
    handler: unsubscribe,
    body: {},
    status: 200,
    writes: ['audit_logs:EMAIL_UNSUBSCRIBED'],
    kept: 1,
  },
  {
    name: 'note removal',
    handler: removeNote,
    body: {},
    status: 200,
    writes: ['audit_logs:waitlist.note.removed'],
    kept: 1,
  },
  {
    name: 'consent given',
    handler: consent,
    body: { analytics: true },
    status: 200,
    writes: ['audit_logs:consent.given'],
    kept: 1,
  },
  {
    name: 'consent withdrawn',
    handler: consent,
    body: { analytics: false },
    status: 200,
    writes: ['audit_logs:consent.withdrawn'],
    kept: 1,
  },
];

describe('AFTER-RESPONSE-1 · the answer goes out, the server stays up', () => {
  beforeEach(() => {
    db.hanging.length = 0;
    db.release.length = 0;
    db.checked.length = 0;
    db.row = {
      id: 'wl_1',
      email: encrypt('ana@example.com'),
      name: null,
      email_hash: 'hash-ana',
      position: 7,
      original_position: 7,
      referral_code: 'REFABC123',
      referred_by: null,
      referral_count: 1,
      locale: 'en',
      source: 'direct',
      tags: [],
      tier: 'founding_member',
      gdpr_accepted: true,
      country: null,
      version: 1,
      created_at: NOW,
      updated_at: NOW,
      consumed: 1,
      entry_id: 'wl_1',
      deliveries: 0,
      other_links: 0,
    };
  });

  it.each(CASES)('$name', async (c) => {
    state.known = c.known ?? false;
    state.optedOut = c.optedOut ?? false;
    const scope = createRequestScope();
    const response = await scope.run(() => c.handler(request(c.body, c.method)));
    expect(response.status).toBe(c.status);
    /* Everything has reached the point where it hangs. */
    await vi.waitFor(() => expect(db.release).toHaveLength(c.kept));
    expect([...db.hanging].sort()).toEqual([...c.writes].sort());
    expect(scope.kept).toBe(c.kept);
    expect(await scope.pending()).toBe(c.kept);

    db.release.forEach((release) => release());
    await vi.waitFor(async () => expect(await scope.pending()).toBe(0));
  });

  /* HUMAN-CHECK-1 (5.1182): the log says "missing" when the robot check's script did not load. */
  it("should hand the visitor's own headers to the robot check", async () => {
    const visitor = request(JOIN);
    visitor.headers.set('x-is-human', '{}');
    await createRequestScope().run(() => signup(visitor));
    expect(db.checked).toHaveLength(1);
    expect(db.checked[0]?.get('x-is-human')).toBe('{}');
    db.release.forEach((release) => release());
  });
});
