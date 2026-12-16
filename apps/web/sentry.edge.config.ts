/**
 * Sentry Edge Configuration
 *
 * This file configures the initialization of Sentry for edge features (Middleware, Edge Routes).
 * https://docs.sentry.io/platforms/javascript/guides/nextjs/
 */

import * as Sentry from '@sentry/nextjs';
import { scrubSentryEvent } from './src/lib/monitoring/sentryScrub';

const SENTRY_DSN = process.env.NEXT_PUBLIC_SENTRY_DSN;

if (SENTRY_DSN) {
  Sentry.init({
    dsn: SENTRY_DSN,

    // Environment and release tracking
    environment: process.env.NODE_ENV,
    // Fallback aligned with apps/web/package.json#version. In production, the
    // @sentry/nextjs build plugin overrides this with the Vercel commit SHA.
    release: process.env.NEXT_PUBLIC_APP_VERSION || '0.1.0',

    // No Edge performance traces (P15 B1c, D-C5): a sampler is asked before an incoming
    // `sentry-trace` flag, and outranks SENTRY_TRACES_SAMPLE_RATE; a zero rate is not.
    tracesSampler: () => 0,

    // Debug mode disabled to reduce log noise
    debug: false,

    // Filter out noisy errors; scrub personal data and URL tokens (5.862).
    beforeSend(event) {
      // Filter out expected errors
      if (event.message?.includes('NEXT_NOT_FOUND')) {
        return null;
      }

      return scrubSentryEvent(event);
    },
    beforeSendTransaction: (event) => scrubSentryEvent(event),
  });
}
