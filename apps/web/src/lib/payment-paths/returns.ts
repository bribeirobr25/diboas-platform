/**
 * The return illustration, engine only (plan L29 §2 and §3, docs #481 §5): for Practice later, never shown by the
 * public tool v1 (owner decision C). A caller-supplied rate on one basis; no catalogue or market data here.
 *
 * Arithmetic in BigInt fixed point (36 decimals), so a result is exact to far below a hundredth before its one
 * rounding: hold-only once at the end, liquid at each month end (half away from zero, never a negative zero). CLP
 * results round to whole pesos (multiples of 100 hundredths).
 */
import { checkAmount, checkMonths, PaymentPathsError, type CurrencyCode } from './money';

/** An effective annual rate, or a monthly one, never both; a decimal fraction (0.05), strictly above −1 and at most 1. */
export type ReturnRate = { readonly basis: 'annual' | 'monthly'; readonly rate: number };

const SCALE = 10n ** 36n;
const RATE_DECIMALS = 9;
const RATE_UNIT = 10n ** BigInt(RATE_DECIMALS);

/** The rate as an exact rational over 10^9; more than nine decimals, or out of bounds, is an error. */
function rateParts(r: ReturnRate): bigint {
  if (!Number.isFinite(r.rate) || r.rate <= -1 || r.rate > 1)
    throw new PaymentPathsError('outOfRange', 'a rate must be above −1 and at most 1');
  const scaled = Math.round(r.rate * 10 ** RATE_DECIMALS);
  if (Math.abs(scaled / 10 ** RATE_DECIMALS - r.rate) > 1e-15)
    throw new PaymentPathsError('outOfRange', 'a rate takes at most nine decimals');
  return BigInt(scaled);
}

/** The integer n-th root of a (floor), by Newton's method. */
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

/** The monthly growth factor in fixed point (SCALE = 1). */
export function monthlyFactor(r: ReturnRate): bigint {
  const base = ((RATE_UNIT + rateParts(r)) * SCALE) / RATE_UNIT; // 1 + r, fixed point
  if (r.basis === 'monthly') return base;
  return nthRoot(base * SCALE ** 11n, 12); // (1 + r)^(1/12)
}

function powFixed(f: bigint, n: number): bigint {
  let result = SCALE;
  let b = f;
  for (let e = n; e > 0; e >>= 1) {
    if (e & 1) result = (result * b) / SCALE;
    b = (b * b) / SCALE;
  }
  return result;
}

/** Rounds a fixed-point amount of hundredths half away from zero, to the hundredth or (CLP) to whole pesos. */
function roundTo(amountFixed: bigint, currency: CurrencyCode): number {
  const step = currency === 'CLP' ? 100n * SCALE : SCALE;
  const neg = amountFixed < 0n;
  const abs = neg ? -amountFixed : amountFixed;
  const units = (abs + step / 2n) / step;
  const value = Number(units * (step / SCALE));
  if (!Number.isSafeInteger(value))
    throw new PaymentPathsError('outOfRange', 'a result left the safe range');
  return neg && value !== 0 ? -value : value; // never a negative zero
}

/** What K becomes after `months` untouched at the rate: the closed form, rounded once. */
export function holdOnly(
  K: number,
  rate: ReturnRate,
  months: number,
  currency: CurrencyCode
): number {
  checkAmount(K, currency, 'kept amount');
  checkMonths(months, 'months', true);
  return roundTo(BigInt(K) * powFixed(monthlyFactor(rate), months), currency);
}

export interface ReturnMonth {
  readonly month: number;
  readonly kept: number;
  readonly buffer: number;
  readonly withdrawnFromKept: number;
}

/**
 * Starting money split into a kept amount K and a buffer B, drawn on month by month. Liquid: the month's return on K
 * first, then the draw from B, then from K. Locked: K cannot be drawn (paper value only), so the draw comes from B.
 * The simulation stops at the first shortfall; a negative K never compounds.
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
  const { draws, rate, liquid, currency } = args;
  checkAmount(args.kept, currency, 'kept amount');
  checkAmount(args.buffer, currency, 'buffer');
  checkMonths(draws.length, 'months', true);
  const f = monthlyFactor(rate);
  let K = args.kept;
  let B = args.buffer;
  const months: ReturnMonth[] = [];
  for (const [i, raw] of draws.entries()) {
    const draw = checkAmount(raw, currency, `draw ${i + 1}`);
    K = roundTo(BigInt(K) * f, currency);
    const fromBuffer = Math.min(B, draw);
    B -= fromBuffer;
    let rest = draw - fromBuffer;
    let withdrawnFromKept = 0;
    if (rest > 0 && liquid) {
      withdrawnFromKept = Math.min(K, rest);
      K -= withdrawnFromKept;
      rest -= withdrawnFromKept;
    }
    if (rest > 0) return { months, shortfall: { month: i + 1, gap: rest } };
    months.push({ month: i + 1, kept: K, buffer: B, withdrawnFromKept });
  }
  return { months, shortfall: null };
}
