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
  /** View-voice wave (2026-08-14, founder feedback): the card's PLAIN-language
   *  primary line — scored views take the first sentence of the grandmother
   *  `summary.plain`; state views take the macro group's generated summary.
   *  Band words / condition words demote to the secondary meta row. Optional:
   *  cycles predating the plain layer render the meta row alone (never blank). */
  plainLine?: string;
}

/** The first `count` sentences of a plain summary, the card-sized cut. The templates end
 *  sentences with '. '; a text with fewer is returned whole. A week when our own data
 *  changed the score takes two: the second completes what the change did. */
function leadSentences(text: string, count: number): string {
  return text
    .split(/(?<=\.) /)
    .slice(0, count)
    .join(' ');
}
const firstSentence = (text: string) => leadSentences(text, 1);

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
  const base = { slug: view.slug, path: viewPath(view), grammar: view.grammar };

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
    const plain = data.regime?.summary?.plain;
    return {
      ...base,
      available: true,
      bandCode: code as RegimeCode,
      direction,
      plainLine: plain ? leadSentences(plain, dataChange ? 2 : 1) : undefined,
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
    plainLine: stateCardLine(macro),
  };
}

/**
 * The state card's primary line (5.174).
 *
 * MUST prefer `state_view.lead` over `summary`. `summary` is the SCORED view's
 * group sentence and ends with the points parenthetical BY DESIGN — all sixteen
 * macro variants (4 levels × 4 locales) do — so reading it here published
 * "(2 of 3 points)" on a card whose grammar forbids a score (MM-2,
 * `viewRegistry.ts`: state views "carry no score"), in four locales, for three
 * cycles. The points-free twin has existed and regenerated weekly since
 * 2026-08-24; the umbrella simply never read it.
 *
 * First sentence only, matching the scored branch's `firstSentence()` treatment:
 * the lead carries one beat per condition and is card-sized only at its head.
 *
 * `summary` remains the fallback for a payload generated before `state_view`
 * existed — but ONLY when it carries no score. The first version of this
 * fallback returned `summary` unconditionally and its test asserted a string
 * ending "(2 of 3 points)", which made the fallback path publish the exact
 * defect the function was written to fix (the 5.114 class: a test pinning a
 * defect as acceptable). A state card without a plain line is not blank — it
 * still renders its three conditions — so refusing is cheap and correct.
 */
function stateCardLine(macro?: { state_view?: { lead: string }; summary?: string }) {
  const lead = macro?.state_view?.lead;
  if (lead) return firstSentence(lead);
  const summary = macro?.summary;
  if (!summary || MM2_SCORE_FRAGMENT.test(summary)) return undefined;
  return summary;
}
