/**
 * Small pure helpers shared by the /market views (2026-10-18, the ETF-01
 * suspension package). Kept out of the components so the rules are unit-tested
 * and written once:
 *
 *   - `conditionWordSuffix`: which word a macro condition gets. UNAVAILABLE has
 *     its own word and never borrows the restrictive one ("firm",
 *     "contracting"), which is how missing data used to read as an adverse
 *     market condition on both the Backdrop and the umbrella card.
 *   - `coverageNotes`: the reduced-coverage sentences beside the score and the
 *     chart, filled from `regime.coverage`, which the generator writes. Nothing
 *     here infers a suspension; no coverage entry means no note.
 *   - `isSignalGroupUnavailable` (2026-10-19): whether a signal group shows as
 *     unavailable rather than as a scored band.
 *   - `regimeLabelMap`: the five translated band labels.
 *   - `lowConfidenceReason` (2026-10-21): why a LOW badge is LOW, in words,
 *     from the causes the read-time check recorded at the same instant.
 */
import type {
  DataStatus,
  RegimeCode,
  RegimeCoverage,
  SignalGroup,
} from '@/lib/analytics-sdk/types';
import { ETF_FLOW_SOURCE_ID } from './constants';

/** The views' message lookup: a key under `market.` plus its English fallback. */
export type MarketTranslate = (key: string, fallback: string) => string;

/**
 * The five band labels, translated. One definition for the umbrella, the
 * scored view and the chart's table (2026-10-18 compliance pass: the two views
 * each carried a copy, and the chart table showed the raw code instead).
 */
export function regimeLabelMap(t: MarketTranslate): Record<RegimeCode, string> {
  return {
    VERY_FAVORABLE: t('dashboard.regimeLabels.VERY_FAVORABLE', 'Very Favorable'),
    CONSTRUCTIVE: t('dashboard.regimeLabels.CONSTRUCTIVE', 'Constructive'),
    NEUTRAL_MIXED: t('dashboard.regimeLabels.NEUTRAL_MIXED', 'Neutral / Mixed'),
    DEFENSIVE: t('dashboard.regimeLabels.DEFENSIVE', 'Defensive'),
    HOSTILE: t('dashboard.regimeLabels.HOSTILE', 'Hostile'),
  };
}

/**
 * The chart table's dates, formatted ONCE on the server and handed to the
 * client chart as text, keyed by ISO day (`YYYY-MM-DD`). Formatting inside the
 * client component ran `Intl` twice, on the server and again in the browser,
 * and the two can disagree for a locale when their ICU/CLDR data differ: this
 * removes that one cause of a server/browser text mismatch. Covers every
 * snapshot, so whichever range the chart shows has its labels. UTC, so a run
 * day never shifts to the day before.
 */
export function historicalDateLabels(
  snapshots: ReadonlyArray<{ date: string }>,
  locale: string
): Record<string, string> {
  const format = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' });
  return Object.fromEntries(
    snapshots.map((s) => {
      const day = s.date.slice(0, 10);
      return [day, format.format(new Date(`${day}T00:00:00Z`))];
    })
  );
}

/**
 * Short month names for the history chart's time axis (5.176 fix (a)), keyed
 * `YYYY-MM`, one per calendar month from the first snapshot's month to the
 * last's. Formatted on the server with `timeZone: 'UTC'`, like
 * `historicalDateLabels`, so the browser never re-formats them (server and
 * browser ICU can disagree: German renders September as "Sept." or "Sep.").
 * Once the snapshots span 12 months or more the same month would appear twice,
 * so every label then carries a two-digit year ("Jul 26 … Jul 27").
 */
export function historicalMonthLabels(
  snapshots: ReadonlyArray<{ date: string }>,
  locale: string
): Record<string, string> {
  if (snapshots.length === 0) return {};
  const days = snapshots.map((s) => s.date.slice(0, 10)).sort();
  let year = Number(days[0]!.slice(0, 4));
  let month = Number(days[0]!.slice(5, 7));
  const lastKey = days[days.length - 1]!.slice(0, 7);
  if (!Number.isFinite(year) || !Number.isFinite(month) || !/^\d{4}-\d{2}$/.test(lastKey))
    return {};
  const spanMonths =
    (Number(lastKey.slice(0, 4)) - year) * 12 + (Number(lastKey.slice(5, 7)) - month);
  const format = new Intl.DateTimeFormat(locale, {
    timeZone: 'UTC',
    month: 'short',
    year: spanMonths >= 12 ? '2-digit' : undefined,
  });
  const labels: Record<string, string> = {};
  for (;;) {
    const key = `${year}-${String(month).padStart(2, '0')}`;
    labels[key] = format.format(new Date(Date.UTC(year, month - 1, 1)));
    if (key >= lastKey) return labels;
    month += 1;
    if (month > 12) {
      month = 1;
      year += 1;
    }
  }
}

