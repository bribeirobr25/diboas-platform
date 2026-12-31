/**
 * Money for Payment Paths (plan L29 §2, docs #481 §4): every amount is an integer of hundredths of its currency's
 * major unit, for all 16 currencies alike (CLP included: whole pesos are stored as multiples of 100). Unknown is never
 * zero, and no limit is ever clamped: a value outside the bounds is an error.
 */

/** The 16 currencies Practice supports (#307/#341), shared by the public tool: arithmetic only, no FX. */
export const CURRENCIES = [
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
] as const;
export type CurrencyCode = (typeof CURRENCIES)[number];

/** Decimals a currency's input accepts: CLP whole pesos only; the other fifteen, IDR and COP included, two. */
export function inputDecimals(currency: CurrencyCode): 0 | 2 {
  return currency === 'CLP' ? 0 : 2;
}

/** One major unit in hundredths. */
export const HUNDREDTHS = 100;
/** The engine and public ceiling for any amount: 100,000,000,000 major units (owner decision C). */
export const MAX_AMOUNT = 100_000_000_000 * HUNDREDTHS;
/** The longest schedule or horizon, in months (owner decision C). */
export const MAX_MONTHS = 600;

/** Where an amount comes from; anything not quoted is marked on the page. */
export type Provenance = 'quoted' | 'illustrative' | 'estimated';

/** An amount and its state: a known value, unknown (never 0), or excluded from the comparison. */
export type Amount =
  | { readonly state: 'known'; readonly value: number; readonly provenance: Provenance }
  | { readonly state: 'unknown' }
  | { readonly state: 'excluded' };

export const UNKNOWN: Amount = { state: 'unknown' };
export const known = (value: number, provenance: Provenance = 'illustrative'): Amount => ({
  state: 'known',
  value,
  provenance,
});
export const isKnown = (a: Amount): a is Extract<Amount, { state: 'known' }> => a.state === 'known';

/** A typed refusal: the engine never guesses, clamps or reinterprets. */
export class PaymentPathsError extends Error {
  constructor(
    readonly code:
      | 'invalidInput'
      | 'outOfRange'
      | 'invalidAmount'
      | 'invalidMonths'
      | 'contradiction'
      | 'overpayment',
    message: string
  ) {
    super(message);
    this.name = 'PaymentPathsError';
  }
}

/** A valid amount in hundredths: an integer from 0 to the ceiling (a fraction for CLP is rejected too). */
export function checkAmount(value: number, currency: CurrencyCode, what: string): number {
  if (!Number.isSafeInteger(value) || value < 0)
    throw new PaymentPathsError(
      'invalidAmount',
      `${what}: not a whole, non-negative number of hundredths`
    );
  if (value > MAX_AMOUNT) throw new PaymentPathsError('outOfRange', `${what}: above the ceiling`);
  if (inputDecimals(currency) === 0 && value % HUNDREDTHS !== 0)
    throw new PaymentPathsError('invalidAmount', `${what}: ${currency} takes whole amounts only`);
  return value;
}

/** A valid month count, 1 to 600 (0 allowed where a path has no schedule). */
export function checkMonths(value: number, what: string, allowZero = false): number {
  if (!Number.isInteger(value) || value < (allowZero ? 0 : 1) || value > MAX_MONTHS)
    throw new PaymentPathsError(
      'invalidMonths',
      `${what}: ${allowZero ? 0 : 1} to ${MAX_MONTHS} months`
    );
  return value;
}

/** Sum and product that refuse to leave the safe-integer range instead of losing cents. */
export function add(...values: number[]): number {
  const total = values.reduce((a, b) => a + b, 0);
  if (!Number.isSafeInteger(total))
    throw new PaymentPathsError('outOfRange', 'a sum left the safe range');
  return total;
}
export function times(value: number, count: number): number {
  const total = value * count;
  if (!Number.isSafeInteger(total))
    throw new PaymentPathsError('outOfRange', 'a product left the safe range');
  return total;
}
