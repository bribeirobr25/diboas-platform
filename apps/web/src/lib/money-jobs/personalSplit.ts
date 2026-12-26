/**
 * How a month divides (Money Jobs, for a person). Without market data, so that it also opens inside a talk (docs #415); `calculator.ts` adds what rising prices cost.
 */
import type { SupportedLocale } from '@diboas/i18n/config';

/**
 * Attested model constants — provenance format per
 * docs/tools/MONEY_JOBS_CONSTANTS_ATTESTATION.md §6 (Data Vintage P-6).
 */
export const MONEY_JOBS_MODEL = {
  // Basis A (share of NET income) — D-C1, Bar 2026-07-10. All means; on-screen label
  // "estimated — adjust to your reality" is part of the attestation contract.
  essentialsShare: {
    en: 0.62, // BLS CES 2023 news-release Table A: $54,754 / $87,869 after-tax = 0.623; lastVerified 2026-07-10; attested Bar 2026-07-10; HIGH. Re-attest when BLS restores after-tax income (~Sep 2026).
    'pt-BR': 0.61, // IBGE POF 2017-18: R$3.019,33 / (RDFPC 1.650,78 × 3,0) = 0.610; lastVerified 2026-07-10; attested Bar 2026-07-10; MEDIUM (8y vintage). NOTE: the oft-quoted 72,2% is share-of-CONSUMPTION, not income — do not "correct" back. Re-attest on POF 2024-25 first results (late 2026).
    es: 0.56, // INE EPF 2024 (G1+G4+G6+G7 €21,674) / ECV renta neta media €38,994 = 0.556; lastVerified 2026-07-10; attested Bar 2026-07-10; MEDIUM (cross-source, imputed-rent asymmetry noted).
    de: 0.47, // Destatis LWR 2022 same-survey: €1,907 / €4,056 = 0.470 (EVS-2023 structure cross-check 67.0%); lastVerified 2026-07-10; attested Bar 2026-07-10; MEDIUM-HIGH. Re-attest on EVS-2023 income module.
  },
  emergencyFundMonths: 6, // flat, all locales — C-B1 option (i), aligns with EMERGENCY_FUND_DEFAULTS.targetMultiplier = 6; Bar 2026-07-10 (was cushionMonths; two-bucket rename D-M1)
  prudenceFactor: 0.75, // policy — anti-hype slack; Bar 2026-07-10
  floorCoverageMonths: 3, // policy — /business operating-floor model; Bar 2026-07-10
  emergencyFundStep: { highRate: 0.35, normalRate: 0.25, fundedThreshold: 0.25 }, // decision 2 (safety-first); Bar 2026-07-10 (was cushionStep; two-bucket rename D-M1)
  runwayComfortMonths: 12, // decision 9 (B2B runway mode); Bar 2026-07-10
  dignityFloorRatio: 0.05, // finding F3 (dignity state when surplus < 5% of income); Bar 2026-07-10
} as const;

export interface MoneyJobsPersonalInput {
  readonly monthlyIncome: number;
  readonly monthlyEssentials: number;
  /** Current emergency savings; optional in the UI, defaults to 0. */
  readonly currentSavings: number;
  readonly locale: SupportedLocale;
}

