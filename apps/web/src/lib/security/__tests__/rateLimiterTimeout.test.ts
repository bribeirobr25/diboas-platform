/**
 * RL-TIMEOUT-1 · plan P15 B1b, register 5.1085.
 *
 * `@upstash/ratelimit` answers `{ success: true, limit: 0, reason: 'timeout' }` after 5000 ms when
 * Redis is slow: a slow Redis meant no rate limit at all, and 5 s added to every check. These
 * cases drive the REAL `@upstash/ratelimit` and `@upstash/redis` through a stubbed `fetch`:
 *
 * - a slow Redis is not an answer: the general limiter takes the in-memory window, the
 *   dedicated limiters refuse in production (`reason: 'unavailable'`, a 10 s reset);
 * - every limiter waits `RATE_LIMIT_TIMEOUT_MS`, not the library's 5000 ms;
 * - every Redis request carries a FRESH abort signal (`AbortSignal.timeout` is spied, because
 *   fake timers do not fake it), and an abort lands on the error path;
 * - the fallback log and event fire once per reason per minute, also under concurrency;
 * - `pingRedis` leaves no timer behind; the in-memory store is capped.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  isProduction: false,
  emit: vi.fn(),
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

vi.mock('@/lib/events/ApplicationEventBus', () => ({
  applicationEventBus: { emit: (...args: unknown[]) => state.emit(...args) },
  ApplicationEventType: { APPLICATION_ERROR: 'application:error' },
}));

const NOW = new Date('2026-12-03T12:00:00.000Z');

/** The abort signals handed out by the spied `AbortSignal.timeout`, in order. */
let signals: { ms: number; controller: AbortController }[] = [];

function spyAbortTimeout(): void {
  signals = [];
  vi.spyOn(AbortSignal, 'timeout').mockImplementation((ms: number) => {
    const controller = new AbortController();
    signals.push({ ms, controller });
    return controller.signal;
  });
}

/** Aborts like `AbortSignal.timeout` does: with a TimeoutError. */
const abortAsTimeout = (controller: AbortController) =>
  controller.abort(new DOMException('The operation was aborted due to timeout', 'TimeoutError'));

/** A Redis that never answers; the request rejects only when its signal aborts. */
function hangingFetch() {
  return vi.fn(
    (_url: string, init?: RequestInit) =>
      new Promise<Response>((_, reject) => {
        init?.signal?.addEventListener('abort', () => reject(init.signal!.reason));
      })
  );
}

/** Upstash's REST answer for each command (the client sends no base64 encoding header). */
function answering(results: (cmd: unknown[]) => unknown) {
  return vi.fn(async (url: string, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body)) as unknown;
    const json = url.endsWith('/pipeline')
      ? (body as unknown[][]).map((cmd) => ({ result: results(cmd) }))
      : { result: results(body as unknown[]) };
    return new Response(JSON.stringify(json), { status: 200 });
  });
}

/** A Redis that answers 500: the client throws at once (no retries on an HTTP answer). */
function failingFetch() {
  return vi.fn(async () => new Response(JSON.stringify({ error: 'ERR down' }), { status: 500 }));
}

async function load() {
  const limiter = await import('../rateLimiter');
  const { Logger } = await import('@/lib/monitoring/Logger');
  return { ...limiter, Logger };
}

/** Starts a call and reports whether it has settled, without awaiting it. */
function track<T>(promise: Promise<T>) {
  const box: { settled: boolean; value?: T } = { settled: false };
  void promise.then((value) => {
    box.settled = true;
    box.value = value;
  });
  return box;
}

const fallbackLogs = (Logger: { error: unknown }) =>
  (Logger.error as ReturnType<typeof vi.fn>).mock.calls.filter((c) =>
    String(c[0]).includes('Redis rate limit failed')
  );

