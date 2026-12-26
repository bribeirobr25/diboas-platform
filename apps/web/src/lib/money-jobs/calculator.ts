/**
 * Money Jobs engine (tool #11 — spec: docs/tools/NEW_TOOL_PROPOSAL.md §4/§7).
 *
 * Two-bucket model (sandbox model-coherence D-M1, 2026-07-20): a monthly
 * amount divides into just two buckets — Essentials (stays in the person's
 * bank) and Working money (everything free after essentials). Working money
 * is then given jobs, and the FIRST job is the Emergency Fund (target
 * essentials × emergencyFundMonths); it is a goal within working money, not a
 * standing third bucket. B2C and B2B are two named engines per R1 discipline
 * (financial-calculations.md) — NEVER one function with a mode flag: the
 * business engine models an operating floor + runway, not a household split.
 *
 * Unit convention (CLAUDE.md "Inflation/depreciation rate unit convention"):
 *   - `inflationRates.*` is DECIMAL → used directly (via inflation-impact).
 * All model constants (`personalSplit.ts`) are ratios/months — no percent/decimal mixing.
 *
 * SDK readiness (§6.10): consumes a `MarketDataSnapshot` argument for the
 * cost line — no direct `FALLBACK_MARKET_DATA` reads.
 *
 * Compliance shape (CLO-light pass 2026-07-11, GO w/ conditions C1–C5):
 * the engine emits COST framing only for the free surface (what jobless
 * money loses to inflation) — never a gain figure; projections are the
 * gated layer's concern and reuse the hedged compound engine there.
 */

import { calculateInflationImpactForward } from '@/lib/inflation-impact';
import { calculateIdleCashYield, type IdleCashResult } from '@/lib/idle-cash';
import { SCENARIO_RATES } from '@/lib/compound-interest/scenarios';
import {
  applyEffectiveRateClamp,
  monthsToInflationAdjustedTarget,
  resolveHorizonMatchedDepreciation,
} from '@/lib/market-data/formulas';
import { LOCALE_CURRENCY } from '@/lib/market-data/constants';
import type { MarketDataSnapshot } from '@/lib/market-data/types';
import type { SupportedLocale } from '@diboas/i18n/config';
import { isHedgedDepreciation } from '@/lib/market-data/formulas/hedgePredicate';
import {
  MONEY_JOBS_MODEL,
  splitPersonalMonth,
  type MoneyJobsPersonalInput,
  type MoneyJobsPersonalSplit,
} from './personalSplit';

/** Horizon for the free-surface cost line (M1): inflation erosion over 5 years. */
export const MONEY_JOBS_COST_LINE_YEARS = 5;

// ============================================================================
// B2C — "For you"
// ============================================================================

export interface MoneyJobsPersonalResult extends MoneyJobsPersonalSplit {
  /** M1 cost line: purchasing power the jobless amount loses to locale
   *  inflation over MONEY_JOBS_COST_LINE_YEARS. Null when jobless ≤ 0 or
   *  inflation data is unavailable. COST framing only — never a gain. */
  readonly joblessCostOfInflation: number | null;
}

/** B2C split plus its cost line. Null on invalid input, as `splitPersonalMonth`. */
export function calculateMoneyJobsPersonal(
  input: MoneyJobsPersonalInput,
  snapshot: MarketDataSnapshot
): MoneyJobsPersonalResult | null {
  const split = splitPersonalMonth(input);
  if (!split) return null;
  const cost =
    split.joblessMoney > 0
      ? calculateInflationImpactForward(
          { amount: split.joblessMoney, years: MONEY_JOBS_COST_LINE_YEARS, country: input.locale },
          snapshot
        )
      : null;
  return { ...split, joblessCostOfInflation: cost ? cost.lostToInflation : null };
}

// ============================================================================
// B2B — "For your business"
// ============================================================================

