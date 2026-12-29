/**
 * saturday-store.mjs — a copy of the store's daily series as the Saturday collection leaves them,
 * for the simulator's scenario G (registers 5.983 and 5.1157).
 *
 * The store is usually read later than that: a Tuesday top-up has added Monday's closes to some
 * series, and the Fed's Friday values to the dollar index. Taking "the Saturday after the newest
 * stored day" then lands a week late, and series that are on time read as stale. So a week counts
 * only when its last trading session is there, and every row after it is dropped. A series that
 * stopped weeks ago and got a single top-up row therefore still reads as stale. The dropped rows
 * are the caller's to check first: nothing here reads their values.
 */
import fs from 'node:fs';
import path from 'node:path';
import { addDays, dayMs, sessionsInWeek } from '../etf-daily/calendar.mjs';
import { FETCHED_SOURCES } from './source-registry.mjs';
import { storeSeriesFor } from './store-inputs.mjs';

/**
 * The newest row of these says which week the store has completed. Bitcoin is one of them so that
 * the others stopping together (two share a provider) cannot take the clock back with them.
 */
const WEEK_SERIES = ['us10y', 'nasdaq_composite', 'gold_spot', 'btc'];
/** The Fed publishes a week's dollar index on the next Monday: on Saturday it is a week behind. */
const WEEK_LATE_SERIES = ['dollar_broad'];

const DATED_ROW = /^\d{4}-\d{2}-\d{2},/;
const dataRows = (csv) => csv.split('\n').filter((line) => DATED_ROW.test(line));

/** The Friday ending the newest week whose last trading session is on or before `day`. */
export function completedWeek(day) {
  const weekday = new Date(dayMs(day)).getUTCDay();
  const friday = addDays(day, weekday === 6 ? -1 : 5 - (weekday === 0 ? 7 : weekday));
  return day >= sessionsInWeek(friday).at(-1) ? friday : addDays(friday, -7);
}

/**
 * @param {Record<string, string>} csvById the daily CSV text of each series
 * @returns {{ newest: string, saturday: string, csvById: Record<string, string> }} `newest` is the
 *   newest stored day of the series that name the week
 */
export function asCollectedOnSaturday(csvById) {
  const newest = WEEK_SERIES.map((id) => dataRows(csvById[id]).at(-1)?.slice(0, 10) ?? '')
    .sort()
    .at(-1);
  if (!newest) throw new Error(`no dated row in ${WEEK_SERIES.join(', ')}`);
  const friday = completedWeek(newest);
  const cut = (id, csv) => {
    const last = WEEK_LATE_SERIES.includes(id) ? addDays(friday, -7) : friday;
    return csv
      .split('\n')
      .filter((line) => !DATED_ROW.test(line) || line.slice(0, 10) <= last)
      .join('\n');
  };
  return {
    newest,
    saturday: addDays(friday, 1),
    csvById: Object.fromEntries(Object.entries(csvById).map(([id, csv]) => [id, cut(id, csv)])),
  };
}

/** Every dated row a week later; a month's row too (the 1st becomes the 8th, at the same age). */
export function movedAWeek(csvById) {
  const move = (csv) => csv.replace(/^\d{4}-\d{2}-\d{2}(?=,)/gm, (day) => addDays(day, 7));
  return Object.fromEntries(Object.entries(csvById).map(([id, csv]) => [id, move(csv)]));
}

/**
 * The series whose newer rows the store holds until their independent check publishes them
 * (register 5.1198): for each series, the newest check report in `<root>/checks` that names it.
 * Top-up reports name only some series, and older reports may not name it at all; a store without
 * a `checks/` folder (the simulator's own) holds nothing. Read-only: it never changes a result.
 *
 * @param {string} root the store's `market/` folder
 * @returns {Record<string, { held: number, report: string }>} only series with held rows
 */
export function heldInStore(root) {
  const dir = path.join(root, 'checks');
  if (!fs.existsSync(dir)) return {};
  const reports = fs
    .readdirSync(dir)
    .filter((f) => /^\d{8}T\d{6}Z\.json$/.test(f))
    .sort()
    .reverse();
  const seen = new Set();
  const held = {};
  for (const f of reports) {
    let report;
    try {
      report = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
    } catch {
      continue;
    }
    for (const entry of Array.isArray(report?.series) ? report.series : []) {
      if (typeof entry?.id !== 'string' || seen.has(entry.id)) continue;
      seen.add(entry.id);
      if (Number.isInteger(entry.held) && entry.held > 0)
        held[entry.id] = { held: entry.held, report: f };
    }
  }
  return held;
}

/**
 * What a stale reading of the store as it stands means (5.1198). A series is stale when its newest
 * row is older than its limit at `at`; it is held only when the check report that holds its rows is
 * newer than that row (an old report says nothing about a later gap). `held` when every stale series
 * is held: the Saturday view must still run, and G fails naming them. Otherwise `stale`: G stops as
 * before. Never a pass: the caller only reaches this after a failed freshness check.
 *
 * @param {Record<string, { series: Array<[Date, number]> }>} sources from `readStoreInputs`
 * @param {Date} at the clock of the failed check
 * @param {Record<string, { held: number, report: string }>} heldRows from `heldInStore`
 * @returns {{ kind: 'held' | 'stale', stale: string[], held: string[], notHeld: string[] }} store ids
 */
export function classifyStale(sources, at, heldRows) {
  const day = 86_400_000;
  const reportTime = (f) =>
    Date.parse(
      `${f.slice(0, 4)}-${f.slice(4, 6)}-${f.slice(6, 8)}T${f.slice(9, 11)}:${f.slice(11, 13)}:${f.slice(13, 15)}Z`
    );
  const stale = [];
  const held = [];
  for (const s of FETCHED_SOURCES) {
    const last = sources[s.key]?.series?.at(-1)?.[0];
    if (!s.recencyMaxDays || !(last instanceof Date)) continue;
    if ((at - last) / day <= s.recencyMaxDays) continue;
    const id = storeSeriesFor(s);
    stale.push(id);
    const h = heldRows[id];
    if (h && reportTime(h.report) > last.getTime()) held.push(id);
  }
  const notHeld = stale.filter((id) => !held.includes(id));
  return { kind: stale.length && !notHeld.length ? 'held' : 'stale', stale, held, notHeld };
}
