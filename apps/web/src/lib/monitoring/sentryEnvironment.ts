/**
 * Where this build runs, as Sentry sees it (register 5.1043; plan P21).
 *
 * `next.config.js` fixes the value at build time for the browser, Node and Edge alike
 * (`scripts/sentry-build-env.cjs`). Never use NODE_ENV for this: it says `production` for every
 * production-mode build, a laptop's included.
 *
 * If the value is ever absent the label is `unknown` and events still go out: never mislabelled
 * as production, and never silent.
 */
export const SENTRY_ENVIRONMENT_LABEL = process.env.SENTRY_DEPLOY_ENVIRONMENT || 'unknown';

/** A production-mode build made outside Vercel: its server and Edge halves send nothing. */
export const isLocalProductionBuild = SENTRY_ENVIRONMENT_LABEL === 'local';
