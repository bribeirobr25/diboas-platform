/**
 * Environment Configuration
 *
 * Centralized environment variable access with proper defaults.
 * All hardcoded values that should be configurable are defined here.
 *
 * Usage:
 * ```ts
 * import { ENV } from '@/config/env';
 * console.log(ENV.APP_URL);
 * ```
 */

// =============================================================================
// STARTUP VALIDATION
// =============================================================================

/**
 * Validate that critical environment variables are set in production.
 * Throws at startup if any is missing. Skipped during `next build` (NEXT_PHASE).
 *
 * Exported for unit testing — also invoked once at module load below.
 */
export function validateProductionSecrets(): void {
  if (process.env.NODE_ENV !== 'production') return;
  // Skip during build phase — secrets are only needed at runtime
  if (process.env.NEXT_PHASE === 'phase-production-build') return;
  // Skip on the client — these are server-only secrets, never exposed to the browser
  if (typeof window !== 'undefined') return;

  const required = [
    'ENCRYPTION_KEY',
    'DATABASE_URL',
    'INTERNAL_API_KEY',
    'RESEND_API_KEY',
    'HMAC_KEY',
    // C-2: a prod deploy with the Sentry DSN absent boots fine and silently
    // loses ALL error tracking. Fail loud instead. (NEXT_PUBLIC_* vars are also
    // present in the server runtime env on Vercel.)
    'NEXT_PUBLIC_SENTRY_DSN',
  ] as const;

  const missing = required.filter((key) => !process.env[key]);

  if (missing.length > 0) {
    throw new Error(`Missing required production environment variables: ${missing.join(', ')}`);
  }
}

/**
 * C-2 (build-time half): `NEXT_PUBLIC_SENTRY_DSN` is build-INLINED into the
 * browser bundle, so the server-runtime check above cannot protect the client
 * SDK — a build without it ships a no-op Sentry. We WARN (not throw) during the
 * production build so CI builds (which legitimately lack the DSN) aren't broken,
 * while a real production build surfaces the gap in its logs.
 */
function warnMissingBuildTimePublicVars(): void {
  if (process.env.NEXT_PHASE !== 'phase-production-build') return;
  if (process.env.NODE_ENV !== 'production') return;
  if (!process.env.NEXT_PUBLIC_SENTRY_DSN) {
    console.warn(
      '[env] NEXT_PUBLIC_SENTRY_DSN is not set at build time — the browser Sentry SDK will be a no-op (no client-side error tracking).'
    );
  }
}

/**
 * 5.865 (founder rulings 2026-11-10: key length validated at production startup; the signal
 * is a Sentry alert and the site stays up). A key that is present but the wrong length is as
 * good as missing: every route that stores personal data refuses with it. This returns the
 * problems; `src/instrumentation.ts` `register()` sends them to Sentry as a FATAL event once
 * per server start. A console line alone would not do: the first version of this check printed
 * one while production builds stripped every console call (`next.config.js` removeConsole, since
 * fixed to keep errors and warnings, 5.876), so nobody saw it.
 * Decoded exactly as `lib/security/encryption.ts` decodes it (lenient base64). A MISSING key
 * still throws above.
 */
export function malformedKeyProblems(): string[] {
  if (process.env.NODE_ENV !== 'production') return [];
  if (process.env.NEXT_PHASE === 'phase-production-build') return [];
  if (typeof window !== 'undefined') return [];

  const problems: string[] = [];
  const enc = process.env.ENCRYPTION_KEY;
  if (enc && Buffer.from(enc, 'base64').length !== 32)
    problems.push('ENCRYPTION_KEY must decode to 32 bytes');
  const hmac = process.env.HMAC_KEY;
  if (hmac && Buffer.from(hmac, 'base64').length < 32)
    problems.push('HMAC_KEY must decode to at least 32 bytes');
  return problems;
}

validateProductionSecrets();
warnMissingBuildTimePublicVars();

// =============================================================================
// APPLICATION
// =============================================================================

/**
 * Base application URL
 */
export const APP_URL = process.env.NEXT_PUBLIC_APP_URL || 'https://diboas.com';

/**
 * Base domain (without protocol)
 */
export const APP_DOMAIN = process.env.NEXT_PUBLIC_APP_DOMAIN || 'diboas.com';

/**
 * Is production environment
 */
export const IS_PRODUCTION = process.env.NODE_ENV === 'production';

/**
 * Is development environment
 */
export const IS_DEVELOPMENT = process.env.NODE_ENV === 'development';

