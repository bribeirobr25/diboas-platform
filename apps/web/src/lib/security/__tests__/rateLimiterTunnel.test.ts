/**
 * TUNNEL-OPEN-1 · the Sentry relay's own memory window (P15 B1c, D-C1).
 *
 * The relay is capped at 1000 a minute per address (an IPv6 /64 counts as one), per instance, in
 * a bounded store of its own. It never asks Upstash and never refuses for want of a store (the
 * founder's W4, 2026-11-19: "fail open, with a per-instance cap").
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  isProduction: true,
  limitCalls: 0,
}));

vi.mock('@upstash/ratelimit', () => {
  class MockRatelimit {
    limit() {
      state.limitCalls += 1;
      return Promise.reject(new Error('Upstash must not be asked'));
    }
    static slidingWindow() {
      return 'mock-limiter';
    }
  }
  return { Ratelimit: MockRatelimit };
});

vi.mock('@upstash/redis', () => {
  class MockRedis {}
  return { Redis: MockRedis };
});

vi.mock('@/lib/monitoring/Logger', () => ({
  Logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() },
}));

vi.mock('@/config/env', () => ({
  RATE_LIMIT_CONFIG: {
    strict: { limit: 5, windowMs: 60000 },
    standard: { limit: 20, windowMs: 60000 },
    lenient: { limit: 100, windowMs: 60000 },
    prefix: 'diboas:rl:',
  },
  get IS_PRODUCTION() {
    return state.isProduction;
  },
}));

const NOW = new Date('2026-12-16T12:00:00.000Z');

async function load() {
  vi.resetModules();
  return import('../rateLimiter');
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  state.isProduction = true;
  state.limitCalls = 0;
  delete process.env.UPSTASH_REDIS_REST_URL;
  delete process.env.UPSTASH_REDIS_REST_TOKEN;
});

afterEach(() => {
  vi.useRealTimers();
  delete process.env.UPSTASH_REDIS_REST_URL;
  delete process.env.UPSTASH_REDIS_REST_TOKEN;
});

describe('TUNNEL-OPEN-1 · the relay cap', () => {
  it('should allow 1000 a minute per address and refuse the 1001st with the window reset', async () => {
    const m = await load();
    for (let i = 0; i < m.TUNNEL_LIMIT; i += 1) {
      expect(m.checkMonitoringTunnelRateLimit('203.0.113.7').success).toBe(true);
    }
    const refused = m.checkMonitoringTunnelRateLimit('203.0.113.7');
    expect(refused).toEqual({
      success: false,
      limit: 1000,
      remaining: 0,
      reset: Math.ceil((NOW.getTime() + 60_000) / 1000),
    });
    expect(refused.reason).toBeUndefined();
    expect(m.createRateLimitHeaders(refused).get('Retry-After')).toBe('60');
    // Another address is counted apart.
    expect(m.checkMonitoringTunnelRateLimit('203.0.113.8').success).toBe(true);
  });

  it('should open a fresh window once the minute has passed', async () => {
    const m = await load();
    for (let i = 0; i <= m.TUNNEL_LIMIT; i += 1) m.checkMonitoringTunnelRateLimit('203.0.113.9');
    expect(m.checkMonitoringTunnelRateLimit('203.0.113.9').success).toBe(false);
    vi.advanceTimersByTime(m.TUNNEL_WINDOW_MS);
    expect(m.checkMonitoringTunnelRateLimit('203.0.113.9')).toMatchObject({
      success: true,
      remaining: 999,
    });
  });

  it('should answer synchronously, never asking Upstash, even with Upstash configured in production', async () => {
    process.env.UPSTASH_REDIS_REST_URL = 'https://example.upstash.io';
    process.env.UPSTASH_REDIS_REST_TOKEN = 'token';
    const m = await load();
    const result = m.checkMonitoringTunnelRateLimit('198.51.100.1');
    expect(result).not.toBeInstanceOf(Promise);
    expect(result).toEqual(expect.objectContaining({ success: true, limit: 1000, remaining: 999 }));
    expect(state.limitCalls).toBe(0);
  });

  it('should not refuse for want of a store when Upstash is missing in production', async () => {
    const m = await load();
    expect(m.checkMonitoringTunnelRateLimit('198.51.100.2').success).toBe(true);
  });

  it('should count 1001 addresses inside one IPv6 /64 as one, and refuse the 1001st', async () => {
    const m = await load();
    for (let i = 0; i < m.TUNNEL_LIMIT; i += 1) {
      expect(
        m.checkMonitoringTunnelRateLimit(`2001:db8:1:2:${(i + 1).toString(16)}::1`).success
      ).toBe(true);
    }
    expect(m.checkMonitoringTunnelRateLimit('2001:db8:1:2:ffff::9').success).toBe(false);
    // Another /64, and an IPv4 address, are counted apart.
    expect(m.checkMonitoringTunnelRateLimit('2001:db8:1:3::1').success).toBe(true);
    expect(m.checkMonitoringTunnelRateLimit('203.0.113.10').success).toBe(true);
  });
});

describe('TUNNEL-OPEN-1 · the bounded store', () => {
  it('should keep at most 10,000 relay keys and evict the oldest when the 10,001st arrives', async () => {
    const m = await load();
    expect(m.TUNNEL_MEMORY_MAX_KEYS).toBe(10_000);
    for (let i = 0; i <= m.TUNNEL_LIMIT; i += 1) m.checkMonitoringTunnelRateLimit('10.0.0.1');
    expect(m.checkMonitoringTunnelRateLimit('10.0.0.1').success).toBe(false);

    for (let i = 0; i < m.TUNNEL_MEMORY_MAX_KEYS; i += 1) {
      m.checkMonitoringTunnelRateLimit(`k${i}`);
    }
    // The oldest key was evicted to make room: it starts a fresh window.
    expect(m.checkMonitoringTunnelRateLimit('10.0.0.1')).toMatchObject({
      success: true,
      remaining: 999,
    });
  });

  /* Every relay key has the same window, so its expired keys are always its oldest: expired-first
   * and oldest-first evict the same keys here (the general store's test in rateLimiterTimeout
   * pins expired-first across different windows). What clearing must not do is touch a live key:
   * the store stops at the first live key, and that key keeps its count. */
  it('should clear the expired keys at the cap and keep a live key’s count', async () => {
    const m = await load();
    for (let i = 0; i < m.TUNNEL_MEMORY_MAX_KEYS - 1; i += 1) {
      m.checkMonitoringTunnelRateLimit(`early${i}`);
    }
    vi.advanceTimersByTime(30_000);
    for (let i = 0; i <= m.TUNNEL_LIMIT; i += 1) m.checkMonitoringTunnelRateLimit('live');
    vi.advanceTimersByTime(30_000); // the early keys expire; 'live' has 30 s left
    m.checkMonitoringTunnelRateLimit('newcomer');
    expect(m.checkMonitoringTunnelRateLimit('live').success).toBe(false);
    expect(m.checkMonitoringTunnelRateLimit('early0')).toMatchObject({ remaining: 999 });
  });

  it('should move a renewed key to the end, so it is not the next one evicted', async () => {
    const m = await load();
    m.checkMonitoringTunnelRateLimit('renewed');
    vi.advanceTimersByTime(30_000);
    m.checkMonitoringTunnelRateLimit('other');
    vi.advanceTimersByTime(30_000);
    // 'renewed' starts a new window and moves behind 'other'.
    for (let i = 0; i <= m.TUNNEL_LIMIT; i += 1) m.checkMonitoringTunnelRateLimit('renewed');
    for (let i = 0; i < m.TUNNEL_MEMORY_MAX_KEYS - 2; i += 1) {
      m.checkMonitoringTunnelRateLimit(`k${i}`);
    }
    m.checkMonitoringTunnelRateLimit('one-more');
    // 'other' went, not 'renewed': it is still over its limit.
    expect(m.checkMonitoringTunnelRateLimit('renewed').success).toBe(false);
  });

  it('should never evict the general fallback’s keys, nor the reverse', async () => {
    state.isProduction = false;
    const m = await load();
    for (let i = 0; i < 3; i += 1) await m.checkRateLimit('198.51.100.50', 2, 60_000);
    expect((await m.checkRateLimit('198.51.100.50', 2, 60_000)).success).toBe(false);

    for (let i = 0; i <= m.TUNNEL_MEMORY_MAX_KEYS; i += 1) {
      m.checkMonitoringTunnelRateLimit(`flood${i}`);
    }
    // The relay flood filled only its own store.
    expect((await m.checkRateLimit('198.51.100.50', 2, 60_000)).success).toBe(false);
  });

  it('should keep the relay’s keys when the general fallback is flooded', async () => {
    state.isProduction = false;
    const m = await load();
    for (let i = 0; i <= m.TUNNEL_LIMIT; i += 1) m.checkMonitoringTunnelRateLimit('203.0.113.9');
    expect(m.checkMonitoringTunnelRateLimit('203.0.113.9').success).toBe(false);
    for (let i = 0; i <= m.TUNNEL_MEMORY_MAX_KEYS; i += 1) {
      await m.checkRateLimit(`general${i}`, 5, 60_000);
    }
    expect(m.checkMonitoringTunnelRateLimit('203.0.113.9').success).toBe(false);
  });
});

