#!/usr/bin/env node
/**
 * collect.mjs — fetch, check, store and derive every Market series.
 *
 *   node apps/web/scripts/market-data/collect.mjs --store <dir> [--backfill]
 *        [--series spy,tlt] [--today YYYY-MM-DD]
 *
 * `--store` is the `market/` folder of a diboas-analytics checkout. Without
 * `--backfill` each series is fetched from 45 days before its last stored day
 * (the overlap re-confirms recent days, catches revisions, and gives every
 * check enough common days to test alignment); with it, from the series'
 * `since` date. A `fullHistory` series (M2) is always fetched whole.
 *
 * FAIL CLOSED, per series. A series is BLOCKED, and NOTHING is written to its
 * values, when: the primary fails; a check source fails, returns too few of
 * the window's days, or is misaligned by a day; a check outlier on a day this
 * run adds has no reviewed exception bound to it; a distribution source
 * returns nothing or disagrees; a stored day changed at the source; or the
 * derived series cannot be computed. Every check runs, and every value is
 * planned, before any value is written.
 *
 * Always kept, whatever the outcome: every response body (`raw/`), the run's
 * check report (`checks/`), and any revision (`revisions.jsonl`).
 *
 * Exit codes: 0 = every series stored or already up to date; 1 = at least one
 * series BLOCKED; 2 = bad arguments (nothing fetched); 3 = the run itself
 * failed (for example an unreadable exceptions file); evidence written up to
 * that point is kept.
 */

import fs from 'node:fs';
import path from 'node:path';
import { SERIES } from './catalogue.mjs';
import { compareCloses, monthlyChanges, reconcileDistributions } from './checks.mjs';
import { monthlyBars, weeklyCloses } from './derive.mjs';
import {
  checkException,
  distributionException,
  keptRevisionDates,
  parseExceptions,
} from './exceptions.mjs';
import { createFetcher } from './fetch-source.mjs';
import { createStore, sameValue, toCsv, withinRevisionWindow } from './store.mjs';
import { isDirectInvocation } from '../market-refresh/lib/invocation.mjs';

export const OVERLAP_DAYS = 45;
/** A check must share at least this share of the window's days with the primary. */
export const MIN_CHECK_COVERAGE = 0.5;
/**
 * A new row is written only once a check has published its date: a check that
 * publishes later than the primary would otherwise let the newest value in
 * unchecked, and it would then stay (review of #820, 2026-11-05). Rows newer
 * than every covering check are HELD, reported, and written by a later run.
 * Held beyond these limits, the check counts as stale and the series blocks.
 */
export const HOLD_LIMIT = { daily: 7, monthly: 2 };

const addDays = (iso, n) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

/** The last COMPLETE day: anything dated on or after the run's UTC date may still be moving. */
const complete = (rows, today) => rows.filter((r) => r.date < today);

/**
 * A bar whose low/high do not contain its open and close is not a usable
 * range (four CNBC gold days since 2010). Its close is kept (it is checked);
 * its open/high/low are dropped so no range is ever built from it.
 */
export function usableBars(rows) {
  let dropped = 0;
  const out = rows.map((r) => {
    if (r.low == null || r.high == null) return r;
    const ok =
      r.low <= r.high &&
      r.low <= r.close &&
      r.close <= r.high &&
      (r.open == null || (r.low <= r.open && r.open <= r.high));
    if (ok) return r;
    dropped += 1;
    return { date: r.date, open: null, high: null, low: null, close: r.close };
  });
  return { rows: out, dropped };
}

/**
 * Run every check of a series. A check outlier blocks unless (a) a reviewed
 * exception is bound to it, or (b) the series has another independent check
 * that compared the same day and agreed (two of three sources agree: the
 * disagreeing check is the odd one out, which is reported, never hidden).
 */
/** Monthly series are dated on the month's first day; their checks shift by months. */
const MONTHLY_KINDS = new Set(['monthly', 'index']);

/**
 * What a check compares (catalogue `compare`):
 *   - absent      the values themselves, relative tolerance (prices, FX)
 *   - 'points'    the values themselves, absolute tolerance (interest rates)
 *   - 'change'    the month-on-month % change, absolute tolerance in points
 *                 (price indices on different base years). `checkIsChange`
 *                 says the check source already publishes the change (BCB
 *                 SGS 433 for the IPCA); `onlyFirstOfMonth` keeps a daily
 *                 check source's first-of-month values (BCB SGS 226 for TR).
 */
