/**
 * Client Instrumentation
 *
 * Next.js 16 convention: this file is auto-loaded on the client.
 * Replaces the legacy sentry.client.config.ts for Turbopack compatibility.
 * https://nextjs.org/docs/app/building-your-application/optimizing/instrumentation
 * https://docs.sentry.io/platforms/javascript/guides/nextjs/
 *
 * Consent-gating model (Lighthouse Remediation Plan Workstream B, 2026-05-22):
 *   - Error capture initialises unconditionally if SENTRY_DSN is set. Error
 *     events don't carry PII (scrubbed in beforeSend below). Lawful basis:
 *     GDPR Article 6(1)(f) legitimate interest (site reliability + security).
 *   - Performance traces (P15 B1c, D-C4) need a consent whose text names them: the sampler and
 *     the transport both read `hasTraceConsent()` (lib/monitoring/sentryTraceConsent.ts). No
 *     banner version names them yet, so they are off for every visitor.
 *   - No session replay (removed 2026-12-17, register 5.902, the founder's option b). It had not
 *     recorded since 2026-05-22. Re-adding it needs a founder ruling (privacy and Legal weight);
 *     `lib/monitoring/__tests__/sentryNoReplay.test.ts` fails if it comes back.
 */

import * as Sentry from '@sentry/nextjs';
import { SENTRY_ENVIRONMENT_LABEL } from '@/lib/monitoring/sentryEnvironment';
import { scrubSentryEvent } from '@/lib/monitoring/sentryScrub';
import { initBotId } from 'botid/client/core';
import { installHumanCheck } from '@/lib/security/humanCheckFetch';
import { traceConsentSampler, withTraceConsent } from '@/lib/monitoring/sentryTraceConsent';

const SENTRY_DSN = process.env.NEXT_PUBLIC_SENTRY_DSN;

if (SENTRY_DSN) {
  Sentry.init({
    dsn: SENTRY_DSN,

    // Where the build runs, fixed at build time. No release option here: the SDK puts in the
    // commit the build was made from, and an option of ours, even an undefined one, overrides it.
    environment: SENTRY_ENVIRONMENT_LABEL,
    // A local production build initialises here too: the relay drops its events, and a local
    // performance or browser check then measures the page production serves.

    // Performance traces only with a consent that names them (P15 B1c, D-C4): the sampler
    // returns the rate itself, never the parent's (the server's) decision, and the transport
    // drops trace items at send time without that consent.
    tracesSampler: traceConsentSampler,
    transport: withTraceConsent(Sentry.makeFetchTransport),

    // Debug mode disabled to reduce log noise
    debug: false,

    // Filter out noisy errors
    beforeSend(event) {
      // Filter out hydration errors (common in Next.js, usually not actionable)
      if (event.message?.includes('Hydration')) {
        return null;
      }

      // Filter out browser extension errors
      if (
        event.exception?.values?.[0]?.stacktrace?.frames?.some((frame) =>
          frame.filename?.includes('extension')
        )
      ) {
        return null;
      }

      // Privacy (5.862): one scrubber for client, server and edge: the user's identity, emails
      // and IPs anywhere, and every URL's query outside the allowlist (`?token=`, `?t=`).
      return scrubSentryEvent(event);
    },
    beforeSendTransaction: (event) => scrubSentryEvent(event),

    // Nothing added to Sentry's default integrations, now or later (no session replay, 5.902).
    integrations: [],
  });
}

/**
 * Captures client-side route transitions for Sentry performance monitoring.
 * Required by @sentry/nextjs v10+ for App Router navigation instrumentation.
 */
export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;

// BotID client challenge (5.22, founder-approved 2026-07-16; Stage 1 log-only).
// Declares which requests carry the challenge solution — paths NOT listed here
// make checkBotId() fail on the server, so this list and the server check in
// signup must stay in sync. The unsubscribe endpoint is
// deliberately ABSENT (RFC 8058 one-click: mail-provider bots must POST it).
// Rules: docs/tech/implementation-notes.md § BotID
// A check that does not load, or an init that throws, never holds a signup back (5.1182).
const SIGNUP_REQUEST = { path: '/api/waitlist/signup', method: 'POST' } as const;
installHumanCheck(() => initBotId({ protect: [SIGNUP_REQUEST] }), SIGNUP_REQUEST);
