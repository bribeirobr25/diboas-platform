/**
 * Browser performance traces need a consent that names them (P15 B1c, D-C4).
 *
 * The banner's analytics accept today (version 1.0) names no performance measurement, so
 * `COOKIE_CONFIG.tracesConsentMinVersion` ships as `null` and every visitor's browser traces are
 * off. P17a-2 sets it to the banner version whose text names performance measurement, in the same
 * change as that text (TRACE-CONSENT-1 pins the pairing). The gate is read at two points:
 *
 *   1. `traceConsentSampler` — a span only starts sampled with that consent. It returns the rate
 *      itself, never the parent's decision: every page carries the server's unsampled trace flag,
 *      so following the parent would never trace a page load (plan v3, D-C4).
 *   2. `withTraceConsent(makeTransport)` — at send time, every trace-bearing envelope item is
 *      dropped without that consent, so a span still running when the visitor declined never
 *      leaves. An envelope left empty is not sent. Drops are not counted as client outcomes: a
 *      client report would itself be sent to Sentry.
 *
 * Pure apart from reading the stored choice; no listener, no state.
 */

import { COOKIE_CONFIG } from '@/config/env';
import { getStoredConsent } from '@/components/CookieConsent/consentUtils';

/** The share of consented page loads and navigations traced (today's values, kept). */
export const TRACES_SAMPLE_RATE = process.env.NODE_ENV === 'production' ? 0.1 : 1.0;

/** The envelope item types that carry performance data. */
export const TRACE_ITEM_TYPES: ReadonlySet<string> = new Set([
  'transaction',
  'span',
  'profile',
  'profile_chunk',
]);

const VERSION_PATTERN = /^\d+(\.\d+)*$/;

/**
 * Compares two dotted versions part by part as numbers (`'1.10'` > `'1.9'`, `'1'` = `'1.0'`).
 * Returns null when either is malformed.
 */
export function compareVersions(a: string, b: string): number | null {
  if (!VERSION_PATTERN.test(a) || !VERSION_PATTERN.test(b)) return null;
  const left = a.split('.').map(Number);
  const right = b.split('.').map(Number);
  for (let i = 0; i < Math.max(left.length, right.length); i++) {
    const diff = (left[i] ?? 0) - (right[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

/** The stored choice the gate reads. */
export interface StoredTraceChoice {
  analytics: boolean;
  version?: string;
}

/**
 * Whether a stored choice allows browser traces: an analytics accept of the current banner
 * version, at or above the minimum. A malformed or missing minimum, or a malformed stored
 * version, means no.
 */
export function traceConsentGranted(
  stored: StoredTraceChoice | null,
  currentVersion: string,
  minVersion: string | null
): boolean {
  if (!stored || stored.analytics !== true || minVersion === null) return false;
  if (typeof stored.version !== 'string' || stored.version !== currentVersion) return false;
  const order = compareVersions(stored.version, minVersion);
  return order !== null && order >= 0;
}

/** The gate, read from this browser's stored choice. */
export function hasTraceConsent(): boolean {
  return traceConsentGranted(
    getStoredConsent(),
    COOKIE_CONFIG.consentVersion,
    COOKIE_CONFIG.tracesConsentMinVersion
  );
}

/** Point 1: the client's `tracesSampler`. */
export function traceConsentSampler(): number {
  return hasTraceConsent() ? TRACES_SAMPLE_RATE : 0;
}

/** The parts of a Sentry envelope the filter touches. */
type EnvelopeLike = [unknown, Array<[{ type?: unknown }, unknown]>];

/**
 * Removes every trace-bearing item from an envelope, in place. Returns whether anything is left.
 */
export function dropTraceItems(envelope: EnvelopeLike): boolean {
  const items = envelope[1];
  for (let i = items.length - 1; i >= 0; i--) {
    const type = items[i]?.[0]?.type;
    if (typeof type === 'string' && TRACE_ITEM_TYPES.has(type)) items.splice(i, 1);
  }
  return items.length > 0;
}

/** The parts of a Sentry transport the wrapper uses. */
interface TransportLike<E> {
  send(envelope: E): PromiseLike<unknown>;
  flush(timeout?: number): PromiseLike<boolean>;
}

/**
 * Point 2: wraps a transport factory so trace items leave only with consent, read at send time.
 */
export function withTraceConsent<O, E, T extends TransportLike<E>>(
  makeTransport: (options: O) => T
): (options: O) => T {
  return (options: O) => {
    const transport = makeTransport(options);
    const send = transport.send.bind(transport);
    return Object.assign({}, transport, {
      send(envelope: E): PromiseLike<unknown> {
        if (!hasTraceConsent() && !dropTraceItems(envelope as unknown as EnvelopeLike)) {
          return Promise.resolve({});
        }
        return send(envelope);
      },
    });
  };
}
