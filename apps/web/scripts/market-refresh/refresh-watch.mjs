#!/usr/bin/env node
/**
 * refresh-watch.mjs — was a weekly refresh run created this cycle? (PENDING_ALL 5.151; rule
 * changed by plan 5.1122 §10.1 when the refresh moved to Tuesday 02:07 UTC)
 *
 * The refresh watchdog (`market-refresh-watchdog.yml`, Tuesday 22:00 UTC) used to fail when the
 * newest refresh run was more than 24 h old, measured from the watchdog's own start. GitHub
 * starts both hours late, so with an on-time 02:07 refresh any watchdog start after Wednesday
 * 02:07 would alarm every week. The rule now: pass when a weekly refresh run that is not a
 * rehearsal, and did not end `cancelled` or `startup_failure`, was CREATED at or after this
 * cycle's start (Tuesday 00:00 UTC, the same `cycleStartUtc` the Wednesday retry uses).
 *
 * It checks that a run was created, not that it refreshed: a run that skips under the 5-day
 * rule (a manual dispatch on Monday, then the Tuesday run) is still created, so it passes; a
 * run that fails a data gate notifies on its own. It alarms when the Tuesday and Wednesday runs
 * were both dropped, or ended without starting.
 *
 *   RUNS_FILE=<gh run list JSON> node apps/web/scripts/market-refresh/refresh-watch.mjs
 * Exits 0 when a run was created this cycle, 1 (with a remedy) when none was.
 */
import fs from 'node:fs';
import { isDirectInvocation } from './lib/invocation.mjs';
import { cycleStartUtc, isRehearsal } from './retry-decision.mjs';

/** Conclusions of a run that never got to work. */
const NOTHING = new Set(['cancelled', 'startup_failure']);

/**
 * @param {{ runs: { createdAt: string, displayTitle?: string, status?: string,
 *   conclusion?: string | null }[], now: Date }} io
 * @returns {{ ok: boolean, reason: string }}
 */
export function refreshWatchVerdict({ runs, now }) {
  const since = cycleStartUtc(now);
  const run = runs.find(
    (r) =>
      Date.parse(r.createdAt) >= since.getTime() &&
      !isRehearsal(r) &&
      !NOTHING.has(r.conclusion ?? '')
  );
  if (run)
    return {
      ok: true,
      reason: `a weekly refresh run was created ${run.createdAt} (${run.status ?? 'unknown'}/${run.conclusion ?? 'pending'}), since this cycle's start ${since.toISOString()}`,
    };
  return {
    ok: false,
    reason: `no weekly Market Refresh run was created since ${since.toISOString()} (Tuesday 00:00 UTC): GitHub most likely dropped the scheduled run (PENDING_ALL 5.151). Remedy: gh workflow run market-refresh-weekly.yml --ref main. /market data ages toward its 14-day staleness gate until a refresh merges. A second attempt is scheduled for Wednesday 02:07 UTC (C1d); dispatching now is still the faster fix.`,
  };
}

if (isDirectInvocation(import.meta.url)) {
  const runs = JSON.parse(fs.readFileSync(process.env.RUNS_FILE ?? '', 'utf8'));
  const { ok, reason } = refreshWatchVerdict({
    runs: Array.isArray(runs) ? runs : [],
    now: new Date(),
  });
  console.log(ok ? `OK: ${reason}` : `::error::${reason}`);
  process.exitCode = ok ? 0 : 1;
}
