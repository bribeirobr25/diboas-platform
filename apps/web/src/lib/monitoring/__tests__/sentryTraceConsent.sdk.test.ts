/**
 * TRACE-CONSENT-1 on the REAL browser SDK (P15 B1c, D-C4).
 *
 * Runs `@sentry/nextjs`'s client build (not the server build the package name resolves to under
 * Node) with our real `instrumentation-client.ts`. Only the fetch transport is replaced, by one
 * that records; our consent wrapper still wraps it. Every page carries the server's trace flag
 * in `<meta name="sentry-trace">`, unsampled since the server sends no traces (D-C5), and the
 * page-load span takes it as its parent: the sampler must still trace a consented page load,
 * and nothing may leave without that consent.
 *
 * @vitest-environment happy-dom
 */
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const CLIENT_BUILD = join(
  dirname(createRequire(import.meta.url).resolve('@sentry/nextjs/package.json')),
  'build/esm/index.client.js'
);

const config = vi.hoisted(() => ({ tracesConsentMinVersion: null as string | null }));
const sent = vi.hoisted(() => ({ envelopes: [] as unknown[] }));

vi.mock('@/config/env', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/config/env')>();
  return {
    ...actual,
    COOKIE_CONFIG: {
      ...actual.COOKIE_CONFIG,
      get tracesConsentMinVersion() {
        return config.tracesConsentMinVersion;
      },
    },
  };
});

vi.mock('@sentry/nextjs', async () => {
  const client = await import(/* @vite-ignore */ CLIENT_BUILD);
  return {
    ...client,
    // The SDK's own transport, replaced by one that records; the consent wrapper stays.
    makeFetchTransport: () => ({
      send: async (envelope: unknown) => {
        sent.envelopes.push(envelope);
        return {};
      },
      flush: async () => true,
    }),
  };
});
vi.mock('botid/client/core', () => ({ initBotId: vi.fn() }));

const STUB_DSN = 'https://0123456789abcdef0123456789abcdef@o0.ingest.sentry.io/0';
const SERVER_TRACE_ID = 'abcdefabcdefabcdefabcdefabcdef12';
const CONSENT_KEY = 'diboas-cookie-consent';

type Envelope = [Record<string, unknown>, Array<[{ type: string }, unknown]>];
const itemTypes = () =>
  (sent.envelopes as Envelope[]).flatMap(([, items]) => items.map(([h]) => h.type));

function setServerTraceMeta() {
  document.head.innerHTML = `
    <meta name="sentry-trace" content="${SERVER_TRACE_ID}-1234567890abcdef-0">
    <meta name="baggage" content="sentry-trace_id=${SERVER_TRACE_ID},sentry-sampled=false,sentry-sample_rate=0">`;
}

async function loadPage() {
  vi.resetModules();
  const Sentry = (await import('@sentry/nextjs')) as typeof import('@sentry/nextjs');
  await import('../../../instrumentation-client');
  return Sentry;
}

async function endPageLoad(Sentry: typeof import('@sentry/nextjs')) {
  const span = Sentry.getActiveSpan();
  if (span) Sentry.getRootSpan(span).end();
  await Sentry.flush(2000);
}

const QUERY_MARKER = 'LEAKTRACEMARKER';

beforeEach(() => {
  window.history.replaceState(null, '', `/en/email-preferences?t=${QUERY_MARKER}`);
  sent.envelopes = [];
  config.tracesConsentMinVersion = null;
  localStorage.clear();
  vi.stubEnv('NEXT_PUBLIC_SENTRY_DSN', STUB_DSN);
  vi.stubEnv('NODE_ENV', 'test');
  setServerTraceMeta();
});

afterEach(async () => {
  const Sentry = (await import('@sentry/nextjs')) as typeof import('@sentry/nextjs');
  await Sentry.close?.(100);
  vi.unstubAllEnvs();
});

describe('TRACE-CONSENT-1 · the real browser SDK', () => {
  it('should run the client build, with browser tracing (the test is not blind)', async () => {
    const Sentry = await loadPage();
    expect(Sentry.getClient()?.getIntegrationByName('BrowserTracing')).toBeDefined();
    expect(Sentry.getClient()?.getIntegrationByName('WebVitals')).toBeDefined();
    expect(Sentry.getActiveSpan()).toBeDefined();
  });

  it('should resolve to the consent sampler and no rate', async () => {
    const Sentry = await loadPage();
    const options = Sentry.getClient()!.getOptions();
    expect(typeof options.tracesSampler).toBe('function');
    expect(options.tracesSampleRate).toBeUndefined();
  });

  it('should send no transaction or span for a page load with no choice', async () => {
    const Sentry = await loadPage();
    Sentry.captureMessage('still sent');
    await endPageLoad(Sentry);
    expect(itemTypes()).toContain('event');
    expect(itemTypes()).not.toContain('transaction');
    expect(itemTypes()).not.toContain('span');
  });

  it('should send nothing for a page load after a current accept while the minimum is null', async () => {
    localStorage.setItem(
      CONSENT_KEY,
      JSON.stringify({ analytics: true, version: '1.0', timestamp: 1 })
    );
    const Sentry = await loadPage();
    Sentry.captureMessage('still sent');
    await endPageLoad(Sentry);
    expect(itemTypes()).toContain('event');
    expect(itemTypes()).not.toContain('transaction');
    expect(itemTypes()).not.toContain('span');
  });

  it('should trace a consented page load though the server flag says unsampled', async () => {
    config.tracesConsentMinVersion = '1.0';
    localStorage.setItem(
      CONSENT_KEY,
      JSON.stringify({ analytics: true, version: '1.0', timestamp: 1 })
    );
    const Sentry = await loadPage();
    Sentry.captureMessage('still sent');
    await endPageLoad(Sentry);
    expect(itemTypes()).toContain('event');
    expect(itemTypes()).toContain('transaction');
    const withTransaction = (sent.envelopes as Envelope[]).find(([, items]) =>
      items.some(([h]) => h.type === 'transaction')
    )!;
    // It continues the server's trace, and its envelope header keeps the server's frozen
    // sampling context (D-C4: P17a-2 reads this before switching traces on).
    expect(JSON.stringify(withTransaction[0])).toContain(SERVER_TRACE_ID);
    expect(withTransaction[0].trace).toMatchObject({ sampled: 'false' });
    // The scrubber still runs on what leaves: the page's secret query is nowhere in it.
    expect(JSON.stringify(sent.envelopes)).not.toContain(QUERY_MARKER);
  });

  it('should drop the page load at send time when the visitor declines while it runs', async () => {
    config.tracesConsentMinVersion = '1.0';
    localStorage.setItem(
      CONSENT_KEY,
      JSON.stringify({ analytics: true, version: '1.0', timestamp: 1 })
    );
    const Sentry = await loadPage();
    localStorage.setItem(
      CONSENT_KEY,
      JSON.stringify({ analytics: false, version: '1.0', timestamp: 2 })
    );
    Sentry.captureMessage('still sent after a decline');
    await endPageLoad(Sentry);
    expect(itemTypes()).toContain('event');
    expect(itemTypes()).not.toContain('transaction');
    expect(itemTypes()).not.toContain('span');
  });
});
