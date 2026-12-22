/**
 * etf-summary.mjs — the weekly ETF summary: the cutoff, the allow-list and the health checks
 * (plan MP-5, `lanes/market/plans/MARKET_MP5_ETF_WEEKLY_COLLECTION_PLAN_2026-12-03.md` §2.2,
 * §3.4, §3.5; gate ETF-COLLECT-1).
 *
 * Pure: ledger text, run rows and an instant in; a summary or a verdict out. Nothing here
 * reads the network, the clock or a file.
 *
 * THE CUTOFF (§2.2). GitHub starts scheduled runs here 3.5–25 h late, so the cutoff is the
 * instant the summary is computed, CAPPED at the end of the Tuesday after the reference Friday
 * R (23:59:59.999 UTC). A run that starts on Wednesday or later gets the cap, and its own pull
 * (retrieved after the cap) does not count: `indexLedger` ignores retrievals after the cutoff.
 * A summary asked for before that Tuesday is refused.
 *
 * THE ALLOW-LIST (§3.4). The summary is the only file the public weekly run will read (from
 * MP-12), so it holds aggregates only. Every field is copied from an aggregate or counted.
 * No element of the decision's `comparison`, `problems`, `qualityIssues` or `damaged` is
 * copied: their per-fund entries are reduced to counts here, and nothing else of them is read.
 */

import { addDays, dayMs, latestFridayBefore } from '../market-refresh/etf-daily/calendar.mjs';
import { parseLedger } from '../market-refresh/etf-daily/ledger.mjs';
import { ETF_PROVIDERS } from '../market-refresh/etf-daily/providers.mjs';
import { PRIMARY, SECONDARY } from '../market-refresh/etf-daily/window.mjs';

export const SUMMARY_SCHEMA = 1;
const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;
/** Two recorded pulls per provider, at least this far apart, before the cutoff (§3.5). */
export const HEALTH = Object.freeze({ minPulls: 2, minSpanHours: 12 });
/** The statuses a not-yet-stable fund-day can have (ledger.mjs `stableValue`). */
const NOT_STABLE = Object.freeze({
  'too-close': 'too_close',
  changing: 'changing',
  pending: 'pending',
  'single-observation': 'single_observation',
  missing: 'missing',
  invalid: 'invalid',
});
/** The statuses a later pull can still turn stable: the fallback retries a week left on them. */
const STABILITY_SHORTFALL = ['too_close', 'changing', 'pending', 'single_observation'];

/**
 * The week's reference Friday and cutoff for a summary computed at `nowMs`.
 *
 * @param {number} nowMs
 * @returns {{ok: true, reference: string, cutoffMs: number, capped: boolean}
 *   | {ok: false, reason: 'before-tuesday', reference: string}}
 */
export function summaryCutoff(nowMs) {
  const reference = latestFridayBefore(nowMs);
  const tuesday = addDays(reference, 4);
  if (nowMs < dayMs(tuesday)) return { ok: false, reason: 'before-tuesday', reference };
  const cap = dayMs(tuesday) + DAY_MS - 1;
  return { ok: true, reference, cutoffMs: Math.min(nowMs, cap), capped: nowMs > cap };
}

/** The ledger files a window can read: from the month of its first Monday to the cutoff's. */
export function ledgerMonths(reference, cutoffMs) {
  const first = addDays(reference, -25).slice(0, 7); // the first window Monday's month
  const last = new Date(cutoffMs).toISOString().slice(0, 7);
  const months = [];
  for (let m = first; m <= last;) {
    months.push(m);
    const [y, mo] = m.split('-').map(Number);
    m = mo === 12 ? `${y + 1}-01` : `${y}-${String(mo + 1).padStart(2, '0')}`;
  }
  return months;
}

/**
 * Join monthly ledger texts for one read. Each file is parsed on its own first, so damage is
 * reported per file and line; the join ends every file with a newline, so a torn tail can never
 * fuse with the next file's first row (correctness review C-7).
 *
 * @param {{month: string, text: string}[]} files
 * @returns {{text: string, damaged: {month: string, line: number}[]}}
 */
export function joinLedgerFiles(files) {
  const damaged = [];
  for (const { month, text } of files)
    for (const d of parseLedger(text).damaged) damaged.push({ month, line: d.line });
  const text = files.map(({ text: t }) => (t === '' || t.endsWith('\n') ? t : `${t}\n`)).join('');
  return { text, damaged };
}

