/**
 * Upstash wire contract (plan P16-1, five-auditor round 2026-12-02).
 *
 * Every other rate-limit suite mocks `@upstash/ratelimit` and `@upstash/redis`, so a library update
 * could change what we send to Redis without any test noticing. This file runs the REAL libraries,
 * with only `fetch` replaced, and pins what reaches the wire:
 *  (a) a sliding-window `limit()` sends one EVALSHA of the sliding-window script over `/pipeline`,
 *      with keys `<prefix>:<identifier>:<window>` and the previous window. A change to the script
 *      or the key shape would reset or split every live counter at deploy, so it must be seen and
 *      reviewed, not inherited;
 *  (b) a Redis that never answers ends in `reason: 'timeout'` (the answer `5.1085` is about);
 *  (c) `ping()` answers PONG (what the health routes rely on).
 * The prefix and limits are the website's own (`RATE_LIMIT_CONFIG.prefix`, `policyKey`), so the
 * keys below are the keys production writes.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Ratelimit } from '@upstash/ratelimit';
import { Redis } from '@upstash/redis';

/** sha1 of `@upstash/ratelimit`'s sliding-window Lua script (2.2.1 and 2.2.3 alike). */
const SLIDING_WINDOW_SCRIPT_SHA = '74740bb3d7792848093cdef586b6b6037c455fd6';
const NOW = 1_796_221_309_677; // fixed clock: window 29937021 for 60 s
const WINDOW_MS = 60_000;

type Command = (string | number)[];
const sent: { url: string; body: Command[] }[] = [];

function answering(url: string, init?: RequestInit): Response {
  const body = JSON.parse(String(init?.body)) as Command[] | Command;
  const commands = (Array.isArray(body[0]) ? body : [body]) as Command[];
  sent.push({ url, body: commands });
  const results = commands.map((command) => {
    const name = String(command[0]).toLowerCase();
    if (name === 'ping') return { result: 'PONG' };
    if (name === 'evalsha') return { result: [1, 0] };
    return { result: null };
  });
  const payload = url.endsWith('/pipeline') ? results : results[0];
  return new Response(JSON.stringify(payload), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  });
}

const redis = () => new Redis({ url: 'https://upstash.test', token: 'test-token' });

beforeEach(() => {
  sent.length = 0;
  vi.spyOn(Date, 'now').mockReturnValue(NOW);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('Upstash wire contract (real libraries, fetch replaced)', () => {
  it('should send one EVALSHA of the sliding-window script with the current and previous window keys when limit() is called', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => answering(String(url), init))
    );
    const limiter = new Ratelimit({
      redis: redis(),
      limiter: Ratelimit.slidingWindow(100, `${WINDOW_MS}ms`),
      analytics: false,
      prefix: 'diboas-ratelimit100/60000:',
    });

    const result = await limiter.limit('og-page:203.0.113.7');

    const window = Math.floor(NOW / WINDOW_MS);
    expect(sent).toHaveLength(1);
    expect(sent[0].url).toBe('https://upstash.test/pipeline');
    expect(sent[0].body).toEqual([
      [
        'evalsha',
        SLIDING_WINDOW_SCRIPT_SHA,
        2,
        `diboas-ratelimit100/60000::og-page:203.0.113.7:${window}`,
        `diboas-ratelimit100/60000::og-page:203.0.113.7:${window - 1}`,
        100,
        NOW,
        WINDOW_MS,
        1,
      ],
    ]);
    expect(result.success).toBe(true);
  });

  it('should answer reason "timeout" when Redis never answers within the limiter timeout', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => new Promise<Response>(() => undefined))
    );
    const limiter = new Ratelimit({
      redis: redis(),
      limiter: Ratelimit.slidingWindow(5, `${WINDOW_MS}ms`),
      analytics: false,
      prefix: 'diboas-ratelimit5/60000:',
      timeout: 50,
    });

    const result = await limiter.limit('signup:email:hash');

    // The library lets the request through on a timeout; 5.1085 is the website not handling it.
    expect(result).toMatchObject({ success: true, reason: 'timeout' });
  });

  it('should answer PONG when ping() is sent', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => answering(String(url), init))
    );

    await expect(redis().ping()).resolves.toBe('PONG');
    expect(sent.flatMap((call) => call.body.map((command) => command[0]))).toEqual(['ping']);
  });
});