export function comparable(s, c, primaryRows, checkRows) {
  const firsts = c.onlyFirstOfMonth ? checkRows.filter((r) => r.date.endsWith('-01')) : checkRows;
  const shiftUnit = MONTHLY_KINDS.has(s.kind) ? 'month' : 'day';
  if (c.compare === 'change') {
    const primary = monthlyChanges(primaryRows);
    // A published change (SGS 433) is a one-month change.
    const theirs = c.checkIsChange
      ? firsts.map((r) => ({ ...r, span: 1 }))
      : monthlyChanges(firsts);
    // Compare a change only with a change over the same months: across a gap
    // both sources skipped, both spans are 2; otherwise the month is unmatched.
    const span = new Map(primary.map((r) => [r.date, r.span]));
    return {
      primary,
      check: theirs.filter((r) => span.get(r.date) === r.span),
      checkLast: theirs.at(-1)?.date ?? null,
      opts: { mode: 'points', shiftUnit },
    };
  }
  return {
    primary: primaryRows,
    check: firsts,
    checkLast: firsts.at(-1)?.date ?? null,
    opts: {
      rangeSlack: c.rangeSlack,
      mode: c.compare === 'points' ? 'points' : 'relative',
      shiftUnit,
    },
  };
}

/**
 * @param {Set<string>} testDates the dates this run would write: new days AND
 *   stored days whose value changed at the source (a revision is checked like
 *   a new value; review of #820)
 * @returns {Promise<{checkedThrough: string|null, agreed: Set<string>}>}
 *   `checkedThrough`: the newest date at least one covering check has published
 *   (rows after it are held), or null when no check covers the window;
 *   `agreed`: every date some check compared and agreed with, or whose
 *   disagreement a reviewed `check` exception waived (a revision inside a
 *   series' window is accepted only on such a date, 5.1118)
 */
async function runChecks(s, { rows, testDates, from, to, today, fetcher, exceptions, out }) {
  const results = [];
  let checkedThrough = null;
  const agreedAny = new Set();
  for (const c of s.checks) {
    const cFrom = c.since && c.since > from ? c.since : from;
    const inCoverage = rows.filter((r) => r.date >= cFrom);
    if (!inCoverage.length) continue; // the window lies before this check's coverage
    try {
      const chk = complete(
        (await fetcher.fetchSource(c.source, { from: cFrom, to, series: s.id })).rows,
        today
      );
      const cmp = comparable(s, c, inCoverage, chk);
      const eligible = cmp.primary;
      if (!eligible.length) continue; // a single month has no change to compare yet
      const res = compareCloses(eligible, cmp.check, c.tolerance, cmp.opts);
      const bad = new Set(res.outliers.map((o) => o.date));
      const agreed = new Set(cmp.check.map((r) => r.date).filter((d) => !bad.has(d)));
      for (const d of agreed) agreedAny.add(d);
      results.push({ c, cFrom, eligible, res, agreed });
      if (cmp.checkLast && (checkedThrough == null || cmp.checkLast > checkedThrough))
        checkedThrough = cmp.checkLast;
    } catch (e) {
      out.checks.push({ source: c.source.provider, error: String(e.message) });
      out.blocked.push(`check ${c.source.provider} failed: ${e.message}`);
    }
  }
  for (const { c, cFrom, eligible, res } of results) {
    const provider = c.source.provider;
    const others = results.filter((r) => r.c !== c);
    const corroborated = [];
    const unresolved = [];
    for (const o of res.outliers) {
      if (checkException(exceptions, s.id, provider, o)) {
        agreedAny.add(o.date);
        continue;
      }
      if (!testDates.has(o.date)) continue;
      const by = others.find((r) => r.agreed.has(o.date));
      if (by) corroborated.push({ date: o.date, agreed_by: by.c.source.provider });
      else unresolved.push(o);
    }
    out.checks.push({
      source: provider,
      relation: c.relation,
      since: cFrom,
      ...res,
      corroboratedByAnotherCheck: corroborated,
      blockingOutliers: unresolved.length,
    });
    if (res.common < MIN_CHECK_COVERAGE * eligible.length)
      out.blocked.push(`check ${provider} shares only ${res.common} of ${eligible.length} days`);
    if (res.alignment?.misaligned)
      out.blocked.push(
        `check ${provider} looks shifted by one ${MONTHLY_KINDS.has(s.kind) ? 'month' : 'day'}`
      );
    if (unresolved.length)
      out.blocked.push(
        `check ${provider}: ${unresolved.length} day(s) beyond ${c.compare ? `${c.tolerance} points` : `${c.tolerance * 100}%`} (first ${unresolved[0].date})`
      );
  }
  const firstChecked = s.checks.map((c) => c.since ?? s.since).sort()[0];
  if (!s.checks.length) out.notes.push('no second source: the publisher is the only source');
  else if (firstChecked > s.since) out.notes.push(`single-source before ${firstChecked}`);
  return { checkedThrough: results.length ? checkedThrough : null, agreed: agreedAny };
}

