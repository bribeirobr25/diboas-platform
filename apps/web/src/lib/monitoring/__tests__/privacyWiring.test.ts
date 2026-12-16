import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { stripComments } from '@diboas/test-support';
import { describe, expect, it } from 'vitest';

/**
 * 5.862 / 5.864 (twelfth audit) — EVERY RUNTIME AND EVERY ANALYTICS DOOR SCRUBS.
 *
 * The scrubbers are tested on their own (`sentryScrub.test.ts`, `scrubUrl.test.ts`,
 * `scrubAnalyticsEvent.test.ts`); this pins that each door calls them. Until 2026-11-10 only the
 * client's Sentry scrubbed, and no door removed a `?token=` from a URL.
 */

const WEB = resolve(__dirname, '../../../..');
const read = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'), rel);

/** The body of `beforeSend(event) { … }` up to the `beforeSendTransaction` that follows it. */
const beforeSendBody = (src: string): string => {
  const start = src.indexOf('beforeSend(event) {');
  const end = src.indexOf('beforeSendTransaction', start);
  return start >= 0 && end > start ? src.slice(start, end) : '';
};

describe('5.862 · every Sentry runtime scrubs errors and transactions', () => {
  it.each(['sentry.server.config.ts', 'sentry.edge.config.ts', 'src/instrumentation-client.ts'])(
    'should return only scrubbed events from %s',
    (file) => {
      const src = read(file);
      const body = beforeSendBody(src);
      expect(body, `${file}: beforeSend then beforeSendTransaction`).not.toBe('');
      expect(body).toMatch(/return scrubSentryEvent\(event\);/);
      expect(body, `${file}: an unscrubbed return`).not.toMatch(/return event\b/);
      expect(src).toMatch(/beforeSendTransaction:\s*\(event\)\s*=>\s*scrubSentryEvent\(event\)/);
    }
  );

  /* P15 B1c (D-C5): no server or Edge performance traces, by a sampler that is asked before an
   * incoming `sentry-trace` flag and before SENTRY_TRACES_SAMPLE_RATE; a zero rate is not. */
  it.each(['sentry.server.config.ts', 'sentry.edge.config.ts'])(
    'should sample no trace in %s, by a sampler and no rate',
    (file) => {
      const src = read(file);
      expect(src).toMatch(/\btracesSampler:\s*\(\)\s*=>\s*0\s*,/);
      expect(src).not.toMatch(/\btracesSampleRate\s*:/);
      // Nothing later in the file may override the sampler (audit 2): one mention, no spread.
      expect(src.match(/\btracesSampler\b/g)).toHaveLength(1);
      expect(src).not.toMatch(/\.\.\./);
    }
  );

  it('should gate client traces by the consent sampler and transport, with no rate (D-C4)', () => {
    const src = read('src/instrumentation-client.ts');
    expect(src).toMatch(/\btracesSampler:\s*traceConsentSampler\s*,/);
    expect(src).toMatch(/\btransport:\s*withTraceConsent\(Sentry\.makeFetchTransport\)/);
    expect(src).not.toMatch(/\btracesSampleRate\s*:/);
  });

  /* Fourteenth audit: the server SDK attached request bodies (deletion and unsubscribe tokens) to
   * errors and sampled transactions by default. */
  it('should capture no incoming request body on the server', () => {
    expect(read('sentry.server.config.ts')).toMatch(
      /Sentry\.httpIntegration\(\{\s*maxIncomingRequestBodySize:\s*'none'\s*\}\)/
    );
  });

  it('should scrub the URL the CSRF warning logs', () => {
    expect(read('src/lib/security/csrf.ts')).toMatch(/url:\s*scrubUrl\(request\.url\)/);
  });

  it('should scrub the request path the server error door puts in extra', () => {
    expect(read('src/instrumentation.ts')).toMatch(/path:\s*scrubUrl\(request\.path\)/);
  });
});

/** PostHog's init options live in their own module since W-D1 (spec §3.7). */
const POSTHOG_OPTIONS = 'src/lib/analytics/posthogInitOptions.ts';