/** Count statuses only: no session, fund or value leaves this function. */
function notStableCounts(problems) {
  const out = {};
  for (const provider of [PRIMARY, SECONDARY]) {
    const counts = Object.fromEntries(Object.values(NOT_STABLE).map((k) => [k, 0]));
    for (const p of problems?.[provider] ?? []) {
      const key = NOT_STABLE[p?.status];
      if (key) counts[key] += 1;
    }
    out[provider] = counts;
  }
  return out;
}

/**
 * This week's recorded pulls per provider, from the ledger: distinct responses retrieved after
 * R's Saturday 00:00 UTC and at or before the cutoff. A run answered 429 records no row, so it
 * is not a pull (§3.5: count pulls, not runs).
 */
export function pullsThisWeek(ledgerText, reference, cutoffMs) {
  const from = dayMs(addDays(reference, 1));
  const out = {};
  for (const provider of [PRIMARY, SECONDARY]) out[provider] = new Map();
  for (const row of parseLedger(ledgerText).rows) {
    const t = Date.parse(row.retrieved_at);
    if (t < from || t > cutoffMs || !out[row.provider]) continue;
    out[row.provider].set(row.attempt_id, t);
  }
  /** One provider's pulls: SoSoValue answers once per fund's name, so a pull is a run of responses. */
  const summarise = (times) => {
    const sorted = [...times.values()].sort((a, b) => a - b);
    // responses less than an hour apart belong to one pull (SoSoValue's paced requests)
    const pulls = [];
    for (const t of sorted)
      if (!pulls.length || t - pulls[pulls.length - 1] >= HOUR_MS) pulls.push(t);
      else pulls[pulls.length - 1] = t;
    const first = sorted[0];
    const last = sorted[sorted.length - 1];
    return {
      pulls: pulls.length,
      first_retrieval: first === undefined ? null : new Date(first).toISOString(),
      last_retrieval: last === undefined ? null : new Date(last).toISOString(),
      span_hours: first === undefined ? 0 : Math.round(((last - first) / HOUR_MS) * 10) / 10,
    };
  };
  return Object.fromEntries(Object.entries(out).map(([p, m]) => [p, summarise(m)]));
}

/**
 * The first pull that wrote ledger rows, from the run log's `ended` rows, at or before the cutoff
 * (null if none). A run after the cutoff is not part of what the summary read.
 */
export function firstCollectionAt(runRows, cutoffMs = Infinity) {
  const times = runRows
    .filter(
      (r) =>
        r?.event === 'ended' &&
        typeof r.started_at === 'string' &&
        Object.values(r.providers ?? {}).some(
          (p) => p?.status === 'recorded' || p?.status === 'incomplete'
        )
    )
    .map((r) => Date.parse(r.started_at))
    .filter((t) => Number.isFinite(t) && t <= cutoffMs);
  return times.length ? new Date(Math.min(...times)).toISOString() : null;
}

/** Complete Monday–Friday weeks, ending on or before R, that began after the first collection. */
export function weeksOfCollection(firstAt, reference) {
  if (firstAt === null) return 0;
  const firstMs = Date.parse(firstAt);
  let n = 0;
  for (let f = reference; dayMs(addDays(f, -4)) >= firstMs; f = addDays(f, -7)) n += 1;
  return n;
}

/**
 * The summary, through the allow-list.
 *
 * @param {import('../market-refresh/etf-daily/window.mjs').Etf01Decision} decision
 * @param {{reference: string, cutoffMs: number, capped: boolean, computedAt: string,
 *   ledgerCommit: string, ledgerTree: string, ledgerText: string, runRows: object[]}} meta
 */