async function runDistributions(
  s,
  { primaryEvents, from, to, today, tradingDays, fetcher, exceptions, out }
) {
  const inWindow = (e) => e.date >= from && e.date <= to && e.date >= s.since && e.date < today;
  const checks = [];
  for (const dc of s.dividendChecks ?? []) {
    try {
      const r = await fetcher.fetchSource(dc.source, { from: s.since, to, series: s.id });
      const history = (r.events ?? []).filter((e) => e.date < today);
      if (!history.length) {
        out.blocked.push(`distribution check ${dc.source.provider} returned no distributions`);
        continue;
      }
      // Coverage starts at the source's first listed distribution (or its
      // stated start), measured on its WHOLE history, then the comparison is
      // cut to this run's window.
      checks.push({
        name: dc.source.provider,
        from: dc.from ?? history[0].date,
        events: history.filter(inWindow),
      });
    } catch (e) {
      out.blocked.push(`distribution check ${dc.source.provider} failed: ${e.message}`);
    }
  }
  const rec = reconcileDistributions(primaryEvents.filter(inWindow), checks, { tradingDays });
  const resolved = [];
  const unresolved = [];
  for (const o of rec.outliers) {
    const x = distributionException(exceptions, s.id, o);
    if (!x) unresolved.push(o);
    else if (x.action === 'store')
      resolved.push({
        date: o.date,
        amount: x.amount,
        sources: [...o.seen.map((v) => v.name), 'reviewed'],
      });
  }
  out.distributions = {
    compared: rec.merged.length + rec.outliers.length,
    outliers: rec.outliers,
    resolved: resolved.length,
    notes: rec.notes,
  };
  if (unresolved.length)
    out.blocked.push(
      `distributions: ${unresolved.length} disagreement(s) (first ${unresolved[0].date} ${unresolved[0].kind})`
    );
  return [...rec.merged, ...resolved].sort((a, b) => a.date.localeCompare(b.date));
}

