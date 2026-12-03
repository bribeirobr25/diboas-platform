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

// In-memory fallback store
const inMemoryStore = new Map<string, { count: number; resetAt: number }>();

/**
 * Timeouts (P15 B1b, 5.1085). `@upstash/ratelimit` waits 5000 ms by default and then answers
 * `{ success: true, limit: 0, reason: 'timeout' }`: a slow Redis let every request through, and
 * added 5 s to each. A timed-out answer is not an answer here: the general limiter takes the
 * in-memory window and the dedicated limiters block in production, as the sandbox's market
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
 * A dedicated limiter that cannot ask Redis refuses with a reset this many seconds ahead, not a
 * whole window: the browser Sentry SDK drops every envelope until `Retry-After` (it does not
 * buffer), so a short reset bounds the telemetry gap one slow call causes.
 */
export const UNAVAILABLE_RETRY_S = 10;
/** One log line (and one fallback event) per reason per this window, per instance. */
const FALLBACK_NOTICE_WINDOW_MS = 60_000;
/** The in-memory store keeps at most this many keys, evicting the oldest (as the sandbox). */
export const MEMORY_MAX_KEYS = 10_000;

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
 * In-memory rate limiting fallback
 */
function checkInMemoryRateLimit(
  identifier: string,
  limit: number,
  windowMs: number
): RateLimitResult {
  const now = Date.now();
  const entry = inMemoryStore.get(identifier);

  // Clean up expired entries periodically
  if (Math.random() < 0.01) {
    cleanupInMemoryStore();
  }

  if (!entry || entry.resetAt <= now) {
    // New window. A new key at the cap evicts the oldest (Map keeps insertion order), and a
    // renewed key moves to the end, so the store stays bounded while timeouts reach it.
    if (!entry && inMemoryStore.size >= MEMORY_MAX_KEYS) {
      cleanupInMemoryStore(); // expired keys go first, as in the sandbox
      if (inMemoryStore.size >= MEMORY_MAX_KEYS) {
        inMemoryStore.delete(inMemoryStore.keys().next().value as string);
      }
    }
    inMemoryStore.delete(identifier);
    inMemoryStore.set(identifier, {
      count: 1,
      resetAt: now + windowMs,
    });
    return {
      success: true,
      limit,
      remaining: limit - 1,
      reset: Math.ceil((now + windowMs) / 1000),
    };
  }

  if (entry.count >= limit) {
    // Rate limited
    return {
      success: false,
      limit,
      remaining: 0,
      reset: Math.ceil(entry.resetAt / 1000),
    };
  }

  // Increment count
  entry.count++;
  return {
    success: true,
    limit,
    remaining: limit - entry.count,
    reset: Math.ceil(entry.resetAt / 1000),
  };
}

/**
 * Clean up expired entries from in-memory store
 */
function cleanupInMemoryStore(): void {
  const now = Date.now();
  for (const [key, entry] of inMemoryStore.entries()) {
    if (entry.resetAt <= now) {
      inMemoryStore.delete(key);
    }
  }
}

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
// Dedicated rate limiters (F8 / F9 — Bar R2 exception, 2026-06-02)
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
      // Throttled: the tunnel limiter runs on every Sentry envelope, and each server
      // Logger.error is itself a Sentry event.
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
const checkMonitoringTunnel = createDedicatedLimiter(1000, 60 * 1000, 'monitoring:tunnel:');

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
 * F9 — permissive per-IP rate limit for the `/api/monitoring` Sentry tunnel
 * (1000 per 60s). ~40× headroom over the Sentry SDK's normal ~25/min/session
 * rate so legitimate envelope traffic is never blocked, while a single-source
 * billing-amplification flood is capped.
 */
export function checkMonitoringTunnelRateLimit(ip: string): Promise<RateLimitResult> {
  return checkMonitoringTunnel(ip);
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
