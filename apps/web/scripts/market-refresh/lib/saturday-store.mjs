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
import { addDays, dayMs, sessionsInWeek } from '../etf-daily/calendar.mjs';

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