export async function collectSeries(s, { store, fetcher, today, backfill, exceptions }) {
  const stored = store.readDaily(s.id);
  const lastStored = stored.at(-1)?.date;
  const from =
    backfill || s.fullHistory || !lastStored ? s.since : addDays(lastStored, -OVERLAP_DAYS);
  const to = addDays(today, -1);
  const out = { id: s.id, from, to, checks: [], blocked: [], notes: [] };
  const runAt = new Date().toISOString();

  const primary = await fetcher.fetchSource(s.primary, { from, to, series: s.id });
  const bars = usableBars(complete(primary.rows, today).filter((r) => r.date >= s.since));
  const rows = bars.rows;
  if (bars.dropped)
    out.notes.push(
      `${bars.dropped} bar(s) whose range did not contain open/close: range dropped, close kept`
    );
  if (!rows.length)
    throw new Error(`${s.id}: the primary returned no complete days in ${from}..${to}`);
  const storedDates = new Set(stored.map((r) => r.date));
  const storedValue = new Map(stored.map((r) => [r.date, Number(r.close)]));
  const changed = (r) => storedValue.has(r.date) && !sameValue(r.close, storedValue.get(r.date));
  const testDates = new Set(
    rows.filter((r) => !storedDates.has(r.date) || changed(r)).map((r) => r.date)
  );
  // only the stored range counts (the source can return earlier years)
  const flagged = (primary.flagged ?? []).filter((f) => f.date >= s.since);
  if (flagged.length)
    out.notes.push(
      `${flagged.length} value(s) flagged by the publisher as estimated or provisional (latest ${flagged.at(-1).date}: ${flagged.at(-1).flag})`
    );

  const { checkedThrough, agreed } = await runChecks(s, {
    rows,
    testDates,
    from,
    to,
    today,
    fetcher,
    exceptions,
    out,
  });
  // Hold every row to be written that no check has published yet.
  const held = s.checks.length
    ? rows.filter(
        (r) => testDates.has(r.date) && (checkedThrough == null || r.date > checkedThrough)
      )
    : [];
  const writable = held.length ? rows.filter((r) => !held.includes(r)) : rows;
  if (held.length) {
    out.held = held.length;
    out.notes.push(
      `${held.length} row(s) after ${checkedThrough ?? 'the window start'} held until a check publishes them`
    );
    const limit = MONTHLY_KINDS.has(s.kind) ? HOLD_LIMIT.monthly : HOLD_LIMIT.daily;
    if (held.length > limit)
      out.blocked.push(
        `checks are stale: ${held.length} row(s) newer than every check (limit ${limit})`
      );
  }
  let events = null;
  if (s.kind === 'fund') {
    const tradingDays = new Set([...storedDates, ...rows.map((r) => r.date)]);
    events = await runDistributions(s, {
      primaryEvents: primary.events ?? [],
      from,
      to,
      today,
      tradingDays,
      fetcher,
      exceptions,
      out,
    });
  }

  // Plan every write. A series with a revision window accepts a change only on
  // a date a check agreed with (5.1118); M2 and HICP keep their rule.
  const planOpts = {
    source: s.primary.provider,
    revisable: s.revisable,
    revisionWindowMonths: s.revisionWindowMonths,
    verified: s.revisionWindowMonths != null ? agreed : undefined,
    runAt,
  };
  const first = store.planDaily(s.id, writable, planOpts);
  const keep = keptRevisionDates(exceptions, s.id, first.revisions);
  const daily = keep.size ? store.planDaily(s.id, writable, { ...planOpts, keep }) : first;
  // Revisions are logged once every block decision is made (`finish`): a run
  // that stores nothing never logs a change as accepted (5.1118).
  const finish = () => {
    const blocked = out.blocked.length > 0;
    const lines = blocked
      ? daily.revisions.map((r) => (r.accepted ? { ...r, accepted: false } : r))
      : daily.revisions;
    if (lines.length) {
      out.revisions = lines;
      store.logRevisions(lines);
    }
    if (ev?.revisions.length) store.logRevisions(ev.revisions);
    return out;
  };
  const refused = daily.revisions.filter((r) => !r.accepted && !r.kept_by_review);
  if (refused.length) {
    const newest = stored.at(-1)?.date ?? null;
    const w = s.revisionWindowMonths;
    const outside =
      w != null ? refused.filter((r) => !withinRevisionWindow(newest, r.date, w)) : [];
    const unverified =
      w != null ? refused.filter((r) => !outside.includes(r) && !agreed.has(r.date)) : [];
    const other = refused.filter((r) => !outside.includes(r) && !unverified.includes(r));
    if (outside.length)
      out.blocked.push(
        `${outside.length} stored day(s) changed outside the ${w}-month revision window (first ${outside[0].date})`
      );
    if (unverified.length)
      out.blocked.push(
        `${unverified.length} stored day(s) changed with no check agreeing (first ${unverified[0].date})`
      );
    if (other.length) out.blocked.push(`${other.length} stored day(s) changed at the source`);
  }
  // A distribution dated on a held day waits with its day.
  const writableEvents =
    events && held.length
      ? events.filter((e) => checkedThrough != null && e.date <= checkedThrough)
      : events;
  const ev = writableEvents ? store.planEvents(s.id, writableEvents, { runAt }) : null;
  if (ev?.blocked)
    out.blocked.push(`${ev.revisions.length} stored distribution(s) changed at the source`);
  if (out.blocked.length) return finish();

  let weekly;
  let monthly;
  try {
    weekly = MONTHLY_KINDS.has(s.kind) ? null : weeklyCloses(daily.all, today);
    monthly = monthlyBars(daily.all, ev?.all ?? [], today);
  } catch (e) {
    out.blocked.push(`derived series: ${e.message}`);
    return finish();
  }

  store.writeDaily(s.id, daily.all);
  if (ev && ev.added) store.writeEvents(s.id, ev.all);
  if (weekly) store.writeDerived(`weekly/${s.id}.csv`, toCsv(weekly, ['week_ending', 'close']));
  store.writeDerived(
    `monthly/${s.id}.csv`,
    toCsv(
      monthly.map((m) => ({ ...m, tr_close: s.kind === 'fund' ? m.tr_close : '' })),
      ['ym', 'open', 'high', 'low', 'close', 'tr_close', 'distributions', 'last_day']
    )
  );
  out.added = daily.added;
  out.total = daily.all.length;
  if (ev) out.distributionsAdded = ev.added;
  return finish();
}

