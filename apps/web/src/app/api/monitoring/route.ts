/**
 * Sentry Tunnel Route — proxy Sentry SDK events to bypass ad-blockers.
 *
 * Phase 5.1.b (audit/2026-05-09): manual handler. Under Turbopack the Sentry
 * webpack plugin does NOT auto-generate this route, so configuring
 * `tunnelRoute: '/api/monitoring'` in `next.config.js` alone leaves the path
 * unresolved (404). The SDK still POSTs there; we forward to Sentry's
 * ingestion endpoint server-side.
 *
 * The middleware matcher at `apps/web/middleware.ts:114` already excludes
 * `/api/...`, so this path bypasses the locale-prefix redirect that broke
 * the previous `/monitoring` config.
 *
 * Reference: https://docs.sentry.io/platforms/javascript/guides/nextjs/configuration/build/#configure-tunneling-to-avoid-ad-blockers
 *
 * Security (P15 B1c, in order — cheapest first, nothing on the network before forwarding):
 *   1. No `NEXT_PUBLIC_SENTRY_DSN` → 204 (keeps local / stub-env builds quiet).
 *   2. Not the production deployment → 204, nothing forwarded: only `VERCEL_ENV === 'production'`
 *      forwards, or `next dev` (`NODE_ENV === 'development'`, for local debugging). A laptop's
 *      `next start`, CI and Preview deployments would otherwise send to production Sentry labelled
 *      `production`. A production-mode instance that does not forward says so once per instance.
 *   3. A per-address cap of 1000 a minute (an IPv6 /64 counts as one address), per instance, in
 *      the relay's own memory window: never Upstash, never a refusal for want of a store (the
 *      founder's W4, 2026-11-19). Over the cap: 429 with the window's own `Retry-After`; the
 *      browser SDK drops envelopes until then (no offline transport is configured).
 *   4. The body is capped at 1 MB (Sentry envelopes are typically <100 KB; `req.text()` buffers).
 *   5. The envelope header must parse and name a DSN.
 *   6. Our own project only: the DSN's host and project id must equal `NEXT_PUBLIC_SENTRY_DSN`'s,
 *      or 403 `forbidden_project` — the relay is nobody else's free Sentry proxy. During a DSN
 *      rotation, pages built with the old DSN get 403 until a reload (MONITORING_OPS §H.1).
 *   7. Forward to `https://<host>/api/<project>/envelope/` and return the upstream status.
 *   - Method-restricted to POST (the app router 405s the rest).
 *   - **Deliberately skips `applyCsrf`**: the Sentry SDK posts without a CSRF token. Defense in
 *     depth is the order above.
 */

import { Logger } from '@/lib/monitoring/Logger';
import { NextResponse } from 'next/server';
import {
  checkMonitoringTunnelRateLimit,
  getClientIP,
  createRateLimitHeaders,
} from '@/lib/security/rateLimiter';

const MAX_BODY_BYTES = 1024 * 1024; // 1 MB

/** One warning per server instance when a production-mode relay does not forward (D-C3). */
let notForwardingLogged = false;

/** Whether this deployment forwards envelopes (D-C3). Read at request time, never inlined. */
function forwards(): boolean {
  return process.env.VERCEL_ENV === 'production' || process.env.NODE_ENV === 'development';
}

