/**
 * Distributed Rate Limiter
 *
 * Uses Upstash Redis for distributed rate limiting across instances.
 * Falls back to in-memory limiting if Redis is unavailable.
 *
 * Features:
 * - Sliding window algorithm
 * - Automatic Redis fallback
 * - Configurable limits per endpoint
 */

import { Logger } from '@/lib/monitoring/Logger';
import { Ratelimit } from '@upstash/ratelimit';
import { Redis } from '@upstash/redis';
import { RATE_LIMIT_CONFIG, IS_PRODUCTION } from '@/config/env';

/**
 * Rate limiter interface — Service Agnostic Abstraction.
 * The existing Upstash/in-memory implementation satisfies this contract.
 * Consumers can depend on the interface for testing or alternative backends.
 */
export interface IRateLimiter {
  checkRateLimit(key: string, limit?: number, windowMs?: number): Promise<RateLimitResult>;
}

/**
 * Timeouts (P15 B1b, 5.1085). `@upstash/ratelimit` waits 5000 ms by default and then answers
 * `{ success: true, limit: 0, reason: 'timeout' }`: a slow Redis let every request through, and
 * added 5 s to each. A timed-out answer is not an answer here: the general limiter takes the
 * in-memory window and the email limiter blocks in production, as the sandbox's market
 * limiter does (`apps/sandbox/src/lib/security/rateLimiter.ts`). Why 1000 ms: a sliding-window
 * check is one or two round trips, the Redis client's first three retries take about 555 ms,
 * and production's ready check (database included) answers in about 260 ms.
 */
export const RATE_LIMIT_TIMEOUT_MS = 1000;
/**
 * Each Redis request is aborted after this long, so a request the limiter stopped waiting for
 * does not keep retrying in the background; it also bounds `pingRedis`. It is set after the
 * library timeout, so the library always decides a slow answer. The signal must be the FUNCTION
 * form: a fixed `AbortSignal` aborts once and stays aborted, failing every later request on the
 * client until the next cold start.
 */
export const REDIS_REQUEST_ABORT_MS = 1500;
/**
 * The email limiter, when it cannot ask Redis, refuses with a reset this many seconds ahead, not
 * its whole five-minute window: the next send asks Redis again soon, so one slow call does not
 * hold back an address's emails for the whole window. (The Sentry relay used it too until P15
 * B1c; it no longer asks Redis at all.)
 */
export const UNAVAILABLE_RETRY_S = 10;
/** One log line (and one fallback event) per reason per this window, per instance. */
const FALLBACK_NOTICE_WINDOW_MS = 60_000;
/** The in-memory store keeps at most this many keys, evicting the oldest (as the sandbox). */
export const MEMORY_MAX_KEYS = 10_000;
/**
 * The Sentry relay's own window keeps at most this many keys (P15 B1c, D-C1). It is a separate
 * store, so a relay flood never evicts the general fallback's keys, nor the reverse.
 */
export const TUNNEL_MEMORY_MAX_KEYS = 10_000;
/** The relay's cap: F9's numbers, kept (P15 B1c, D-C1). */
export const TUNNEL_LIMIT = 1000;
export const TUNNEL_WINDOW_MS = 60 * 1000;

/**
 * Why the limiter fell back. `timeout`: Redis gave no usable answer in time. That includes a
 * hang, a refused connection or a name that does not resolve, because the client's retries
 * outlast the 1 s limit. `unreachable`: Redis answered, but with an error (an HTTP error, an
 * unreadable body, a malformed result).
 */
type FallbackReason = 'timeout' | 'unreachable';

/**
 * An abort or timeout error is a slow Redis; anything else is an unreachable one. With the abort
 * after the library timeout, an abort reaches this only if the library timer is ever changed.
 */
function failureReason(error: unknown): FallbackReason {
  const name = (error as { name?: unknown } | null)?.name;
  return name === 'AbortError' || name === 'TimeoutError' ? 'timeout' : 'unreachable';
}

const lastNotice = new Map<string, number>();
/** True at most once per key per window. Synchronous, so concurrent failures notify once. */
function shouldNotify(key: string, now: number = Date.now()): boolean {
  const last = lastNotice.get(key);
  if (last !== undefined && now - last < FALLBACK_NOTICE_WINDOW_MS) return false;
  lastNotice.set(key, now);
  return true;
}

