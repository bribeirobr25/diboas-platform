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
 *   - Session Replay is OFF by default (replaysSessionSampleRate: 0, no Replay
 *     integration at init). It is added via client.addIntegration() only after
 *     receiving a CONSENT_GIVEN event from applicationEventBus.
 *   - On CONSENT_WITHDRAWN, Sentry.getReplay()?.stop() halts active recording.
 *   - Subscribes to applicationEventBus (NOT the cookie-consent-changed DOM
 *     event). The DOM event is a pre-hydration fallback for the inline GA4
 *     bootstrap only — see consentUtils.ts -> dispatchConsentEvent docstring
 *     and the verified PostHogProvider precedent.
 */

import * as Sentry from '@sentry/nextjs';
import { scrubSentryEvent } from '@/lib/monitoring/sentryScrub';
import { initBotId } from 'botid/client/core';
import {
  applicationEventBus,
  ApplicationEventType,
  type ConsentEventPayload,
} from '@/lib/events/ApplicationEventBus';
import { hasAnalyticsConsent } from '@/components/CookieConsent/consentUtils';
import { traceConsentSampler, withTraceConsent } from '@/lib/monitoring/sentryTraceConsent';

const SENTRY_DSN = process.env.NEXT_PUBLIC_SENTRY_DSN;

if (SENTRY_DSN) {
  Sentry.init({
    dsn: SENTRY_DSN,

    // Environment and release tracking
    environment: process.env.NODE_ENV,
    // Fallback aligned with apps/web/package.json#version. In production, the
    // @sentry/nextjs build plugin overrides this with the Vercel commit SHA
    // (when SENTRY_AUTH_TOKEN + SENTRY_ORG + SENTRY_PROJECT are all set).
    release: process.env.NEXT_PUBLIC_APP_VERSION || '0.1.0',

    // Performance traces only with a consent that names them (P15 B1c, D-C4): the sampler
    // returns the rate itself, never the parent's (the server's) decision, and the transport
    // drops trace items at send time without that consent.
    tracesSampler: traceConsentSampler,
    transport: withTraceConsent(Sentry.makeFetchTransport),

    // Session Replay sample rates are 0 at init — Replay is added later only
    // after CONSENT_GIVEN. See enableReplay() below.
    replaysSessionSampleRate: 0,
    replaysOnErrorSampleRate: 0,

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

    // Integrations: empty at init. Replay added via addIntegration() after
    // CONSENT_GIVEN (see below). The error-capture path uses Sentry's built-in
    // default integrations automatically.
    integrations: [],
  });

  // Consent-driven Sentry Replay activation.
  //
  // Subscriptions live for the document lifetime — this module is not a React
  // component and there is no unmount. This is correct here; applicationEventBus
  // is a module singleton. The pattern mirrors the inline GA4 bootstrap's
  // un-removed listener documented in apps/web/src/app/layout.tsx (Phase 3 L12).
  if (typeof window !== 'undefined') {
    let replayActive = false;

    const enableReplay = () => {
      if (replayActive) return;
      const client = Sentry.getClient();
      if (!client) return;
      // W-D1 (spec §3.7): added once per page. After `stop()`, `getReplay()` still returns the
      // instance, so Accept → Decline → Accept must not register a second replay. Nothing here
      // calls start(), flush() or startBuffering(): the sample rates stay 0.
      if (!Sentry.getReplay()) {
        client.addIntegration(
          Sentry.replayIntegration({
            maskAllText: true,
            blockAllMedia: true,
          })
        );
      }
      replayActive = true;
    };

    const stopReplay = () => {
      if (!replayActive) return;
      const replay = Sentry.getReplay();
      if (replay && typeof replay.stop === 'function') {
        // Fire-and-forget — replay.stop() returns a Promise that flushes
        // the final segment. We don't await because the listener can be sync.
        void replay.stop();
      }
      replayActive = false;
    };

    // Honor existing consent on cold start (user accepted on a prior visit).
    // hasAnalyticsConsent() is SSR-safe (guarded by typeof window check) and
    // returns false if storage is unavailable.
    if (hasAnalyticsConsent()) {
      enableReplay();
    }

    // Subscribe to runtime consent events via ApplicationEventBus.
    // (NOT the cookie-consent-changed DOM event — that channel is for the
    // pre-hydration GA4 inline bootstrap only; React/module consumers use
    // the bus per consentUtils.ts docstring + PostHogProvider precedent.)
    applicationEventBus.on<ConsentEventPayload>(ApplicationEventType.CONSENT_GIVEN, (payload) => {
      // Accept 'analytics' or 'all'; explicitly reject 'marketing' alone.
      // Filter on type, not on current dispatchConsentEvent emit behaviour —
      // future marketing-consent feature must not silently activate Replay.
      if (payload.consentType === 'analytics' || payload.consentType === 'all') {
        enableReplay();
      }
    });

    applicationEventBus.on<ConsentEventPayload>(ApplicationEventType.CONSENT_WITHDRAWN, () => {
      stopReplay();
    });
  }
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
try {
  initBotId({
    protect: [{ path: '/api/waitlist/signup', method: 'POST' }],
  });
} catch {
  // Defensive (P7): a bot-detection init failure must never break client boot —
  // the server-side check fails open independently (verifyHuman Stage-1 contract).
}
