const { withSentryConfig } = require('@sentry/nextjs');
// BotID (5.22, founder-approved 2026-07-16): withBotId adds the first-party proxy
// rewrites (/149e9513-…/* → api.vercel.com/bot-protection/*) so ad-blockers can't
// strip the challenge. Composed INSIDE withSentryConfig; the middleware matcher
// excludes the proxy prefix (see middleware.ts). Rules: docs/tech/implementation-notes.md § BotID
const { withBotId } = require('botid/next/config');
const {
  buildWarnings,
  deployEnvironment,
  reportUploadError,
} = require('./scripts/sentry-build-env.cjs');

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Sentry's environment label, one value for the browser, Node and Edge (register 5.1043).
  env: { SENTRY_DEPLOY_ENVIRONMENT: deployEnvironment(process.env) },

  // Dev-only: allow the local network IP origin so the dev client (HMR socket,
  // Server Actions) bootstraps when the page is opened over the LAN IP instead
  // of localhost — e.g. the Docker-hosted Playwright browser used for visual
  // verification, which cannot reach `localhost`. No effect on production.
  // Env-driven (machine-specific): set DEV_ALLOWED_ORIGINS to a comma-separated
  // list of LAN IPs/hosts. Find yours via `ifconfig en0 | grep "inet "`.
  allowedDevOrigins: (process.env.DEV_ALLOWED_ORIGINS || '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean),
  // Performance optimizations
  experimental: {
    // `optimizeCss` removed 2026-05-12 (Sentry errors 102736586 / 102736587).
    // It requires `critters` to be installed, which it isn't, and the feature
    // is a webpack-only post-processor — inert under Turbopack (same F1-audit
    // precedent that removed dead `splitChunks` config). Was throwing on the
    // dev `_error` fallback path when pages-router error rendering kicked in.
    optimizePackageImports: [
      // Icon libraries for tree shaking
      'lucide-react',
      '@radix-ui/react-icons',

      // Utility libraries
      'date-fns',
      'lodash-es',
      'clsx',
      'class-variance-authority',
      'tailwind-merge',

      // Internationalization
      'react-intl',

      // React Aria (used by @diboas/ui)
      '@react-aria/button',
      '@react-aria/focus',
      '@react-aria/interactions',
      '@react-aria/utils',

      // Our workspace packages
      '@diboas/ui',
      '@diboas/i18n',
    ],
  },

  // Compiler optimizations
  compiler: {
    // Errors and warnings stay: stripping every console call left production with no server log
    // at all (thirteenth audit). Logger redacts context before it prints (logRedactor).
    removeConsole: process.env.NODE_ENV === 'production' ? { exclude: ['error', 'warn'] } : false,
    reactRemoveProperties: process.env.NODE_ENV === 'production' ? true : false,
  },

  // Enable compression
  compress: true,

  // `output: 'standalone'` removed 2026-05-08 (Phase 4 W6): Vercel
  // handles bundling for its own runtime; standalone is only needed for
  // self-hosted Docker deployments. Leaving it on caused `next start`
  // to print a warning every CI run ("does not work with output:
  // standalone configuration"), polluting the workflow logs.

  // Image optimization
  images: {
    // CI a11y-scan accommodation only: pa11y blocks navigation on `networkidle2`,
    // which the image-rich pages never reach while Next re-encodes many AVIF
    // widths on a 2-core runner (Lighthouse, which reports on a load heuristic,
    // loads the same pages fine). Serving images unoptimized produces an
    // IDENTICAL DOM (same <img>/alt), so axe results are unchanged, but the scan
    // settles. Gated to the pa11y CI build via PA11Y_DISABLE_IMAGE_OPT — prod,
    // Lighthouse, and E2E builds never set it and stay fully optimized.
    unoptimized: process.env.PA11Y_DISABLE_IMAGE_OPT === 'true',
    formats: ['image/avif', 'image/webp'],
    qualities: [70, 75, 80],
    deviceSizes: [640, 750, 828, 1080, 1200, 1920, 2048, 3840],
    imageSizes: [16, 32, 48, 64, 96, 128, 256, 384],
    dangerouslyAllowSVG: process.env.NODE_ENV !== 'production',
    contentSecurityPolicy: "default-src 'self'; script-src 'none'; sandbox;",
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'diboas.com',
      },
      {
        protocol: 'https',
        hostname: 'cdn.diboas.com',
      },
      {
        protocol: 'https',
        hostname: 'assets.diboas.com',
      },
    ],
  },

  // Redirects
  async redirects() {
    return [
      // 2026-07-13 (F-BRAND): removed the /favicon.ico → /favicon.avif redirect —
      // /favicon.ico is now a real static file (the rebuilt monogram), so the
      // redirect would wrongly intercept it before the static file is served.
      // 2026-05-13: `/daily-market` renamed to `/market`. Locale-prefixed
      // redirect covers the path after middleware has already prefixed the
      // locale (the standard navigation path).
      {
        source: '/:locale(en|pt-BR|es|de)/daily-market',
        destination: '/:locale/market',
        permanent: true,
      },
      // Bare path (no locale prefix). Without this rule, `/daily-market`
      // would go through middleware first → 307 to `/en/daily-market` → then
      // the rule above → 301 to `/en/market`. That's a two-hop chain. The
      // direct rule avoids it for direct bookmarks/external links.
      {
        source: '/daily-market',
        destination: '/market',
        permanent: true,
      },
      // 2026-10-30 (founder, register 5.708): the investor vertical is removed —
      // `/investors`, the `/investor-room` and every document under it. Old links,
      // bookmarks and sent emails land on the business page; `:path*` also catches any
      // sub-path. Locale-prefixed rules are one hop; a bare path takes a second hop
      // (the locale redirect), like `daily-market` above.
      {
        source: '/:locale(en|pt-BR|es|de)/investors/:path*',
        destination: '/:locale/business',
        permanent: true,
      },
      {
        source: '/:locale(en|pt-BR|es|de)/investor-room/:path*',
        destination: '/:locale/business',
        permanent: true,
      },
      { source: '/investors/:path*', destination: '/business', permanent: true },
      { source: '/investor-room/:path*', destination: '/business', permanent: true },
      // 2026-12-29 (founder, register 5.1136, plan P34, DR-2026-12-29-p34-founder-answers): the
      // diBoaS-named strategies are retired and `/strategies` is removed. Old links land on the home
      // page in the same language. One literal rule per locale, not `:locale(...)`: the rules match
      // any letter case, and a captured `PT-br` would be sent on to a path that does not exist.
      { source: '/en/strategies', destination: '/en', permanent: true },
      { source: '/pt-BR/strategies', destination: '/pt-BR', permanent: true },
      { source: '/es/strategies', destination: '/es', permanent: true },
      { source: '/de/strategies', destination: '/de', permanent: true },
      { source: '/strategies', destination: '/', permanent: true },
      // 2026-12-26 (register 5.1180): thirteen Learn pictures became WebP, because the live site does not make AVIF
      // files smaller. Links to the old files (shared, bookmarked, in search) find the new ones.
      {
        source:
          '/assets/gold-history/:name(california-miner|nixon-speech-page-10|lydia-stater|egypt-necklace|gupta-coin).avif',
        destination: '/assets/gold-history/:name.webp',
        permanent: true,
      },
      {
        source: '/assets/stories/:name(franklin-print).avif',
        destination: '/assets/stories/:name.webp',
        permanent: true,
      },
      {
        source: '/assets/learn/:name(talk-0[1-7]-hero).avif',
        destination: '/assets/learn/:name.webp',
        permanent: true,
      },
    ];
  },

  // Security headers (CSP is handled per-request in middleware.ts with nonces)
  async headers() {
    const environment = process.env.NODE_ENV === 'production' ? 'production' : 'development';

    // Asset optimization headers
    const maxAge = environment === 'production' ? 31536000 : 3600;
    const assetHeaders = [
      // Immutable caching of Next's content-hashed static chunks — PRODUCTION ONLY.
      // In dev this `immutable` directive makes the browser cache HMR chunks, which
      // breaks Fast Refresh and serves stale CSS/JS (Next warns: "Custom
      // Cache-Control headers ... can break Next.js development behavior").
      ...(environment === 'production'
        ? [
            {
              source: '/_next/static/(.*)',
              headers: [
                {
                  key: 'Cache-Control',
                  value: `public, max-age=${maxAge}, immutable`,
                },
              ],
            },
          ]
        : []),
      {
        source: '/assets/(.*)',
        headers: [
          {
            key: 'Cache-Control',
            value: `public, max-age=${maxAge}`,
          },
        ],
      },
      // Free material people download (docs #427): a corrected PDF or share picture reaches them within an hour (the
      // cover on a page goes through the image optimiser, with its own hours), and search shows the
      // page, not the PDF. Stands after `/assets/(.*)`: the last matching rule wins. WORKBOOK-JOURNEY-1 reads both.
      {
        source: '/assets/downloads/(.*)',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=3600' }],
      },
      {
        source: '/assets/downloads/(.*)\\.pdf',
        headers: [{ key: 'X-Robots-Tag', value: 'noindex' }],
      },
      {
        source: '/fonts/(.*)',
        headers: [
          {
            key: 'Cache-Control',
            value: `public, max-age=${maxAge}, immutable`,
          },
        ],
      },
    ];

    return [
      // Security headers for all routes (CSP excluded — set in middleware with nonce)
      {
        source: '/(.*)',
        headers: [
          {
            key: 'X-Frame-Options',
            value: 'DENY',
          },
          {
            key: 'X-Content-Type-Options',
            value: 'nosniff',
          },
          {
            // W-D1 (5.924, DR G3): our pages pass only the origin as the referrer, even to our own
            // pages, so no page address (campaign values, tokens) reaches the next page's
            // `document.referrer`, which PostHog saves unmasked. UTM-SHAPE-1 pins it.
            key: 'Referrer-Policy',
            value: 'strict-origin',
          },
          {
            key: 'X-DNS-Prefetch-Control',
            value: 'on',
          },
          {
            key: 'Strict-Transport-Security',
            value: 'max-age=31536000; includeSubDomains; preload',
          },
          {
            key: 'X-XSS-Protection',
            value: '1; mode=block',
          },
          {
            key: 'Permissions-Policy',
            value: 'camera=(), microphone=(), geolocation=(), interest-cohort=()',
          },
        ],
      },
      // Asset optimization headers
      ...assetHeaders,
    ];
  },

  // Transpile workspace packages
  transpilePackages: ['@diboas/ui', '@diboas/i18n'],

  // F1 (audit/2026-05-08): the `webpack: (config) => {...}` function and its
  // ~190 lines of cacheGroup splitChunks config + WebpackPerformancePlugin
  // were dead code at build time — `next build` in Next.js 16 uses Turbopack
  // by default (see `package.json` scripts), so the webpack hook never ran.
  // Verified in the baseline measurement: zero `framework-*` chunks under
  // `.next/static/chunks` and no `performance-report.json`. Removed to
  // reduce surface area; if a future build needs to switch back to webpack,
  // restore from git history (see commit removing F1 dead config).
  //
  // Turbopack-specific tuning, when needed, goes in the `turbopack` key
  // below. https://nextjs.org/docs/app/api-reference/next-config-js/turbopack

  // Turbopack configuration for Next.js 16
  turbopack: {},

  // Remove powered by header
  poweredByHeader: false,
};