const errorMessage = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

/**
 * A verdict needs numbers. A malformed Redis result (`[]`, `[3]`) makes the library return an
 * undefined limit or a NaN remainder, which would reach the rate-limit headers and throw.
 */
function assertVerdict(r: { limit: unknown; remaining: unknown; reset: unknown }): void {
  if (![r.limit, r.remaining, r.reset].every((v) => typeof v === 'number' && Number.isFinite(v))) {
    throw new Error('Upstash answered without a usable verdict');
  }
}

// Configuration from environment
const DEFAULT_LIMIT = RATE_LIMIT_CONFIG.strict.limit;
const DEFAULT_WINDOW_MS = RATE_LIMIT_CONFIG.strict.windowMs;

// Redis client (lazy initialization)
let redis: Redis | null = null;
let ratelimit: Ratelimit | null = null;
let initialized = false;

/**
 * One Upstash limiter per policy (limit + window). `@upstash/ratelimit` bakes both into the
 * instance at construction and ignores per-call arguments, so a single instance applied the
 * DEFAULT (strict, 5 a minute) policy to every caller: the consent check, OG images and health
 * checks, which ask for 100 a minute, answered 429 from a visitor's sixth page in a minute
 * (found by the visual pass, 2026-11-11). Each policy keeps its own key prefix, so counters of
 * different policies never mix.
 */
const policyLimiters = new Map<string, Ratelimit>();
const policyKey = (limit: number, windowMs: number): string => `${limit}/${windowMs}`;

function limiterFor(limit: number, windowMs: number): Ratelimit {
  const key = policyKey(limit, windowMs);
  let limiter = policyLimiters.get(key);
  if (!limiter) {
    /* analytics: false everywhere (5.937): Upstash analytics store every identifier
       (`<operation>:<IP>`) in hourly keys that never expire, and nothing here reads them; the
       privacy policy keeps an IP for at most 90 days. */
    limiter = new Ratelimit({
      redis: redis as Redis,
      limiter: Ratelimit.slidingWindow(limit, `${windowMs}ms`),
      analytics: false,
      timeout: RATE_LIMIT_TIMEOUT_MS,
      prefix: `${RATE_LIMIT_CONFIG.prefix}${key}:`,
    });
    policyLimiters.set(key, limiter);
  }
  return limiter;
}

/**
 * Initialize Redis and Ratelimit instances
 */
function initializeRedis(): boolean {
  if (initialized) {
    return redis !== null;
  }

  initialized = true;

  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;

  if (!url || !token) {
    if (IS_PRODUCTION) {
      Logger.warn('[RateLimiter] Upstash Redis not configured, using in-memory fallback');
    }
    return false;
  }

  try {
    redis = new Redis({ url, token, signal: () => AbortSignal.timeout(REDIS_REQUEST_ABORT_MS) });
    ratelimit = new Ratelimit({
      redis,
      limiter: Ratelimit.slidingWindow(DEFAULT_LIMIT, `${DEFAULT_WINDOW_MS}ms`),
      analytics: false,
      timeout: RATE_LIMIT_TIMEOUT_MS,
      prefix: RATE_LIMIT_CONFIG.prefix,
    });
    // The default policy keeps its original prefix, so its counters carry over.
    policyLimiters.set(policyKey(DEFAULT_LIMIT, DEFAULT_WINDOW_MS), ratelimit);
    return true;
  } catch (error) {
    Logger.error('[RateLimiter] Failed to initialize Redis:', {
      error: error instanceof Error ? error.message : String(error),
    });
    return false;
  }
}

/**
 * Check if rate limiting is using Redis
 */
export function isRedisEnabled(): boolean {
  initializeRedis();
  return redis !== null;
}

/**
 * Ping Redis to check connectivity (for health checks). The request abort bounds it (about
 * `REDIS_REQUEST_ABORT_MS`); the 5000 ms race is the outer bound, its timer always cleared.
 */
export async function pingRedis(): Promise<boolean> {
  initializeRedis();
  if (!redis) return false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const result = await Promise.race([
      redis.ping(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('Redis ping timeout')), 5000);
      }),
    ]);
    return result === 'PONG';
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Rate limit result
 */