/**
 * A group shows as unavailable when nothing in it was evaluated. The generator
 * writes `status: 'UNAVAILABLE'` for that case; the signal check also covers a
 * payload generated before that status existed (the 2026-10-19 refresh was
 * computed with `WEAK`), so such data can never render as a weak read.
 */
export function isSignalGroupUnavailable(group: Pick<SignalGroup, 'status' | 'signals'>): boolean {
  if (group.status === 'UNAVAILABLE') return true;
  const signals = group.signals ?? [];
  return signals.length > 0 && signals.every((s) => s.state === 'UNAVAILABLE');
}

/**
 * The Backdrop's three conditions in display order: the signal id and the
 * message-key stem. One definition for the Backdrop view, the umbrella card and
 * the umbrella model (5.631: each carried its own copy).
 */
export const BACKDROP_CONDITIONS = [
  { id: 'MAC-01', key: 'dollar' },
  { id: 'MAC-02', key: 'rates' },
  { id: 'MAC-03', key: 'liquidity' },
] as const;

export type ConditionWordSuffix = 'active' | 'inactive' | 'unavailable';

/**
 * Only an ASSESSED condition gets a market word: ACTIVE the supportive one,
 * INACTIVE the restrictive one. Anything else (UNAVAILABLE, and the contract's
 * STALE and ERROR, which the engine does not emit today but the SDK type
 * allows) could not be assessed and reads unavailable. The 2026-10-18 compliance
 * pass closed the STALE/ERROR route, which fell through to the restrictive word.
 */
export function conditionWordSuffix(state: string | undefined): ConditionWordSuffix {
  if (state === 'ACTIVE') return 'active';
  if (state === 'INACTIVE') return 'inactive';
  return 'unavailable';
}

/** Dates as a list in a sentence. In Spanish each date carries its own article. */
export function dayList(days: string[], locale: string): string {
  const items = locale === 'es' ? days.map((day) => `el ${day}`) : days;
  return new Intl.ListFormat(locale, { style: 'long', type: 'conjunction' }).format(items);
}

/** A sentence that opens with a filled-in value ("el 29 de diciembre…") opens with a capital. */
const sentenceCase = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

export interface CoverageNoteTemplates {
  score: string;
  chart: string;
  /** A pause that ended, `{since}` to `{date}` (plan MP-12). */
  pause: string;
  /** Runs without a usable reading, `{dates}` (plan MP-12). */
  gap: string;
  /** Added only for the runs whose gap can move the score, `{dates}`. */
  gapMoves: string;
}

/**
 * @param coverage  regime.coverage (absent on cycles that predate the field)
 * @param maxScore  regime.max_score
 * @param locale    BCP-47 locale for the date
 * @param templates the translated sentences, with {points} {max} {since} {date}
 * @returns the score note while the measure is paused, the chart note for that pause and any
 *   earlier one or missing reading the chart still shows; null where there is nothing to say
 */
export function coverageNotes(
  coverage: RegimeCoverage | undefined,
  maxScore: number,
  locale: string,
  templates: CoverageNoteTemplates
): { score: string | null; chart: string | null } {
  // The two sentences name the ETF flow indicator, so they are only ever
  // filled from ETF-01's entry; another signal's suspension must not borrow
  // them (2026-10-18 compliance pass: this read `suspended[0]`).
  const formatter = new Intl.DateTimeFormat(locale, { dateStyle: 'long', timeZone: 'UTC' });
  const longDate = (day: string) => formatter.format(new Date(`${day}T00:00:00Z`));
  const entry = coverage?.suspended?.find((e) => e.signal_id === 'ETF-01');
  const chart = (coverage?.past_pauses ?? [])
    .filter((p) => p.signal_id === 'ETF-01')
    .map((p) =>
      templates.pause.replace('{since}', longDate(p.since)).replace('{date}', longDate(p.until))
    );
  const unread = (coverage?.unread_weeks ?? []).filter((w) => w.signal_id === 'ETF-01');
  const moving = unread.filter((w) => w.moves_score);
  const dates = (list: typeof unread) =>
    dayList(
      list.map((w) => longDate(w.day)),
      locale
    );
  if (unread.length) chart.push(sentenceCase(templates.gap.replace('{dates}', dates(unread))));
  if (moving.length) chart.push(templates.gapMoves.replace('{dates}', dates(moving)));
  if (entry) chart.push(templates.chart.replace('{date}', longDate(entry.since)));
  return {
    score: entry
      ? templates.score.replace('{points}', String(entry.points)).replace('{max}', String(maxScore))
      : null,
    chart: chart.length ? chart.join(' ') : null,
  };
}

