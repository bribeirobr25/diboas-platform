/**
 * The limits of the calculators' number fields, one typed constant per field. The fields hold them
 * (`useTypedNumber`): past the maximum a field shows the maximum, below the minimum no result stands.
 *
 * Soft-validation (C35): `softMaxWarning` exposes a threshold + i18n key so a
 * value above the threshold renders an inline `aria-live="polite"` warning
 * WITHOUT blocking the input (the cap stays at `max`; the warning is
 * advisory). Card-fees's `processorFeePct` is the first consumer.
 *
 * Honors:
 *   - P5 Semantic Naming: `[VERB][Entity]_BOUNDS` for the constants.
 *   - P8 Security (coding-standards.md §8 "Validate all inputs"): single
 *     source of truth for input bounds; no widening at the consumer.
 */

export interface SoftMaxWarning {
  /** Value above which the warning renders. Inclusive comparison: > threshold. */
  readonly threshold: number;
  /** i18n key for the warning message (resolved by the calling component). */
  readonly messageKey: string;
}

export interface NumberInputBounds {
  readonly min: number;
  readonly max: number;
  readonly softMaxWarning?: SoftMaxWarning;
}

/**
 * True if the value crosses the soft warning threshold. Used by the calling
 * component to decide whether to render the warning slot.
 */
export function exceedsSoftMaxWarning(value: number, bounds: NumberInputBounds): boolean {
  return bounds.softMaxWarning !== undefined && value > bounds.softMaxWarning.threshold;
}

// ─────────────────────────────────────────────────────────────────────────
// Per-tool input bounds (single source of truth)
// ─────────────────────────────────────────────────────────────────────────

/** Emergency Fund `targetMultiplier` (months of expenses). UI: 1–24. */
export const EMERGENCY_FUND_TARGET_MULTIPLIER_BOUNDS: NumberInputBounds = {
  min: 1,
  max: 24,
};

/** Inflation Impact `years`. Forward-mode only. UI: 1–40. */
export const INFLATION_IMPACT_YEARS_BOUNDS: NumberInputBounds = {
  min: 1,
  max: 40,
};

/**
 * Card-Fees `processorFeePct` (percent — 2.9 means 2.9%). Card fees realistically
 * sit in a 0.3–3.5% band; the 20% cap is a generous absolute ceiling; the soft
 * warning at 5% catches typos like `29` for `2.9` (C35).
 */
export const CARD_FEES_PROCESSOR_FEE_PCT_BOUNDS: NumberInputBounds = {
  min: 0,
  max: 20,
  softMaxWarning: {
    threshold: 5,
    messageKey: 'tools-card-fees.warnings.feeTooHigh',
  },
};

/** Idle-Cash `bankYieldPct` (percent). UI: 0–50%. */
export const IDLE_CASH_BANK_YIELD_PCT_BOUNDS: NumberInputBounds = {
  min: 0,
  max: 50,
};

/** The field always said 40; the calculation did not hold it (register 5.820). */
export const IDLE_CASH_YEARS_BOUNDS: NumberInputBounds = { min: 1, max: 40 };

/**
 * Currency-Depreciation `amount`. Personal-finance tool — 100M ceiling is
 * generous (accommodates HNW users with non-trivial FX exposure) but
 * deliberately below the compound-interest INPUT_BOUNDS.amount.max (1B) set
 * for B2B idle-cash treasuries under Phase C Decision S3. Per CTO-board v3
 * Action 6 (2026-05-26).
 */
export const CURRENCY_DEPRECIATION_AMOUNT_BOUNDS: NumberInputBounds = {
  min: 0,
  max: 100_000_000,
};

/** Currency-Depreciation `years`. Forward-mode horizon. UI: 1–40. */
/** Money Jobs input bounds (tool #11). Personal money inputs share the 1M/mo
 * ceiling; business cash allows 100M (startup treasuries). */
export const MONEY_JOBS_INCOME_BOUNDS: NumberInputBounds = { min: 1, max: 1_000_000 };
export const MONEY_JOBS_ESSENTIALS_BOUNDS: NumberInputBounds = { min: 0, max: 1_000_000 };
export const MONEY_JOBS_SAVINGS_BOUNDS: NumberInputBounds = { min: 0, max: 10_000_000 };
export const MONEY_JOBS_REVENUE_BOUNDS: NumberInputBounds = { min: 0, max: 10_000_000 };
export const MONEY_JOBS_BURN_BOUNDS: NumberInputBounds = { min: 1, max: 10_000_000 };
export const MONEY_JOBS_CASH_BOUNDS: NumberInputBounds = { min: 0, max: 100_000_000 };

export const CURRENCY_DEPRECIATION_YEARS_BOUNDS: NumberInputBounds = {
  min: 1,
  max: 40,
};
