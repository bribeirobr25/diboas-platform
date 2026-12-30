/**
 * The return illustration, engine only (plan L29 §2 and §3, docs #481 §5): for Practice later, never shown by the
 * public tool v1 (owner decision C). A caller-supplied rate on one basis; no catalogue or market data here.
 *
 * Arithmetic in BigInt fixed point (36 decimals), so a result is exact to far below a hundredth before its one
 * rounding: hold-only once at the end, liquid at each month end (half away from zero, never a negative zero). CLP
 * results round to whole pesos (multiples of 100 hundredths).
 */
import {
  checkAmount,
  checkMonths,
  CURRENCIES,
  PaymentPathsError,
  type CurrencyCode,
} from './money';

/** An effective annual rate, or a monthly one, never both; a decimal fraction (0.05), strictly above −1 and at most 1. */
export type ReturnRate = { readonly basis: 'annual' | 'monthly'; readonly rate: number };

const SCALE = 10n ** 36n;
const RATE_DECIMALS = 9;
const RATE_UNIT = 10n ** BigInt(RATE_DECIMALS);

const invalid = (what: string): never => {
  throw new PaymentPathsError('invalidInput', what);
};

/**
 * The growth as an exact rational n/d (d = 10^9) and the root q of its exponent: 12 for an annual rate (applied per
 * month as (n/d)^(1/12)), 1 for a monthly one. Validated before any arithmetic (Dot's review of #1205): a basis other
 * than annual or monthly, a non-number, more than nine decimals, or a value that is −1 or below once read (so
 * −0.9999999999999999, which reads as −1) is refused.
 */
function growth(r: unknown): { n: bigint; d: bigint; q: 1 | 12 } {
  if (typeof r !== 'object' || r === null) return invalid('a rate must be an object');
  const { basis, rate } = r as { basis?: unknown; rate?: unknown };
  if (basis !== 'annual' && basis !== 'monthly')
    return invalid('a rate basis must be annual or monthly');
  if (typeof rate !== 'number' || !Number.isFinite(rate))
    return invalid('a rate must be a finite number');
  const scaled = Math.round(rate * 10 ** RATE_DECIMALS);
  if (Math.abs(scaled / 10 ** RATE_DECIMALS - rate) > 1e-15)
    throw new PaymentPathsError('outOfRange', 'a rate takes at most nine decimals');
  const r9 = BigInt(scaled);
  if (r9 <= -RATE_UNIT || r9 > RATE_UNIT)
    throw new PaymentPathsError('outOfRange', 'a rate must be above −1 and at most 1');
  return { n: RATE_UNIT + r9, d: RATE_UNIT, q: basis === 'annual' ? 12 : 1 };
}

const isCurrency = (c: unknown): c is CurrencyCode =>
  typeof c === 'string' && (CURRENCIES as readonly string[]).includes(c);
function checkCurrency(c: unknown): CurrencyCode {
  return isCurrency(c) ? c : invalid('an unknown currency');
}

/** The integer n-th root of a (floor), by Newton's method: only a starting estimate, never the decision. */
function nthRoot(a: bigint, n: number): bigint {
  if (a === 0n) return 0n;
  const N = BigInt(n);
  let x = 1n << BigInt(Math.ceil(a.toString(2).length / n) + 1); // above the root
  for (;;) {
    const y = ((N - 1n) * x + a / x ** (N - 1n)) / N;
    if (y >= x) return x;
    x = y;
  }
}

/** The monthly growth factor in fixed point (SCALE = 1), an estimate to within 10^-36. */
export function monthlyFactor(r: ReturnRate): bigint {
  const { n, d, q } = growth(r);
  const base = (n * SCALE) / d;
  return q === 1 ? base : nthRoot(base * SCALE ** 11n, 12);
}

/**
 * K x (n/d)^(p/q), rounded half away from zero to the step (1 hundredth, or 100 for CLP), decided EXACTLY: the true
 * value v reaches the boundary s(2u+1)/2 if and only if (2K)^q n^p >= (s(2u+1))^q d^p, all in BigInt. A result beyond
 * the safe range is refused first; the result is then found by a bounded binary search on that predicate (at most
 * about 53 steps). No approximate value takes part in the decision, so a tie is never lost to a factor a hair below
 * its exact value (Dot's counterexample: 10 cents at an annual 0.05 for 12 months is exactly 10.5, so 11).
 */
