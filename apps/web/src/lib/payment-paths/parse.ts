/**
 * Money as people type it, for Payment Paths (plan L29 §2, docs #481 §4). Unlike the shared `parseAmountInput`,
 * blank means UNKNOWN (never 0), the decimals follow the currency (CLP whole only), and the value is built from the
 * digits as exact integer hundredths, never through a float. Separators follow the page's language, as on every tool
 * page (TOOL-NUMBERS-1): "1,234.56" in English, "1.234,56" in the other three.
 */
import type { SupportedLocale } from '@diboas/i18n/config';
import {
  CURRENCIES,
  HUNDREDTHS,
  inputDecimals,
  MAX_AMOUNT,
  PaymentPathsError,
  type CurrencyCode,
} from './money';

export type ParsedMoney =
  | { readonly ok: true; readonly state: 'unknown' }
  | { readonly ok: true; readonly state: 'known'; readonly value: number }
  | { readonly ok: false; readonly reason: 'invalid' | 'tooPrecise' | 'tooLarge' };

const FIRST_GROUP = /^[1-9]\d{0,2}$/;
const NEXT_GROUP = /^\d{3}$/;

/** Reads `text` as an amount of `currency` written in `locale`, or says exactly why not. */
const LOCALES = ['en', 'pt-BR', 'es', 'de'] as const;

/** A wrong language or currency at runtime is refused, never read with a guessed grammar (Dot's review of #1205). */
function checkFormat(locale: unknown, currency: unknown): void {
  if (!(LOCALES as readonly unknown[]).includes(locale))
    throw new PaymentPathsError('invalidInput', 'an unknown language');
  if (!(CURRENCIES as readonly unknown[]).includes(currency))
    throw new PaymentPathsError('invalidInput', 'an unknown currency');
}

/** Longer than any valid amount can be written (100,000,000,000.00 grouped is 18 characters). */
const MAX_LENGTH = 24;

export function parseMoney(
  text: string,
  locale: SupportedLocale,
  currency: CurrencyCode
): ParsedMoney {
  checkFormat(locale, currency);
  if (typeof text !== 'string')
    throw new PaymentPathsError('invalidInput', 'the text must be a string');
  const value = text.trim();
  if (value === '') return { ok: true, state: 'unknown' };
  if (value.length > MAX_LENGTH) return { ok: false, reason: 'tooLarge' };
  // Digits and the two separators only: no sign, exponent, space inside, letter, NaN or Infinity.
  if (!/^[\d.,]+$/.test(value)) return { ok: false, reason: 'invalid' };
  const [group, decimal] = locale === 'en' ? [',', '.'] : ['.', ','];
  const [whole, fraction, ...rest] = value.split(decimal);
  if (rest.length > 0) return { ok: false, reason: 'invalid' };
  if (fraction !== undefined) {
    if (!/^\d+$/.test(fraction)) return { ok: false, reason: 'invalid' };
    if (fraction.length > inputDecimals(currency)) return { ok: false, reason: 'tooPrecise' };
  }
  const [first, ...next] = (whole === '' ? '0' : whole).split(group);
  if (next.length > 0 && !(FIRST_GROUP.test(first) && next.every((part) => NEXT_GROUP.test(part))))
    return { ok: false, reason: 'invalid' };
  const digits = [first, ...next].join('');
  if (!/^\d+$/.test(digits)) return { ok: false, reason: 'invalid' };
  // "007" is ambiguous: a leading zero only stands alone ("0", "0.50").
  if (digits.length > 1 && digits.startsWith('0')) return { ok: false, reason: 'invalid' };
  const cents = (fraction ?? '').padEnd(2, '0');
  const hundredths = BigInt(digits) * BigInt(HUNDREDTHS) + BigInt(cents);
  if (hundredths > BigInt(MAX_AMOUNT)) return { ok: false, reason: 'tooLarge' };
  return { ok: true, state: 'known', value: Number(hundredths) };
}

/**
 * Formats hundredths in `currency` for `locale`, with exactly the currency's decimals: never hides a cent. The number
 * is handed to Intl as an exact decimal string built from the integer digits, never divided through a float, so even
 * the largest safe integer keeps its last cent; a negative difference keeps its sign.
 */
export function formatMoney(
  hundredths: number,
  locale: SupportedLocale,
  currency: CurrencyCode
): string {
  checkFormat(locale, currency);
  if (!Number.isSafeInteger(hundredths))
    throw new PaymentPathsError('invalidAmount', 'an amount must be a whole number of hundredths');
  const digits = inputDecimals(currency);
  const big = BigInt(hundredths);
  const abs = big < 0n ? -big : big;
  const exact = `${big < 0n ? '-' : ''}${abs / 100n}.${String(abs % 100n).padStart(2, '0')}`;
  // Intl formats a decimal string exactly (ECMA-402 NumberFormat v3); the type still says number.
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    currencyDisplay: 'code',
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(exact as unknown as number);
}
