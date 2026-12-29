/**
 * etf-weekly.mjs: ETF-01 from the weekly summary of our own daily ETF data (plan MP-12).
 *
 * The private market data store holds the daily figures and writes one aggregate summary a week.
 * `market-data/publish-etf-weekly.mjs` copies that summary, through the allow-list below, into
 * `etf01-weekly.json`; this module turns that file into the ETF-01 record. Nothing per fund ever
 * reaches this repository: only the named fields are copied, and a file that holds any other is
 * refused.
 *
 * The rule is unchanged (`ETF01_RULE`: at least 3 of the last 4 full weeks above zero, 2 points).
 * The positive weeks are recounted here from the four totals, so a summary whose state disagrees
 * with its own numbers is refused rather than published.
 *
 * PURE apart from `readEtfWeekly`.
 */
import fs from 'node:fs';
import path from 'node:path';
import {
  addDays,
  dayMs,
  isRealDay,
  latestFridayBefore,
  sessionsInWeek,
} from '../etf-daily/calendar.mjs';
import { ETF_PROVIDERS } from '../etf-daily/providers.mjs';
import { ETF01_RULE, isPositiveWeek } from './etf-rule.mjs';
import { ETF01_WEIGHT, ETF_VARIANT } from './regime-engine.mjs';
import { SHARED_DIR } from './paths.mjs';

export const ETF_WEEKLY_PATH = path.join(SHARED_DIR, 'etf01-weekly.json');
/** 2: the reference week's own days joined (plan MP-12, part B). */
export const ETF_WEEKLY_SCHEMA = 2;
export const ETF_WEEKLY_COMMENT =
  'Weekly ETF-01 input: aggregate estimated net flows, never per fund. Written ONLY by ' +
  'scripts/market-data/publish-etf-weekly.mjs from the market data store; do not hand-edit.';

/**
 * Why there is no reading, and what follows from it. `variant` selects the sentence, `low` caps
 * the page's confidence at LOW (no usable four-week history). A reason that is not listed throws.
 */
export const NO_READING = Object.freeze({
  'no-summary': { variant: ETF_VARIANT.UNREAD, low: true },
  'history-unreadable': { variant: ETF_VARIANT.UNREAD, low: true },
  'ledger-damaged': { variant: ETF_VARIANT.UNREAD, low: true },
  'invalid-observation': { variant: ETF_VARIANT.UNREAD, low: true },
  'calendar-not-covering': { variant: ETF_VARIANT.UNREAD, low: false },
  'insufficient-history': { variant: ETF_VARIANT.UNSETTLED, low: true },
  'provider-disagreement': { variant: ETF_VARIANT.DISAGREE, low: false },
});

const DAY_MS = 86_400_000;

/**
 * The Friday a run at `nowMs` must have: the latest one whose summary can exist (summaries are
 * written from the Tuesday after it, `etf-summary.mjs#summaryCutoff`).
 */
export function expectedReference(nowMs) {
  if (!Number.isFinite(nowMs)) throw new TypeError(`not an instant in milliseconds: ${nowMs}`);
  const friday = latestFridayBefore(nowMs);
  return nowMs >= dayMs(addDays(friday, 4)) ? friday : addDays(friday, -7);
}

const isInstant = (v) => typeof v === 'string' && Number.isFinite(Date.parse(v));
const isInt = Number.isInteger;
const oneOf =
  (...list) =>
  (v) =>
    list.includes(v);
const nullOr = (check) => (v) => v === null || check(v);

const WEEK_FIELDS = Object.freeze({
  friday: isRealDay,
  sessions: (v) => isInt(v) && v >= 1 && v <= 5,
  net_usd: isInt,
});
const DAY_FIELDS = Object.freeze({ session: isRealDay, net_usd: isInt });
const FIELDS = Object.freeze({
  _comment: (v) => v === ETF_WEEKLY_COMMENT,
  schema: oneOf(ETF_WEEKLY_SCHEMA),
  reference_week_end: isRealDay,
  cutoff: isInstant,
  computed_at: isInstant,
  provider: nullOr((v) => Object.hasOwn(ETF_PROVIDERS, v)),
  state: oneOf('ACTIVE', 'INACTIVE', 'UNAVAILABLE'),
  reason: nullOr((v) => Object.hasOwn(NO_READING, v) && v !== 'no-summary'),
  positives: nullOr((v) => isInt(v) && v >= 0 && v <= ETF01_RULE.weeks),
  cross_check: oneOf('agreed', 'flagged', 'unavailable'),
  hold_for_review: (v) => typeof v === 'boolean',
  weeks: nullOr(Array.isArray),
  last_week_daily: nullOr(Array.isArray),
  universe_version: (v) => typeof v === 'string' && /^[0-9.-]+$/.test(v),
  store_commit: (v) => typeof v === 'string' && /^[0-9a-f]{40}$/.test(v),
});

