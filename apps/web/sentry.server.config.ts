/**
 * Sentry Server Configuration
 *
 * This file configures the initialization of Sentry on the server.
 * The config you add here will be used whenever the server handles a request.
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
  console.warn('[sentry] Local production build: the server sends nothing to Sentry.');
} else if (SENTRY_DSN) {
  Sentry.init({
    dsn: SENTRY_DSN,

    // Where the build runs, fixed at build time. No release option here: the SDK puts in the
    // commit the build was made from, and an option of ours, even an undefined one, overrides it.
    environment: SENTRY_ENVIRONMENT_LABEL,

    // No server performance traces (P15 B1c, D-C5): a sampler, not `tracesSampleRate: 0`, because
    // the SDK follows an incoming `sentry-trace` "sampled" flag before it reads the rate, and a
    // sampler is asked first. It also outranks a SENTRY_TRACES_SAMPLE_RATE environment variable.
    // Errors keep the incoming trace id either way.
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

    // Request bodies are never captured (fourteenth audit): the SDK attached them to errors and
    // to sampled transactions by default, and the deletion and unsubscribe bodies carry bearer
    // tokens. The scrubber drops `request.data` too, in case another path sets it.
    integrations: [Sentry.httpIntegration({ maxIncomingRequestBodySize: 'none' })],
  });
}
