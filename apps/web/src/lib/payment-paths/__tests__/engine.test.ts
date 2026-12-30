/**
 * The Payment Paths engine against docs #481 §5's reference cases and #480 Draft 02's fixtures, field by field, and
 * against an independent oracle written here (plain loops, not the engine's code) over seeded random schedules.
 * Amounts in the cases are major units; the engine works in hundredths.
 */
import { describe, expect, it } from 'vitest';
import {
  comparePaths,
  known,
  MAX_AMOUNT,
  PaymentPathsError,
  UNKNOWN,
  type Amount,
  type PathInput,
  type PaymentPathsInput,
} from '..';

const $ = (major: number) => Math.round(major * 100);
const k = (major: number) => known($(major));
const val = (a: Amount | null) =>
  a && a.state === 'known' ? a.value / 100 : a === null ? null : a.state;

const payNow = (price: number): PathInput => ({
  upfront: k(price),
  payment: k(0),
  months: 0,
  funding: { kind: 'startingMoney' },
});
const input = (
  o: Partial<PaymentPathsInput> & Pick<PaymentPathsInput, 'now' | 'overTime'>
): PaymentPathsInput => ({
  contract: 1,
  currency: 'USD',
  mode: 'purchase',
  available: k(6000),
  horizon: 12,
  ...o,
});

