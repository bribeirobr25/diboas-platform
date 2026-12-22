/* global console, process */
/**
 * What `next.config.js` tells Sentry about a build (register 5.1043, 5.1137; plan P21).
 * Pure functions on an env object, so the guard reads them without a build.
 */

const UPLOAD_VARIABLES = ['SENTRY_AUTH_TOKEN', 'SENTRY_ORG', 'SENTRY_PROJECT'];

/**
 * The environment label every Sentry event carries, fixed at build time.
 * In a production-mode build only Vercel's own `production` and `preview` count. A laptop's
 * production build is `local`, also when `vercel env pull` wrote VERCEL_ENV="development".
 */
function deployEnvironment(env) {
  if (env.NODE_ENV !== 'production') return env.NODE_ENV || 'development';
  if (env.VERCEL_ENV === 'production' || env.VERCEL_ENV === 'preview') return env.VERCEL_ENV;
  // Vercel's own build without VERCEL_ENV: unknown still sends, where local would go silent.
  return env.VERCEL && !env.VERCEL_ENV ? 'unknown' : 'local';
}

/** Names (never values) of the unset variables without which no source map reaches Sentry. */
function missingUploadVariables(env) {
  // An organization token (`sntrys_`) carries its organization.
  const organizationInToken = (env.SENTRY_AUTH_TOKEN || '').startsWith('sntrys_');
  return UPLOAD_VARIABLES.filter(
    (name) => !env[name] && !(name === 'SENTRY_ORG' && organizationInToken)
  );
}

/** The warnings a deployed build prints. Empty for a complete build, a preview and a local one. */
function buildWarnings(env, sentryRelease) {
  if (!env.NEXT_PUBLIC_SENTRY_DSN) return [];
  const label = deployEnvironment(env);
  if (label === 'unknown') return ['[sentry] VERCEL_ENV is not set: events are labelled unknown.'];
  if (label !== 'production') return [];
  const missing = missingUploadVariables(env);
  return [
    ...(missing.length > 0
      ? [`[sentry] Source maps will not be uploaded. Missing: ${missing.join(', ')}.`]
      : []),
    ...(sentryRelease ? [] : ['[sentry] No release name was found: errors will name no commit.']),
  ];
}

/** Reports a failed release or upload and lets the build go on. Never throws, never prints a token. */
function reportUploadError(error, env = process.env) {
  let message = 'unknown error';
  try {
    message = String((error && error.message) || error);
  } catch {
    // An error that cannot be read is still reported.
  }
  const token = (env.SENTRY_AUTH_TOKEN || '').trim();
  for (const form of token ? [token, encodeURIComponent(token)] : []) {
    message = message.split(form).join('[token]');
  }
  message = message.replace(/sntry[a-z]_[\w+/=.%-]+/g, '[token]');
  console.warn(
    `[sentry] The release or the source-map upload failed; the build continues. ${message}`
  );
}

module.exports = { deployEnvironment, missingUploadVariables, buildWarnings, reportUploadError };