describe('RL-TIMEOUT-1 · a slow Redis never means no rate limit (5.1085)', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    state.isProduction = false;
    state.emit = vi.fn();
    vi.stubEnv('UPSTASH_REDIS_REST_URL', 'https://redis.example.test');
    vi.stubEnv('UPSTASH_REDIS_REST_TOKEN', 'test-token');
    spyAbortTimeout();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('should keep the timeouts, the unavailable reset and the memory cap when read as constants', async () => {
    const m = await load();
    expect(m.RATE_LIMIT_TIMEOUT_MS).toBe(1000);
    expect(m.REDIS_REQUEST_ABORT_MS).toBe(1500);
    expect(m.UNAVAILABLE_RETRY_S).toBe(10);
    expect(m.MEMORY_MAX_KEYS).toBe(10_000);
  });

  describe('the general limiter takes the in-memory window when Redis is slow', () => {
    it.each([
      ['the default policy', 5, 60000],
      ['another policy', 100, 60000],
    ])(
      'should answer from memory at the timeout, not before, when Redis hangs under %s',
      async (_label, limit, windowMs) => {
        vi.stubGlobal('fetch', hangingFetch());
        const m = await load();

        const call = track(m.checkRateLimit('203.0.113.1', limit, windowMs));
        await vi.advanceTimersByTimeAsync(m.RATE_LIMIT_TIMEOUT_MS - 1);
        expect(call.settled).toBe(false);
        await vi.advanceTimersByTimeAsync(1);

        expect(call.settled).toBe(true);
        // The in-memory answer carries the requested policy; the library's fail-open has limit 0.
        expect(call.value).toEqual({
          success: true,
          limit,
          remaining: limit - 1,
          reset: Math.ceil((NOW.getTime() + m.RATE_LIMIT_TIMEOUT_MS + windowMs) / 1000),
        });
        expect(fallbackLogs(m.Logger)).toEqual([
          [
            '[RateLimiter] Redis rate limit failed, using in-memory fallback',
            { reason: 'timeout', error: 'Upstash did not answer within 1000 ms' },
          ],
        ]);
        expect(state.emit).toHaveBeenCalledTimes(1);
        expect((state.emit.mock.calls[0][1] as { error: unknown }).error).toBeInstanceOf(Error);
      }
    );

    it('should still limit by memory when Redis stays slow (no unlimited answers)', async () => {
      vi.stubGlobal('fetch', hangingFetch());
      const m = await load();
      const results = [];
      for (let i = 0; i < 3; i += 1) {
        const call = track(m.checkRateLimit('203.0.113.2', 2, 60000));
        await vi.advanceTimersByTimeAsync(m.RATE_LIMIT_TIMEOUT_MS);
        results.push(call.value?.success);
      }
      expect(results).toEqual([true, true, false]);
    });
  });

  describe('the dedicated limiters refuse in production and fall back elsewhere', () => {
    it.each([
      ['checkOutboundEmailRateLimit', 'hash-1', 2],
      ['checkMonitoringTunnelRateLimit', '198.51.100.1', 1000],
    ] as const)(
      'should refuse with reason unavailable and a 10 s reset when Redis hangs in production (%s)',
      async (fn, key, limit) => {
        state.isProduction = true;
        vi.stubGlobal('fetch', hangingFetch());
        const m = await load();

        const call = track(m[fn](key));
        await vi.advanceTimersByTimeAsync(m.RATE_LIMIT_TIMEOUT_MS - 1);
        expect(call.settled).toBe(false);
        await vi.advanceTimersByTimeAsync(1);

        expect(call.value).toEqual({
          success: false,
          limit,
          remaining: 0,
          reset: Math.ceil((NOW.getTime() + m.RATE_LIMIT_TIMEOUT_MS) / 1000) + 10,
          reason: 'unavailable',
        });
        // The tunnel answers 429 with Retry-After 10: the Sentry SDK drops envelopes until then.
        expect(m.createRateLimitHeaders(call.value!).get('Retry-After')).toBe('10');
      }
    );

    it.each([
      ['checkOutboundEmailRateLimit', 'hash-2', 2],
      ['checkMonitoringTunnelRateLimit', '198.51.100.2', 1000],
    ] as const)(
      'should use the in-memory window when Redis hangs outside production (%s)',
      async (fn, key, limit) => {
        vi.stubGlobal('fetch', hangingFetch());
        const m = await load();

        const call = track(m[fn](key));
        await vi.advanceTimersByTimeAsync(m.RATE_LIMIT_TIMEOUT_MS);

        expect(call.value).toMatchObject({ success: true, limit, remaining: limit - 1 });
        expect(call.value?.reason).toBeUndefined();
      }
    );

    it('should log once per limiter and reason per minute when a dedicated limiter keeps failing', async () => {
      state.isProduction = true;
      vi.stubGlobal('fetch', failingFetch());
      const m = await load();

      for (let i = 0; i < 3; i += 1) {
        await m.checkOutboundEmailRateLimit('hash-3');
        await m.checkMonitoringTunnelRateLimit('198.51.100.3');
      }
      const dedicated = () =>
        (m.Logger.error as ReturnType<typeof vi.fn>).mock.calls.filter((c) =>
          String(c[0]).startsWith('[RateLimiter] Dedicated limiter')
        );
      expect(dedicated().map((c) => [c[0], (c[1] as { reason: string }).reason])).toEqual([
        ["[RateLimiter] Dedicated limiter 'signup:email:' failed", 'unreachable'],
        ["[RateLimiter] Dedicated limiter 'monitoring:tunnel:' failed", 'unreachable'],
      ]);

      await vi.advanceTimersByTimeAsync(60_000);
      await m.checkOutboundEmailRateLimit('hash-3');
      expect(dedicated()).toHaveLength(3);
    });
  });

  describe('every Redis request carries its own abort signal', () => {
    it("should settle on the error path when the request's own REDIS_REQUEST_ABORT_MS signal aborts", async () => {
      const fetch = hangingFetch();
      vi.stubGlobal('fetch', fetch);
      const m = await load();

      const call = track(m.checkRateLimit('203.0.113.4', 5, 60000));
      await vi.advanceTimersByTimeAsync(0);
      expect(fetch).toHaveBeenCalledTimes(1);
      const given = (fetch.mock.calls[0][1] as RequestInit).signal;
      expect(signals).toHaveLength(1);
      expect(signals[0].ms).toBe(m.REDIS_REQUEST_ABORT_MS);
      expect(given).toBe(signals[0].controller.signal);

      // The abort alone settles the call (no timer advanced): the error path, labelled timeout.
      abortAsTimeout(signals[0].controller);
      await vi.advanceTimersByTimeAsync(0);
      expect(call.settled).toBe(true);
      expect(call.value).toMatchObject({ success: true, limit: 5, remaining: 4 });
      expect(fallbackLogs(m.Logger)[0][1]).toMatchObject({ reason: 'timeout' });
    });

    it('should let the next request through when an earlier one was aborted (the signal is not fixed)', async () => {
      let hang = true;
      const hung = hangingFetch();
      const ok = answering((cmd) => (String(cmd[0]).toLowerCase() === 'ping' ? 'PONG' : null));
      vi.stubGlobal(
        'fetch',
        vi.fn((url: string, init?: RequestInit) => (hang ? hung(url, init) : ok(url, init)))
      );
      const m = await load();

      const first = track(m.pingRedis());
      await vi.advanceTimersByTimeAsync(0);
      abortAsTimeout(signals[0].controller);
      await vi.advanceTimersByTimeAsync(0);
      expect(first.value).toBe(false);

      hang = false;
      await expect(m.pingRedis()).resolves.toBe(true);
      expect(signals).toHaveLength(2);
      expect(signals[1].controller.signal.aborted).toBe(false);
    });

    it('should answer from Redis when it answers in time', async () => {
      vi.stubGlobal(
        'fetch',
        answering((cmd) => (String(cmd[0]).toLowerCase() === 'evalsha' ? [3, 5] : null))
      );
      const m = await load();
      const result = await m.checkRateLimit('203.0.113.5', 5, 60000);
      expect(result).toMatchObject({ success: true, limit: 5, remaining: 3 });
      expect(fallbackLogs(m.Logger)).toEqual([]);
    });
  });

  describe('the fallback is reported once per reason per minute', () => {
    it('should log and emit once, then again after a minute, when failures repeat', async () => {
      vi.stubGlobal('fetch', failingFetch());
      const m = await load();

      for (let i = 0; i < 3; i += 1) await m.checkRateLimit(`203.0.113.${10 + i}`, 5, 60000);
      expect(fallbackLogs(m.Logger)).toHaveLength(1);
      expect(fallbackLogs(m.Logger)[0][1]).toMatchObject({ reason: 'unreachable' });
      expect(state.emit).toHaveBeenCalledTimes(1);

      await vi.advanceTimersByTimeAsync(59_999);
      await m.checkRateLimit('203.0.113.19', 5, 60000);
      expect(fallbackLogs(m.Logger)).toHaveLength(1);
      expect(state.emit).toHaveBeenCalledTimes(1);
      await vi.advanceTimersByTimeAsync(1);
      await m.checkRateLimit('203.0.113.20', 5, 60000);
      expect(fallbackLogs(m.Logger)).toHaveLength(2);
      expect(state.emit).toHaveBeenCalledTimes(2);
    });

    it('should report once when five failures arrive together', async () => {
      vi.stubGlobal('fetch', failingFetch());
      const m = await load();
      await Promise.all([1, 2, 3, 4, 5].map((i) => m.checkRateLimit(`203.0.113.3${i}`, 5, 60000)));
      expect(state.emit).toHaveBeenCalledTimes(1);
    });

    it('should report each reason separately when a timeout follows an unreachable Redis', async () => {
      vi.stubGlobal('fetch', failingFetch());
      const m = await load();
      await m.checkRateLimit('203.0.113.40', 5, 60000);
      vi.stubGlobal('fetch', hangingFetch());
      const call = track(m.checkRateLimit('203.0.113.41', 5, 60000));
      await vi.advanceTimersByTimeAsync(m.RATE_LIMIT_TIMEOUT_MS);
      expect(call.settled).toBe(true);
      expect(fallbackLogs(m.Logger).map((c) => (c[1] as { reason: string }).reason)).toEqual([
        'unreachable',
        'timeout',
      ]);
      expect(state.emit).toHaveBeenCalledTimes(2);
    });
  });

  it('should leave no timer behind when a health ping answers', async () => {
    vi.stubGlobal(
      'fetch',
      answering(() => 'PONG')
    );
    const m = await load();
    await expect(m.pingRedis()).resolves.toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('should leave no timer behind when a health ping fails', async () => {
    vi.stubGlobal('fetch', failingFetch());
    const m = await load();
    await expect(m.pingRedis()).resolves.toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  });

  it.each(['TimeoutError', 'AbortError'])(
    'should label the fallback timeout when the request aborts with %s',
    async (name) => {
      vi.stubGlobal('fetch', hangingFetch());
      const m = await load();
      const call = track(m.checkRateLimit('203.0.113.50', 5, 60000));
      await vi.advanceTimersByTimeAsync(0);
      signals[0].controller.abort(new DOMException('aborted', name));
      await vi.advanceTimersByTimeAsync(0);
      expect(call.settled).toBe(true);
      expect(fallbackLogs(m.Logger)[0][1]).toMatchObject({ reason: 'timeout' });
    }
  );

  it('should take a real Redis answer with limit 0 as an answer when the policy allows none', async () => {
    vi.stubGlobal(
      'fetch',
      answering((cmd) => (String(cmd[0]).toLowerCase() === 'evalsha' ? [-1, 0] : null))
    );
    const m = await load();
    const result = await m.checkRateLimit('203.0.113.60', 0, 60000);
    expect(result).toMatchObject({ success: false, limit: 0 });
    expect(fallbackLogs(m.Logger)).toEqual([]);
  });

  it('should keep a renewed key when the store fills after its renewal', async () => {
    vi.stubEnv('UPSTASH_REDIS_REST_URL', '');
    vi.stubEnv('UPSTASH_REDIS_REST_TOKEN', '');
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    const m = await load();
    await m.checkRateLimit('renewed', 1, 1000);
    await m.checkRateLimit('other', 1, 60000);
    vi.setSystemTime(NOW.getTime() + 2000); // 'renewed' expired, renewed below
    expect((await m.checkRateLimit('renewed', 1, 60000)).success).toBe(true);
    for (let i = 0; i < m.MEMORY_MAX_KEYS - 2; i += 1) await m.checkRateLimit(`f${i}`, 1, 60000);
    await m.checkRateLimit('one-more', 1, 60000); // evicts the oldest: 'other', not 'renewed'
    expect((await m.checkRateLimit('renewed', 1, 60000)).success).toBe(false);
  });

  it('should evict the oldest key when the store reaches MEMORY_MAX_KEYS', async () => {
    vi.stubEnv('UPSTASH_REDIS_REST_URL', '');
    vi.stubEnv('UPSTASH_REDIS_REST_TOKEN', '');
    vi.spyOn(Math, 'random').mockReturnValue(0.5); // no periodic clean-up in between
    const m = await load();

    expect((await m.checkRateLimit('oldest', 1, 60000)).success).toBe(true);
    expect((await m.checkRateLimit('oldest', 1, 60000)).success).toBe(false);
    for (let i = 0; i < m.MEMORY_MAX_KEYS; i += 1) await m.checkRateLimit(`k${i}`, 1, 60000);

    // 'oldest' was evicted to make room, so it starts a fresh window; the newest key is still counted.
    expect((await m.checkRateLimit('oldest', 1, 60000)).success).toBe(true);
    expect((await m.checkRateLimit(`k${m.MEMORY_MAX_KEYS - 1}`, 1, 60000)).success).toBe(false);
  });

  it('should send Retry-After 10 when the refusal falls between two seconds', async () => {
    vi.setSystemTime(NOW.getTime() + 437);
    state.isProduction = true;
    vi.stubGlobal('fetch', failingFetch());
    const m = await load();
    const refusal = await m.checkMonitoringTunnelRateLimit('198.51.100.70');
    expect(refusal.reason).toBe('unavailable');
    expect(m.createRateLimitHeaders(refusal).get('Retry-After')).toBe('10');
  });

  it.each([
    ['an empty result', []],
    ['a result without a limit', [3]],
  ])('should fall back instead of answering when Redis returns %s', async (_label, answer) => {
    vi.stubGlobal(
      'fetch',
      answering((cmd) => (String(cmd[0]).toLowerCase() === 'evalsha' ? answer : null))
    );
    const m = await load();
    const result = await m.checkRateLimit('203.0.113.80', 5, 60000);
    expect(result).toEqual(expect.objectContaining({ success: true, limit: 5, remaining: 4 }));
    expect(() => m.createRateLimitHeaders(result)).not.toThrow();
    expect(fallbackLogs(m.Logger)[0][1]).toMatchObject({ reason: 'unreachable' });
  });

  it('should drop expired keys before evicting a live one when the store is full', async () => {
    vi.stubEnv('UPSTASH_REDIS_REST_URL', '');
    vi.stubEnv('UPSTASH_REDIS_REST_TOKEN', '');
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    const m = await load();
    expect((await m.checkRateLimit('live', 1, 60000)).success).toBe(true);
    for (let i = 0; i < m.MEMORY_MAX_KEYS - 1; i += 1) await m.checkRateLimit(`short${i}`, 1, 1000);
    vi.setSystemTime(NOW.getTime() + 2000); // every short window has expired
    await m.checkRateLimit('new', 1, 60000);
    // 'live' is the oldest key, but the expired ones went first, so it is still counted.
    expect((await m.checkRateLimit('live', 1, 60000)).success).toBe(false);
  });
});