export interface RateLimitResult {
  success: boolean;
  limit: number;
  remaining: number;
  reset: number; // Unix timestamp in seconds
  /** Set only when a dedicated limiter refused because it could not ask Redis. */
  reason?: 'unavailable';
}

/**
 * Check rate limit for an identifier (usually IP address)
 *
 * @param identifier - Unique identifier (e.g., IP address)
 * @param limit - Maximum requests allowed
 * @param windowMs - Time window in milliseconds
 * @returns Rate limit result
 */
export async function checkRateLimit(
  identifier: string,
  limit: number = DEFAULT_LIMIT,
  windowMs: number = DEFAULT_WINDOW_MS
): Promise<RateLimitResult> {
  const hasRedis = initializeRedis();

  if (hasRedis && ratelimit) {
    let reason: FallbackReason;
    let error: unknown;
    try {
      const result = await limiterFor(limit, windowMs).limit(identifier);
      // A timed-out answer is the library's fail-open default, not a verdict (5.1085).
      if (result.reason !== 'timeout') {
        assertVerdict(result);
        return {
          success: result.success,
          limit: result.limit,
          remaining: result.remaining,
          reset: Math.ceil(result.reset / 1000),
        };
      }
      reason = 'timeout';
      error = new Error(`Upstash did not answer within ${RATE_LIMIT_TIMEOUT_MS} ms`);
    } catch (thrown) {
      reason = failureReason(thrown);
      error = thrown;
    }

    if (shouldNotify(`general:${reason}`)) {
      Logger.error('[RateLimiter] Redis rate limit failed, using in-memory fallback', {
        reason,
        error: errorMessage(error),
      });
      // Alert: Redis fallback means rate limiting is per-instance only
      try {
        const { applicationEventBus, ApplicationEventType } =
          await import('@/lib/events/ApplicationEventBus');
        applicationEventBus.emit(ApplicationEventType.APPLICATION_ERROR, {
          domain: 'monitoring',
          source: 'rateLimiter',
          timestamp: Date.now(),
          error: error instanceof Error ? error : new Error(String(error)),
          severity: 'high',
          metadata: { operation: 'redis_fallback_activated' },
        });
      } catch {
        // Event bus unavailable — already logged above
      }
    }
  }

  // In-memory fallback
  return checkInMemoryRateLimit(identifier, limit, windowMs);
}

/**
 * A bounded in-memory fixed window, one per store (P15 B1c, D-C1): a key's count resets when its
 * window ends, so up to twice the limit can land around a window boundary. A new key at the cap
 * clears the expired keys first, then evicts the oldest (Map keeps insertion order); a renewed
 * key moves to the end. The read-modify-write is synchronous, so concurrent requests cannot
 * interleave it.
 *
 * `expiryOrdered`: every key of the store has the same window, so insertion order is expiry order
 * and clearing stops at the first live key instead of scanning the whole store (the relay's store,
 * where a flood of new keys would otherwise scan 10,000 entries per request).
 */
function createMemoryWindow(maxKeys: number, expiryOrdered = false) {
  const store = new Map<string, { count: number; resetAt: number }>();

  function cleanup(now: number): void {
    for (const [key, entry] of store.entries()) {
      if (entry.resetAt <= now) store.delete(key);
      else if (expiryOrdered) return;
    }
  }

  return function check(identifier: string, limit: number, windowMs: number): RateLimitResult {
    const now = Date.now();
    const entry = store.get(identifier);

    // Clean up expired entries periodically
    if (Math.random() < 0.01) cleanup(now);

    if (!entry || entry.resetAt <= now) {
      if (!entry && store.size >= maxKeys) {
        cleanup(now); // expired keys go first, as in the sandbox
        if (store.size >= maxKeys) store.delete(store.keys().next().value as string);
      }
      store.delete(identifier);
      store.set(identifier, { count: 1, resetAt: now + windowMs });
      return {
        success: true,
        limit,
        remaining: limit - 1,
        reset: Math.ceil((now + windowMs) / 1000),
      };
    }

    if (entry.count >= limit) {
      return { success: false, limit, remaining: 0, reset: Math.ceil(entry.resetAt / 1000) };
    }

    entry.count++;
    return {
      success: true,
      limit,
      remaining: limit - entry.count,
      reset: Math.ceil(entry.resetAt / 1000),
    };
  };
}