describe('5.864 · every analytics door records scrubbed addresses', () => {
  it("should build the provider's options from the options module", () => {
    const provider = read('src/components/Providers/PostHogProvider.tsx');
    expect(provider).toMatch(/buildPostHogInitOptions\(/);
    expect(provider).not.toMatch(/before_send|session_recording|mask_personal_data_properties/);
  });

  it('should give PostHog the scrubber as before_send', () => {
    expect(read(POSTHOG_OPTIONS)).toMatch(/before_send:\s*scrubAnalyticsEvent\b/);
  });

  /* Thirteenth audit: a page_location given to `config` outranks every later `set`, so each
   * route change reported the landing page. The scrubbed location is SET before config. */
  it('should set a scrubbed page location and referrer BEFORE configuring GA4, inside a function', () => {
    const src = read('src/components/Providers/GoogleAnalyticsLoader.tsx');
    expect(src).toContain('(function(){var scrub=${SCRUB_URL_INLINE_JS_SHAPED};');
    const set = src.indexOf(
      "gtag('set', { page_location: scrub(location.href), page_referrer: scrub(document.referrer) });"
    );
    const config = src.indexOf("gtag('config', '${measurementId}');");
    expect(set).toBeGreaterThan(-1);
    expect(config).toBeGreaterThan(set);
    expect(src).not.toMatch(/gtag\('config',[^)]*page_location/);
  });

  it('should mask token parameters at the PostHog source and evaluate no feature flag', () => {
    const src = read(POSTHOG_OPTIONS);
    expect(src).toMatch(/mask_personal_data_properties:\s*true/);
    expect(src).toMatch(/custom_personal_data_properties:\s*\[[^\]]*'t'[^\]]*'token'/);
    expect(src).toMatch(/advanced_disable_feature_flags:\s*true/);
  });

  /* Fourteenth audit: session recordings keep page TEXT, which before_send never sees, and the
   * waitlist success view prints the visitor's email. */
  it('should mask all text and inputs and record no network data or console lines in PostHog sessions', () => {
    const src = read(POSTHOG_OPTIONS);
    const recording = /session_recording:\s*\{([^}]*)\}/.exec(src)?.[1] ?? '';
    expect(recording, 'session_recording options').not.toBe('');
    expect(recording).toMatch(/maskAllInputs:\s*true/);
    expect(recording).toMatch(/maskTextSelector:\s*'\*'/);
    expect(recording).toMatch(/recordHeaders:\s*false/);
    expect(recording).toMatch(/recordBody:\s*false/);
    // W-D1: every recorded URL through the shaped scrubber, by a hoisted named function
    expect(recording).toMatch(/maskCapturedNetworkRequestFn:\s*maskCapturedNetworkRequest\b/);
    expect(src).toMatch(/enable_recording_console_log:\s*false/);
  });

  it('should set a scrubbed page location before each GA4 page view', () => {
    const src = read('src/components/Performance/PageViewTracker.tsx');
    const set = src.indexOf(
      "page_location: scrubUrl(window.location.href, { campaign: 'shaped' })"
    );
    expect(set).toBeGreaterThan(-1);
    expect(set).toBeLessThan(src.indexOf("gtag('event', 'page_view'"));
  });

  /* W-D1 (5.924): the analytics service's uncalled `trackPageView`, its only page-address and
   * referrer field, was deleted; page views reach GA4 through PageViewTracker (above) and
   * PostHog through its own capture (`before_send`). */
  it('should keep no page-view or referrer field in the analytics service', () => {
    const src = read('src/lib/analytics/service.ts');
    expect(src).not.toMatch(/trackPageView\b|document\.referrer|page_location/);
  });
});

/**
 * Thirteenth audit: a new raw door (`page_location: window.location.href` in the web-vitals
 * sender) passed every test. Any READ of the page address or referrer anywhere in web source
 * must sit inside a scrubber call on the same line; an assignment (navigation) is not a read.
 */
describe('5.864 · no source reads the page address without scrubbing it', () => {
  const SRC = join(WEB, 'src');
  const READ = /(?:location\.href(?!\s*=[^=])|document\.referrer)/;
  const SCRUBBED = /\b(?:scrubUrl|scrub)\([^)]*(?:location\.href|document\.referrer)/;
  const walk = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
      const p = join(dir, d.name);
      if (d.isDirectory()) return d.name === '__tests__' ? [] : walk(p);
      return /\.(ts|tsx)$/.test(d.name) && !/\.(test|stories)\./.test(d.name) ? [p] : [];
    });

  it('should find every read wrapped in a scrubber', () => {
    const raw = walk(SRC).flatMap((f) => {
      const text = readFileSync(f, 'utf8');
      if (!READ.test(text)) return [];
      return stripComments(text, f)
        .split('\n')
        .map((line, i) => ({ line, at: `${f.slice(WEB.length + 1)}:${i + 1}` }))
        .filter(({ line }) => READ.test(line) && !SCRUBBED.test(line))
        .map(({ at }) => at);
    });
    expect(raw).toEqual([]);
  });

  it('should tell a read from a navigation and a scrubbed read (detector self-test)', () => {
    expect(READ.test('page_location: window.location.href,')).toBe(true);
    expect(READ.test("window.location.href = '/'")).toBe(false);
    expect(READ.test('if (location.href === x)')).toBe(true);
    expect(SCRUBBED.test('url: scrubUrl(window.location.href),')).toBe(true);
    expect(SCRUBBED.test('url: window.location.href,')).toBe(false);
  });
});
