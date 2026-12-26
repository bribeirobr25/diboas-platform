/**
 * Money Jobs engine tests (spec §9): golden paths per locale × 2 modes,
 * jobs-reconcile-to-income invariant (M4), safety-first step transitions,
 * dignity state, netBurn/cash-positive branch, runway-mode boundary at
 * exactly runwayComfortMonths, bounds, null on invalid input.
 */

import { describe, it, expect } from 'vitest';
import { MONEY_JOBS_MODEL, splitPersonalMonth } from '../personalSplit';
import {
  calculateMoneyJobsBusiness,
  calculateMoneyJobsPersonal,
  calculateMoneyJobsPersonalPlan,
} from '../calculator';
import { FALLBACK_MARKET_DATA } from '@/lib/market-data/constants';
import type { SupportedLocale } from '@diboas/i18n/config';

const snapshot = FALLBACK_MARKET_DATA;
const LOCALES: SupportedLocale[] = ['en', 'pt-BR', 'es', 'de'];

// Attested B2C income defaults (attestation §3) with derived essentials.
const B2C_INCOME: Record<SupportedLocale, number> = {
  en: 6000,
  'pt-BR': 6000,
  es: 2800,
  de: 3200,
};

describe('calculateMoneyJobsPersonal — golden paths', () => {
  it.each(LOCALES)(
    'should produce a reconciled two-bucket split (essentials + working) for the %s default income when savings are zero',
    (locale) => {
      const income = B2C_INCOME[locale];
      const essentials = income * MONEY_JOBS_MODEL.essentialsShare[locale];
      const r = calculateMoneyJobsPersonal(
        { monthlyIncome: income, monthlyEssentials: essentials, currentSavings: 0, locale },
        snapshot
      );
      expect(r).not.toBeNull();
      const res = r!;
      expect(res.dignityState).toBe(false);
      expect(res.essentials).toBeCloseTo(essentials, 6);
      expect(res.emergencyFundTarget).toBeCloseTo(essentials * 6, 6);
      // 0% funded → high rate 35%
      expect(res.emergencyFundRate).toBe(MONEY_JOBS_MODEL.emergencyFundStep.highRate);
      // M4 (two-bucket): essentials + working reconcile to income
      expect(res.essentials + res.working).toBeCloseTo(income, 6);
      // working money's first job + what's left for goals reconcile to working
      expect(res.emergencyFundContribution + res.workingForGoals).toBeCloseTo(res.working, 6);
      // ideal < max invariant (prudence slack)
      expect(res.workingForGoalsIdeal).toBeLessThan(res.workingForGoals);
      expect(res.workingForGoalsIdeal).toBeCloseTo(res.workingForGoals * 0.75, 6);
      // working money is the full surplus; the headline hook equals it
      expect(res.working).toBeCloseTo(income - essentials, 6);
      expect(res.joblessMoney).toBeCloseTo(res.working, 6);
      // cost line present and positive (inflation > 0 in all locales)
      expect(res.joblessCostOfInflation).not.toBeNull();
      expect(res.joblessCostOfInflation!).toBeGreaterThan(0);
    }
  );

  it('should step the emergency-fund rate 35% → 25% → 0 exactly at the funding thresholds', () => {
    const base = { monthlyIncome: 6000, monthlyEssentials: 3720, locale: 'en' as const };
    const target = 3720 * 6; // 22,320
    const rateAt = (savings: number) =>
      calculateMoneyJobsPersonal({ ...base, currentSavings: savings }, snapshot)!.emergencyFundRate;
    expect(rateAt(0)).toBe(0.35);
    expect(rateAt(target * 0.249)).toBe(0.35);
    expect(rateAt(target * 0.25)).toBe(0.25); // threshold reached → normal rate
    expect(rateAt(target * 0.999)).toBe(0.25);
    expect(rateAt(target)).toBe(0); // fully funded → released to working money
    expect(rateAt(target * 2)).toBe(0);
  });

  /** By hand: income 3,000, essentials 2,000, so 1,000 left and a target of 12,000. */
  it.each([
    { saved: 0, first: 350, rest: 650, months: 'more' },
    { saved: 2999, first: 350, rest: 650, months: 'more' },
    { saved: 3000, first: 250, rest: 750, months: 'more' },
    { saved: 11_000, first: 250, rest: 750, months: 'more' },
    { saved: 11_749, first: 250, rest: 750, months: 1 }, // 251 missing: the 1 grows within the month
    { saved: 11_750, first: 250, rest: 750, months: 1 }, // exactly 250 missing
    { saved: 11_999, first: 1, rest: 999, months: 1 },
    { saved: 11_999.4, first: 1, rest: 999, months: 1 }, // read as 1 missing
    { saved: 11_999.6, first: 0, rest: 1000, months: 0 }, // read as nothing missing
    { saved: 12_000, first: 0, rest: 1000, months: 0 },
    { saved: 12_001, first: 0, rest: 1000, months: 0 },
  ])(
    'should suggest $first for the emergency fund and leave $rest when $saved are saved',
    ({ saved, first, rest, months }) => {
      for (const locale of LOCALES) {
        const r = calculateMoneyJobsPersonal(
          { monthlyIncome: 3000, monthlyEssentials: 2000, currentSavings: saved, locale },
          snapshot
        )!;
        expect(r.emergencyFundContribution).toBeCloseTo(first, 6);
        expect(r.workingForGoals).toBeCloseTo(rest, 6);
        expect(r.workingForGoalsIdeal).toBeCloseTo(rest * 0.75, 6);
        expect(r.emergencyFundTarget).toBe(12_000);
        const plan = calculateMoneyJobsPersonalPlan(r, snapshot)!.emergencyFundMonthsToTarget!;
        if (months === 'more') expect(plan).toBeGreaterThan(1);
        else expect(plan).toBe(months);
      }
    }
  );

  it('should know a full fund by its cents: six times 1,200.20 is 7,201.20', () => {
    const r = calculateMoneyJobsPersonal(
      { monthlyIncome: 2200.2, monthlyEssentials: 1200.2, currentSavings: 7201.2, locale: 'en' },
      snapshot
    )!;
    expect(r.emergencyFundMissing).toBe(0);
    expect(r.emergencyFundContribution).toBe(0);
    expect(calculateMoneyJobsPersonalPlan(r, snapshot)!.emergencyFundMonthsToTarget).toBe(0);
  });

  /** The amounts as the page writes them; every case but the first was wrong before 5.1190. */
  it.each([
    { income: 2700, essentials: 1700, saved: 10_199, shown: [1000, 10_200, 10_199, 1, 999] },
    { income: 2700, essentials: 1700.07, saved: 10_199.6, shown: [1000, 10_200, 10_200, 0, 1000] },
    { income: 2700, essentials: 1700.1, saved: 10_200.2, shown: [1000, 10_201, 10_200, 1, 999] },
    { income: 1706, essentials: 204, saved: 848, shown: [1502, 1224, 848, 376, 1126] },
  ])(
    'should add up as shown when $essentials are needed and $saved are saved',
    ({ income, essentials, saved, shown }) => {
      const r = calculateMoneyJobsPersonal(
        {
          monthlyIncome: income,
          monthlyEssentials: essentials,
          currentSavings: saved,
          locale: 'en',
        },
        snapshot
      )!;
      expect(
        [
          r.working,
          r.emergencyFundTarget,
          r.emergencyFundCurrent,
          r.emergencyFundContribution,
          r.workingForGoals,
        ].map(Math.round)
      ).toEqual(shown);
      // The suggestion closes the gap in every one of them, or there is none.
      expect(calculateMoneyJobsPersonalPlan(r, snapshot)!.emergencyFundMonthsToTarget).toBe(
        shown[3] === 0 ? 0 : 1
      );
    }
  );

  it('should never write a sum or a gap that does not add up, whatever the amounts', () => {
    const fmt = new Intl.NumberFormat('en', { maximumFractionDigits: 0, useGrouping: false });
    const shown = (n: number) => Number(fmt.format(n));
    let seed = 5190;
    const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
    for (let i = 0; i < 20_000; i += 1) {
      const unit = i % 2 ? 1 : 100;
      const income = Math.round((500 + random() * 9500) * unit) / unit;
      const essentials = Math.round(income * random() * unit) / unit;
      const saved = Math.round(essentials * 6 * random() * 1.1 * unit) / unit;
      const r = calculateMoneyJobsPersonal(
        {
          monthlyIncome: income,
          monthlyEssentials: essentials,
          currentSavings: saved,
          locale: 'en',
        },
        snapshot
      )!;
      const at = `${income} / ${essentials} / ${saved}`;
      expect(shown(r.emergencyFundContribution) + shown(r.workingForGoals), at).toBe(
        shown(r.working)
      );
      expect(shown(r.emergencyFundContribution), at).toBeLessThanOrEqual(
        Math.max(0, shown(r.emergencyFundTarget) - shown(r.emergencyFundCurrent))
      );
    }
  });

  it('should close a large gap in one month when the income allows it', () => {
    // 47,000 left; a share of 25% or 35% is far more than the 3,000 or 5,000 that are missing.
    for (const saved of [3000, 1000]) {
      const r = calculateMoneyJobsPersonal(
        { monthlyIncome: 48_000, monthlyEssentials: 1000, currentSavings: saved, locale: 'de' },
        snapshot
      )!;
      expect(r.emergencyFundContribution).toBe(6000 - saved);
      expect(r.workingForGoals).toBe(47_000 - (6000 - saved));
      expect(calculateMoneyJobsPersonalPlan(r, snapshot)!.emergencyFundMonthsToTarget).toBe(1);
    }
  });

  it('should enter the dignity state when surplus is zero or negative, without throwing', () => {
    const r = calculateMoneyJobsPersonal(
      { monthlyIncome: 3000, monthlyEssentials: 3200, currentSavings: 0, locale: 'pt-BR' },
      snapshot
    )!;
    expect(r.dignityState).toBe(true);
    expect(r.working).toBe(0);
    expect(r.emergencyFundContribution).toBe(0);
    expect(r.workingForGoals).toBe(0);
    expect(r.joblessMoney).toBe(0);
    expect(r.joblessCostOfInflation).toBeNull();
  });

  it('should enter the dignity state when surplus is thin (below 5% of income)', () => {
    // surplus = 120 = 4% of income → below dignityFloorRatio (5%)
    const r = calculateMoneyJobsPersonal(
      { monthlyIncome: 3000, monthlyEssentials: 2880, currentSavings: 0, locale: 'es' },
      snapshot
    )!;
    expect(r.dignityState).toBe(true);
  });

  it('should NOT enter the dignity state when surplus sits just above the 5% floor', () => {
    const r = calculateMoneyJobsPersonal(
      { monthlyIncome: 3000, monthlyEssentials: 2840, currentSavings: 0, locale: 'es' },
      snapshot
    )!;
    expect(r.dignityState).toBe(false);
    expect(r.workingForGoals).toBeGreaterThan(0);
  });

  it('should return null on invalid input', () => {
    const bad = { currentSavings: 0, locale: 'en' as const };
    expect(
      calculateMoneyJobsPersonal({ monthlyIncome: 0, monthlyEssentials: 100, ...bad }, snapshot)
    ).toBeNull();
    expect(
      calculateMoneyJobsPersonal({ monthlyIncome: NaN, monthlyEssentials: 100, ...bad }, snapshot)
    ).toBeNull();
    expect(
      calculateMoneyJobsPersonal({ monthlyIncome: 5000, monthlyEssentials: -1, ...bad }, snapshot)
    ).toBeNull();
    expect(
      calculateMoneyJobsPersonal(
        { monthlyIncome: 5000, monthlyEssentials: 100, currentSavings: -5, locale: 'en' },
        snapshot
      )
    ).toBeNull();
  });
});