/** The general fallback window (and the email limiter's dev/test window). */
const checkInMemoryRateLimit = createMemoryWindow(MEMORY_MAX_KEYS);
/** The Sentry relay's own window (P15 B1c, D-C1). */
const checkTunnelWindow = createMemoryWindow(TUNNEL_MEMORY_MAX_KEYS, true);

/**
 * Get client IP from request headers
 */
export function getClientIP(request: Request): string {
  const forwardedFor = request.headers.get('x-forwarded-for');
  if (forwardedFor) {
    return forwardedFor.split(',')[0].trim();
  }

  const realIP = request.headers.get('x-real-ip');
  if (realIP) {
    return realIP;
  }

  return 'unknown';
}

/**
 * Create rate limit headers for response
 */
export function createRateLimitHeaders(result: RateLimitResult): Headers {
  const headers = new Headers();
  headers.set('X-RateLimit-Limit', result.limit.toString());
  headers.set('X-RateLimit-Remaining', result.remaining.toString());
  headers.set('X-RateLimit-Reset', result.reset.toString());

  if (!result.success) {
    headers.set(
      'Retry-After',
      Math.max(0, result.reset - Math.floor(Date.now() / 1000)).toString()
    );
  }

  return headers;
}

// ---------------------------------------------------------------------------
// The dedicated Upstash limiter (F8 — Bar R2 exception, 2026-06-02): the outbound-email
// limiter is its only caller since P15 B1c (the Sentry relay keeps its own memory window).
//
// `@upstash/ratelimit` bakes the limit + window into the Ratelimit instance at
// construction (per-call args are ignored), so each distinct policy needs its
// own instance, separate from the IP-keyed `ratelimit` above.
//
// Fail-closed in production: a missing Upstash env, a Redis error or a Redis
// slower than RATE_LIMIT_TIMEOUT_MS blocks (success:false, reason 'unavailable',
// a reset UNAVAILABLE_RETRY_S ahead). In dev/test we fall back to the in-memory
// limiter with the same params so local DX isn't blocked.
// ---------------------------------------------------------------------------

function createDedicatedLimiter(limit: number, windowMs: number, prefix: string) {
  let instance: Ratelimit | null = null;
  let init = false;

  function ensure(): boolean {
    if (init) return instance !== null;
    init = true;
    const url = process.env.UPSTASH_REDIS_REST_URL;
    const token = process.env.UPSTASH_REDIS_REST_TOKEN;
    if (!url || !token) return false;
    try {
      instance = new Ratelimit({
        redis: new Redis({ url, token, signal: () => AbortSignal.timeout(REDIS_REQUEST_ABORT_MS) }),
        limiter: Ratelimit.slidingWindow(limit, `${windowMs}ms`),
        analytics: false,
        timeout: RATE_LIMIT_TIMEOUT_MS,
        prefix,
      });
      return true;
    } catch (error) {
      Logger.error(`[RateLimiter] Failed to init dedicated limiter '${prefix}'`, {
        error: error instanceof Error ? error.message : String(error),
      });
      return false;
    }
  }

  /** The limiter could not ask Redis: refuse, and say so, with a short reset. */
  const blocked = (): RateLimitResult => ({
    success: false,
    limit,
    remaining: 0,
    // From the current whole second, so Retry-After (reset − floor(now)) is exactly 10.
    reset: Math.floor(Date.now() / 1000) + UNAVAILABLE_RETRY_S,
    reason: 'unavailable',
  });

  return async function check(identifier: string): Promise<RateLimitResult> {
    const hasRedis = ensure();
    if (hasRedis && instance) {
      let reason: FallbackReason;
      let detail: string;
      try {
        const r = await instance.limit(identifier);
        // A timed-out answer is the library's fail-open default, not a verdict (5.1085).
        if (r.reason !== 'timeout') {
          assertVerdict(r);
          return {
            success: r.success,
            limit: r.limit,
            remaining: r.remaining,
            reset: Math.ceil(r.reset / 1000),
          };
        }
        reason = 'timeout';
        detail = `Upstash did not answer within ${RATE_LIMIT_TIMEOUT_MS} ms`;
      } catch (error) {
        reason = failureReason(error);
        detail = errorMessage(error);
      }
      // Throttled: each server Logger.error is itself a Sentry event.
      if (shouldNotify(`${prefix}${reason}`)) {
        Logger.error(`[RateLimiter] Dedicated limiter '${prefix}' failed`, {
          reason,
          error: detail,
        });
      }
      if (IS_PRODUCTION) return blocked(); // fail closed
    } else if (IS_PRODUCTION) {
      return blocked(); // missing Upstash env in production → fail closed
    }
    // Dev/test fallback: in-memory with the same params, namespaced by prefix.
    return checkInMemoryRateLimit(`${prefix}${identifier}`, limit, windowMs);
  };
}

