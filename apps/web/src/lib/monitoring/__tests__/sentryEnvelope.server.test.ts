/**
 * What the server SDK would SEND (plan P16-2; registers 5.862, 5.1083).
 *
 * `sentryScrub.test.ts` checks the scrubber against event shapes captured from earlier SDK
 * versions, and the other monitoring suites mock `@sentry/nextjs`. So an SDK update that adds a
 * field could leak through unseen. This file runs the REAL `@sentry/nextjs` server SDK with our
 * REAL `sentry.server.config.ts`, with a DSN the SDK accepts (so the client is enabled and its
 * integrations run); only the transport is replaced, by one that records instead of sending, and
 * `fetch` throws, so nothing leaves the machine. It feeds what production feeds:
 *  - the request (URL with a deletion token and the unsubscribe `?t=`, client IP headers, referer,
 *    router state, cookie, a body carrying a token), as Next's request isolation attaches it;
 *  - a SERVER root span shaped as Next names one (`BaseServer.handleRequest`, method, raw target,
 *    client IP and body attributes), and an outgoing CLIENT span with a token in its URL;
 *  - an `http` breadcrumb with a token URL, the `nextjs` context with the raw path;
 *  - an error whose message carries the URL;
 * then asserts that no value, raw or URL-encoded, is anywhere in the serialized envelopes.
 *
 * Two dismissals this test relies on are guarded at the end: no website code starts its own
 * spans (a custom-named span puts its name, unscrubbed, in the envelope header's trace context),
 * and none calls `setUser` (session envelopes carry the user's id and IP and never pass through
 * `beforeSend`; register 5.1091).
 * Limit: no real HTTP request reaches the SDK here, so `httpIntegration`'s own body capture
 * (`maxIncomingRequestBodySize: 'none'`) is not exercised (see the PR record).
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { stripComments } from '@diboas/test-support';

const LEAKS = {
  deletionLink: 'LEAKDELETIONMARKER',
  unsubscribeLink: 'LEAKUNSUBSCRIBEMARKER',
  bodyField: 'LEAKBODYMARKER',
  // Free text under a key no redaction recognises: only dropping the body itself protects it.
  bodyText: 'LEAKBODYTEXT',
  email: 'leaky.person@example.com',
  ip: '2001:db8:85a3::8a2e:370:7334',
  referer: 'LEAKREFERER',
  routerState: 'LEAKROUTERSTATE',
  cookie: 'LEAKCOOKIE',
} as const;

/** A DSN the SDK accepts (the key is word characters only); no such project exists. */
const STUB_DSN = 'https://0123456789abcdef0123456789abcdef@o0.ingest.sentry.io/0';

const RECORDED = '__sentryEnvelopeTestSent';
const recorded = () => (globalThis as unknown as Record<string, unknown[]>)[RECORDED];

vi.mock('@sentry/nextjs', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@sentry/nextjs')>();
  return {
    ...actual,
    // Our config's options, unchanged, plus a transport that records instead of sending.
    init: (options: Parameters<typeof actual.init>[0]) =>
      actual.init({
        ...options,
        transport: () => ({
          send: async (envelope: unknown) => {
            (globalThis as unknown as Record<string, unknown[]>).__sentryEnvelopeTestSent.push(
              envelope
            );
            return {};
          },
          flush: async () => true,
        }),
      }),
  };
});

let Sentry: typeof import('@sentry/nextjs');

beforeAll(async () => {
  (globalThis as unknown as Record<string, unknown[]>)[RECORDED] = [];
  vi.stubGlobal('fetch', () => {
    throw new Error('no network in this test');
  });
  vi.stubEnv('NEXT_PUBLIC_SENTRY_DSN', STUB_DSN);
  vi.stubEnv('NODE_ENV', 'test'); // tracesSampleRate 1.0 outside production
  Sentry = await import('@sentry/nextjs');
  await import('../../../../sentry.server.config');

  const deletion = `https://diboas.com/en/delete-confirm?token=${LEAKS.deletionLink}`;
  const unsubscribe = `https://diboas.com/en/email-preferences?t=${LEAKS.unsubscribeLink}&email=${encodeURIComponent(LEAKS.email)}`;
  const target = unsubscribe.replace('https://diboas.com', '');
  const body = JSON.stringify({
    unsubscribeToken: LEAKS.bodyField,
    email: LEAKS.email,
    note: LEAKS.bodyText,
  });

  Sentry.withIsolationScope((scope) => {
    scope.setSDKProcessingMetadata({
      normalizedRequest: {
        url: unsubscribe,
        method: 'POST',
        query_string: target.split('?')[1],
        data: body,
        headers: {
          host: 'diboas.com',
          'x-vercel-proxied-for': LEAKS.ip,
          'x-forwarded-for': LEAKS.ip,
          referer: `https://referrer.example/inbox?mail=${LEAKS.referer}`,
          'next-router-state-tree': LEAKS.routerState,
          cookie: `session=${LEAKS.cookie}`,
        },
      },
    });
    scope.setContext('nextjs', { request_path: target });
    Sentry.addBreadcrumb({
      category: 'http',
      type: 'http',
      data: { url: deletion, method: 'GET', 'http.query': `token=${LEAKS.deletionLink}` },
    });
    Sentry.startSpan(
      {
        // As Next names a server request span: the raw target, SERVER kind, no source.
        name: `POST ${target}`,
        kind: 1,
        attributes: {
          'http.method': 'POST',
          'http.target': target,
          'url.full': unsubscribe,
          'http.client_ip': LEAKS.ip,
          'http.request.body.data': body,
          'next.span_type': 'BaseServer.handleRequest',
        },
      },
      () => {
        Sentry.startSpan(
          {
            name: `GET https://api.example/check?token=${LEAKS.deletionLink}`,
            kind: 2,
            attributes: {
              'http.method': 'GET',
              'url.full': `https://api.example/check?token=${LEAKS.deletionLink}`,
              'http.query': `token=${LEAKS.deletionLink}`,
            },
          },
          () => undefined
        );
        Sentry.captureException(
          new Error(`unsubscribe failed for ${LEAKS.email} at ${unsubscribe}`)
        );
      }
    );
  });
  await Sentry.flush(2000);
});

