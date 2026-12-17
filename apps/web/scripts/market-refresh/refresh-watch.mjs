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
 * run that fails a data gate notifies on its own. It alarms when no such run was created between
 * Tuesday 00:00 UTC and the watchdog's own (late) start: usually a dropped Tuesday, since the
 * Wednesday retry is rarely created before the watchdog starts. It names every run it ignored.
 *
 * A dispatched run from any branch counts when it is not a rehearsal, as in `retry-decision.mjs`
 * (stated, not filtered: such a run is a real refresh attempt and opens a PR).
 *
 *   RUNS_FILE=<gh run list JSON> node apps/web/scripts/market-refresh/refresh-watch.mjs
 * Exits 0 when a run was created this cycle, 1 (with the runs listed and a remedy) when none was,
 * and 1 when the listing is not a JSON array (an API error body is not "no runs").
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
  // gh lists an unfinished run's conclusion as "" (a Go string), older fixtures as null
  const state = (r) => `${r.status || 'unknown'}/${r.conclusion || 'pending'}`;
  if (run)
    return {
      ok: true,
      reason: `a weekly refresh run was created ${run.createdAt} (${state(run)}), since this cycle's start ${since.toISOString()}`,
    };
  const listed = runs.length
    ? runs
        .slice(0, 5)
        .map((r) => `${r.createdAt} "${r.displayTitle ?? ''}" ${state(r)}`)
        .join('; ')
    : 'none';
  return {
    ok: false,
    reason: `no weekly Market Refresh run was created since ${since.toISOString()} (Tuesday 00:00 UTC): GitHub most likely dropped the scheduled run (PENDING_ALL 5.151). The newest runs listed (rehearsals, cancelled and startup failures do not count): ${listed}. Remedy: gh workflow run market-refresh-weekly.yml --ref main. /market data ages toward its 14-day staleness gate until a refresh merges. A second attempt is scheduled for Wednesday 02:07 UTC (C1d); dispatching now is still the faster fix.`,
  };
}

if (isDirectInvocation(import.meta.url)) {
  const runs = JSON.parse(fs.readFileSync(process.env.RUNS_FILE ?? '', 'utf8'));
  if (!Array.isArray(runs)) {
    console.log(
      '::error::the run listing is not a JSON array (an API error?): the watchdog cannot decide'
    );
    process.exitCode = 1;
  } else {
    const { ok, reason } = refreshWatchVerdict({ runs, now: new Date() });
    console.log(ok ? `OK: ${reason}` : `::error::${reason}`);
    process.exitCode = ok ? 0 : 1;
  }
}
