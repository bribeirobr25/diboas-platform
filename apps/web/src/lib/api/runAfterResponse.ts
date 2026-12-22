/**
 * Work that goes on after the visitor has been answered (5.1045).
 *
 * A route may answer first and then send an email or write a record. Vercel may freeze the server
 * as soon as the answer has left, so the platform must be told that work is still running; Next's
 * `after()` does that. This file is the only place that calls it. The work itself starts at once,
 * exactly as an un-awaited call would.
 */
import { after } from 'next/server';
import { Logger } from '@/lib/monitoring/Logger';

/**
 * A request may run for 30 s in all (docs/tech/infrastructure.md) and is then cut without a word.
 * Work still running after this long is reported while there is usually time left to report it.
 */
export const SLOW_WORK_MS = 15_000;

const OUTSIDE_REQUEST = /outside a request scope/;

/**
 * Keep the server alive until `work` settles. Returns the reason when that was not possible inside
 * a request, and never logs, so the error sink can use it without a loop. Outside a request
 * (scripts, tests) there is no server to keep alive and nothing to report.
 */
export function keepAlive(work: Promise<unknown>): Error | null {
  try {
    after(work);
    return null;
  } catch (error) {
    const reason = error instanceof Error ? error : new Error(String(error));
    return OUTSIDE_REQUEST.test(reason.message) ? null : reason;
  }
}

/**
 * Start `work` now and let it finish after the answer. Never throws and never rejects: a failure is
 * logged under `label`, a fixed name that never carries personal data.
 */
export function runAfterResponse(label: string, work: () => Promise<unknown>): void {
  const run = async (): Promise<void> => {
    const slow = setTimeout(() => {
      Logger.error('[AfterResponse] Work still running; the server may stop it', { work: label });
    }, SLOW_WORK_MS);
    try {
      await work();
    } catch (error) {
      Logger.error(
        '[AfterResponse] Work failed',
        { work: label },
        error instanceof Error ? error : undefined
      );
    } finally {
      clearTimeout(slow);
    }
  };

  const notKept = keepAlive(run());
  if (notKept) {
    Logger.error(
      '[AfterResponse] The server was not asked to wait for this work',
      { work: label },
      notKept
    );
  }
}
