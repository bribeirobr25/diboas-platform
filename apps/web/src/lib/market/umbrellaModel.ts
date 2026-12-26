/**
 * Umbrella card model (M3 — plan v3 D-M3-3). Pure derivation, no rendering,
 * no I/O — unit-testable against every degraded state (the CTO R-1′ class).
 *
 * Cards derive per destination, INDEPENDENTLY: a null feed degrades that one
 * card (label + calm unavailable line — never blank, never dropped, spine
 * order untouched per R-4); it never blanks the umbrella. No numeric scores
 * anywhere (MM-2: band WORDS are the cross-market grammar).
 */

import type { AnalyticsInitialData, RegimeCode } from '@/lib/analytics-sdk/types';
import { viewPath, MM2_SCORE_FRAGMENT, type MarketViewDef } from './viewRegistry';
import {
  BACKDROP_CONDITIONS,
  conditionWordSuffix,
  type ConditionWordSuffix,
} from './presentationState';

export type UmbrellaDirection = 'up' | 'down' | 'held';

export interface UmbrellaCardModel {
  slug: string;
  path: string;
  grammar: MarketViewDef['grammar'];
  /** false ⇒ render the calm unavailable line instead of the reads. */
  available: boolean;
  /** Scored views: the band code (the i18n regimeLabels map renders the word). */
  bandCode?: RegimeCode;
  /** Scored views: week-over-week direction from the last two snapshots;
   *  omitted when fewer than two real snapshots exist. */
  direction?: UmbrellaDirection;
  /** State views: MAC component states in fixed component order
   *  (dollar, rates, liquidity), each as the word it renders with. The word
   *  comes from `conditionWordSuffix`, the same rule the Backdrop uses, so a
   *  condition that could not be assessed never renders as the restrictive
   *  word (2026-10-18; one rule since the compliance pass of the same day). */
  conditions?: { id: string; word: ConditionWordSuffix }[];
  /** What the card says, in order: what happened, the reading, what we are watching (docs #368,
   *  PR L; written by the generator as `story.card`). An edition from before it gives its summary's
   *  first sentence. Empty is allowed: the state words still show. Never a score number (MM-2). */
  lines: string[];
}

/** For an edition without a story: the first `count` sentences of its summary that name no score
 *  number. The templates end sentences with '. '. A week when our own data changed the score takes
 *  two: the second completes what the change did. */
const leadSentences = (text: string | undefined, count: number): string[] =>
  withoutScore(text?.split(/(?<=\.) /) ?? []).slice(0, count);

/** No score number on the overview, whatever wrote the line (5.634). */
const withoutScore = (lines: ReadonlyArray<string | undefined>): string[] =>
  lines.filter((line): line is string => Boolean(line) && !MM2_SCORE_FRAGMENT.test(line ?? ''));

const BACKDROP_COMPONENT_ORDER = BACKDROP_CONDITIONS.map((c) => c.id);

const KNOWN_REGIMES: ReadonlySet<string> = new Set([
  'VERY_FAVORABLE',
  'CONSTRUCTIVE',
  'NEUTRAL_MIXED',
  'DEFENSIVE',
  'HOSTILE',
]);

export function umbrellaCardModel(
  view: MarketViewDef,
  data: AnalyticsInitialData
): UmbrellaCardModel {
  const base = { slug: view.slug, path: viewPath(view), grammar: view.grammar, lines: [] };

  if (view.grammar === 'scored') {
    const code = data.regime?.regime_code;
    if (!code || !KNOWN_REGIMES.has(code)) {
      return { ...base, available: false };
    }
    const snaps = data.historical?.snapshots ?? [];
    const real = data.historical?.synthetic_seed ? [] : snaps;
    let direction: UmbrellaDirection | undefined;
    // 5.1150: a reading that went missing, or came back, moves the score without the market.
    let dataChange = Boolean(data.regime?.coverage?.reading_gap);
    if (real.length >= 2) {
      const [prev, last] = real.slice(-2);
      // 2026-10-18: on the cycle a suspension STARTS, the two points are not
      // comparable (one counts the suspended signal, one does not), so a drop
      // would read as "eased this week" when nothing in the market moved. Show
      // no direction that week; the scored view explains the change.
      const startsHere = (data.regime?.coverage?.suspended ?? []).some(
        (s) => s.since === last.date.slice(0, 10)
      );
      // MP-12: the same on the cycle it RETURNS, when points can appear without a market move.
      dataChange ||= (data.regime?.coverage?.past_pauses ?? []).some(
        (p) => p.returned_on === last.date.slice(0, 10)
      );
      if (!startsHere && !dataChange) {
        direction = last.score > prev.score ? 'up' : last.score < prev.score ? 'down' : 'held';
      }
    }
    const { plain, story } = data.regime?.summary ?? {};
    return {
      ...base,
      available: true,
      bandCode: code as RegimeCode,
      direction,
      lines: withoutScore(story?.card ?? leadSentences(plain, dataChange ? 2 : 1)),
    };
  }

  // 'state' grammar: the MAC component reads.
  const groups = data.signals?.signal_groups ?? [];
  const macro = groups.find((g) => g.id === 'macro_environment');
  const signals = macro?.signals ?? [];
  const conditions = BACKDROP_COMPONENT_ORDER.flatMap((id) => {
    const sig = signals.find((s) => s.id === id);
    return sig ? [{ id, word: conditionWordSuffix(sig.state) }] : [];
  });
  if (conditions.length !== BACKDROP_COMPONENT_ORDER.length) {
    return { ...base, available: false };
  }
  return {
    ...base,
    available: true,
    conditions,
    lines: withoutScore(macro?.state_view?.story?.card ?? [stateCardLine(macro)]),
  };
}

/**
 * The state card's primary line (5.174).
 *
 * Used only for an edition without a story. It prefers `state_view.lead`: `summary` is the scored
 * view's sentence and ends with the points by design, which once put "(2 of 3 points)" on this card.
 * `withoutScore` refuses such a line; the card then still shows its three conditions.
 */
function stateCardLine(macro?: { state_view?: { lead: string }; summary?: string }) {
  const lead = macro?.state_view?.lead;
  if (lead) return leadSentences(lead, 1)[0];
  return macro?.summary;
}