describe('docs #481 §5 reference cases', () => {
  const instalments = (funding: PathInput['funding']): PathInput => ({
    upfront: k(0),
    payment: k(550),
    months: 12,
    funding,
  });

  it('Purchase comparison: 6,000 now or 12 × 550 from income', () => {
    const r = comparePaths(input({ now: payNow(6000), overTime: instalments({ kind: 'income' }) }));
    expect([
      val(r.now.fullTotal),
      val(r.now.leftToday),
      val(r.now.incomeUsed),
      val(r.now.leftAtHorizon),
    ]).toEqual([6000, 0, 0, 0]);
    expect([
      val(r.overTime.fullTotal),
      val(r.overTime.paidToday),
      val(r.overTime.incomeUsed),
      val(r.overTime.leftAtHorizon),
    ]).toEqual([6600, 0, 6600, 6000]);
    expect(r.difference).toEqual({ basis: 'fullTerms', value: $(600) });
  });

  it('Same purchase, money only: 500 left after month 10, short by 50 in month 11, never negative', () => {
    const r = comparePaths(
      input({ now: payNow(6000), overTime: instalments({ kind: 'startingMoney' }) })
    );
    expect(r.overTime.series.at(-1)).toEqual({
      month: 10,
      fromStartingMoney: $(550),
      fromIncome: 0,
      left: $(500),
    });
    expect(r.overTime.firstShortfall).toEqual({ month: 11, gap: $(50) });
    expect(r.overTime.leftAtHorizon).toBeNull();
    expect(val(r.overTime.fullTotal)).toBe(6600);
    expect(r.overTime.series.every((row) => row.left >= 0)).toBe(true);
  });

  it('Mixed: 300 a month from income, 250 from the starting money', () => {
    const r = comparePaths(
      input({ now: payNow(6000), overTime: instalments({ kind: 'incomePerMonth', value: $(300) }) })
    );
    expect([val(r.overTime.incomeUsed), val(r.overTime.leftAtHorizon)]).toEqual([3600, 3000]);
  });

  it('Unequal horizons: 3,300 to month 6, the 6,600 total apart; nothing after month 12 at H = 14', () => {
    const six = comparePaths(
      input({ horizon: 6, now: payNow(6000), overTime: instalments({ kind: 'income' }) })
    );
    expect([val(six.overTime.costToHorizon), val(six.overTime.fullTotal)]).toEqual([3300, 6600]);
    const fourteen = comparePaths(
      input({ horizon: 14, now: payNow(6000), overTime: instalments({ kind: 'income' }) })
    );
    expect(val(fourteen.overTime.costToHorizon)).toBe(6600);
  });

  it('Extra: 1,000 down + 100 fee + 4 × 500 + a final 250 = 3,350; 6,900 left today, 4,650 at month 4', () => {
    const path: PathInput = {
      upfront: k(1100),
      payment: k(500),
      months: 4,
      funding: { kind: 'startingMoney' },
      extras: [{ amount: k(250), timing: { kind: 'month', month: 4 } }],
    };
    const r = comparePaths(
      input({ available: k(8000), horizon: 4, now: payNow(3000), overTime: path })
    );
    expect([
      val(r.overTime.fullTotal),
      val(r.overTime.costToHorizon),
      val(r.overTime.leftToday),
      val(r.overTime.leftAtHorizon),
    ]).toEqual([3350, 3350, 6900, 4650]);
    // The fee with an unknown date: timing unresolved, never 0, never counted twice.
    const untimed = comparePaths(
      input({
        available: k(8000),
        horizon: 4,
        now: payNow(3000),
        overTime: {
          ...path,
          upfront: k(1000),
          extras: [...path.extras!, { amount: k(100), timing: { kind: 'unknown' } }],
        },
      })
    );
    expect(untimed.overTime.flags.timingUnresolved).toBe(true);
    expect(val(untimed.overTime.leftAtHorizon)).toBe('unknown');
    expect(val(untimed.overTime.fullTotal)).toBe(3350);
    expect(untimed.difference).toEqual({ basis: 'fullTerms', value: $(350) });
  });

  it('Debt: settlement 3,800 now (1,200 left, 0 owed) or 10 × 450 (500 left, owed UNKNOWN unless confirmed)', () => {
    const debt = (end: PathInput['debtEnd']) =>
      comparePaths(
        input({
          mode: 'debt',
          available: k(5000),
          horizon: 10,
          now: { ...payNow(3800), debtEnd: { kind: 'settles' } },
          overTime: {
            upfront: k(0),
            payment: k(450),
            months: 10,
            funding: { kind: 'startingMoney' },
            debtEnd: end,
          },
        })
      );
    const r = debt({ kind: 'unknown' });
    expect([val(r.now.fullTotal), val(r.now.leftToday), val(r.now.debtLeft)]).toEqual([
      3800, 1200, 0,
    ]);
    expect([
      val(r.overTime.fullTotal),
      val(r.overTime.leftAtHorizon),
      val(r.overTime.debtLeft),
    ]).toEqual([4500, 500, 'unknown']);
    expect(val(debt({ kind: 'settles' }).overTime.debtLeft)).toBe(0);
  });

  it('Principal only: 1,000 owed, 10 × 100, 400 left at month 6; 11 × 100 is refused, not clamped', () => {
    const path = (months: number): PathInput => ({
      upfront: k(0),
      payment: k(100),
      months,
      funding: { kind: 'income' },
      debtEnd: { kind: 'principalOnly', balance: k(1000) },
    });
    const r = comparePaths(
      input({ mode: 'debt', available: k(0), horizon: 6, now: payNow(0), overTime: path(10) })
    );
    expect(val(r.overTime.debtLeft)).toBe(400);
    expect(() =>
      comparePaths(
        input({ mode: 'debt', available: k(0), horizon: 6, now: payNow(0), overTime: path(11) })
      )
    ).toThrow(PaymentPathsError);
  });

  it('Unknown data: an unknown starting amount is never 0; unknown funding keeps today and hides the horizon', () => {
    const noA = comparePaths(
      input({ available: UNKNOWN, now: payNow(6000), overTime: instalments({ kind: 'income' }) })
    );
    expect([
      val(noA.overTime.fullTotal),
      val(noA.overTime.leftToday),
      val(noA.overTime.leftAtHorizon),
    ]).toEqual([6600, 'unknown', 'unknown']);
    const noFunding = comparePaths(
      input({ now: payNow(6000), overTime: instalments({ kind: 'unknown' }) })
    );
    expect([
      val(noFunding.overTime.leftToday),
      val(noFunding.overTime.leftAtHorizon),
      val(noFunding.overTime.incomeUsed),
    ]).toEqual([6000, 'unknown', 'unknown']);
  });

  it('Cents: 10.01 now (2.33 left) or 0.01 + 3 × 3.34 = 10.03 (2.31 left); the difference is exactly 0.02', () => {
    const r = comparePaths(
      input({
        available: k(12.34),
        horizon: 3,
        now: payNow(10.01),
        overTime: {
          upfront: k(0.01),
          payment: k(3.34),
          months: 3,
          funding: { kind: 'startingMoney' },
        },
      })
    );
    expect([
      val(r.now.leftToday),
      val(r.overTime.fullTotal),
      val(r.overTime.leftAtHorizon),
    ]).toEqual([2.33, 10.03, 2.31]);
    expect(r.difference).toEqual({ basis: 'fullTerms', value: 2 });
  });
});

