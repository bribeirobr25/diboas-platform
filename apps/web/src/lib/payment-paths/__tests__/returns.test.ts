/**
 * The engine-only return (plan L29 §3, docs #481 §5): the two return cases of #481 and #480's hold-only fixture,
 * CLP whole pesos, no negative zero, the bounds, and an independent oracle (the 12th root by bisection, not the
 * engine's Newton) over seeded cases.
 */
import { describe, expect, it } from 'vitest';
import { holdOnly, MAX_AMOUNT, monthlyFactor, PaymentPathsError, simulateKept } from '..';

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

describe("Dot's review of #1205 (B1b): exact ties, validated entry points", () => {
  /** An exact oracle for a rational growth: K x (n/d)^e, rounded half away from zero to the step, in BigInt. */
  function exactRational(K: number, n: bigint, d: bigint, e: number, step = 1n) {
    const num = BigInt(K) * n ** BigInt(e);
    const den = d ** BigInt(e) * step;
    return Number(((2n * num + den) / (2n * den)) * step);
  }
  const N9 = (rate: number) => 10n ** 9n + BigInt(Math.round(rate * 1e9));

  it('should round a true tie away from zero: 10 cents at an annual 0.05 for 12 months is 10.5, so 11', () => {
    expect(holdOnly(10, { basis: 'annual', rate: 0.05 }, 12, 'USD')).toBe(11);
    expect(holdOnly(1000, { basis: 'annual', rate: 0.05 }, 12, 'CLP')).toBe(1100); // 10 pesos → 10.5 → 11
    // A tie in a fraction of a year: 1.21^(6/12) is exactly 1.1, so 5 cents → 5.5 → 6.
    expect(holdOnly(5, { basis: 'annual', rate: 0.21 }, 6, 'USD')).toBe(6);
    // The neighbours just below and above a tie.
    expect(holdOnly(10, { basis: 'annual', rate: 0.049999999 }, 12, 'USD')).toBe(10);
    expect(holdOnly(10, { basis: 'annual', rate: 0.050000001 }, 12, 'USD')).toBe(11);
    expect(holdOnly(9, { basis: 'annual', rate: 0.05 }, 12, 'USD')).toBe(9); // 9.45
    expect(holdOnly(11, { basis: 'annual', rate: 0.05 }, 12, 'USD')).toBe(12); // 11.55
  });

  it('should round a liquid month exactly too: 10 cents at a monthly 0.05 becomes 11 (10.5)', () => {
    const r = simulateKept({
      kept: 10,
      buffer: 0,
      draws: [0],
      rate: { basis: 'monthly', rate: 0.05 },
      liquid: true,
      currency: 'USD',
    });
    expect(r.months[0].kept).toBe(11);
  });

  it('should equal an exact rational oracle for whole years and for monthly rates, ties included', () => {
    let seed = 777;
    const rand = (n: number) => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) % n;
    };
    let ties = 0;
    for (let i = 0; i < 600; i++) {
      // Rates in thousandths make ties common at small amounts.
      const rate = (rand(400) - 200) / 1000;
      const K = rand(4) === 0 ? rand(40) : rand(10_000_000);
      const years = rand(6);
      const want = exactRational(K, N9(rate), 10n ** 9n, years);
      if (
        (BigInt(K) * N9(rate) ** BigInt(years) * 2n) % 10n ** BigInt(9 * years) === 0n &&
        years > 0
      )
        ties++;
      expect(holdOnly(K, { basis: 'annual', rate }, years * 12, 'USD'), `annual case ${i}`).toBe(
        want
      );
      const months = rand(25);
      expect(holdOnly(K, { basis: 'monthly', rate }, months, 'USD'), `monthly case ${i}`).toBe(
        exactRational(K, N9(rate), 10n ** 9n, months)
      );
      expect(holdOnly(K * 100, { basis: 'annual', rate }, years * 12, 'CLP'), `CLP case ${i}`).toBe(
        exactRational(K * 100, N9(rate), 10n ** 9n, years, 100n)
      );
    }
    expect(ties).toBeGreaterThanOrEqual(3); // random cases met exact boundaries too
    // And 50 constructed ties: K = 500j (j odd) at an annual x/1000 (x odd) for one year is exactly j(1000 + x)/2,
    // a half-cent: each must round up, as the oracle does.
    for (let i = 0; i < 50; i++) {
      const j = 2 * rand(1000) + 1;
      const x = 2 * rand(200) - 199;
      const K = 500 * j;
      const exact = (j * (1000 + x)) / 2;
      expect(exact % 1, `tie ${i}`).toBe(0.5);
      expect(holdOnly(K, { basis: 'annual', rate: x / 1000 }, 12, 'USD'), `tie ${i}`).toBe(
        Math.ceil(exact)
      );
      expect(exactRational(K, N9(x / 1000), 10n ** 9n, 1)).toBe(Math.ceil(exact));
    }
  });

  it('should refuse every malformed call before any arithmetic', () => {
    const bad = (fn: () => unknown) => {
      try {
        fn();
      } catch (e) {
        return (e as PaymentPathsError).code;
      }
      return 'accepted';
    };
    const ok = {
      kept: 100,
      buffer: 100,
      draws: [10],
      rate: { basis: 'annual', rate: 0.05 },
      liquid: true,
      currency: 'USD',
    };
    expect(bad(() => monthlyFactor({ basis: 'garbage', rate: 0.05 } as never))).toBe(
      'invalidInput'
    );
    expect(bad(() => holdOnly(100, { basis: 'annual', rate: 0.05 }, 12, 'XXX' as never))).toBe(
      'invalidInput'
    );
    expect(
      bad(() => holdOnly(100, { basis: 'annual', rate: -0.9999999999999999 }, 12, 'USD'))
    ).toBe('outOfRange');
    expect(bad(() => holdOnly(100, null as never, 12, 'USD'))).toBe('invalidInput');
    expect(bad(() => simulateKept({ ...ok, liquid: 'yes' } as never))).toBe('invalidInput');
    expect(bad(() => simulateKept({ ...ok, draws: 'ten' } as never))).toBe('invalidInput');
    expect(bad(() => simulateKept({ ...ok, draws: [-1] } as never))).toBe('invalidAmount');
    expect(bad(() => simulateKept({ ...ok, currency: 'XXX' } as never))).toBe('invalidInput');
    expect(bad(() => simulateKept(ok as never))).toBe('accepted');
  });
});