/**
 * Business section URL.
 *
 * A local route, not a sub-domain: `business.diboas.com` was the fallback and
 * it does NOT resolve (verified 2026-08-22 — curl returns no response), so an
 * environment missing `NEXT_PUBLIC_BUSINESS_URL` pointed the primary nav CTA
 * and a footer link at a dead host. The live site is unaffected because the var
 * is set to `/business` — which is what `.env.example` documents and what this
 * fallback now matches. Leftover from a multi-sub-domain architecture that was
 * never built; the ruled domain map is diboas.com (marketing) + app.diboas.com
 * (the product).
 */
export const BUSINESS_URL = process.env.NEXT_PUBLIC_BUSINESS_URL || '/business';

/**
 * Learn section URL. Same story as BUSINESS_URL — `learn.diboas.com` does not
 * resolve either; Learn is the `/learn` route on this site.
 */
export const LEARN_URL = process.env.NEXT_PUBLIC_LEARN_URL || '/learn';

/**
 * Monitoring endpoint URL
 */
export const MONITORING_ENDPOINT = process.env.NEXT_PUBLIC_MONITORING_ENDPOINT || '';

// =============================================================================
// CSRF PROTECTION
// =============================================================================

/**
 * Additional allowed origins for CSRF validation (comma-separated)
 * Example: "https://staging.diboas.com,https://preview.diboas.com"
 */
export const CSRF_ADDITIONAL_ORIGINS = process.env.CSRF_ADDITIONAL_ORIGINS || '';

/**
 * Get all allowed CSRF origins
 */
