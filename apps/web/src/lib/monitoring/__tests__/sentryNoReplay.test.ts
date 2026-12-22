/**
 * WITHDRAW-1 (Sentry half) · the website has no session replay (register 5.902, the founder's
 * option b, `DR-2026-12-17-replay-removal`; plan P20).
 *
 * Replay recorded a sample of production sessions and every error session, before consent, until
 * 2026-05-22; after that it was added on consent but never started. On 2026-12-17 it was
 * removed. Re-adding it needs a founder ruling. Two halves:
 *
 * - Behaviour, on the REAL browser SDK (the `sentryTraceConsent.sdk.test.ts` pattern): no
 *   consent change adds a `Replay` integration, the client's options carry no replay rate, and
 *   no bus listener failed (the bus catches a listener's error and only logs it, so a broken
 *   re-added call would otherwise pass in silence).
 * - Source: no web source file, config or middleware names a replay API or imports a replay
 *   package. Comments are stripped; strings are not.
 *
 * Limit (audit 1, F3): a replay API name built at runtime (`'replay' + 'Integration'`) in a file
 * other than `instrumentation-client.ts` escapes both halves. The same trick inside that file is
 * caught by the behaviour half. Review catches the rest.
 *
 * @vitest-environment happy-dom
 */
import { createRequire } from 'node:module';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { stripComments } from '@diboas/test-support';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const CLIENT_BUILD = join(
  dirname(createRequire(import.meta.url).resolve('@sentry/nextjs/package.json')),
  'build/esm/index.client.js'
);

vi.mock('@sentry/nextjs', async () => {
  const client = await import(/* @vite-ignore */ CLIENT_BUILD);
  return {
    ...client,
    // Nothing leaves the test: the SDK's transport is replaced by one that drops.
    makeFetchTransport: () => ({ send: async () => ({}), flush: async () => true }),
  };
});
vi.mock('botid/client/core', () => ({ initBotId: vi.fn() }));

const STUB_DSN = 'https://0123456789abcdef0123456789abcdef@o0.ingest.sentry.io/0';
const CONSENT_KEY = 'diboas-cookie-consent';

async function loadPage() {
  vi.resetModules();
  const Sentry = (await import('@sentry/nextjs')) as typeof import('@sentry/nextjs');
  const { Logger } = await import('@/lib/monitoring/Logger');
  const loggerError = vi.spyOn(Logger, 'error');
  await import('../../../instrumentation-client');
  const bus = await import('@/lib/events/ApplicationEventBus');
  // The events must reach the bus's listeners: a schema change that rejects them would let
  // every assertion below pass without checking anything (audit 1, F1).
  const delivered: string[] = [];
  bus.applicationEventBus.on(
    bus.ApplicationEventType.CONSENT_GIVEN,
    () => void delivered.push('given')
  );
  bus.applicationEventBus.on(bus.ApplicationEventType.CONSENT_WITHDRAWN, () => {
    delivered.push('withdrawn');
  });
  const emit = async (consentType: 'analytics' | 'all' | null, given: boolean) =>
    bus.applicationEventBus.emit(
      given ? bus.ApplicationEventType.CONSENT_GIVEN : bus.ApplicationEventType.CONSENT_WITHDRAWN,
      {
        domain: 'consent',
        source: 'consent',
        timestamp: Date.now(),
        consentType: consentType ?? 'analytics',
        newState: given,
      }
    );
  return { Sentry, emit, loggerError, delivered };
}

const noListenerError = (spy: { mock: { calls: unknown[][] } }) =>
  spy.mock.calls.filter(([message]) => String(message).includes('Listener error'));

beforeEach(() => {
  localStorage.clear();
  vi.stubEnv('NEXT_PUBLIC_SENTRY_DSN', STUB_DSN);
  vi.stubEnv('NODE_ENV', 'test');
});

