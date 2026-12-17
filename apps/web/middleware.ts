import { NextRequest, NextResponse } from 'next/server';
import {
  SUPPORTED_LOCALES,
  detectLocaleFromPath,
  detectPreferredLocale,
} from '@diboas/i18n/config';
import { PRACTICE_APP_URL } from '@/config/practiceApp';

/**
 * Middleware: CSP nonce generation + i18n locale detection
 *
 * Security: Per-request nonce eliminates 'unsafe-inline' for scripts.
 * The nonce is forwarded via the x-nonce response header so layout.tsx can
 * read it and pass it to <Script> components.
 *
 * Locale detection chain: cookie (NEXT_LOCALE) → Accept-Language → default (en)
 * Uses shared detectPreferredLocale from @diboas/i18n (single source of truth).
 *
 * Root "/" redirect is handled by app/page.tsx — Next.js 16 routes "/" to
 * the page component before middleware can intercept it.
 */

const LOCALE_COOKIE = 'NEXT_LOCALE';

/**
 * Retired surfaces whose old addresses open Practice (plan P13, D3; register `5.112`): the
 * interactive demo (PR-1) and Dream Mode (PR-2). Matched with or without a locale segment, with any trailing path, in any
 * letter case. The answer is a 308 to exactly `PRACTICE_APP_URL`: no path and no query, so the
 * `utm_*` of every welcome email already sent, and any referral code, never reach Practice.
 * Not in `next.config.js`: Next's `redirects()` copies the request's query to the destination.
 * The locales come from the i18n config, so a new locale is covered without an edit here. The
 * redirect may be cached for a day only (a permanent 308 with no `Cache-Control` is kept by
 * browsers indefinitely), so its target can still change.
 */
const RETIRED_SURFACE_PATH = new RegExp(
  `^/(?:(?:${SUPPORTED_LOCALES.join('|')})/)?(?:demo|dream-mode)(?:/.*)?$`,
  'i'
);
const RETIRED_SURFACE_CACHE = 'public, max-age=86400';