const checkOutboundEmail = createDedicatedLimiter(2, 5 * 60 * 1000, 'signup:email:');

/**
 * F8 — per-email-address outbound email rate limit (max 2 per 5 minutes).
 * Keyed by the email's HMAC hash (raw email never reaches Upstash). Anti
 * email-bombing: caps how many confirmation/notification emails a single
 * address can receive regardless of source IP.
 */
export function checkOutboundEmailRateLimit(emailHash: string): Promise<RateLimitResult> {
  return checkOutboundEmail(emailHash);
}

/**
 * The relay's key for an address (P15 B1c, D-C1). An IPv6 address is keyed by its /64 prefix: one
 * /64 is one subscriber, and full addresses would give one client unlimited keys. An IPv4-mapped
 * IPv6 address (dotted or hex) counts as its IPv4 address; a port, brackets and a zone are dropped.
 * Anything that does not parse is its own key.
 */
export function tunnelKey(ip: string): string {
  let bare = ip.trim();
  const bracketed = /^\[([^\]]*)\](?::\d+)?$/.exec(bare);
  if (bracketed) bare = bracketed[1];
  const v4WithPort = /^(\d{1,3}(?:\.\d{1,3}){3}):\d+$/.exec(bare);
  if (v4WithPort) return v4WithPort[1];
  bare = bare.replace(/%.*$/, '');
  if (!bare.includes(':')) return bare;
  const halves = bare.split('::');
  if (halves.length > 2) return bare;
  const head = halves[0] ? halves[0].split(':') : [];
  const tail = halves.length === 2 && halves[1] ? halves[1].split(':') : [];
  const last = tail.length ? tail : head;
  if (last.length && last[last.length - 1].includes('.')) {
    const quad = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(last[last.length - 1]);
    if (!quad || quad.slice(1).some((o) => Number(o) > 255)) return bare;
    const [a, b, c, d] = quad.slice(1).map(Number);
    last.splice(-1, 1, ((a << 8) | b).toString(16), ((c << 8) | d).toString(16));
  }
  const missing = 8 - head.length - tail.length;
  if (halves.length === 1 ? missing !== 0 : missing < 1) return bare;
  const groups = [...head, ...Array<string>(missing).fill('0'), ...tail];
  if (!groups.every((g) => /^[0-9a-f]{1,4}$/i.test(g))) return bare;
  const words = groups.map((g) => parseInt(g, 16));
  if (words.slice(0, 5).every((w) => w === 0) && words[5] === 0xffff) {
    return [words[6] >> 8, words[6] & 255, words[7] >> 8, words[7] & 255].join('.');
  }
  return `${words
    .slice(0, 4)
    .map((w) => w.toString(16))
    .join(':')}::/64`;
}

/**
 * F9's cap for the `/api/monitoring` Sentry relay: 1000 per 60 s per address (an IPv6 /64), per
 * server instance, in the relay's own memory window (P15 B1c). It never asks Upstash and never
 * refuses for want of a store (the founder's W4, 2026-11-19: "fail open, with a per-instance
 * cap"). About 40x the SDK's normal ~25 a minute per session; a single-source flood is capped.
 */
export function checkMonitoringTunnelRateLimit(ip: string): RateLimitResult {
  return checkTunnelWindow(tunnelKey(ip), TUNNEL_LIMIT, TUNNEL_WINDOW_MS);
}

/**
 * Preset rate limiters for different endpoints
 * Configuration loaded from environment variables
 */
export const RateLimitPresets = {
  // Strict: for sensitive endpoints like waitlist signup
  strict: RATE_LIMIT_CONFIG.strict,

  // Standard: for general API endpoints
  standard: RATE_LIMIT_CONFIG.standard,

  // Lenient: for read-only endpoints
  lenient: RATE_LIMIT_CONFIG.lenient,
} as const;