export interface MoneyJobsBusinessInput {
  /** Monthly revenue; 0 for pre-revenue (raised capital lives in cashOnHand). */
  readonly monthlyRevenue: number;
  /** Monthly burn — payroll + rent + taxes + suppliers, one number. */
  readonly monthlyBurn: number;
  readonly cashOnHand: number;
  readonly locale: SupportedLocale;
}

export interface MoneyJobsBusinessResult {
  /** Operating floor = burn × floorCoverageMonths (what must stay ready). */
  readonly operatingFloor: number;
  /** Cash above the floor. */
  readonly excess: number;
  readonly excessIdeal: number;
  readonly excessMax: number;
  /** The share-hook headline: cash above the floor with no rule yet. */
  readonly idleExcess: number;
  /** M1 (B2B variant): inflation erosion on the unruled excess — never a
   *  card-fee figure (scope correction over the IR draft). */
  readonly idleExcessCostOfInflation: number | null;
  /** netBurn = burn − revenue. ≤ 0 means cash-positive. */
  readonly netBurn: number;
  readonly cashPositive: boolean;
  /** cash ÷ netBurn, null when cash-positive (runway is unbounded). */
  readonly runwayMonths: number | null;
  /** cash ÷ burn — the if-revenue-stopped figure, always shown. */
  readonly grossCoverageMonths: number;
  /** Decision 9: burning AND runway < runwayComfortMonths → runway-led UI,
   *  invest-the-excess framing suppressed. Cash-positive never enters it. */
  readonly runwayMode: boolean;
  readonly inputEcho: MoneyJobsBusinessInput;
}

/** B2B split. Returns null on invalid input (non-finite/negative, or zero burn). */
export function calculateMoneyJobsBusiness(
  input: MoneyJobsBusinessInput,
  snapshot: MarketDataSnapshot
): MoneyJobsBusinessResult | null {
  const { monthlyRevenue, monthlyBurn, cashOnHand } = input;
  if (
    !Number.isFinite(monthlyRevenue) ||
    !Number.isFinite(monthlyBurn) ||
    !Number.isFinite(cashOnHand) ||
    monthlyRevenue < 0 ||
    monthlyBurn <= 0 ||
    cashOnHand < 0
  ) {
    return null;
  }

  const operatingFloor = monthlyBurn * MONEY_JOBS_MODEL.floorCoverageMonths;
  const excess = Math.max(0, cashOnHand - operatingFloor);
  const excessMax = excess;
  const excessIdeal = excess * MONEY_JOBS_MODEL.prudenceFactor;

  const netBurn = monthlyBurn - monthlyRevenue;
  const cashPositive = netBurn <= 0;
  const runwayMonths = cashPositive ? null : cashOnHand / netBurn;
  const grossCoverageMonths = cashOnHand / monthlyBurn;

  // Decision 9 (option A): the B2B mirror of the dignity state. Boundary is
  // strict: runway of exactly runwayComfortMonths is COMFORTABLE (not mode).
  const runwayMode =
    !cashPositive && (runwayMonths as number) < MONEY_JOBS_MODEL.runwayComfortMonths;

  const idleExcess = excess;
  const cost =
    idleExcess > 0
      ? calculateInflationImpactForward(
          { amount: idleExcess, years: MONEY_JOBS_COST_LINE_YEARS, country: input.locale },
          snapshot
        )
      : null;

  return {
    operatingFloor,
    excess,
    excessIdeal,
    excessMax,
    idleExcess,
    idleExcessCostOfInflation: cost ? cost.lostToInflation : null,
    netBurn,
    cashPositive,
    runwayMonths,
    grossCoverageMonths,
    runwayMode,
    inputEcho: input,
  };
}

// ============================================================================
// Gated plan (decision 8: plan + projections behind the email gate)
// ============================================================================

/** Cap mirrors EMERGENCY_FUND_MAX_HORIZON_YEARS (C12 alignment). */
const PLAN_MAX_HORIZON_YEARS = 40;