export function getCsrfAllowedOrigins(): string[] {
  const baseOrigins = [APP_URL, `https://${APP_DOMAIN}`, `https://www.${APP_DOMAIN}`];

  // Add additional origins from environment
  const additionalOrigins = CSRF_ADDITIONAL_ORIGINS.split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  // Add development origins. DEV_ALLOWED_ORIGINS (the same machine-specific var
  // next.config.js feeds into `allowedDevOrigins`) extends the list so LAN-IP
  // testing — e.g. the Docker MCP browser at http://<network-ip>:3000 — can
  // exercise CSRF-protected routes like /api/consent instead of hitting a 403
  // blind spot (dev-audit fix, 2026-07-11). Bare hosts expand to http://<host>:3000;
  // entries with a scheme pass through. Dev-only: production never reads this.
  const devLanOrigins = (process.env.DEV_ALLOWED_ORIGINS || '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean)
    .map((o) => (o.includes('://') ? o : `http://${o}:3000`));
  const devOrigins = IS_DEVELOPMENT
    ? ['http://localhost:3000', 'http://localhost:3001', 'http://127.0.0.1:3000', ...devLanOrigins]
    : [];

  return [...new Set([...baseOrigins, ...additionalOrigins, ...devOrigins])];
}

// =============================================================================
// COOKIE & STORAGE CONFIGURATION
// =============================================================================

/**
 * Prefix for all storage keys (localStorage, cookies)
 */
export const STORAGE_PREFIX = process.env.NEXT_PUBLIC_STORAGE_PREFIX || 'diboas';

/**
 * Cookie consent configuration. The name, version and key are fixed here, never read from a
 * server-only variable, so the browser and the server (and GA4's inline bootstrap, which
 * interpolates them) always agree (W-D1, spec §3.9). Bumping `consentVersion` re-asks only those
 * who ACCEPTED under an older version; an older decline stands (`isStoredChoiceValid`).
 */
export const COOKIE_CONFIG = {
  /** Consent cookie name */
  consentCookieName: `${STORAGE_PREFIX}-consent`,
  /** Consent version (bump to re-ask earlier accepts) */
  consentVersion: '1.0',
  /**
   * The first banner version whose text names performance measurement (P15 B1c, D-C4): browser
   * performance traces need an analytics accept at or above it. `null` until P17a-2 sets it in the
   * same change as that text (TRACE-CONSENT-1 pins the pairing); with `null`, no visitor's
   * browser traces are sampled or sent.
   */
  tracesConsentMinVersion: null as string | null,
  /** Consent localStorage key (for SSR hydration) */
  consentLocalStorageKey: `${STORAGE_PREFIX}-cookie-consent`,
  /** Cookie max age in seconds (default: 1 year) */
  maxAge: parseInt(process.env.COOKIE_MAX_AGE || '31536000', 10),
} as const;

/**
 * Waitlist storage keys. Only the member's email is kept on the device (the Money Jobs gate
 * reads it). The modal's config key and the position display's three keys left with them in
 * plan P13 PR-2 (2026-11-20); nothing else read them.
 */
export const WAITLIST_STORAGE_KEYS = {
  /** Email storage key */
  email: `${STORAGE_PREFIX}_waitlist_email`,
} as const;

/**
 * Referral cookie configuration
 */
export const REFERRAL_COOKIE_CONFIG = {
  /** Cookie name for referral tracking */
  name: process.env.REFERRAL_COOKIE_NAME || `${STORAGE_PREFIX}_ref`,
  /** Cookie expiry in days */
  expiryDays: parseInt(process.env.REFERRAL_COOKIE_EXPIRY_DAYS || '30', 10),
  /** Referral code prefix */
  codePrefix: process.env.REFERRAL_CODE_PREFIX || 'REF',
} as const;

// =============================================================================
// RATE LIMITING
// =============================================================================

/**
 * Rate limit configuration
 */
export const RATE_LIMIT_CONFIG = {
  /** Redis key prefix */
  prefix: process.env.RATE_LIMIT_PREFIX || `${STORAGE_PREFIX}-ratelimit`,

  /** Strict preset: for sensitive endpoints like signup */
  strict: {
    limit: parseInt(process.env.RATE_LIMIT_STRICT_LIMIT || '5', 10),
    windowMs: parseInt(process.env.RATE_LIMIT_STRICT_WINDOW_MS || '60000', 10),
  },

  /** Standard preset: for general API endpoints */
  standard: {
    limit: parseInt(process.env.RATE_LIMIT_STANDARD_LIMIT || '30', 10),
    windowMs: parseInt(process.env.RATE_LIMIT_STANDARD_WINDOW_MS || '60000', 10),
  },

  /** Lenient preset: for read-only endpoints */
  lenient: {
    limit: parseInt(process.env.RATE_LIMIT_LENIENT_LIMIT || '100', 10),
    windowMs: parseInt(process.env.RATE_LIMIT_LENIENT_WINDOW_MS || '60000', 10),
  },
} as const;

// =============================================================================
// EXTERNAL SERVICES
// =============================================================================

/**
 * Email service configuration (Resend)
 */
// NOTE: the live sender is `packages/email/src/config.ts` (composes
// `${fromName} <${fromAddress}>`); this block is currently vestigial (no
// consumer). Kept aligned to a BARE address for consistency (C-4).
export const EMAIL_CONFIG = {
  /** Resend API key */
  apiKey: process.env.RESEND_API_KEY || '',
  /** Verified sender address (bare — display name lives in EMAIL_FROM_NAME) */
  fromAddress: process.env.EMAIL_FROM_ADDRESS || 'noreply@diboas.com',
  /** Reply-to address */
  replyTo: process.env.EMAIL_REPLY_TO || 'support@diboas.com',
} as const;

/**
 * Database configuration
 */
export const DATABASE_CONFIG = {
  /** Neon PostgreSQL connection string */
  url: process.env.DATABASE_URL || '',
} as const;

/**
 * PostHog configuration
 *
 * IMPORTANT: `host` MUST be the **ingest** endpoint (e.g. `https://us.i.posthog.com`
 * for US Cloud or `https://eu.i.posthog.com` for EU Cloud) — NOT the console URL
 * (`https://us.posthog.com` / `https://app.posthog.com`). The PostHog SDK derives
 * the static-asset host by string-replacing `.i.posthog.com` → `-assets.i.posthog.com`
 * on this value. If the host doesn't contain the `.i.` infix, the assets URL falls
 * back to a relative path and 404s against your own domain. Lesson learned 2026-06-01
 * — the prior `https://app.posthog.com` fallback caused the `/array/<key>/config.js`
 * 404 we debugged on production.
 */
export const POSTHOG_CONFIG = {
  /** API key (PostHog project token — write-only, safe to be public per PostHog docs) */
  apiKey: process.env.NEXT_PUBLIC_POSTHOG_KEY || '',
  /** Ingest host (US Cloud default; override via env for EU or self-hosted) */
  host: process.env.NEXT_PUBLIC_POSTHOG_HOST || 'https://us.i.posthog.com',
} as const;

// =============================================================================
// CONSOLIDATED EXPORT
// =============================================================================

/**
 * Consolidated environment configuration object
 */
export const ENV = {
  // Application
  APP_URL,
  APP_DOMAIN,
  BUSINESS_URL,
  LEARN_URL,
  MONITORING_ENDPOINT,
  IS_PRODUCTION,
  IS_DEVELOPMENT,

  // CSRF
  CSRF_ADDITIONAL_ORIGINS,
  getCsrfAllowedOrigins,

  // Cookies & Storage
  STORAGE_PREFIX,
  COOKIE_CONFIG,
  WAITLIST_STORAGE_KEYS,
  REFERRAL_COOKIE_CONFIG,

  // Rate Limiting
  RATE_LIMIT_CONFIG,

  // External Services
  EMAIL_CONFIG,
  DATABASE_CONFIG,
  POSTHOG_CONFIG,
} as const;

export default ENV;