export function buildSummary(decision, meta) {
  const firstAt = firstCollectionAt(meta.runRows, meta.cutoffMs);
  const weeks = Array.isArray(decision.weeks) ? decision.weeks : null;
  const lastWeek = weeks ? weeks[weeks.length - 1] : null;
  const comparison = decision.comparison ?? null;
  return {
    schema: SUMMARY_SCHEMA,
    reference_week_end: meta.reference,
    cutoff: new Date(meta.cutoffMs).toISOString(),
    cutoff_capped: meta.capped,
    computed_at: meta.computedAt,
    ledger_commit: meta.ledgerCommit,
    ledger_tree: meta.ledgerTree,
    universe_version: decision.universeVersion,
    decision: {
      state: decision.state,
      points: decision.points,
      reason: decision.reason,
      selected: decision.selected,
      cross_check: decision.crossCheck,
      hold_for_review: decision.holdForReview,
      insufficient_history: decision.insufficientHistory,
      confidence_effect: decision.confidenceEffect,
      positives: decision.positives ?? null,
      sensitivity: decision.sensitivity
        ? {
            uncertain_weeks: [...decision.sensitivity.uncertainWeeks],
            robust: decision.sensitivity.robust,
          }
        : null,
      flags: {
        fund_days: comparison ? comparison.fundDayFlags.length : 0,
        weeks: comparison ? comparison.weekFlags.length : 0,
      },
      not_stable: notStableCounts(decision.problems),
    },
    weeks: weeks
      ? weeks.map((w) => ({ friday: w.friday, sessions: w.sessions.length, net_usd: w.netUsd }))
      : null,
    last_week_daily: lastWeek
      ? lastWeek.dailyNetUsd.map((d) => ({ session: d.session, net_usd: d.netUsd }))
      : null,
    freshness: {
      reference_week_end: decision.reference_week_end,
      expected_update_at: decision.expected_update_at,
      delayed_after: decision.delayed_after,
      stale_after: decision.stale_after,
    },
    collection: {
      first_collection_at: firstAt,
      weeks_of_collection: weeksOfCollection(firstAt, meta.reference),
      this_week: pullsThisWeek(meta.ledgerText, meta.reference, meta.cutoffMs),
    },
  };
}

/** The summary's file name: its cutoff, with `:` (not allowed on every filesystem) as `-`. */
export const summaryFileName = (cutoffMs) =>
  `${new Date(cutoffMs).toISOString().replace(/:/g, '-')}.json`;

/**
 * Whether the fallback (F′) should write a summary: none exists for R yet, or the newest one
 * found no eligible window while fund-days were still settling, which pulls made after it can
 * fix (correctness review C-4). Never when one already exists at the same cutoff.
 *
 * @param {{name: string, summary: object | null}[]} existing — R's summaries, any order
 * @param {number} cutoffMs
 */
export function fallbackNeeded(existing, cutoffMs) {
  if (existing.some((e) => e.name === summaryFileName(cutoffMs)))
    return { needed: false, why: 'a summary at this cutoff exists' };
  if (existing.length === 0) return { needed: true, why: 'no summary for this week' };
  const newest = [...existing].sort((a, b) => a.name.localeCompare(b.name)).at(-1);
  const d = newest.summary?.decision;
  if (!d) return { needed: true, why: 'the newest summary cannot be read' };
  const shortfall = Object.values(d.not_stable ?? {}).reduce(
    (n, counts) => n + STABILITY_SHORTFALL.reduce((m, k) => m + (counts?.[k] ?? 0), 0),
    0
  );
  // Either reason can hide a provider that later pulls make eligible: an invalid observation in
  // one provider must not stop the retry of the other (audit 1, 2026-12-03).
  if (
    d.state === 'UNAVAILABLE' &&
    ['insufficient-history', 'invalid-observation'].includes(d.reason) &&
    shortfall > 0
  )
    return { needed: true, why: 'the newest summary waited on fund-days still settling' };
  return { needed: false, why: 'the newest summary stands' };
}

/**
 * The final step's health check (§3.5): per provider, at least two recorded pulls before the
 * cutoff, at least 12 h apart. Counts only.
 *
 * @param {object} summary
 * @returns {{ok: boolean, lines: string[]}}
 */
export function healthCheck(summary) {
  const lines = [];
  let ok = true;
  for (const provider of Object.keys(ETF_PROVIDERS)) {
    const w = summary?.collection?.this_week?.[provider];
    const pulls = w?.pulls ?? 0;
    const span = w?.span_hours ?? 0;
    // compared exactly, from the timestamps: span_hours is rounded for reading, and the ledger's
    // stability rule needs a full 12 h (audit 1, 2026-12-03)
    const spanMs = Date.parse(w?.last_retrieval ?? '') - Date.parse(w?.first_retrieval ?? '');
    const good =
      pulls >= HEALTH.minPulls &&
      Number.isFinite(spanMs) &&
      spanMs >= HEALTH.minSpanHours * HOUR_MS;
    if (!good) ok = false;
    lines.push(`${provider}: ${pulls} pull(s) over ${span} h ${good ? 'ok' : 'TOO FEW'}`);
  }
  return { ok, lines };
}
