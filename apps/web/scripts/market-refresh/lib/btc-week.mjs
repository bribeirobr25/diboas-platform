/**
 * btc-week.mjs: Bitcoin's price on the last two finished Fridays (docs #368, PR W).
 *
 * `market-data/publish-btc-week.mjs` writes the record from the private store's daily Bitcoin
 * series; `weekPriceFor` decides whether an edition may show it. It is a fact for the page's
 * opening and feeds no score. Both Fridays or nothing: no neighbouring day, no older value and no
 * other source ever fills in, and a missing price is never described as a steady one.
 *
 * PURE.
 */
import path from 'node:path';
import { addDays, isRealDay, latestFridayBefore } from '../etf-daily/calendar.mjs';
import { SHARED_DIR } from './paths.mjs';

export const BTC_WEEK_PATH = path.join(SHARED_DIR, 'btc-week.json');
export const BTC_WEEK_SCHEMA = 1;
export const BTC_WEEK_SOURCE = 'coinmetrics';
export const BTC_WEEK_COMMENT =
  "Bitcoin's reference price in US dollars on the last two finished Fridays (UTC). Written ONLY by " +
  'scripts/market-data/publish-btc-week.mjs from the market data store; do not hand-edit.';

const cents = (v) => Math.round(v * 100) / 100;
const isPrice = (v) => typeof v === 'number' && Number.isFinite(v) && v > 0 && v === cents(v);
const isPoint = (v) =>
  v !== null &&
  typeof v === 'object' &&
  Object.keys(v).sort().join() === 'date,usd' &&
  isRealDay(v.date) &&
  isPrice(v.usd);

const FIELDS = Object.freeze({
  _comment: (v) => v === BTC_WEEK_COMMENT,
  schema: (v) => v === BTC_WEEK_SCHEMA,
  source: (v) => v === BTC_WEEK_SOURCE,
  from: isPoint,
  to: isPoint,
  store_commit: (v) => typeof v === 'string' && /^[0-9a-f]{40}$/.test(v),
});

/** Throws unless `record` holds exactly the public fields, for two Fridays seven days apart. */
export function assertBtcWeek(record) {
  if (record === null || typeof record !== 'object' || Array.isArray(record))
    throw new Error('btc-week: the record is not an object');
  for (const key of Object.keys(record))
    if (!Object.hasOwn(FIELDS, key)) throw new Error(`btc-week: unknown field ${key}`);
  for (const [key, check] of Object.entries(FIELDS))
    if (!Object.hasOwn(record, key) || !check(record[key]))
      throw new Error(`btc-week: ${key} is missing or not valid`);
  if (new Date(`${record.to.date}T00:00:00Z`).getUTCDay() !== 5)
    throw new Error(`btc-week: ${record.to.date} is not a Friday`);
  if (record.from.date !== addDays(record.to.date, -7))
    throw new Error('btc-week: the two days are not exactly a week apart');
  return record;
}

/** The record for a run at `nowMs` from the store's rows, or a throw that says what is missing. */
export function buildBtcWeek(rows, { nowMs, storeCommit }) {
  const friday = latestFridayBefore(nowMs);
  const point = (date) => {
    const found = rows.filter((r) => r.date === date);
    if (found.length !== 1) throw new Error(`btc-week: ${found.length} stored prices for ${date}`);
    const [{ close, source }] = found;
    if (source !== BTC_WEEK_SOURCE)
      throw new Error(`btc-week: ${date} comes from ${source || 'no named source'}`);
    const usd = cents(Number(close)); // an empty cell reads as 0, which is refused
    if (!isPrice(usd)) throw new Error(`btc-week: the price of ${date} is not usable`);
    return { date, usd };
  };
  return assertBtcWeek({
    _comment: BTC_WEEK_COMMENT,
    schema: BTC_WEEK_SCHEMA,
    source: BTC_WEEK_SOURCE,
    from: point(addDays(friday, -7)),
    to: point(friday),
    store_commit: storeCommit,
  });
}

/**
 * The week's price for the edition computed at `editionMs`, or null when the record is absent,
 * damaged or of another week. Null means "no confirmed weekly price", never "unchanged".
 */
export function weekPriceFor(record, editionMs) {
  try {
    const { from, to } = assertBtcWeek(record);
    if (to.date !== latestFridayBefore(editionMs)) return null;
    return { from, to, changePct: (to.usd / from.usd - 1) * 100 };
  } catch {
    return null;
  }
}