describe("Dot's follow-up on #1205: bounded rounding at the extremes", () => {
  const timed = (fn: () => unknown) => {
    const t = performance.now();
    let out: unknown;
    try {
      out = fn();
    } catch (e) {
      out = (e as PaymentPathsError).code;
    }
    return { out, ms: performance.now() - t };
  };

  it('should refuse at once a valid input whose result leaves the safe range (a monthly 0.9 over 600 months)', () => {
    const r = timed(() => holdOnly(1, { basis: 'monthly', rate: 0.9 }, 600, 'USD'));
    expect(r.out).toBe('outOfRange');
    expect(r.ms).toBeLessThan(2000);
  });

  it('should finish fast at the ceiling and at the floor, in both bases, CLP included', () => {
    for (const [K, rate, currency, want] of [
      [MAX_AMOUNT, { basis: 'annual', rate: 1 }, 'USD', 'outOfRange'],
      [MAX_AMOUNT, { basis: 'monthly', rate: 1 }, 'CLP', 'outOfRange'],
      [1, { basis: 'annual', rate: 1 }, 'USD', 2 ** 50], // 2^(600/12) exactly
      [MAX_AMOUNT, { basis: 'monthly', rate: -0.999999999 }, 'USD', 0],
      [MAX_AMOUNT, { basis: 'annual', rate: -0.999999999 }, 'CLP', 0],
    ] as const) {
      const r = timed(() => holdOnly(K, rate as never, 600, currency));
      expect(r.out, JSON.stringify([K, rate, currency])).toBe(want);
      expect(r.ms, JSON.stringify([K, rate, currency])).toBeLessThan(2000);
    }
    // A liquid run at a high rate stops with outOfRange, never loops.
    const liquid = timed(() =>
      simulateKept({
        kept: MAX_AMOUNT,
        buffer: 0,
        draws: Array(600).fill(0),
        rate: { basis: 'monthly', rate: 1 },
        liquid: true,
        currency: 'USD',
      })
    );
    expect(liquid.out).toBe('outOfRange');
    expect(liquid.ms).toBeLessThan(5000);
  });
});