/** The approved LOW-reason sentences (owner-approved 2026-10-21), already translated. */
export interface LowConfidenceTemplates {
  /** "Why confidence is low:" */
  lead: string;
  /** The ETF source without a complete, settled history. */
  etf: string;
  /** One other source past its limit; `{sources}` = its name. */
  staleOne: string;
  /** Several other sources past their limit; `{sources}` = their names as a list. */
  staleOther: string;
  /** Two or more sources unavailable; `{count}` = how many. */
  unavailable: string;
}

/**
 * Why confidence is LOW, as the lead and one sentence per cause (ETF, other
 * stale sources, unavailable sources, in that order), or null when confidence
 * is not LOW. Built only from `low_confidence_causes`, which the read-time
 * check writes at the same instant and by the same rule as the badge, so the
 * badge and its reason cannot disagree.
 */
export function lowConfidenceReason(
  status: DataStatus | null | undefined,
  sourceLabel: (sourceId: string) => string,
  locale: string,
  templates: LowConfidenceTemplates
): { lead: string; sentences: string[] } | null {
  const causes = status?.overall_confidence === 'LOW' ? status.low_confidence_causes : undefined;
  if (!causes) return null;
  const sentences: string[] = [];
  if (causes.insufficient?.includes(ETF_FLOW_SOURCE_ID)) sentences.push(templates.etf);
  const others = causes.past_stale.map(sourceLabel);
  if (others.length) {
    const list = new Intl.ListFormat(locale, { style: 'long', type: 'conjunction' }).format(others);
    sentences.push(
      (others.length === 1 ? templates.staleOne : templates.staleOther).replace('{sources}', list)
    );
  }
  if (causes.unavailable.length >= 2) {
    sentences.push(templates.unavailable.replace('{count}', String(causes.unavailable.length)));
  }
  return sentences.length ? { lead: templates.lead, sentences } : null;
}

/** The edition's date in words ("December 22, 2026"), UTC so the run day never moves (5.631). */
export function editionDate(timestamp: string | undefined, locale: string): string | null {
  const date = timestamp ? new Date(timestamp) : null;
  if (!date || Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat(locale, { dateStyle: 'long', timeZone: 'UTC' }).format(date);
}

/** A page's name in two parts: the family name, and what this page is about ("Adelaide Market" alone accents its last word). */
export function splitPageName(title: string): { start: string; accent: string } {
  const colon = title.indexOf(': ');
  const at = colon > 0 ? colon + 1 : title.lastIndexOf(' ');
  return at > 0
    ? { start: title.slice(0, at), accent: title.slice(at + 1) }
    : { start: '', accent: title };
}

/**
 * Which outage notice a page needs. Each page asks for the data it is made of: the market-conditions
 * page has no score, so without its three conditions it has nothing to show, whatever the score's
 * feed says (5.684).
 */
export function outageKind(
  grammar: 'scored' | 'state',
  data: { hasRegime: boolean; signalGroups: SignalGroup[] | undefined }
): 'full' | 'partial' | null {
  if (grammar === 'state') {
    const macro = data.signalGroups?.find((g) => g.id === 'macro_environment');
    const measured = BACKDROP_CONDITIONS.filter((c) => macro?.signals?.some((s) => s.id === c.id));
    if (measured.length === BACKDROP_CONDITIONS.length) return null;
    return measured.length ? 'partial' : 'full';
  }
  if (!data.hasRegime) return 'full';
  return data.signalGroups ? null : 'partial';
}

/** The four groups in reading order: the big funds last, where their bars stand open. */
export function groupsInReadingOrder(groups: SignalGroup[]): SignalGroup[] {
  const last = (g: SignalGroup) => (g.id === 'institutional_demand' ? 1 : 0);
  return [...groups].sort((a, b) => last(a) - last(b));
}
