/**
 * The server transaction scrub stays proven though the server sends no transactions (P15 B1c,
 * D-C5): a test-only sampler forces sampling, and nothing a transaction carries may leak. The
 * scenario is the one `sentryEnvelope.server.test.ts` feeds (`sentryServerScenario.ts`).
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FORCE_SAMPLE, LEAKS, STUB_DSN, feed, recorded, store } from './sentryServerScenario';

vi.mock('@sentry/nextjs', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@sentry/nextjs')>();
  const { recordingInit } = await import('./sentryServerScenario');
  return { ...actual, init: recordingInit(actual.init as never) };
});

beforeAll(() => {
  vi.stubGlobal('fetch', () => {
    throw new Error('no network in this test');
  });
  vi.stubEnv('NEXT_PUBLIC_SENTRY_DSN', STUB_DSN);
  vi.stubEnv('NODE_ENV', 'test');
});

afterAll(() => {
  store[FORCE_SAMPLE] = false;
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('Sentry server transactions, if sampling is ever forced (test-only sampler)', () => {
  beforeAll(async () => {
    store[FORCE_SAMPLE] = true;
    await feed();
  });

  it('should record a transaction (the scrub proof is not blind)', () => {
    expect(JSON.stringify(recorded())).toContain('"type":"transaction"');
  });

  it('should send no token, email, client IP, referer, router state, body or cookie in it, raw or encoded', () => {
    const text = JSON.stringify(recorded());
    for (const [kind, value] of Object.entries(LEAKS)) {
      expect(text.includes(value), `${kind} leaked into an envelope`).toBe(false);
      expect(text.includes(encodeURIComponent(value)), `${kind} leaked URL-encoded`).toBe(false);
    }
  });
});
