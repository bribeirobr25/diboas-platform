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
 *
 * P15 B1c (D-C5): the server sends no performance traces. The request arrives with a
 * `sentry-trace` header that says "sampled" (`-1`), through `continueTrace`, and with
 * SENTRY_TRACES_SAMPLE_RATE=1 in the environment: no transaction may leave, and the error still
 * does. The transaction scrub stays proven in the second block, where a test-only sampler forces
 * sampling.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { stripComments } from '@diboas/test-support';

import {
  FORCE_SAMPLE,
  LEAKS,
  SAMPLED_TRACE,
  STUB_DSN,
  feed,
  recorded,
  store,
} from './sentryServerScenario';

vi.mock('@sentry/nextjs', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@sentry/nextjs')>();
  const { recordingInit } = await import('./sentryServerScenario');
  return { ...actual, init: recordingInit(actual.init as never) };
});

let Sentry: typeof import('@sentry/nextjs');

beforeAll(async () => {
  vi.stubGlobal('fetch', () => {
    throw new Error('no network in this test');
  });
  vi.stubEnv('NEXT_PUBLIC_SENTRY_DSN', STUB_DSN);
  vi.stubEnv('NODE_ENV', 'test');
  // The SDK reads this when no sampling option is set; the sampler must outrank it.
  vi.stubEnv('SENTRY_TRACES_SAMPLE_RATE', '1');
  store[FORCE_SAMPLE] = false;
  Sentry = await feed();
});

afterAll(() => {
  store[FORCE_SAMPLE] = false;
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

  it('should record the error, and no transaction, though the incoming header says sampled (D-C5)', () => {
    const text = JSON.stringify(recorded());
    expect(text).toContain('"type":"event"');
    expect(text).toContain('unsubscribe failed for');
    expect(text).not.toContain('"type":"transaction"');
    // The error keeps the incoming trace id.
    expect(text).toContain(SAMPLED_TRACE.sentryTrace.split('-')[0]);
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
