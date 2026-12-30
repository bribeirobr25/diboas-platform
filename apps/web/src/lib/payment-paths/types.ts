/**
 * The Payment Paths engine contract (plan L29 §1 and §3, docs #481 §5, the same semantics as Practice's #469).
 * Version 1 compares paying now with paying over time; the return illustration is a later, engine-only addition.
 */
import type { Amount, CurrencyCode } from './money';

export const CONTRACT = 1 as const;

/** Where a month's payment comes from. "Starting money" draws from the amount available; "income" does not. */
export type Funding =
  | { readonly kind: 'startingMoney' }
  | { readonly kind: 'income' }
  /** A fixed part of each month's payment from income, in hundredths; never more than the payment. */
  | { readonly kind: 'incomePerMonth'; readonly value: number }
  | { readonly kind: 'unknown' };

/** An extra cost: placed in a month, or with an unknown date (listed apart, never put in a month). */
export interface ExtraCost {
  readonly amount: Amount;
  readonly timing:
    | { readonly kind: 'month'; readonly month: number }
    | { readonly kind: 'approximateMonth'; readonly month: number }
    | { readonly kind: 'unknown' };
  /** Its own funding: from the starting money (the default) or from income. */
  readonly fundedBy?: 'startingMoney' | 'income';
}

/** What is known about how a debt path ends (debt mode only). */
export type DebtEnd =
  /** The user states the path fully settles the debt (a full-settlement quote, or a schedule that closes it). */
  | { readonly kind: 'settles' }
  /** No interest or fees: each payment reduces the balance by its amount. */
  | { readonly kind: 'principalOnly'; readonly balance: Amount }
  | { readonly kind: 'unknown' };

export interface PathInput {
  /** Paid today: the price, the down payment, or the settlement, plus known upfront costs. */
  readonly upfront: Amount;
  /** The regular monthly payment for months 1 to `months` (a known 0 on a pay-now path). */
  readonly payment: Amount;
  /**
   * The number of payments. 'unknown' with `repeatsConfirmed` is an assumption through the horizon; without it, only
   * today's amounts are known (no schedule is implied).
   */
  readonly months: number | 'unknown';
  readonly repeatsConfirmed?: boolean;
  readonly extras?: readonly ExtraCost[];
  readonly funding: Funding;
  readonly debtEnd?: DebtEnd;
}

export interface PaymentPathsInput {
  readonly contract: typeof CONTRACT;
  readonly currency: CurrencyCode;
  readonly mode: 'purchase' | 'debt';
  /** The starting money available (A); unknown keeps every starting-money result unknown. */
  readonly available: Amount;
  /** The months both paths are measured over (H). */
  readonly horizon: number;
  readonly now: PathInput;
  readonly overTime: PathInput;
}

export interface MonthRow {
  readonly month: number;
  /** Drawn from the starting money this month. */
  readonly fromStartingMoney: number;
  /** Paid from income this month. */
  readonly fromIncome: number;
  /** Starting money left after this month. */
  readonly left: number;
}

export interface PathResult {
  /** Paid today. */
  readonly paidToday: Amount;
  /** Every known, dated cost up to the horizon. */
  readonly costToHorizon: Amount;
  /** The whole schedule's total, only when the whole schedule is known. */
  readonly fullTotal: Amount;
  /** Income used up to the horizon. */
  readonly incomeUsed: Amount;
  /** Starting money left today and at the horizon; null when the path is not funded (see `firstShortfall`). */
  readonly leftToday: Amount | null;
  readonly leftAtHorizon: Amount | null;
  /** The first month (0 = today) the starting money does not cover, and by how much. */
  readonly firstShortfall: { readonly month: number; readonly gap: number } | null;
  /** The debt left at the horizon (debt mode); never 0 on a path with a gap. */
  readonly debtLeft: Amount | null;
  /** Costs with an unknown date, listed apart and never put in a month. */
  readonly untimed: readonly Amount[];
  /** Costs marked excluded: never counted, and named next to the result (docs #481 §5). */
  readonly excluded: readonly ExtraCost[];
  /** Month by month, up to the horizon or the first shortfall. */
  readonly series: readonly MonthRow[];
  readonly flags: {
    /** The number of payments is unknown: the cost to the horizon is an assumption. */
    readonly periodAssumption: boolean;
    /** A cost with an unknown date affects the starting money at the horizon. */
    readonly timingUnresolved: boolean;
    /** The number of payments is unknown and the repeat is not confirmed: only today's amounts are known. */
    readonly scheduleUnknown: boolean;
    /** Some costs are excluded: every total here leaves them out and must say so. */
    readonly excludesCosts: boolean;
  };
}

export interface PaymentPathsResult {
  readonly contract: typeof CONTRACT;
  readonly currency: CurrencyCode;
  readonly now: PathResult;
  readonly overTime: PathResult;
  /**
   * Over time minus now: for like-for-like complete terms, or else for the same measured period; otherwise hidden,
   * with the reason. A neutral number, never "better".
   */
  readonly difference:
    | { readonly basis: 'fullTerms' | 'samePeriod'; readonly value: number }
    | { readonly basis: 'hidden'; readonly reason: 'incomplete' | 'timingUnresolved' };
}