export interface MoneyJobsPersonalPlan {
  /** Months to reach the emergency-fund target at the suggested contribution
   *  (conservative-hedged, inflation-adjusted). Null when unreachable;
   *  0 when already funded. */
  readonly emergencyFundMonthsToTarget: number | null;
  /** True when the non-USD hedge path applied (the rate labels then read " in USD"). */
  readonly hedged: boolean;
}

/**
 * B2C gated plan — the emergency-fund timeline. Uses the CONSERVATIVE scenario
 * (CLO condition C4 / P2-c consistency: the plan under-promises), hedged per
 * the emergency-fund composition (applyEffectiveRateClamp + horizon-matched
 * depreciation). The working-money projections are rendered from
 * `calculateCompoundProjectionHedged` directly in the plan component (the
 * hedged engine already returns all three canonical scenarios and reads the
 * live snapshot itself).
 */
export function calculateMoneyJobsPersonalPlan(
  result: MoneyJobsPersonalResult,
  snapshot: MarketDataSnapshot
): MoneyJobsPersonalPlan | null {
  const remaining = Math.max(0, result.emergencyFundTarget - result.emergencyFundCurrent);
  if (remaining === 0) {
    return { emergencyFundMonthsToTarget: 0, hedged: false };
  }
  if (result.emergencyFundContribution <= 0) {
    return { emergencyFundMonthsToTarget: null, hedged: false };
  }
  // The suggestion closes the gap: one month, however prices rise.
  if (result.emergencyFundContribution >= remaining) {
    return { emergencyFundMonthsToTarget: 1, hedged: false };
  }

  const locale = result.inputEcho.locale;
  const inflation = snapshot.inflationRates.rates[locale]?.average5y ?? 0;
  const currency = LOCALE_CURRENCY[locale];
  const estimatedHorizonYears = Math.min(
    PLAN_MAX_HORIZON_YEARS,
    Math.max(1, remaining / (result.emergencyFundContribution * 12))
  );
  const depreciation = resolveHorizonMatchedDepreciation(snapshot, currency, estimatedHorizonYears);
  const conservativeUsd = SCENARIO_RATES.conservative / 100;
  const effective = !isHedgedDepreciation(depreciation)
    ? conservativeUsd
    : applyEffectiveRateClamp((1 + conservativeUsd) * (1 + depreciation) - 1, {
        source: 'calculateMoneyJobsPersonalPlan',
        usdYield: conservativeUsd,
        depreciation,
      });

  let months: number | null;
  try {
    months = monthsToInflationAdjustedTarget(
      result.emergencyFundTarget,
      result.emergencyFundContribution,
      effective,
      inflation,
      'end',
      result.emergencyFundCurrent
    );
  } catch {
    months = null;
  }

  return { emergencyFundMonthsToTarget: months, hedged: isHedgedDepreciation(depreciation) };
}

export interface MoneyJobsBusinessPlan {
  /** Conservative-only idle-cash comparison on the IDEAL excess over 12 months.
   *  Null in runway mode (held back per decision 9) or when there is no excess. */
  readonly idleComparison: IdleCashResult | null;
}

/**
 * B2B gated plan. In runway mode the idle-cash yield comparison is HELD —
 * the plan is runway-led (decision 9); the component renders runway detail
 * from the free result instead.
 */
export function calculateMoneyJobsBusinessPlan(
  result: MoneyJobsBusinessResult,
  snapshot: MarketDataSnapshot
): MoneyJobsBusinessPlan {
  if (result.runwayMode || result.excessIdeal <= 0) {
    return { idleComparison: null };
  }
  const locale = result.inputEcho.locale;
  const idleComparison = calculateIdleCashYield(
    {
      idleCash: result.excessIdeal,
      years: 1,
      bankYieldPct: snapshot.rates.bankRates[locale]?.savings ?? 0,
      locale,
    },
    snapshot
  );
  return { idleComparison };
}
