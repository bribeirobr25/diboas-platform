/**
 * Sentry Edge Configuration
 *
 * This file configures the initialization of Sentry for edge features (Middleware, Edge Routes).
 * https://docs.sentry.io/platforms/javascript/guides/nextjs/
 */

import * as Sentry from '@sentry/nextjs';
import {
  isLocalProductionBuild,
  SENTRY_ENVIRONMENT_LABEL,
} from './src/lib/monitoring/sentryEnvironment';
import { scrubSentryEvent } from './src/lib/monitoring/sentryScrub';

const SENTRY_DSN = process.env.NEXT_PUBLIC_SENTRY_DSN;

if (SENTRY_DSN && isLocalProductionBuild) {
  console.warn('[sentry] Local production build: the Edge sends nothing to Sentry.');
} else if (SENTRY_DSN) {
  Sentry.init({
    dsn: SENTRY_DSN,

    // Where the build runs, fixed at build time. No release option here: the SDK puts in the
    // commit the build was made from, and an option of ours, even an undefined one, overrides it.
    environment: SENTRY_ENVIRONMENT_LABEL,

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