/** Exactly the named fields, each of its type. */
function assertFields(obj, fields, where) {
  if (obj === null || typeof obj !== 'object' || Array.isArray(obj))
    throw new Error(`etf01-weekly: ${where} is not an object`);
  for (const key of Object.keys(obj))
    if (!Object.hasOwn(fields, key))
      throw new Error(`etf01-weekly: ${where} has a field not on the allow-list: ${key}`);
  for (const [key, check] of Object.entries(fields)) {
    if (!Object.hasOwn(obj, key)) throw new Error(`etf01-weekly: ${where} lacks ${key}`);
    if (!check(obj[key])) throw new Error(`etf01-weekly: ${where}.${key} is not valid`);
  }
}

/** Throws unless `record` is a complete, self-consistent public record. */
export function assertEtfWeekly(record) {
  assertFields(record, FIELDS, 'record');
  if (new Date(dayMs(record.reference_week_end)).getUTCDay() !== 5)
    throw new Error(`etf01-weekly: ${record.reference_week_end} is not a Friday`);
  const summaryFrom = dayMs(addDays(record.reference_week_end, 4));
  const cutoff = Date.parse(record.cutoff);
  if (cutoff < summaryFrom || cutoff >= summaryFrom + DAY_MS)
    throw new Error('etf01-weekly: the cutoff is not on the Tuesday after the reference Friday');
  if (Date.parse(record.computed_at) < cutoff)
    throw new Error('etf01-weekly: computed before its own cutoff');
  if (record.state === 'UNAVAILABLE') {
    if (record.reason === null) throw new Error('etf01-weekly: UNAVAILABLE without a reason');
    if (record.weeks !== null || record.positives !== null)
      throw new Error('etf01-weekly: UNAVAILABLE carries weeks');
    if (record.last_week_daily !== null)
      throw new Error('etf01-weekly: UNAVAILABLE carries daily figures');
    return record;
  }
  if (record.reason !== null) throw new Error(`etf01-weekly: ${record.state} carries a reason`);
  if (record.provider === null) throw new Error(`etf01-weekly: ${record.state} names no provider`);
  if (record.weeks?.length !== ETF01_RULE.weeks)
    throw new Error(`etf01-weekly: ${record.weeks?.length ?? 0} weeks, ${ETF01_RULE.weeks} needed`);
  record.weeks.forEach((w, i) => {
    assertFields(w, WEEK_FIELDS, `weeks[${i}]`);
    const want = addDays(record.reference_week_end, -7 * (ETF01_RULE.weeks - 1 - i));
    if (w.friday !== want) throw new Error(`etf01-weekly: week ${i} is ${w.friday}, not ${want}`);
  });
  assertLastWeekDaily(record);
  const { positives, state } = recount(record.weeks);
  if (positives !== record.positives || state !== record.state)
    throw new Error(
      `etf01-weekly: the totals give ${state} (${positives} positive), the summary says ` +
        `${record.state} (${record.positives})`
    );
  return record;
}

/** The days are exactly the reference week's trading days, and they add up to its total. */
function assertLastWeekDaily({ reference_week_end: friday, last_week_daily: days, weeks }) {
  if (days === null) throw new Error('etf01-weekly: a reading without its daily figures');
  days.forEach((d, i) => assertFields(d, DAY_FIELDS, `last_week_daily[${i}]`));
  const got = days.map((d) => d.session).join(' ');
  const want = sessionsInWeek(friday).join(' ');
  if (got !== want) throw new Error(`etf01-weekly: the days are ${got || 'none'}, not ${want}`);
  const sum = days.reduce((total, d) => total + d.net_usd, 0);
  const total = weeks.at(-1).net_usd;
  if (sum !== total) throw new Error(`etf01-weekly: the days add up to ${sum}, not ${total}`);
}

function recount(weeks) {
  const positives = weeks.filter((w) => isPositiveWeek(w.net_usd)).length;
  return { positives, state: positives >= ETF01_RULE.minPositive ? 'ACTIVE' : 'INACTIVE' };
}