const SERIES_ARG = /^[a-z0-9_]+(,[a-z0-9_]+)*$/;

function parseArgs(argv) {
  const a = {
    backfill: false,
    series: null,
    store: null,
    today: new Date().toISOString().slice(0, 10),
  };
  for (let i = 0; i < argv.length; i += 1) {
    const k = argv[i];
    if (k === '--backfill') a.backfill = true;
    else if (k === '--store') a.store = argv[++i];
    else if (k === '--series') a.series = argv[++i];
    else if (k === '--today') a.today = argv[++i];
    else throw new Error(`unknown argument ${k}`);
  }
  if (!a.store) throw new Error('--store <analytics market/ folder> is required');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(a.today)) throw new Error('--today must be YYYY-MM-DD');
  if (a.series != null && !SERIES_ARG.test(a.series))
    throw new Error('--series must be comma-separated ids');
  if (a.series != null) a.series = a.series.split(',');
  return a;
}

/**
 * @param {string[]} argv
 * @param {{fetchImpl?: Function, retryBaseMs?: number}} [deps] test seams
 */
export async function main(argv = process.argv.slice(2), deps = {}) {
  let args;
  try {
    args = parseArgs(argv);
  } catch (e) {
    console.error(e.message);
    return 2;
  }
  const unknown = (args.series ?? []).filter((id) => !SERIES.some((s) => s.id === id));
  if (unknown.length) {
    console.error(`unknown series: ${unknown.join(', ')}`);
    return 2;
  }
  const store = createStore(path.resolve(args.store));
  const todo = SERIES.filter((s) => !args.series || args.series.includes(s.id));
  // The report is written before the first series, after every series and at the end (5.883):
  // a run killed by its time limit still leaves a report naming what it was asked for
  // (`requested`) and what it reached (`series`), and `complete` stays false until the end,
  // so the next top-up counts every unreached series as blocked. Same file each time
  // (named by `run_at`), written atomically.
  const report = {
    run_at: new Date().toISOString(),
    today: args.today,
    backfill: args.backfill,
    requested: todo.map((s) => s.id),
    complete: false,
    series: [],
  };
  try {
    store.writeChecks(report.run_at, report);
    const file = path.join(store.root, 'checks', 'accepted-exceptions.json');
    const exceptions = fs.existsSync(file) ? parseExceptions(fs.readFileSync(file, 'utf8')) : [];
    const fetcher = createFetcher({ store, ...deps });
    for (const s of todo) {
      let r;
      try {
        r = await collectSeries(s, {
          store,
          fetcher,
          today: args.today,
          backfill: args.backfill,
          exceptions,
        });
      } catch (e) {
        r = { id: s.id, blocked: [`primary ${s.primary.provider}: ${e.message}`] };
      }
      report.series.push(r);
      store.writeChecks(report.run_at, report);
      const state = r.blocked?.length
        ? `BLOCKED — ${r.blocked.join('; ')}`
        : `ok, +${r.added} day(s), ${r.total} stored`;
      console.log(`${s.id.padEnd(17)} ${state}`);
    }
    report.hosts_down = fetcher.hostsDown();
    report.complete = true;
    const blocked = report.series.filter((r) => r.blocked?.length).length;
    const where = store.writeChecks(report.run_at, report);
    console.log(
      `\n${todo.length - blocked} of ${todo.length} series stored; check report: ${where}`
    );
    return blocked ? 1 : 0;
  } catch (e) {
    report.failed = String(e?.message ?? e);
    try {
      store.writeChecks(report.run_at, report);
    } catch {
      // the original failure is the one to report
    }
    console.error(`RUN FAILED: ${report.failed}`);
    return 3;
  }
}

if (isDirectInvocation(import.meta.url)) {
  main().then(
    (code) => process.exit(code),
    (e) => {
      console.error(`RUN FAILED: ${e?.message ?? e}`);
      process.exit(3);
    }
  );
}
