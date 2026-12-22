/**
 * Errors the server catches reach Sentry (5.888).
 *
 * A route that catches an error, logs it with `Logger.error` and answers 500 never reaches Next's
 * `onRequestError`, so before this the error lived only in Vercel's short-lived runtime log and no
 * alert fired (the fourteenth audit proved it with a failing purge). `instrumentation.ts` connects
 * this sink on the server and edge runtimes only, after their Sentry config has loaded; events go
 * through that config's `beforeSend`, which scrubs them (5.862).
 */
import * as Sentry from '@sentry/nextjs';
import { keepAlive } from '@/lib/api/runAfterResponse';
import { Logger, LogLevel, type LogEntry } from './Logger';

/** How long an event may take to leave before the server is allowed to stop. */
const FLUSH_TIMEOUT_MS = 2000;

/**
 * Context fields that become Sentry tags: few distinct values each, so they can be searched and
 * grouped. A caller that logs an error and then captures the same Error itself (the market
 * fetchers) would lose its own tags, because Sentry drops the second capture of one Error; the
 * one event that does go through carries them from here.
 */
const TAG_KEYS = ['surface', 'endpoint', 'view'] as const;

function tagsOf(entry: LogEntry): Record<string, string> {
  const tags: Record<string, string> = { source: 'logger' };
  for (const key of TAG_KEYS) {
    const value = entry.context?.[key];
    if (typeof value === 'string' && value !== '') tags[key] = value;
  }
  const correlationId = entry.requestId ?? entry.context?.correlationId;
  if (typeof correlationId === 'string' && correlationId !== '') tags.correlationId = correlationId;
  return tags;
}

/**
 * One Logger ERROR or CRITICAL entry as one Sentry event. The SDK does not keep a Node function
 * alive in our build (its route wrapper is webpack-only), so the flush is kept alive here; without
 * it an error logged just before or after the answer can be lost (5.1045).
 */
export function sendLogEntryToSentry(entry: LogEntry): void {
  Sentry.captureException(entry.error ?? new Error(entry.message), {
    level: entry.level === LogLevel.CRITICAL ? 'fatal' : 'error',
    tags: tagsOf(entry),
    extra: { logMessage: entry.message, context: entry.context, callSite: entry.source },
  });
  const notKept = keepAlive(Sentry.flush(FLUSH_TIMEOUT_MS));
  // The console, not the Logger: the Logger would call this function again.
  if (notKept) console.error('[ServerErrorSink] The server was not asked to wait', notKept);
}

export function connectServerErrorSink(): void {
  Logger.setErrorSink(sendLogEntryToSentry);
}