export function middleware(request: NextRequest): NextResponse {
  try {
    // F4 (2026-05-29): CSP nonce as base64 of 16 random bytes per RFC 7762 §1
    // and CSP Level 3 recommendation. UUID format embeds hyphens and is outside
    // the canonical CSP nonce charset (`A-Za-z0-9+/=`). Web Crypto API only —
    // Edge Runtime has no `node:crypto`. `crypto.getRandomValues` + `btoa` are
    // globally available in Edge.
    const nonceBytes = new Uint8Array(16);
    crypto.getRandomValues(nonceBytes);
    const nonce = btoa(String.fromCharCode(...nonceBytes));
    const requestId = crypto.randomUUID();
    const isDev = process.env.NODE_ENV !== 'production';
    const { pathname, search } = request.nextUrl;

    if (RETIRED_SURFACE_PATH.test(pathname)) {
      const redirect = NextResponse.redirect(PRACTICE_APP_URL, 308);
      redirect.headers.set('Cache-Control', RETIRED_SURFACE_CACHE);
      return redirect;
    }

    // Build CSP with nonce — 'unsafe-inline' removed for scripts in production.
    //
    // PostHog assets (2026-06-01, corrected): the PostHog SDK loads `array.js`
    // and other dynamic helpers (`recorder.js`, `surveys.js`, etc.) from a
    // separate assets host derived by string-replacing `.i.posthog.com` →
    // `-assets.i.posthog.com` on `api_host`. For US Cloud that's
    // `https://us-assets.i.posthog.com`; for EU it's `https://eu-assets.i.posthog.com`.
    //
    // The pattern `https://*.i.posthog.com` covers all of these PLUS the ingest
    // hosts (`us.i.posthog.com`, `eu.i.posthog.com`). The wildcard format
    // `*-assets.i.posthog.com` is INVALID per CSP 3 spec — wildcards can only
    // replace a full subdomain label, never a partial label. Browsers silently
    // ignore invalid sources, which is how we ended up debugging this twice.
    //
    // Event ingest (POST traffic) goes through `connect-src` instead, which
    // already uses the broader `https://*.posthog.com` wildcard (see below).
    const scriptSrc = isDev
      ? `'self' 'unsafe-eval' 'nonce-${nonce}' https://vercel.live https://nextjs.org https://*.googletagmanager.com https://*.google-analytics.com https://*.i.posthog.com`
      : `'self' 'nonce-${nonce}' https://vercel.live https://*.googletagmanager.com https://*.google-analytics.com https://*.i.posthog.com`;

    const csp = [
      `default-src 'self'`,
      `script-src ${scriptSrc}`,
      // PostHog's session recorder starts a worker from a `blob:` URL for canvas capture, when
      // the PostHog project turns that on. Without an explicit `worker-src`, the browser falls
      // back to `script-src` (no `blob:`) and blocks it. `'self' blob:` keeps the scope narrow
      // (workers only, not scripts). It was added in 2026-05 for Sentry's session replay, which
      // the website no longer has (5.902, removed 2026-12-17).
      `worker-src 'self' blob:`,
      `style-src 'self' 'unsafe-inline'`,
      `img-src 'self' data: blob: https://diboas.com https://cdn.diboas.com${isDev ? ' http://localhost:* https://localhost:*' : ''}`,
      `font-src 'self' data:`,
      // Added 2026-05-07 (audit/A.0.5) so Phase A.3's video player can fetch
      // from cdn.diboas.com. Without this directive, <video src="..."> falls
      // back to default-src 'self' and CDN URLs are blocked.
      `media-src 'self' https://cdn.diboas.com${isDev ? ' http://localhost:* https://localhost:*' : ''}`,
      // `api.diboas-analytics.com` and its staging twin were removed 2026-11-11: there is
      // no diBoaS Analytics product (decision G-2), nothing fetches from it, and a host
      // that does not resolve is a takeover risk in connect-src (security-playbook F11).
      `connect-src 'self' https://vitals.vercel-analytics.com https://api.diboas.com https://app.posthog.com https://*.posthog.com https://*.google-analytics.com https://*.googletagmanager.com https://*.doubleclick.net${isDev ? ' http://localhost:* https://localhost:* ws://localhost:* wss://localhost:*' : ''}`,
      `frame-ancestors 'none'`,
      // Phase 3 (learn redesign, D-1): the ONLY frame we ever embed is the
      // learn talk pages' click-to-load YouTube facade. This directive exists
      // solely for that; do not widen (register entry in implementation-notes).
      `frame-src https://www.youtube-nocookie.com`,
      `object-src 'none'`,
      `base-uri 'self'`,
      `form-action 'self' https://diboas.com https://app.diboas.com`,
    ].join('; ');

    // If no locale in path, redirect using detection chain
    const localeInPath = detectLocaleFromPath(pathname);
    if (!localeInPath && pathname !== '/') {
      const cookieLocale = request.cookies.get(LOCALE_COOKIE)?.value;
      const acceptLang = request.headers.get('Accept-Language');
      const detectedLocale = detectPreferredLocale(cookieLocale, acceptLang);
      const redirectUrl = new URL(`/${detectedLocale}${pathname}${search}`, request.url);
      const response = NextResponse.redirect(redirectUrl);
      response.headers.set('Content-Security-Policy', csp);
      response.headers.set('x-nonce', nonce);
      response.headers.set('x-request-id', requestId);
      return response;
    }

    // Root "/" redirect is handled by app/page.tsx (preserves query params).
    // Next.js 16 routes "/" to the page component before this middleware block executes.

    // Set nonce and request ID in request headers for downstream use (layout.tsx)
    const requestHeaders = new Headers(request.headers);
    requestHeaders.set('x-nonce', nonce);
    requestHeaders.set('x-request-id', requestId);
    // V3 (audit/2026-05-08 visual review): expose detected locale to the
    // root layout so SSR can emit `<html lang={locale}>` per request.
    // Falls back to 'en' for the root '/' path (which redirects).
    if (localeInPath) {
      requestHeaders.set('x-locale', localeInPath);
    }

    const response = NextResponse.next({
      request: { headers: requestHeaders },
    });

    response.headers.set('Content-Security-Policy', csp);
    response.headers.set('x-nonce', nonce);
    response.headers.set('x-request-id', requestId);

    if (localeInPath) {
      response.headers.set('Content-Language', localeInPath);
    }

    return response;
  } catch (error) {
    // Middleware runs on every request — a crash here returns 500 for the entire site.
    // Fail open: allow the request through without CSP nonce rather than break the site.
    // Edge Runtime: Logger unavailable (no localStorage). console.error is correct here.
    console.error('[middleware] Unhandled error — failing open:', error);

    let requestId: string | undefined;
    try {
      requestId = crypto.randomUUID();
    } catch {
      // crypto may be unavailable in edge runtime error scenarios
    }

    const response = NextResponse.next();
    if (requestId) {
      response.headers.set('x-request-id', requestId);
    }
    return response;
  }
}

export const config = {
  matcher: [
    // Match all routes except static files and API routes.
    // `\.well-known/` added 2026-05-30 (Phase 1 fallback step 1.3.b per
    // SECURITY_IMPLEMENTATION_PLAN_2026-05-27.md §3 Step 1.3): production U4
    // confirmed the matcher was redirecting `/.well-known/security.txt` to
    // `/en/.well-known/security.txt` (307), which violates RFC 9116 — the file
    // must serve as 200 plain text at the canonical path. The literal
    // `security.txt` token excludes `/security.txt` (root) but does NOT cover
    // the nested `/.well-known/security.txt`. The Vercel `/.well-known is
    // reserved` doc note was hopeful but production disproved it — middleware
    // does run on this path. Trailing slash matches `assets/` convention.
    // `llms.txt` added 2026-12-15 (P18 B3): production redirected `/llms.txt` to
    // `/en/llms.txt` (307 → 404), so the file was never served at its canonical path.
    '/((?!api|149e9513-01fa-4fb0-aad4-566afd725d1b/|_next/static|_next/image|favicon|robots.txt|llms.txt|sitemap.xml|security.txt|\\.well-known/|assets/|.*\\.(?:ico|svg|png|jpg|jpeg|gif|webp|avif|css|js|woff|woff2|ttf|eot)).*)',
  ],
};