/** The host and numeric project id of a DSN, or null when it is not a valid Sentry DSN URL. */
function dsnTarget(dsn: string): { host: string; projectId: string } | null {
  let url: URL;
  try {
    url = new URL(dsn);
  } catch {
    return null;
  }
  return { host: url.hostname.toLowerCase(), projectId: url.pathname.replace(/^\//, '') };
}

/** The upstream headers the browser SDK reads to back off (`@sentry/core` `utils/ratelimit.js`). */
const SENTRY_BACKOFF_HEADERS = ['Retry-After', 'X-Sentry-Rate-Limits'] as const;

export async function POST(req: Request): Promise<Response> {
  const ownDsn = process.env.NEXT_PUBLIC_SENTRY_DSN;
  // 1. Quick-exit if Sentry isn't configured for this environment.
  if (!ownDsn) {
    return new NextResponse(null, { status: 204 });
  }

  // 2. Only the production deployment (or `next dev`) forwards (P15 B1c, D-C3).
  if (!forwards()) {
    if (!notForwardingLogged) {
      notForwardingLogged = true;
      Logger.warn('[monitoring] this deployment does not forward Sentry envelopes', {
        vercelEnv: process.env.VERCEL_ENV ?? 'unset',
      });
    }
    return new NextResponse(null, { status: 204 });
  }

  // 3. The relay's own per-instance memory cap (P15 B1c, D-C1): synchronous, never Upstash.
  const monitoringRateLimit = checkMonitoringTunnelRateLimit(getClientIP(req));
  if (!monitoringRateLimit.success) {
    const headers = createRateLimitHeaders(monitoringRateLimit);
    headers.set('Content-Type', 'application/json');
    return new NextResponse(JSON.stringify({ error: 'rate_limited' }), { status: 429, headers });
  }

  // 4. Reject oversized bodies up front (Content-Length isn't trusted by itself
  // because chunked transfer-encoding can hide it; we re-check after read).
  const declaredLen = Number(req.headers.get('content-length') ?? 0);
  if (declaredLen > MAX_BODY_BYTES) {
    return NextResponse.json({ error: 'payload_too_large' }, { status: 413 });
  }

  let envelope: string;
  try {
    envelope = await req.text();
  } catch {
    return NextResponse.json({ error: 'invalid_body' }, { status: 400 });
  }
  if (envelope.length > MAX_BODY_BYTES) {
    return NextResponse.json({ error: 'payload_too_large' }, { status: 413 });
  }

  // The first line of a Sentry envelope is a JSON header that includes the
  // `dsn` the SDK was initialized with. We extract it to derive the upstream
  // ingestion URL (host + project ID) and validate it points at Sentry.
  const headerLine = envelope.split('\n', 1)[0];
  let header: { dsn?: unknown };
  try {
    header = JSON.parse(headerLine);
  } catch {
    return NextResponse.json({ error: 'invalid_envelope' }, { status: 400 });
  }
  // A header line of `null`, a number or an array parses fine but is no envelope header
  // (twelfth audit: `null` reached `header.dsn` and threw a 500).
  if (header === null || typeof header !== 'object' || Array.isArray(header)) {
    return NextResponse.json({ error: 'invalid_envelope' }, { status: 400 });
  }
  if (!header.dsn || typeof header.dsn !== 'string') {
    return NextResponse.json({ error: 'missing_dsn' }, { status: 400 });
  }

  const target = dsnTarget(header.dsn);
  if (!target) {
    return NextResponse.json({ error: 'invalid_dsn' }, { status: 400 });
  }
  if (!/^\d+$/.test(target.projectId)) {
    return NextResponse.json({ error: 'invalid_project_id' }, { status: 400 });
  }

  // 6. Our own project only (P15 B1c, D-C9): the envelope's DSN host and project id must equal
  // those of NEXT_PUBLIC_SENTRY_DSN, so the relay forwards nowhere else — not even to another
  // Sentry organisation.
  const own = dsnTarget(ownDsn);
  if (!own || target.host !== own.host || target.projectId !== own.projectId) {
    return NextResponse.json({ error: 'forbidden_project' }, { status: 403 });
  }

  // 7. Forward.
  const upstream = `https://${own.host}/api/${own.projectId}/envelope/`;

  try {
    const upstreamRes = await fetch(upstream, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-sentry-envelope' },
      body: envelope,
    });
    // A warning, not an error: an error would go to Sentry, which may be what is failing.
    if (!upstreamRes.ok)
      Logger.warn('[monitoring] Sentry rejected a forwarded envelope', {
        status: upstreamRes.status,
      });
    // Sentry's own back-off headers reach the browser SDK, so it waits when Sentry rate-limits or
    // the quota is spent (P15 B1c audit; until then the relay dropped them).
    const headers: Record<string, string> = {
      'Content-Type': upstreamRes.headers.get('Content-Type') || 'application/json',
    };
    for (const name of SENTRY_BACKOFF_HEADERS) {
      const value = upstreamRes.headers.get(name);
      if (value !== null) headers[name] = value;
    }
    return new NextResponse(upstreamRes.body, { status: upstreamRes.status, headers });
  } catch (error) {
    Logger.warn('[monitoring] Sentry is unreachable', {
      reason: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json({ error: 'upstream_unreachable' }, { status: 502 });
  }
}
