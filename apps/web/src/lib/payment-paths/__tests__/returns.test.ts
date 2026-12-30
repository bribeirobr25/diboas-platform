/**
 * The engine-only return (plan L29 §3, docs #481 §5): the two return cases of #481 and #480's hold-only fixture,
 * CLP whole pesos, no negative zero, the bounds, and an independent oracle (the 12th root by bisection, not the
 * engine's Newton) over seeded cases.
 */
import { describe, expect, it } from 'vitest';
import { holdOnly, monthlyFactor, PaymentPathsError, simulateKept } from '..';

const $ = (major: number) => Math.round(major * 100);

describe('docs #481 §5 return cases', () => {
  it('Liquid return at rate 0: 1,000, two payments of 100, K 500 and B 500 → 800 left (B 300, K 500), as without a return', () => {
    const r = simulateKept({
      kept: $(500),
      buffer: $(500),
      draws: [$(100), $(100)],
      rate: { basis: 'annual', rate: 0 },
      liquid: true,
      currency: 'USD',
    });
    expect(r.shortfall).toBeNull();
    expect(r.months.at(-1)).toEqual({
      month: 2,
      kept: $(500),
      buffer: $(300),
      withdrawnFromKept: 0,
    });
  });

  it('Return uncertainty: a monthly rate of −0.5 uses up both; −0.6 leaves a gap of 80; locked K leaves only B, a gap of 400', () => {
    const base = { kept: $(800), buffer: $(200), draws: [$(600)], currency: 'USD' as const };
    const half = simulateKept({ ...base, rate: { basis: 'monthly', rate: -0.5 }, liquid: true });
    expect([half.shortfall, half.months[0]]).toEqual([
      null,
      { month: 1, kept: 0, buffer: 0, withdrawnFromKept: $(400) },
    ]);
    const sixty = simulateKept({ ...base, rate: { basis: 'monthly', rate: -0.6 }, liquid: true });
    expect(sixty.shortfall).toEqual({ month: 1, gap: $(80) });
    const locked = simulateKept({ ...base, rate: { basis: 'monthly', rate: 0.05 }, liquid: false });
    expect(locked.shortfall).toEqual({ month: 1, gap: $(400) });
  });
});

describe('#480 Draft 02 hold-only fixture', () => {
  it('should turn 3,000 over 12 months at annual rates of −0.05, 0 and 0.05 into 2,850, 3,000 and 3,150', () => {
    expect(
      [-0.05, 0, 0.05].map((rate) => holdOnly($(3000), { basis: 'annual', rate }, 12, 'USD'))
    ).toEqual([$(2850), $(3000), $(3150)]);
  });
});

describe('rounding and bounds', () => {
  it('should round CLP results to whole pesos at the same points (a fixture whose exact value has a fraction)', () => {
    // 1,001 pesos at an annual rate of 0.05 for 6 months: exactly 1,025.7198… pesos → 1,026 (and 1,025.72 in a two-decimal currency).
    expect(holdOnly(1001 * 100, { basis: 'annual', rate: 0.05 }, 6, 'CLP')).toBe(1026 * 100);
    expect(holdOnly(1001 * 100, { basis: 'annual', rate: 0.05 }, 6, 'USD')).toBe(102572);
    const r = simulateKept({
      kept: 1001 * 100,
      buffer: 0,
      draws: [0, 0],
      rate: { basis: 'monthly', rate: 0.003 },
      liquid: true,
      currency: 'CLP',
    });
    for (const m of r.months) expect(m.kept % 100).toBe(0);
  });

  it('should never return a negative zero, and never compound a negative principal', () => {
    expect(Object.is(holdOnly(0, { basis: 'annual', rate: -0.5 }, 12, 'USD'), -0)).toBe(false);
    const r = simulateKept({
      kept: 0,
      buffer: $(10),
      draws: [$(5), $(5)],
      rate: { basis: 'monthly', rate: -0.9 },
      liquid: true,
      currency: 'USD',
    });
    expect(r.months.every((m) => m.kept >= 0 && !Object.is(m.kept, -0))).toBe(true);
  });

  it('should refuse a rate of −1 or below, above 1, with more than nine decimals, or non-finite', () => {
    for (const rate of [-1, -1.5, 1.0001, 0.1234567891, Number.NaN, Number.POSITIVE_INFINITY])
      expect(() => holdOnly($(100), { basis: 'annual', rate }, 12, 'USD'), String(rate)).toThrow(
        PaymentPathsError
      );
    expect(() => holdOnly($(100), { basis: 'annual', rate: 1 }, 12, 'USD')).not.toThrow();
  });
});

describe('an independent oracle', () => {
  const SCALE = 10n ** 36n;
  /** The 12th root by bisection: the largest y with y^12 <= a. */
  function root12(a: bigint) {
    let lo = 0n;
    let hi = 1n;
    while (hi ** 12n <= a) hi <<= 1n;
    while (hi - lo > 1n) {
      const mid = (lo + hi) / 2n;
      if (mid ** 12n <= a) lo = mid;
      else hi = mid;
    }
    return lo;
  }
  function oracleHold(K: number, annual: number, months: number) {
    const r9 = BigInt(Math.round(annual * 1e9));
    const f = root12((((10n ** 9n + r9) * SCALE) / 10n ** 9n) * SCALE ** 11n);
    let g = SCALE;
    for (let i = 0; i < months; i++) g = (g * f) / SCALE; // plain repeated product, not squaring
    const x = BigInt(K) * g;
    return Number((x + SCALE / 2n) / SCALE);
  }
  // mulberry32: exact 32-bit integer steps (Math.imul), as in the engine tests (Dot, point 4).
  let seed = 4242;
  const rand = (n: number) => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) % n;
  };

  it('should agree with the engine on the monthly factor and on hold-only results in 400 cases', () => {
    for (let i = 0; i < 400; i++) {
      const annual = (rand(1_999_999) - 999_998) / 1_000_000; // −0.999998 … 0.999999
      const K = rand(1_000_000_000);
      const months = rand(121);
      expect(
        monthlyFactor({ basis: 'annual', rate: annual }) -
          root12(
            (((10n ** 9n + BigInt(Math.round(annual * 1e9))) * SCALE) / 10n ** 9n) * SCALE ** 11n
          ),
        `case ${i}`
      ).toBe(0n);
      expect(holdOnly(K, { basis: 'annual', rate: annual }, months, 'USD'), `case ${i}`).toBe(
        oracleHold(K, annual, months)
      );
    }
  });

  it('should round each liquid month from the previous balance, never drifting', () => {
    const rate = { basis: 'annual' as const, rate: 0.07 };
    const f = monthlyFactor(rate);
    const r = simulateKept({
      kept: $(12345.67),
      buffer: $(1000),
      draws: Array(24).fill($(150)),
      rate,
      liquid: true,
      currency: 'USD',
    });
    let K = $(12345.67);
    let B = $(1000);
    for (const m of r.months) {
      K = Number((BigInt(K) * f + SCALE / 2n) / SCALE);
      const fromB = Math.min(B, $(150));
      B -= fromB;
      K -= $(150) - fromB;
      expect([m.kept, m.buffer]).toEqual([K, B]);
    }
  });
});