// Sentry configuration options
const sentryWebpackPluginOptions = {
  // Suppress source-map upload logs during build. If you need to diagnose a
  // Sentry build-time issue (release creation, source-map upload failures),
  // temporarily flip this to `false` to surface the plugin's verbose output
  // in the build log — that's how we caught the disabled-DSN-key incident
  // (2026-05-30) and the missing SENTRY_ORG/SENTRY_PROJECT env vars
  // (2026-05-31).
  silent: true,

  // A failed release or upload is named in the build log and never fails the deploy. Without
  // SENTRY_AUTH_TOKEN nothing is uploaded; `buildWarnings` below names what is missing.
  // Source maps are deleted after the build, uploaded or not, so none is served.
  errorHandler: (error) => reportUploadError(error),

  // Widens the scope of the SDK to capture more errors
  widenClientFileUpload: true,

  // Routes browser requests through a tunnel to avoid ad-blockers.
  // Phase 5.1.b (audit/2026-05-09): moved from `/monitoring` to
  // `/api/monitoring`. The locale-prefix middleware redirects bare
  // unknown paths to `/<locale>/...`, so `/monitoring` was hitting
  // `/en/monitoring` (404). The middleware matcher already excludes
  // `/api/...`, so this path is reached directly without redirect.
  tunnelRoute: '/api/monitoring',

  // Webpack-scoped options (migrated from deprecated top-level keys)
  webpack: {
    treeshake: {
      removeDebugLogging: process.env.NODE_ENV === 'production',
    },
    automaticVercelMonitors: true,
  },
};

// Export with Sentry wrapper if DSN is configured, otherwise export plain config
module.exports = process.env.NEXT_PUBLIC_SENTRY_DSN
  ? withSentryConfig(withBotId(nextConfig), sentryWebpackPluginOptions)
  : withBotId(nextConfig);

for (const warning of buildWarnings(process.env, module.exports.env?._sentryRelease)) {
  console.warn(warning);
}
