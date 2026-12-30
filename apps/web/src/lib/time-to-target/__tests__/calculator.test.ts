/**
 * Phase 2 §2.2 — `calculateTimeToTargetTimeline` extraction regression tests.
 *
 * Pins R1 discipline (separate from emergency-fund), C15 cap alignment, and
 * the `computeScenarioMonths` composition helper that was previously inlined
 * in the React component (C17 close).
 */

import { describe, it, expect } from 'vitest';
import {
  calculateTimeToTargetTimeline,
  computeScenarioMonths,
  TIMELINE_MAX_MONTHS,
  TIME_TO_TARGET_MAX_HORIZON_YEARS,
  TIME_TO_TARGET_FALLBACK_HORIZON_YEARS,
} from '../calculator';
import { calculateEmergencyFundTimeline } from '@/lib/emergency-fund';
import { marketDataService } from '@/lib/market-data/service';

const snapshot = marketDataService.getSync();

describe('calculateTimeToTargetTimeline — golden path', () => {
  it('should compute en timeline (target 50000, initial 0, $250/mo) reaching all 4 scenarios', () => {
    const result = calculateTimeToTargetTimeline(
      {
        target: 50000,
        initialAmount: 0,
        contribution: 250,
        cadence: 'monthly',
        locale: 'en',
      },
      snapshot
    );
    expect(result.months.bank).not.toBeNull();
    expect(result.months.conservative).not.toBeNull();
    expect(result.months.historical).not.toBeNull();
    expect(result.months.optimistic).not.toBeNull();
    // Better scenarios = fewer months
    expect(result.months.optimistic!).toBeLessThan(result.months.historical!);
    expect(result.months.historical!).toBeLessThan(result.months.conservative!);
    expect(result.months.conservative!).toBeLessThan(result.months.bank!);
    expect(result.hedged).toBe(false);
    expect(result.monthlyContribution).toBe(250);
  });

  it('should hedge non-bank scenarios for non-USD locales', () => {
    const en = calculateTimeToTargetTimeline(
      { target: 50000, initialAmount: 0, contribution: 250, cadence: 'monthly', locale: 'en' },
      snapshot
    );
    const ptBR = calculateTimeToTargetTimeline(
      { target: 250000, initialAmount: 0, contribution: 1000, cadence: 'monthly', locale: 'pt-BR' },
      snapshot
    );
    expect(en.hedged).toBe(false);
    expect(ptBR.hedged).toBe(true);
  });
});

describe('computeScenarioMonths — testable in isolation (C17 close)', () => {
  it('returns 0 when target <= initialAmount', () => {
    expect(
      computeScenarioMonths({
        target: 1000,
        initialAmount: 2000,
        monthlyContribution: 0,
        annualRate: 0.1,
      })
    ).toBe(0);
  });

  it('returns null on lump-sum path with initialAmount=0 (C18 reproducer)', () => {
    expect(
      computeScenarioMonths({
        target: 10000,
        initialAmount: 0,
        monthlyContribution: 0,
        annualRate: 0.1,
      })
    ).toBeNull();
  });

  it('returns months on recurring path', () => {
    const months = computeScenarioMonths({
      target: 10000,
      initialAmount: 0,
      monthlyContribution: 100,
      annualRate: 0.1,
    });
    expect(months).not.toBeNull();
    expect(months!).toBeGreaterThan(0);
    expect(months!).toBeLessThan(TIMELINE_MAX_MONTHS);
  });

  it('growth-only cap aligns with TIMELINE_MAX_MONTHS (C15 close)', () => {
    // A near-zero rate against a far target → not reached within 1,200 months.
    const months = computeScenarioMonths({
      target: 1e15,
      initialAmount: 100,
      monthlyContribution: 0,
      annualRate: 0.001,
    });
    expect(months).toBeNull();
    expect(TIMELINE_MAX_MONTHS).toBe(1200);
  });
});

// An independent oracle (L33 A1, docs #560): plain month-by-month growth at the effective monthly rate
// (1 + r)^(1/12) - 1, written here rather than imported, so the product code cannot agree with itself.
function oracleMonths(
  start: number,
  target: number,
  annualRate: number,
  monthly = 0
): number | null {
  if (target <= start) return 0;
  const i = Math.pow(1 + annualRate, 1 / 12) - 1;
  let balance = start;
  for (let m = 1; m <= TIMELINE_MAX_MONTHS; m++) {
    balance = balance * (1 + i) + monthly;
    if (balance >= target) return m;
  }
  return null;
}

describe('computeScenarioMonths — growth only counts months, not whole years (L33 A1)', () => {
  const growth = (initialAmount: number, target: number, annualRate: number) =>
    computeScenarioMonths({ target, initialAmount, monthlyContribution: 0, annualRate });

  it('should give 88 months for 10,000 to 20,000 at an annual rate of 0.1 with no monthly saving', () => {
    expect(growth(10_000, 20_000, 0.1)).toBe(88);
    expect(oracleMonths(10_000, 20_000, 0.1)).toBe(88);
  });

  it('should give 1 month for 1,000 to 1,001 at an annual rate of 0.07', () => {
    expect(growth(1_000, 1_001, 0.07)).toBe(1);
  });

  it('should equal the independent oracle across starts, targets and rates', () => {
    for (const start of [1, 250, 10_000, 1_000_000])
      for (const factor of [1.0001, 1.01, 1.5, 2, 3, 10])
        for (const rate of [0.005, 0.03, 0.07, 0.1, 0.25])
          expect(growth(start, start * factor, rate), `${start}×${factor} at ${rate}`).toBe(
            oracleMonths(start, start * factor, rate)
          );
  });

  it('should not round a target reached mid-year up to the next whole year', () => {
    const months = growth(10_000, 20_000, 0.1)!;
    expect(months % 12).not.toBe(0);
  });

  it('should keep 0 for a target already reached, and null for no rate, no start or beyond 1,200 months', () => {
    expect(growth(5_000, 5_000, 0.07)).toBe(0);
    expect(growth(5_000, 6_000, 0)).toBeNull();
    expect(growth(5_000, 6_000, -0.02)).toBeNull();
    expect(growth(0, 6_000, 0.07)).toBeNull();
    expect(growth(100, 1e15, 0.001)).toBeNull();
  });

  it('should leave the recurring path as it was (same oracle with a monthly saving)', () => {
    for (const [start, target, rate, monthly] of [
      [0, 10_000, 0.1, 100],
      [2_000, 50_000, 0.07, 350],
      [500, 3_000, 0.03, 25],
    ] as const)
      expect(
        computeScenarioMonths({
          target,
          initialAmount: start,
          monthlyContribution: monthly,
          annualRate: rate,
        })
      ).toBe(oracleMonths(start, target, rate, monthly));
  });
});

describe('Time-to-target vs Emergency-fund R1 discipline', () => {
  it('are two distinct named functions, never collapsed behind a flag', () => {
    expect(calculateTimeToTargetTimeline).not.toBe(calculateEmergencyFundTimeline);
    expect(typeof calculateTimeToTargetTimeline).toBe('function');
  });
});

describe('Constants', () => {
  it('TIME_TO_TARGET_MAX_HORIZON_YEARS = 40 (matches emergency-fund per C12 alignment)', () => {
    expect(TIME_TO_TARGET_MAX_HORIZON_YEARS).toBe(40);
  });

  it('TIME_TO_TARGET_FALLBACK_HORIZON_YEARS = 10 (audit-bundle F3)', () => {
    expect(TIME_TO_TARGET_FALLBACK_HORIZON_YEARS).toBe(10);
  });
});