describe('TUNNEL-OPEN-1 · the relay key', () => {
  it.each([
    ['an IPv4 address', '203.0.113.7', '203.0.113.7'],
    ['an IPv6 address, by its /64', '2001:db8:1:2:aaaa::1', '2001:db8:1:2::/64'],
    ['a full-length IPv6 address', '2001:0db8:0001:0002:0003:0004:0005:0006', '2001:db8:1:2::/64'],
    ['a bracketed IPv6 address', '[2001:db8:1:2::1]', '2001:db8:1:2::/64'],
    ['an IPv6 address with a zone', 'fe80::a%eth0', 'fe80:0:0:0::/64'],
    ['the loopback', '::1', '0:0:0:0::/64'],
    ['an IPv4-mapped IPv6 address', '::ffff:203.0.113.7', '203.0.113.7'],
    ['an IPv4-mapped IPv6 address in hex', '::ffff:cb00:7107', '203.0.113.7'],
    ['a long-form IPv4-mapped address', '0:0:0:0:0:ffff:cb00:7107', '203.0.113.7'],
    ['an IPv6 address in capitals', '2001:DB8:1:2::1', '2001:db8:1:2::/64'],
    ['an IPv4 address with a port', '203.0.113.7:51234', '203.0.113.7'],
    ['a bracketed IPv6 address with a port', '[2001:db8:1:2::1]:443', '2001:db8:1:2::/64'],
    ['an IPv6 address with a dotted tail', '2001:db8:1:2::203.0.113.7', '2001:db8:1:2::/64'],
    ['a dotted tail with an octet over 255', '2001:db8::1.2.3.256', '2001:db8::1.2.3.256'],
    ['an address with spaces', ' 203.0.113.7 ', '203.0.113.7'],
    ['too few groups', '1:2:3', '1:2:3'],
    ['too many groups', '1:2:3:4:5:6:7:8:9', '1:2:3:4:5:6:7:8:9'],
    ['two "::"', '1::2::3', '1::2::3'],
    ['"::" with no room', '1:2:3:4::5:6:7:8', '1:2:3:4::5:6:7:8'],
    ['a non-hex group', 'gggg::1', 'gggg::1'],
    ['no address', 'unknown', 'unknown'],
  ])('should key %s as itself or its prefix', async (_label, ip, key) => {
    const m = await load();
    expect(m.tunnelKey(ip)).toBe(key);
  });
});
