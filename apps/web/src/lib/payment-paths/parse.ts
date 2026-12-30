/**
 * Money as people type it, for Payment Paths (plan L29 §2, docs #481 §4). Unlike the shared `parseAmountInput`,
 * blank means UNKNOWN (never 0), the decimals follow the currency (CLP whole only), and the value is built from the
 * digits as exact integer hundredths, never through a float. Separators follow the page's language, as on every tool
 * page (TOOL-NUMBERS-1): "1,234.56" in English, "1.234,56" in the other three.
 */
import type { SupportedLocale } from '@diboas/i18n/config';
import { HUNDREDTHS, inputDecimals, MAX_AMOUNT, type CurrencyCode } from './money';

export type ParsedMoney =
  | { readonly ok: true; readonly state: 'unknown' }
  | { readonly ok: true; readonly state: 'known'; readonly value: number }
  | { readonly ok: false; readonly reason: 'invalid' | 'tooPrecise' | 'tooLarge' };

const FIRST_GROUP = /^[1-9]\d{0,2}$/;
const NEXT_GROUP = /^\d{3}$/;

/** Reads `text` as an amount of `currency` written in `locale`, or says exactly why not. */
export function parseMoney(
  text: string,
  locale: SupportedLocale,
  currency: CurrencyCode
): ParsedMoney {
  const value = text.trim();
  if (value === '') return { ok: true, state: 'unknown' };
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
  const cents = (fraction ?? '').padEnd(2, '0');
  const hundredths = BigInt(digits) * BigInt(HUNDREDTHS) + BigInt(cents);
  if (hundredths > BigInt(MAX_AMOUNT)) return { ok: false, reason: 'tooLarge' };
  return { ok: true, state: 'known', value: Number(hundredths) };
}

/** Formats hundredths in `currency` for `locale`, with exactly the currency's decimals: never hides a cent. */
export function formatMoney(
  hundredths: number,
  locale: SupportedLocale,
  currency: CurrencyCode
): string {
  const digits = inputDecimals(currency);
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    currencyDisplay: 'code',
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(hundredths / HUNDREDTHS);
}
