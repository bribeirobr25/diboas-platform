/**
 * TRACE-CONSENT-1 · browser performance traces need a consent that names them (P15 B1c, D-C4).
 *
 * The gate: an analytics accept of the current banner version, at or above the first version
 * whose text names performance measurement (`COOKIE_CONFIG.tracesConsentMinVersion`). It ships
 * as `null`, so nobody's browser traces are sampled or sent at this merge.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const config = vi.hoisted(() => ({
  consentVersion: '1.0',
  tracesConsentMinVersion: null as string | null,
}));
const stored = vi.hoisted(() => ({ value: null as unknown }));

vi.mock('@/config/env', () => ({
  COOKIE_CONFIG: {
    get consentVersion() {
      return config.consentVersion;
    },
    get tracesConsentMinVersion() {
      return config.tracesConsentMinVersion;
    },
  },
}));
vi.mock('@/components/CookieConsent/consentUtils', () => ({
  getStoredConsent: () => stored.value,
}));

import {
  compareVersions,
  dropTraceItems,
  hasTraceConsent,
  traceConsentGranted,
  traceConsentSampler,
  TRACE_ITEM_TYPES,
  TRACES_SAMPLE_RATE,
  withTraceConsent,
} from '../sentryTraceConsent';

beforeEach(() => {
  config.consentVersion = '1.0';
  config.tracesConsentMinVersion = null;
  stored.value = null;
});

afterEach(() => {
  vi.unstubAllEnvs();
});

const accept = (version: string) => ({ analytics: true, version, timestamp: 1 });
const decline = (version: string) => ({ analytics: false, version, timestamp: 1 });

describe('TRACE-CONSENT-1 · the shipped minimum', () => {
  it('should ship the minimum as null, so a current accept does not trace', async () => {
    const real = await vi.importActual<typeof import('@/config/env')>('@/config/env');
    expect(real.COOKIE_CONFIG.tracesConsentMinVersion).toBeNull();
    config.consentVersion = real.COOKIE_CONFIG.consentVersion;
    config.tracesConsentMinVersion = real.COOKIE_CONFIG.tracesConsentMinVersion;
    stored.value = accept('1.0');
    expect(hasTraceConsent()).toBe(false);
    expect(traceConsentSampler()).toBe(0);
  });
});

describe('TRACE-CONSENT-1 · the gate reads the version', () => {
  beforeEach(() => {
    config.consentVersion = '1.1';
    config.tracesConsentMinVersion = '1.1';
  });

  it.each([
    ['no choice', null, false],
    ['a decline', decline('1.1'), false],
    ['an accept of the current version at the minimum', accept('1.1'), true],
    ['an accept of an older version', accept('1.0'), false],
    ['a stored value that is not a boolean accept', { analytics: 'yes', version: '1.1' }, false],
    ['a stored accept without a version', { analytics: true }, false],
  ])('should decide %s', (_label, value, expected) => {
    stored.value = value;
    expect(hasTraceConsent()).toBe(expected);
    expect(traceConsentSampler()).toBe(expected ? TRACES_SAMPLE_RATE : 0);
  });

  /* Audit 2: the older-accept row above is refused by the minimum alone. Here the stored accept
   * clears the minimum but the banner has moved on (a re-ask), so only the current-version rule
   * refuses it. */
  it('should refuse an accept above the minimum once the banner asks again', () => {
    config.consentVersion = '1.2';
    stored.value = accept('1.1');
    expect(hasTraceConsent()).toBe(false);
    expect(traceConsentSampler()).toBe(0);
  });

  it('should refuse a current 1.0 accept while the minimum is 1.1', () => {
    config.consentVersion = '1.0';
    stored.value = accept('1.0');
    expect(hasTraceConsent()).toBe(false);
  });

  it('should return 0 without trace consent, even when the parent was sampled', () => {
    stored.value = accept('1.0');
    const sampler = traceConsentSampler as (ctx: unknown) => number;
    expect(sampler({ parentSampled: true, parentSampleRate: 1 })).toBe(0);
  });

  it('should return the rate with trace consent though the parent was unsampled', () => {
    stored.value = accept('1.1');
    const sampler = traceConsentSampler as (ctx: unknown) => number;
    expect(sampler({ parentSampled: false, parentSampleRate: 0 })).toBe(TRACES_SAMPLE_RATE);
  });

  it('should return the rate itself, never a parent decision, when consent holds', () => {
    stored.value = accept('1.1');
    // No sampling context is read: an unsampled parent cannot turn a consented page load off.
    expect(traceConsentSampler()).toBe(TRACES_SAMPLE_RATE);
  });
});