describe('docs #480 Draft 02 fixtures (provisional)', () => {
  it('Purchase: 9,000; 6,000 now or 2,000 + 10 × 450 = 6,500', () => {
    const over = (funding: PathInput['funding']): PathInput => ({
      upfront: k(2000),
      payment: k(450),
      months: 10,
      funding,
    });
    const a = comparePaths(
      input({
        available: k(9000),
        horizon: 10,
        now: payNow(6000),
        overTime: over({ kind: 'startingMoney' }),
      })
    );
    expect([
      val(a.now.leftToday),
      val(a.overTime.leftToday),
      val(a.now.leftAtHorizon),
      val(a.overTime.leftAtHorizon),
      val(a.overTime.fullTotal),
    ]).toEqual([3000, 7000, 3000, 2500, 6500]);
    const b = comparePaths(
      input({
        available: k(9000),
        horizon: 10,
        now: payNow(6000),
        overTime: over({ kind: 'income' }),
      })
    );
    expect([val(b.overTime.leftAtHorizon), val(b.overTime.incomeUsed)]).toEqual([7000, 4500]);
  });

  it('Debt: 9,000; settlement 3,600 or 10 × 420 = 4,200, both closing the debt', () => {
    const r = comparePaths(
      input({
        mode: 'debt',
        available: k(9000),
        horizon: 10,
        now: { ...payNow(3600), debtEnd: { kind: 'settles' } },
        overTime: {
          upfront: k(0),
          payment: k(420),
          months: 10,
          funding: { kind: 'startingMoney' },
          debtEnd: { kind: 'settles' },
        },
      })
    );
    expect([
      val(r.now.leftToday),
      val(r.overTime.leftToday),
      val(r.now.leftAtHorizon),
      val(r.overTime.leftAtHorizon),
    ]).toEqual([5400, 9000, 5400, 4800]);
    expect([val(r.now.debtLeft), val(r.overTime.debtLeft)]).toEqual([0, 0]);
  });
});