function roundGrowth(
  K: number,
  g: { n: bigint; d: bigint; q: 1 | 12 },
  p: number,
  currency: CurrencyCode
): number {
  const s = currency === 'CLP' ? 100n : 1n;
  const q = BigInt(g.q);
  const lhs = (2n * BigInt(K)) ** q * g.n ** BigInt(p);
  const dp = g.d ** BigInt(p);
  /** v >= s(u + 1/2), exactly. */
  const reaches = (u: bigint) => lhs >= (s * (2n * u + 1n)) ** q * dp;
  // First, exactly: a result beyond the safe range is refused at once (Dot's review of #1205: a monthly 0.9 over
  // 600 months must not loop on an underestimate 115 digits short; the check comes before any search).
  const top = BigInt(Number.MAX_SAFE_INTEGER) / s;
  if (reaches(top)) throw new PaymentPathsError('outOfRange', 'a result left the safe range');
  // Then a bounded binary search with the exact predicate: the result is the smallest u with v < s(u + 1/2).
  let lo = 0n;
  let hi = top;
  while (lo < hi) {
    const mid = (lo + hi) / 2n;
    if (reaches(mid)) lo = mid + 1n;
    else hi = mid;
  }
  return Number(lo * s);
}

/** What K becomes after `months` untouched at the rate: the closed form, rounded once, exactly. */
export function holdOnly(
  K: number,
  rate: ReturnRate,
  months: number,
  currency: CurrencyCode
): number {
  const g = growth(rate);
  const c = checkCurrency(currency);
  checkAmount(K, c, 'kept amount');
  checkMonths(months, 'months', true);
  return roundGrowth(K, g, months, c);
}

export interface ReturnMonth {
  readonly month: number;
  readonly kept: number;
  readonly buffer: number;
  readonly withdrawnFromKept: number;
}

/**
 * Starting money split into a kept amount K and a buffer B, drawn on month by month. Liquid: the month's return on K
 * first (rounded exactly, as above), then the draw from B, then from K. Locked: K cannot be drawn (paper value only),
 * so the draw comes from B. The simulation stops at the first shortfall; a negative K never compounds.
 */
export function simulateKept(args: {
  readonly kept: number;
  readonly buffer: number;
  readonly draws: readonly number[];
  readonly rate: ReturnRate;
  readonly liquid: boolean;
  readonly currency: CurrencyCode;
}): {
  readonly months: readonly ReturnMonth[];
  readonly shortfall: { month: number; gap: number } | null;
} {
  if (typeof args !== 'object' || args === null) return invalid('the arguments must be an object');
  const g = growth(args.rate);
  const currency = checkCurrency(args.currency);
  if (typeof args.liquid !== 'boolean') return invalid('liquid must be true or false');
  if (!Array.isArray(args.draws)) return invalid('draws must be a list');
  checkAmount(args.kept, currency, 'kept amount');
  checkAmount(args.buffer, currency, 'buffer');
  checkMonths(args.draws.length, 'months', true);
  const draws = args.draws.map((d, i) => checkAmount(d, currency, `draw ${i + 1}`));
  let K = args.kept;
  let B = args.buffer;
  const months: ReturnMonth[] = [];
  for (const [i, draw] of draws.entries()) {
    K = roundGrowth(K, g, 1, currency);
    const fromBuffer = Math.min(B, draw);
    B -= fromBuffer;
    let rest = draw - fromBuffer;
    let withdrawnFromKept = 0;
    if (rest > 0 && args.liquid) {
      withdrawnFromKept = Math.min(K, rest);
      K -= withdrawnFromKept;
      rest -= withdrawnFromKept;
    }
    if (rest > 0) return { months, shortfall: { month: i + 1, gap: rest } };
    months.push({ month: i + 1, kept: K, buffer: B, withdrawnFromKept });
  }
  return { months, shortfall: null };
}