afterAll(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('Sentry server envelopes (real SDK, real config, enabled client)', () => {
  it('should run the SDK version the lockfile installs', () => {
    const require = createRequire(import.meta.url);
    const installed = (require('@sentry/nextjs/package.json') as { version: string }).version;
    expect(Sentry.SDK_VERSION).toBe(installed);
  });

  it('should have an enabled client with its request integration (the test is not blind)', () => {
    const client = Sentry.getClient();
    expect(client?.getDsn()).toBeDefined();
    expect(client?.getTransport()).toBeDefined();
    expect(client?.getIntegrationByName('RequestData')).toBeDefined();
  });

  it('should record an error event and a transaction through the transport', () => {
    const text = JSON.stringify(recorded());
    expect(text).toContain('"type":"event"');
    expect(text).toContain('"type":"transaction"');
    expect(text).toContain('unsubscribe failed for');
  });

  it('should send no token, email, client IP, referer, router state, body or cookie, raw or encoded', () => {
    const text = JSON.stringify(recorded());
    for (const [kind, value] of Object.entries(LEAKS)) {
      expect(text.includes(value), `${kind} leaked into an envelope`).toBe(false);
      expect(text.includes(encodeURIComponent(value)), `${kind} leaked URL-encoded`).toBe(false);
    }
  });
});

describe('what the dismissals above rely on', () => {
  const WEB_SRC = resolve(__dirname, '../../..');
  const sourceFiles = (dir: string): string[] =>
    readdirSync(dir).flatMap((name) => {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) return name === '__tests__' ? [] : sourceFiles(path);
      return /\.(ts|tsx)$/.test(name) && !/\.(test|stories)\.tsx?$/.test(name) ? [path] : [];
    });
  const files = [
    ...sourceFiles(WEB_SRC),
    resolve(WEB_SRC, '../sentry.server.config.ts'),
    resolve(WEB_SRC, '../sentry.edge.config.ts'),
  ];

  /**
   * Files whose code (comments stripped) matches. Stripping turns comments into spaces, so a call
   * can match only after stripping (a comment between the name and its parenthesis): the cheap
   * pre-filter is therefore the bare name, which stripping cannot create; only those files are
   * parsed. Parsing every file in every test timed out at 12-17 s under coverage (P15 B1a).
   */
  const matching = (name: RegExp, pattern: RegExp) =>
    files.filter((file) => {
      const raw = readFileSync(file, 'utf8');
      return name.test(raw) && pattern.test(stripComments(raw, file));
    });

  it('should find the website sources (the scan is not blind)', () => {
    expect(files.length).toBeGreaterThan(300);
  });

  it('should start no span of its own and never name a transaction', () => {
    const offenders = matching(
      /startSpan|startInactiveSpan|startSpanManual|setTransactionName|updateSpanName/,
      /\b(startSpan|startInactiveSpan|startSpanManual|setTransactionName|updateSpanName)\s*\(/
    );
    expect(offenders).toEqual([]);
  });

  /** Sentry's `setUser`: on the namespace, on a scope, or imported from `@sentry/*`. */
  const SENTRY_SET_USER =
    /\b(?:Sentry|\w*[sS]cope(?:\(\))?)\.setUser\s*\(|import\s*\{[^}]*\bsetUser\b[^}]*\}\s*from\s*['"]@sentry\//;

  it('should read the forms of Sentry.setUser it guards against', () => {
    expect(SENTRY_SET_USER.test('Sentry.setUser({ id })')).toBe(true);
    expect(SENTRY_SET_USER.test('Sentry.getIsolationScope().setUser({ id })')).toBe(true);
    expect(SENTRY_SET_USER.test('scope.setUser({ email })')).toBe(true);
    expect(SENTRY_SET_USER.test("import { captureException, setUser } from '@sentry/nextjs'")).toBe(
      true
    );
    // Our own MonitoringService method of the same name is not Sentry's.
    expect(SENTRY_SET_USER.test('setUser(userId: string): void {')).toBe(false);
    expect(SENTRY_SET_USER.test('monitoringService.setUser(id)')).toBe(false);
  });

  it('should never set a Sentry user (session envelopes skip beforeSend)', () => {
    const offenders = matching(/setUser/, SENTRY_SET_USER);
    expect(offenders).toEqual([]);
  });
});