describe('refusals: unknown is never zero, nothing is clamped or guessed', () => {
  const ok = { now: payNow(10), overTime: payNow(10) };
  it('should refuse negative, fractional, out-of-range amounts and months', () => {
    for (const bad of [-1, 0.5, MAX_AMOUNT + 1, Number.NaN, Number.POSITIVE_INFINITY])
      expect(() => comparePaths(input({ ...ok, available: known(bad) }))).toThrow(
        PaymentPathsError
      );
    for (const h of [0, 601, 1.5])
      expect(() => comparePaths(input({ ...ok, horizon: h }))).toThrow(PaymentPathsError);
  });
  it('should take CLP in whole pesos only, and IDR and COP with two decimals', () => {
    expect(() => comparePaths(input({ ...ok, currency: 'CLP', available: known(1025) }))).toThrow(
      PaymentPathsError
    );
    expect(() =>
      comparePaths(input({ ...ok, currency: 'CLP', now: payNow(10), available: known(1000) }))
    ).not.toThrow();
    for (const c of ['IDR', 'COP'] as const)
      expect(() =>
        comparePaths(input({ ...ok, currency: c, available: known(125) }))
      ).not.toThrow();
    // Practice's 9-digit amounts.
    expect(() => comparePaths(input({ ...ok, available: known(999_999_999 * 100) }))).not.toThrow();
  });
  it('should refuse an income share above the payment and N = 0 with a payment; an unknown count without the repeat gives only today', () => {
    const p = (o: Partial<PathInput>): PathInput => ({
      upfront: k(0),
      payment: k(100),
      months: 3,
      funding: { kind: 'startingMoney' },
      ...o,
    });
    expect(() =>
      comparePaths(
        input({
          now: payNow(10),
          overTime: p({ funding: { kind: 'incomePerMonth', value: $(101) } }),
        })
      )
    ).toThrow(PaymentPathsError);
    // Dot's review of #1205, point 2: no schedule is implied, the comparison still answers what is known today.
    const partial = comparePaths(input({ now: payNow(10), overTime: p({ months: 'unknown' }) }));
    expect([
      val(partial.overTime.paidToday),
      val(partial.overTime.leftToday),
      val(partial.overTime.costToHorizon),
      val(partial.overTime.fullTotal),
      val(partial.overTime.leftAtHorizon),
      val(partial.overTime.incomeUsed),
      partial.overTime.flags.scheduleUnknown,
      partial.overTime.series.length,
    ]).toEqual([0, 6000, 'unknown', 'unknown', 'unknown', 'unknown', true, 0]);
    expect(partial.difference).toEqual({ basis: 'hidden', reason: 'incomplete' });
    expect(() => comparePaths(input({ now: payNow(10), overTime: p({ months: 0 }) }))).toThrow(
      PaymentPathsError
    );
    const assumed = comparePaths(
      input({
        horizon: 6,
        now: payNow(10),
        overTime: p({ months: 'unknown', repeatsConfirmed: true }),
      })
    );
    expect([
      val(assumed.overTime.costToHorizon),
      val(assumed.overTime.fullTotal),
      assumed.overTime.flags.periodAssumption,
    ]).toEqual([600, 'unknown', true]);
  });
  it('should never call a debt settled on a path with a gap', () => {
    const r = comparePaths(
      input({
        mode: 'debt',
        available: k(1000),
        horizon: 10,
        now: payNow(0),
        overTime: {
          upfront: k(0),
          payment: k(450),
          months: 10,
          funding: { kind: 'startingMoney' },
          debtEnd: { kind: 'settles' },
        },
      })
    );
    expect(r.overTime.firstShortfall).toEqual({ month: 3, gap: $(350) });
    expect(val(r.overTime.debtLeft)).toBe('unknown');
  });
  it('should report today as unfunded when the upfront payment exceeds the starting money', () => {
    const r = comparePaths(input({ available: k(100), now: payNow(150), overTime: payNow(10) }));
    expect([r.now.firstShortfall, r.now.leftToday, r.now.leftAtHorizon]).toEqual([
      { month: 0, gap: $(50) },
      null,
      null,
    ]);
  });
});

describe('an independent oracle over seeded random schedules', () => {
  /** Plain month-by-month bookkeeping, written without the engine. */
  function oracle(A: number, C0: number, p: number, N: number, share: number, H: number) {
    let left = A - C0;
    if (left < 0)
      return {
        cost: C0 + p * Math.min(N, H),
        income: share * Math.min(N, H),
        left: null,
        short: 0,
      };
    for (let t = 1; t <= H; t++) {
      const pay = t <= N ? p : 0;
      const fromIncome = t <= N ? share : 0;
      if (pay - fromIncome > left)
        return {
          cost: C0 + p * Math.min(N, H),
          income: share * Math.min(N, H),
          left: null,
          short: t,
        };
      left -= pay - fromIncome;
    }
    return { cost: C0 + p * Math.min(N, H), income: share * Math.min(N, H), left, short: null };
  }
  // mulberry32: exact 32-bit integer steps (Math.imul), unlike a float LCG that leaves the safe range (Dot, point 4).
  let seed = 20261230;
  const rand = (n: number) => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) % n;
  };

  it('should agree on cost, income, money left and the first shortfall in 2,000 cases', () => {
    const spread = { N: new Set<number>(), H: new Set<number>(), odd: 0 };
    for (let i = 0; i < 2000; i++) {
      const [A, C0, p] = [rand(2_000_000), rand(500_000), rand(100_000)];
      const N = 1 + rand(60);
      const H = 1 + rand(72);
      const share = rand(3) === 0 ? 0 : rand(3) === 1 ? p : rand(p + 1);
      spread.N.add(N);
      spread.H.add(H);
      if ((A | C0 | p) & 1) spread.odd++;
      const r = comparePaths(
        input({
          available: known(A),
          horizon: H,
          now: payNow(0),
          overTime: {
            upfront: known(C0),
            payment: known(p),
            months: N,
            funding:
              share === 0 ? { kind: 'startingMoney' } : { kind: 'incomePerMonth', value: share },
          },
        })
      );
      const o = oracle(A, C0, p, N, share, H);
      const got = r.overTime;
      expect(got.costToHorizon, `case ${i}`).toEqual(known(o.cost));
      expect(got.incomeUsed, `case ${i}`).toEqual(known(o.income));
      expect(
        got.leftAtHorizon === null ? null : (got.leftAtHorizon as { value: number }).value,
        `case ${i}`
      ).toBe(o.left);
      expect(got.firstShortfall?.month ?? null, `case ${i}`).toBe(o.short === 0 ? 0 : o.short);
    }
    // The spread the count claims: nearly every month count and horizon, and odd cents throughout.
    expect(spread.N.size).toBeGreaterThanOrEqual(58);
    expect(spread.H.size).toBeGreaterThanOrEqual(68);
    expect(spread.odd).toBeGreaterThan(1500);
  });
});

