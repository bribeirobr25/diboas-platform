/**
 * coverage.mjs: when ETF-01 was paused, and when it came back.
 *
 * Written to `regime.json#coverage` by the generator so the page can say, next to the score and
 * the chart, that a score change caused by a pause, or by its end, is not a market change. It
 * reads the run days the archive holds and never rewrites one.
 *
 * Every date is a run day from the archive, not a constant, so a new pause is dated to itself and
 * never to an earlier one.
 */
import { isSuspendedEtf } from './etf-suspension.mjs';
import { readArchiveRows, runDayIndex } from './archive.mjs';

/**
 * @param {Array<object>} signals — this run's computed signals
 * @param {string} archiveText — raw run-archive.jsonl ('' if absent)
 * @param {string} computedAt — this run's ISO timestamp
 * @param {string[]} [chartDays] — the run days the chart shows, oldest first; a pause that ended
 *   before the first is left out, and only these days can be named as unread
 * @param {string} [priorDay] — run day of the chart point this run is compared with; the archive
 *   can hold a later run that was never published, and the gap must be told against the same week
 * @returns {{suspended: Array<{signal_id: string, points: number, since: string}>,
 *   past_pauses: Array<{signal_id: string, since: string, until: string, returned_on: string|null}>,
 *   reading_gap?: {signal_id: string, change: 'missing'|'back', points: number},
 *   unread_weeks?: Array<{signal_id: string, day: string, moves_score: boolean}>}}
 *   `until` is the last run day without the measure; `returned_on` the first with a reading again,
 *   null while the switch is off and no reading has come yet.
 *   `reading_gap` is there only on a run where a reading worth points went missing (`missing`), or
 *   came back worth points as before the gap (`back`): the score then moves without the market.
 *   `unread_weeks` is there only when the chart shows a run without a usable reading outside a
 *   pause; `moves_score` is true when the measure was worth points just before or just after.
 */
export function cycleCoverage(signals, archiveText, computedAt, chartDays = [], priorDay = '') {
  const chartFrom = chartDays[0] ?? '';
  const today = String(computedAt).slice(0, 10);
  const etfByDay = new Map(
    [...runDayIndex(readArchiveRows(archiveText))]
      .filter(([day]) => day < today)
      .map(([day, row]) => [day, (row.signals ?? []).find((s) => s.id === 'ETF-01')])
  );
  // This run counts even if its archive line was skipped (--no-archive).
  etfByDay.set(
    today,
    signals.find((s) => s.id === 'ETF-01')
  );
  const past = [];
  let since = null;
  let previous = null;
  for (const [day, etf] of [...etfByDay].sort(([a], [b]) => (a < b ? -1 : 1))) {
    if (isSuspendedEtf(etf)) since ??= day;
    else if (since && isReading(etf)) {
      past.push({ signal_id: 'ETF-01', since, until: previous, returned_on: day });
      since = null;
    }
    previous = day;
  }
  const current = etfByDay.get(today);
  const suspended = isSuspendedEtf(current)
    ? [{ signal_id: 'ETF-01', points: current.weight, since }]
    : [];
  // The switch is off but no reading has come yet: the scores still leave the measure out.
  if (since && !suspended.length)
    past.push({ signal_id: 'ETF-01', since, until: today, returned_on: null });
  const gap = past.some((p) => p.returned_on === today)
    ? null
    : readingGap(etfByDay, today, priorDay);
  const pauses = [...past, ...suspended.map((s) => ({ since: s.since, until: today }))];
  const unread = unreadWeeks(etfByDay, chartDays, pauses);
  return {
    suspended,
    past_pauses: past.filter((p) => p.until >= chartFrom),
    ...(gap && { reading_gap: gap }),
    ...(unread.length && { unread_weeks: unread }),
  };
}

/**
 * The chart's runs without a usable reading. Only a run whose record says why (`values.reason`)
 * counts: the first months had no reading because the measure was still warming up, which is no
 * gap in the data. A day inside a pause is told by the pause's own note.
 */
function unreadWeeks(etfByDay, chartDays, pauses) {
  const days = [...etfByDay.keys()].sort();
  const isGap = (day) => isUnread(etfByDay.get(day)) && Boolean(etfByDay.get(day).values?.reason);
  const paused = (day) => pauses.some((p) => p.since <= day && day <= p.until);
  const worthPoints = (list) => (etfByDay.get(list.find((d) => !isGap(d)))?.points ?? 0) > 0;
  return chartDays
    .filter((day) => isGap(day) && !paused(day))
    .map((day) => ({
      signal_id: 'ETF-01',
      day,
      moves_score:
        worthPoints(days.filter((d) => d < day).reverse()) ||
        worthPoints(days.filter((d) => d > day)),
    }));
}

const isReading = (etf) => etf?.state === 'ACTIVE' || etf?.state === 'INACTIVE';
const isUnread = (etf) => etf?.state === 'UNAVAILABLE' && !isSuspendedEtf(etf);

/** @returns {{signal_id: string, change: 'missing'|'back', points: number}|null} */
function readingGap(etfByDay, today, priorDay) {
  const current = etfByDay.get(today);
  const earlier = [...etfByDay.keys()]
    .filter((day) => day < today && (!priorDay || day <= priorDay))
    .sort()
    .map((day) => etfByDay.get(day));
  const previous = priorDay ? etfByDay.get(priorDay) : earlier.at(-1);
  const gap = (change, points) => ({ signal_id: 'ETF-01', change, points });
  if (isUnread(current) && isReading(previous) && previous.points > 0)
    return gap('missing', previous.points);
  // Points that were not there before the gap may be a market move: those are told as usual.
  const lastReading = earlier.filter(isReading).at(-1);
  if (isUnread(previous) && current?.points > 0 && lastReading?.points > 0)
    return gap('back', current.points);
  return null;
}
