#!/usr/bin/env node
/**
 * collect-watch.mjs — did the Saturday collection run? (plan MP-3b, gate COLLECT-WATCH-1)
 *
 * The weekly refresh has its own watchdog; the store's Saturday collection had none, so a
 * collection GitHub dropped would only show up as stale data days later. This decides, from
 * `gh run list --workflow market-data-collect.yml --branch main` output, whether a scheduled
 * collection, or a manual one dispatched from main (the remedy), was created since Saturday
 * 00:00 UTC of the current weekend. A run that started counts (blocked series fail that run
 * visibly on their own); none at all is the failure this catches.
 *
 *   RUNS_FILE=<gh run list JSON> node apps/web/scripts/market-data/collect-watch.mjs [--etf]
 * Exits 0 when a collection ran, 1 (with a remedy) when none did. `--etf` watches the ETF
 * collection instead (plan MP-5, Wednesday night).
 */
import fs from 'node:fs';
import { isDirectInvocation } from '../market-refresh/lib/invocation.mjs';

/** 00:00 UTC of the most recent Saturday on or before `now`. */
export function saturdayStartUtc(now) {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const since = (d.getUTCDay() - 6 + 7) % 7;
  return new Date(d.getTime() - since * 86_400_000);
}

/**
 * @param {{ runs: { createdAt: string, event?: string, status?: string, conclusion?: string|null }[], now: Date }} io
 * @returns {{ ok: boolean, reason: string }}
 */
export function collectWatch({ runs, now }) {
  const since = saturdayStartUtc(now);
  const counted = new Set(['schedule', 'workflow_dispatch']);
  // a run replaced in the concurrency queue, skipped, or refused at startup collected nothing
  // (post-merge audit, 2026-11-11)
  const nothing = new Set(['cancelled', 'skipped', 'startup_failure']);
  const run = runs.find(
    (r) =>
      Date.parse(r.createdAt) >= since.getTime() &&
      (r.event == null || counted.has(r.event)) &&
      !nothing.has(r.conclusion ?? '')
  );
  if (run)
    return {
      ok: true,
      reason: `a collection ran (${run.event ?? 'unknown event'}, created ${run.createdAt}, ${run.status ?? 'unknown'}/${run.conclusion ?? 'pending'})`,
    };
  return {
    ok: false,
    reason: `no market data collection since ${since.toISOString()}: GitHub most likely dropped Saturday's. Remedy (a person; CC never dispatches a collection): GitHub → Actions → "Market data collection" → Run workflow, branch main, defaults. Its run should end green; re-run this watchdog to confirm.`,
  };
}

/**
 * The ETF collection's final and fallback slots, as its run name shows them (plan MP-5 §3.5;
 * times plan 5.1122 §2.2). They must equal the crons the workflow maps to `final` and
 * `fallback`: a test reads both and compares them.
 */
export const ETF_SUMMARY_SLOTS = ['17 1 * * 2', '17 1 * * 3'];

/**
 * Did this week's ETF collection run? (plan MP-5 §3.5, COLLECT-WATCH-1's ETF job, Wednesday
 * night.) It catches what the collection's own health check cannot see: the runs themselves
 * dropped, or cancelled in the concurrency queue. It lists scheduled runs only: the weekly
 * refresh's own call (its `etf` job) belongs to the refresh's run and is told in its PR. A run that started counts, as for the store
 * collection: its own failure is visible on its own run.
 *
 * @param {{ runs: { createdAt: string, event?: string, displayTitle?: string,
 *   status?: string, conclusion?: string|null }[], now: Date }} io
 * @returns {{ ok: boolean, reason: string }}
 */
export function etfCollectWatch({ runs, now }) {
  const saturday = saturdayStartUtc(now).getTime();
  const tuesday = saturday + 3 * 86_400_000;
  const nothing = new Set(['cancelled', 'skipped', 'startup_failure']);
  const started = runs.filter(
    (r) =>
      Date.parse(r.createdAt) >= saturday &&
      (r.event == null || r.event === 'schedule') &&
      !nothing.has(r.conclusion ?? '')
  );
  const summaryRun = started.find(
    (r) =>
      Date.parse(r.createdAt) >= tuesday &&
      ETF_SUMMARY_SLOTS.some((slot) => (r.displayTitle ?? '').includes(`(${slot})`))
  );
  if (!started.length)
    return {
      ok: false,
      reason: `no ETF collection ran since ${new Date(saturday).toISOString()}: GitHub most likely dropped this weekend's runs. CC reports it to the founder; nothing is dispatched (decision A-5), and this week's ETF reading is whatever the refresh's own request found in the store, or absent.`,
    };
  if (!summaryRun)
    return {
      ok: false,
      reason: `ETF collection: ${started.length} run(s) since Saturday, but no final or fallback run since ${new Date(tuesday).toISOString()}, so no scheduled run wrote this week's summary. The weekly refresh asks for one itself: see the "Weekly ETF summary" line of its PR. CC reports it to the founder; nothing is dispatched (decision A-5).`,
    };
  return {
    ok: true,
    reason: `ETF collection: ${started.length} run(s) since Saturday, a summary run created ${summaryRun.createdAt} (${summaryRun.status ?? 'unknown'}/${summaryRun.conclusion ?? 'pending'})`,
  };
}

if (isDirectInvocation(import.meta.url)) {
  const runs = JSON.parse(fs.readFileSync(process.env.RUNS_FILE ?? '', 'utf8'));
  const watch = process.argv.includes('--etf') ? etfCollectWatch : collectWatch;
  const { ok, reason } = watch({ runs, now: new Date() });
  console.log(ok ? reason : `::error::${reason}`);
  process.exitCode = ok ? 0 : 1;
}