describe("Dot's review of #1205 (B1a)", () => {
  it('point 1: should refuse an invalid currency, mode, funding kind, amount state, provenance, timing or debt end', () => {
    const base = input({ now: payNow(10), overTime: payNow(10) });
    const bad: unknown[] = [
      { ...base, currency: 'XXX' },
      { ...base, mode: 'other' },
      { ...base, contract: 2 },
      { ...base, now: { ...base.now, funding: { kind: 'bad' } } },
      { ...base, available: { state: 'maybe' } },
      { ...base, available: { state: 'known', value: 1, provenance: 'guessed' } },
      { ...base, available: { state: 'known', value: '1', provenance: 'quoted' } },
      { ...base, now: { ...base.now, extras: [{ amount: k(1), timing: { kind: 'someday' } }] } },
      { ...base, now: { ...base.now, extras: [{ amount: k(1), timing: { kind: 'month' } }] } },
      {
        ...base,
        now: {
          ...base.now,
          extras: [{ amount: k(1), timing: { kind: 'unknown' }, fundedBy: 'friend' }],
        },
      },
      { ...base, mode: 'debt', now: { ...base.now, debtEnd: { kind: 'forgiven' } } },
      { ...base, now: { ...base.now, repeatsConfirmed: 'yes' } },
      null,
      'input',
    ];
    for (const [i, b] of bad.entries()) {
      let code = '';
      try {
        comparePaths(b);
      } catch (e) {
        code = (e as PaymentPathsError).code;
      }
      expect(code, `case ${i}`).toBe('invalidInput');
    }
  });

  it('point 2: should leave an excluded fee out of every total and say so, never hide the known costs', () => {
    const r = comparePaths(
      input({
        available: k(8000),
        horizon: 4,
        now: payNow(3000),
        overTime: {
          upfront: k(1000),
          payment: k(500),
          months: 4,
          funding: { kind: 'startingMoney' },
          extras: [{ amount: { state: 'excluded' }, timing: { kind: 'month', month: 2 } }],
        },
      })
    );
    expect([
      val(r.overTime.costToHorizon),
      val(r.overTime.fullTotal),
      val(r.overTime.leftAtHorizon),
    ]).toEqual([3000, 3000, 5000]);
    expect([r.overTime.flags.excludesCosts, r.overTime.excluded.length]).toEqual([true, 1]);
  });

  it('point 2: should hide the cost to the horizon for an unknown fee within it, but not for one after it', () => {
    const fee = (month: number) =>
      comparePaths(
        input({
          available: k(8000),
          horizon: 4,
          now: payNow(3000),
          overTime: {
            upfront: k(1000),
            payment: k(500),
            months: 4,
            funding: { kind: 'startingMoney' },
            extras: [{ amount: UNKNOWN, timing: { kind: 'month', month } }],
          },
        })
      ).overTime;
    const within = fee(3);
    expect([val(within.costToHorizon), val(within.fullTotal), val(within.leftAtHorizon)]).toEqual([
      'unknown',
      'unknown',
      'unknown',
    ]);
    const after = fee(6);
    expect([val(after.costToHorizon), val(after.fullTotal), val(after.leftAtHorizon)]).toEqual([
      3000,
      'unknown',
      5000,
    ]);
  });

  it('point 3: should not call a debt settled before a required final payment after the horizon is funded', () => {
    const debt = (horizon: number, available = 5000) =>
      comparePaths(
        input({
          mode: 'debt',
          available: k(available),
          horizon,
          now: payNow(0),
          overTime: {
            upfront: k(0),
            payment: k(450),
            months: 2,
            funding: { kind: 'startingMoney' },
            extras: [{ amount: k(100), timing: { kind: 'month', month: 3 } }],
            debtEnd: { kind: 'settles' },
          },
        })
      ).overTime;
    expect(val(debt(2).debtLeft)).toBe('unknown');
    expect(val(debt(3).debtLeft)).toBe(0);
    expect([debt(3, 950).firstShortfall, val(debt(3, 950).debtLeft)]).toEqual([
      { month: 3, gap: $(50) },
      'unknown',
    ]);
    // An excluded or undated payment also keeps the closure unknown.
    const undated = comparePaths(
      input({
        mode: 'debt',
        available: k(5000),
        horizon: 3,
        now: payNow(0),
        overTime: {
          upfront: k(0),
          payment: k(450),
          months: 2,
          funding: { kind: 'startingMoney' },
          extras: [{ amount: k(100), timing: { kind: 'unknown' } }],
          debtEnd: { kind: 'settles' },
        },
      })
    ).overTime;
    expect(val(undated.debtLeft)).toBe('unknown');
  });

  it('point 4: should run the same rules in all 16 currencies and at the ceilings without losing a cent', () => {
    for (const currency of [
      'ARS',
      'AUD',
      'BRL',
      'CAD',
      'CHF',
      'CLP',
      'COP',
      'EUR',
      'GBP',
      'IDR',
      'INR',
      'MXN',
      'NZD',
      'SGD',
      'USD',
      'ZAR',
    ] as const) {
      const r = comparePaths(
        input({
          currency,
          available: k(9000),
          horizon: 10,
          now: payNow(6000),
          overTime: {
            upfront: k(2000),
            payment: k(450),
            months: 10,
            funding: { kind: 'startingMoney' },
          },
        })
      );
      expect([val(r.overTime.fullTotal), val(r.overTime.leftAtHorizon)], currency).toEqual([
        6500, 2500,
      ]);
    }
    // Near the ceiling: 100bn now vs 600 payments, every sum still exact.
    const big = 100_000_000_000;
    const r = comparePaths(
      input({
        available: k(big),
        horizon: 600,
        now: payNow(big),
        overTime: {
          upfront: k(0),
          payment: known(16_666_666_666),
          months: 600,
          funding: { kind: 'startingMoney' },
        },
      })
    );
    expect(r.overTime.fullTotal).toEqual(known(16_666_666_666 * 600));
    expect(r.difference).toEqual({ basis: 'fullTerms', value: 16_666_666_666 * 600 - big * 100 });
  });
});

describe("Dot's review of #1205 (B1b): principal-only debt", () => {
  it('should refuse extra costs on a principal-only path instead of leaving them out of the debt left', () => {
    let code = '';
    try {
      comparePaths(
        input({
          mode: 'debt',
          available: k(5000),
          horizon: 6,
          now: payNow(0),
          overTime: {
            upfront: k(0),
            payment: k(100),
            months: 10,
            funding: { kind: 'income' },
            extras: [{ amount: k(50), timing: { kind: 'month', month: 2 } }],
            debtEnd: { kind: 'principalOnly', balance: k(1000) },
          },
        })
      );
    } catch (e) {
      code = (e as PaymentPathsError).code;
    }
    expect(code).toBe('contradiction');
  });
});