/** The public record from a store summary: named fields only, then checked as a whole. */
export function toEtfWeekly(summary, storeCommit) {
  const d = summary.decision;
  return assertEtfWeekly({
    _comment: ETF_WEEKLY_COMMENT,
    schema: ETF_WEEKLY_SCHEMA,
    reference_week_end: summary.reference_week_end,
    cutoff: summary.cutoff,
    computed_at: summary.computed_at,
    provider: d.selected,
    state: d.state,
    reason: d.reason,
    positives: d.positives,
    cross_check: d.cross_check,
    hold_for_review: d.hold_for_review,
    weeks:
      summary.weeks?.map(({ friday, sessions, net_usd }) => ({ friday, sessions, net_usd })) ??
      null,
    last_week_daily:
      d.state === 'UNAVAILABLE'
        ? null
        : (summary.last_week_daily?.map(({ session, net_usd }) => ({ session, net_usd })) ?? null),
    universe_version: summary.universe_version,
    store_commit: storeCommit,
  });
}

/** The committed record, or null when there is none. A malformed file throws. */
export function readEtfWeekly(file = ETF_WEEKLY_PATH) {
  if (!fs.existsSync(file)) return null;
  return assertEtfWeekly(JSON.parse(fs.readFileSync(file, 'utf8')));
}

/**
 * What the page draws beside the ETF-01 sentence: the week the published reading counted last, day
 * by day. Null without a reading. The file must describe that very reading, or this throws: bars of
 * another week beside this week's sentence would be false.
 *
 * @param {object} signal — ETF-01 as computed.json holds it
 * @param {() => object|null} readRecord — reads the public record; called only for a reading, so a
 *   damaged file never stops a week that has none
 */
export function weekFlows(signal, readRecord) {
  if (signal.state !== 'ACTIVE' && signal.state !== 'INACTIVE') return null;
  const record = readRecord();
  const total = record?.weeks?.at(-1).net_usd;
  if (record?.reference_week_end !== signal.anchor || total !== signal.values.lastFlowUsd)
    throw new Error(
      `etf01-weekly: the file (${record?.reference_week_end ?? 'none'}, ${total ?? 'no total'}) is ` +
        `not the published reading (${signal.anchor}, ${signal.values.lastFlowUsd})`
    );
  return {
    week_end: record.reference_week_end,
    provider: record.provider,
    net_usd: total,
    days: record.last_week_daily,
  };
}

const millions = (n) =>
  `${n < 0 ? '-' : '+'}$${Math.abs(Math.round(n / 1e6)).toLocaleString('en-US')}M`;

function noReading(reason, record) {
  const rule = NO_READING[reason];
  if (!rule) throw new Error(`etf01-weekly: no wording for the reason '${reason}'`);
  return {
    id: 'ETF-01',
    state: 'UNAVAILABLE',
    weight: ETF01_WEIGHT,
    detail: `No ETF flow reading this week (${reason}). Scored unavailable (0 points), not weak.`,
    values: {
      variant: rule.variant,
      reason,
      cutoff: record?.cutoff ?? null,
      confidenceEffect: rule.low ? 'LOW' : null,
      holdForReview: record?.hold_for_review ?? false,
    },
    // No reading, no date: an older Friday must never look like this week's.
    anchor: null,
    anchorKind: 'weekly',
  };
}

/**
 * The ETF-01 record for a run at `today`.
 *
 * @param {object|null} record — the parsed `etf01-weekly.json`
 * @param {Date} today
 */
export function evaluateEtf01Weekly(record, today) {
  const now = today.getTime();
  // An older week, or a summary that did not exist yet at this run's own clock, is not its reading.
  if (
    record === null ||
    record.reference_week_end !== expectedReference(now) ||
    !(Date.parse(record.computed_at) <= now)
  )
    return noReading('no-summary', null);
  assertEtfWeekly(record);
  if (record.state === 'UNAVAILABLE') return noReading(record.reason, record);
  const { positives, state } = recount(record.weeks);
  return {
    id: 'ETF-01',
    state,
    weight: ETF01_WEIGHT,
    detail:
      `Estimated spot-ETF net flows (provider calculation, ${record.provider}): last ` +
      `${ETF01_RULE.weeks} full weeks [${record.weeks.map((w) => millions(w.net_usd)).join(', ')}] ` +
      `→ ${positives}/${ETF01_RULE.weeks} positive (threshold ≥${ETF01_RULE.minPositive}); ` +
      `second source: ${record.cross_check}`,
    values: {
      ...(positives === 0 ? { variant: ETF_VARIANT.NONE } : {}),
      positives,
      weeks: ETF01_RULE.weeks,
      lastFlowUsd: record.weeks[record.weeks.length - 1].net_usd,
      cutoff: record.cutoff,
      confidenceEffect: null,
      holdForReview: record.hold_for_review,
    },
    anchor: record.reference_week_end,
    anchorKind: 'weekly',
  };
}