afterEach(async () => {
  const Sentry = (await import('@sentry/nextjs')) as typeof import('@sentry/nextjs');
  await Sentry.close?.(100);
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe('WITHDRAW-1 · Sentry: no session replay, on the real SDK', () => {
  it('should run the real client build (the test is not blind)', async () => {
    const { Sentry } = await loadPage();
    expect(Sentry.getClient()).toBeDefined();
    expect(typeof Sentry.replayIntegration).toBe('function');
    expect(Sentry.getClient()?.getIntegrationByName('BrowserTracing')).toBeDefined();
  });

  it('should add no replay across Accept (analytics), Accept (all) and Decline', async () => {
    const { Sentry, emit, loggerError, delivered } = await loadPage();
    const client = Sentry.getClient()!;
    expect(client.getIntegrationByName('Replay')).toBeUndefined();
    for (const [type, given] of [
      ['analytics', true],
      ['all', true],
      ['analytics', false],
      ['all', true],
    ] as const) {
      await emit(type, given);
      expect(client.getIntegrationByName('Replay')).toBeUndefined();
    }
    expect(Sentry.getReplay()).toBeUndefined();
    expect(noListenerError(loggerError)).toEqual([]);
    expect(delivered).toEqual(['given', 'given', 'withdrawn', 'given']);
  });

  it('should add no replay at load when analytics consent already exists', async () => {
    localStorage.setItem(
      CONSENT_KEY,
      JSON.stringify({ analytics: true, version: '1.0', timestamp: 1 })
    );
    const { Sentry, loggerError } = await loadPage();
    expect(Sentry.getClient()?.getIntegrationByName('Replay')).toBeUndefined();
    expect(Sentry.getReplay()).toBeUndefined();
    expect(noListenerError(loggerError)).toEqual([]);
  });

  it('should carry no replay rate in the client options', async () => {
    const { Sentry } = await loadPage();
    const keys = Object.keys(Sentry.getClient()!.getOptions());
    expect(keys.filter((k) => /^replays/i.test(k))).toEqual([]);
  });
});

const WEB = resolve(__dirname, '../../../..');
/** Replay APIs and packages. `lazyLoadIntegration` can fetch Replay from Sentry's CDN at runtime. */
const FORBIDDEN =
  /\b(?:replayIntegration|replayCanvasIntegration|getReplay|replaysSessionSampleRate|replaysOnErrorSampleRate|lazyLoadIntegration)\b|['"]@sentry(?:-internal)?\/replay(?:-canvas)?['"]/;

/** Every runtime source under a folder: no tests, stories or `__tests__` (the guard's own strings). */
const walk = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    const p = join(dir, d.name);
    if (d.isDirectory()) return d.name === '__tests__' ? [] : walk(p);
    return /\.(?:[cm]?[jt]sx?)$/.test(d.name) && !/\.(?:test|spec|stories)\./.test(d.name)
      ? [p]
      : [];
  });

const configFiles = () =>
  readdirSync(WEB)
    .filter((f) =>
      /^(?:middleware\.ts|instrumentation(?:-client)?\.ts|next\.config\.(?:js|mjs|ts)|sentry\.[a-z]+\.config\.ts)$/.test(
        f
      )
    )
    .map((f) => join(WEB, f));

/** Line numbers of every forbidden name outside comments. */
const mentionLines = (text: string, file: string): number[] => {
  // Parsing every web source timed out at 5 s on CI (2026-12-22). `stripComments` only turns
  // comment characters into spaces, so a name it leaves is in the raw text too: skip the rest.
  if (!FORBIDDEN.test(text)) return [];
  return stripComments(text, file)
    .split('\n')
    .flatMap((line, i) => (FORBIDDEN.test(line) ? [i + 1] : []));
};

/** `file:line` of every forbidden name outside comments. */
const replayMentions = (files: string[]): string[] =>
  files.flatMap((f) =>
    mentionLines(readFileSync(f, 'utf8'), f).map((n) => `${f.slice(WEB.length + 1)}:${n}`)
  );

/* A whole-tree source scan: its own timeout under coverage (COV-1), like the other scans. */
describe('WITHDRAW-1 · Sentry: no session replay in the source', { timeout: 30_000 }, () => {
  it('should walk the whole web source and its configs (the walk is not empty)', () => {
    expect(walk(join(WEB, 'src')).length).toBeGreaterThan(500);
    expect(
      configFiles()
        .map((f) => f.slice(WEB.length + 1))
        .sort()
    ).toEqual([
      'middleware.ts',
      'next.config.js',
      'sentry.edge.config.ts',
      'sentry.server.config.ts',
    ]);
  });

  it('should find no replay API or package outside comments', () => {
    expect(replayMentions([...walk(join(WEB, 'src')), ...configFiles()])).toEqual([]);
  });

  it('should tell a call and a string from a comment (detector self-test)', () => {
    expect(FORBIDDEN.test('client.addIntegration(Sentry.replayIntegration({}))')).toBe(true);
    expect(FORBIDDEN.test("const name = 'replayIntegration';")).toBe(true);
    expect(FORBIDDEN.test("import { x } from '@sentry-internal/replay';")).toBe(true);
    expect(FORBIDDEN.test("import('@sentry/replay-canvas')")).toBe(true);
    expect(FORBIDDEN.test('replaysOnErrorSampleRate: 0,')).toBe(true);
    expect(FORBIDDEN.test('await Sentry.lazyLoadIntegration("replayIntegration")')).toBe(true);
    expect(FORBIDDEN.test('const replayable = true; // ledger replay')).toBe(false);
    expect(stripComments('// Sentry.replayIntegration()\nconst a = 1;', 'x.ts')).not.toMatch(
      FORBIDDEN
    );
  });

  it('should report a name in code and not in a comment when one file holds both', () => {
    const both = '// Sentry.replayIntegration()\n/* getReplay */ const r = Sentry.getReplay();\n';
    expect(mentionLines(both, 'x.ts')).toEqual([2]);
    expect(mentionLines('/** getReplay */\nconst a = 1; // getReplay\n', 'x.ts')).toEqual([]);
    expect(mentionLines('const a = 1;\n', 'x.ts')).toEqual([]);
  });
});