describe('TRACE-CONSENT-1 · the versions are compared as numbers', () => {
  it.each([
    ['1.10', '1.9', true],
    ['1.1', '1.9', false],
    ['1.0', '1', true],
    ['2', '1.9', true],
  ])('should treat an accept of %s against a minimum of %s as %s', (version, min, expected) => {
    expect(traceConsentGranted(accept(version), version, min)).toBe(expected);
  });

  it.each(['abc', '1.', '1..1', '', '.1', '1.a'])(
    'should treat the malformed stored version %j as below',
    (version) => {
      expect(traceConsentGranted(accept(version), version, '1.0')).toBe(false);
    }
  );

  it.each(['abc', '1.', '', null])('should make the gate false for the minimum %j', (min) => {
    expect(traceConsentGranted(accept('1.0'), '1.0', min)).toBe(false);
  });

  it('should compare part by part and report a malformed side as null', () => {
    expect(compareVersions('1.10', '1.9')).toBeGreaterThan(0);
    expect(compareVersions('1.9', '1.10')).toBeLessThan(0);
    expect(compareVersions('1', '1.0.0')).toBe(0);
    expect(compareVersions('1.0', 'x')).toBeNull();
  });
});

describe('TRACE-CONSENT-1 · the sample rate', () => {
  it('should be 0.1 in production and 1.0 otherwise', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.resetModules();
    expect((await import('../sentryTraceConsent')).TRACES_SAMPLE_RATE).toBe(0.1);
    vi.stubEnv('NODE_ENV', 'test');
    vi.resetModules();
    expect((await import('../sentryTraceConsent')).TRACES_SAMPLE_RATE).toBe(1.0);
  });
});

type Item = [{ type?: unknown }, unknown];
const envelopeOf = (...types: unknown[]): [unknown, Item[]] => [
  { dsn: 'x' },
  types.map((type) => [{ type }, {}] as Item),
];

describe('TRACE-CONSENT-1 · the send-time filter', () => {
  it('should name the four trace-bearing item types', () => {
    expect([...TRACE_ITEM_TYPES].sort()).toEqual([
      'profile',
      'profile_chunk',
      'span',
      'transaction',
    ]);
  });

  it('should remove every trace item in place and keep the rest in order', () => {
    const envelope = envelopeOf(
      'event',
      'transaction',
      'span',
      'session',
      'profile',
      'profile_chunk',
      'client_report',
      undefined
    );
    expect(dropTraceItems(envelope)).toBe(true);
    expect(envelope[1].map(([h]) => h.type)).toEqual([
      'event',
      'session',
      'client_report',
      undefined,
    ]);
  });

  it('should report an envelope left empty', () => {
    expect(dropTraceItems(envelopeOf('transaction', 'span'))).toBe(false);
  });

  const makeTransport = () => {
    const send = vi.fn((_envelope: unknown) => Promise.resolve({ statusCode: 200 }));
    const flush = vi.fn((_timeout?: number) => Promise.resolve(true));
    return { send, flush, factory: vi.fn((_options: { url: string }) => ({ send, flush })) };
  };

  it('should send nothing when an envelope holds only trace items and consent is missing', async () => {
    const { send, factory } = makeTransport();
    const transport = withTraceConsent(factory)({ url: 'u' });
    expect(factory).toHaveBeenCalledWith({ url: 'u' });
    await expect(transport.send(envelopeOf('transaction'))).resolves.toEqual({});
    expect(send).not.toHaveBeenCalled();
  });

  it('should send the rest without the trace items when consent is missing', async () => {
    const { send, factory } = makeTransport();
    const transport = withTraceConsent(factory)({ url: 'u' });
    await transport.send(envelopeOf('event', 'span'));
    expect(send).toHaveBeenCalledTimes(1);
    const sent = send.mock.calls[0][0] as [unknown, Item[]];
    expect(sent[1].map(([h]) => h.type)).toEqual(['event']);
  });

  it('should read consent at send time, so a span still running at Decline never leaves', async () => {
    config.consentVersion = '1.1';
    config.tracesConsentMinVersion = '1.1';
    stored.value = accept('1.1');
    const { send, factory } = makeTransport();
    const transport = withTraceConsent(factory)({ url: 'u' });

    await transport.send(envelopeOf('transaction'));
    expect(send).toHaveBeenCalledTimes(1);

    stored.value = decline('1.1');
    await transport.send(envelopeOf('transaction'));
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('should keep the transport’s flush', async () => {
    const { flush, factory } = makeTransport();
    const transport = withTraceConsent(factory)({ url: 'u' });
    await expect(transport.flush(10)).resolves.toBe(true);
    expect(flush).toHaveBeenCalledWith(10);
  });
});