describe('calculateMoneyJobsBusiness — golden paths and branches', () => {
  it('should produce floor/excess with the ideal band for the en default (burning, comfortable runway is impossible here)', () => {
    // Attested en defaults: rev 30k / burn 25k / cash 250k → cash-positive
    const r = calculateMoneyJobsBusiness(
      { monthlyRevenue: 30_000, monthlyBurn: 25_000, cashOnHand: 250_000, locale: 'en' },
      snapshot
    )!;
    expect(r.operatingFloor).toBe(75_000);
    expect(r.excess).toBe(175_000);
    expect(r.excessIdeal).toBeCloseTo(131_250, 6);
    expect(r.cashPositive).toBe(true);
    expect(r.runwayMonths).toBeNull();
    expect(r.runwayMode).toBe(false); // cash-positive never enters runway mode
    expect(r.grossCoverageMonths).toBe(10);
    expect(r.idleExcessCostOfInflation).toBeGreaterThan(0);
  });

  it('should enter runway mode for a burning startup with runway under the comfort threshold', () => {
    // pt-BR campaign case: burn 120k, no revenue, cash 600k → runway 5 months
    const r = calculateMoneyJobsBusiness(
      { monthlyRevenue: 0, monthlyBurn: 120_000, cashOnHand: 600_000, locale: 'pt-BR' },
      snapshot
    )!;
    expect(r.netBurn).toBe(120_000);
    expect(r.runwayMonths).toBe(5);
    expect(r.runwayMode).toBe(true);
    // floor + excess still computed (shown, but invest framing suppressed by UI)
    expect(r.operatingFloor).toBe(360_000);
    expect(r.excess).toBe(240_000);
  });

  it('should treat runway of exactly runwayComfortMonths as comfortable (boundary test)', () => {
    // netBurn 10k, cash 120k → runway exactly 12 → NOT runway mode
    const at = calculateMoneyJobsBusiness(
      { monthlyRevenue: 15_000, monthlyBurn: 25_000, cashOnHand: 120_000, locale: 'de' },
      snapshot
    )!;
    expect(at.runwayMonths).toBe(12);
    expect(at.runwayMode).toBe(false);
    // one dollar less cash → under the threshold → runway mode
    const under = calculateMoneyJobsBusiness(
      { monthlyRevenue: 15_000, monthlyBurn: 25_000, cashOnHand: 119_999, locale: 'de' },
      snapshot
    )!;
    expect(under.runwayMode).toBe(true);
  });

  it('should show the cash-positive state when revenue covers burn ("runway isn\'t your constraint")', () => {
    const r = calculateMoneyJobsBusiness(
      { monthlyRevenue: 25_000, monthlyBurn: 22_000, cashOnHand: 200_000, locale: 'es' },
      snapshot
    )!;
    expect(r.cashPositive).toBe(true);
    expect(r.runwayMonths).toBeNull();
    expect(r.grossCoverageMonths).toBeCloseTo(200_000 / 22_000, 6);
  });

  it('should clamp excess at zero when cash sits below the operating floor', () => {
    const r = calculateMoneyJobsBusiness(
      { monthlyRevenue: 0, monthlyBurn: 50_000, cashOnHand: 100_000, locale: 'en' },
      snapshot
    )!;
    expect(r.excess).toBe(0);
    expect(r.idleExcess).toBe(0);
    expect(r.idleExcessCostOfInflation).toBeNull();
    expect(r.runwayMode).toBe(true); // runway 2 months
  });

  it('should return null on invalid input (zero burn, negatives, NaN)', () => {
    expect(
      calculateMoneyJobsBusiness(
        { monthlyRevenue: 10_000, monthlyBurn: 0, cashOnHand: 100_000, locale: 'en' },
        snapshot
      )
    ).toBeNull();
    expect(
      calculateMoneyJobsBusiness(
        { monthlyRevenue: -1, monthlyBurn: 10_000, cashOnHand: 100_000, locale: 'en' },
        snapshot
      )
    ).toBeNull();
    expect(
      calculateMoneyJobsBusiness(
        { monthlyRevenue: 0, monthlyBurn: 10_000, cashOnHand: NaN, locale: 'en' },
        snapshot
      )
    ).toBeNull();
  });
});

describe('splitPersonalMonth at its edges, by hand', () => {
  const month = (monthlyIncome: number, monthlyEssentials: number, currentSavings = 0) =>
    splitPersonalMonth({ monthlyIncome, monthlyEssentials, currentSavings, locale: 'en' })!;

  it('should show no split when exactly 5% is left, and one when a little more is left', () => {
    expect(month(1000, 950).dignityState).toBe(true);
    expect(month(1000, 949).dignityState).toBe(false);
  });

  it('should put nothing aside for essentials of 0: the reserve they ask for is full', () => {
    expect(month(1000, 0)).toMatchObject({
      emergencyFundTarget: 0,
      emergencyFundContribution: 0,
      workingForGoals: 1000,
      workingForGoalsIdeal: 750,
    });
  });
});