export interface MoneyJobsPersonalSplit {
  /** Bucket 1 — Essentials: money that stays in the person's bank (the
   *  essentials input, echoed). diBoaS never touches it. */
  readonly essentials: number;
  /** Bucket 2 — Working money: everything free after essentials (the full
   *  surplus). This is what comes to diBoaS to be given jobs. Outside the
   *  dignity state this equals `joblessMoney` (working money starts jobless);
   *  in the dignity state the split is suppressed, so `working` is 0. */
  readonly working: number;
  /** First job of working money — Emergency Fund target = essentials ×
   *  emergencyFundMonths (flat 6). A goal, not a standing bucket. */
  readonly emergencyFundTarget: number;
  readonly emergencyFundCurrent: number;
  /** Target − current as the page shows them, in whole units (5.1190), never below 0. */
  readonly emergencyFundMissing: number;
  /** Safety-first step rate of this month: 0.35 / 0.25 / 0. The amount it gives stops at what is missing. */
  readonly emergencyFundRate: number;
  /** This month's suggested contribution to the emergency fund, taken from
   *  working money: working × emergencyFundRate in whole units, never more than is missing. */
  readonly emergencyFundContribution: number;
  /** Working money left for other goals after the emergency fund's share:
   *  working − emergencyFundContribution (the band maximum). */
  readonly workingForGoals: number;
  /** workingForGoals × prudenceFactor — the prudent (slack) amount to deploy. */
  readonly workingForGoalsIdeal: number;
  /** The share-hook headline: working money not yet assigned to any job.
   *  Equals `working` outside the dignity state; kept distinct because the
   *  headline/cost-line role uses the raw positive surplus (max(0, surplus)),
   *  which stays positive even in a thin-surplus dignity month. */
  readonly joblessMoney: number;
  /** F3: true when the month's job is holding you up (no split rendered). */
  readonly dignityState: boolean;
  readonly inputEcho: MoneyJobsPersonalInput;
}

/**
 * B2C split. Returns null on invalid input (non-finite or negative values,
 * essentials exceeding any positive income is VALID — it produces the
 * dignity state, a first-class path, not an error).
 */
export function splitPersonalMonth(input: MoneyJobsPersonalInput): MoneyJobsPersonalSplit | null {
  const { monthlyIncome, monthlyEssentials, currentSavings } = input;
  if (
    !Number.isFinite(monthlyIncome) ||
    !Number.isFinite(monthlyEssentials) ||
    !Number.isFinite(currentSavings) ||
    monthlyIncome <= 0 ||
    monthlyEssentials < 0 ||
    currentSavings < 0
  ) {
    return null;
  }

  const surplus = monthlyIncome - monthlyEssentials;
  // F3: zero/thin surplus is a common month, not an edge case. Below the
  // dignity floor the split is suppressed — protection leads.
  const dignityState = surplus <= monthlyIncome * MONEY_JOBS_MODEL.dignityFloorRatio;

  const emergencyFundTarget = monthlyEssentials * MONEY_JOBS_MODEL.emergencyFundMonths;
  // From the amounts a reader sees: "target 10,200, you have 10,200" leaves nothing to suggest (5.1190).
  const emergencyFundMissing = Math.max(
    0,
    Math.round(emergencyFundTarget) - Math.round(currentSavings)
  );

  // Safety-first step (decision 2): 35% while <25% funded → 25% until funded → 0.
  const { highRate, normalRate, fundedThreshold } = MONEY_JOBS_MODEL.emergencyFundStep;
  const emergencyFundRate =
    dignityState || emergencyFundMissing === 0
      ? 0
      : currentSavings / emergencyFundTarget < fundedThreshold
        ? highRate
        : normalRate;

  // Bucket 2 — working money is the FULL surplus (0 in the dignity state).
  const working = dignityState ? 0 : surplus;
  // The emergency fund is working money's first job (a share of working money),
  // not a carve-out that shrinks it.
  // Never more than is missing: the rest is free for other goals (docs #452). Whole units, so that the two parts add
  // up to the working money as shown (376 + 1,127 was 1,503 of 1,502).
  const emergencyFundContribution = Math.min(
    Math.round(working * emergencyFundRate),
    emergencyFundMissing
  );
  const workingForGoals = working - emergencyFundContribution;
  const workingForGoalsIdeal = workingForGoals * MONEY_JOBS_MODEL.prudenceFactor;
  // Reconcile invariant (M4, two-bucket form): essentials + working === income
  // and working === emergencyFundContribution + workingForGoals. Guarded by tests.

  const joblessMoney = Math.max(0, surplus);

  return {
    essentials: monthlyEssentials,
    working,
    emergencyFundTarget,
    emergencyFundCurrent: currentSavings,
    emergencyFundMissing,
    emergencyFundRate,
    emergencyFundContribution,
    workingForGoals,
    workingForGoalsIdeal,
    joblessMoney,
    dignityState,
    inputEcho: input,
  };
}
