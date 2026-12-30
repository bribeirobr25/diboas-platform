/**
 * Payment Paths' money parser and formatter (docs #481 §4, plan L29 §2): blank is unknown, decimals follow the
 * currency, separators follow the language, the value is exact hundredths, and nothing is coerced.
 */
import { describe, expect, it } from 'vitest';
import { CURRENCIES, MAX_AMOUNT } from '../money';
import { formatMoney, parseMoney } from '../parse';

const v = (
  text: string,
  locale: 'en' | 'pt-BR' | 'es' | 'de' = 'en',
  currency: (typeof CURRENCIES)[number] = 'USD'
) => parseMoney(text, locale, currency);

describe('parseMoney', () => {
  it('should read blank as unknown, never 0, and a written 0 as a known 0', () => {
    expect(v('')).toEqual({ ok: true, state: 'unknown' });
    expect(v('   ')).toEqual({ ok: true, state: 'unknown' });
    expect(v('0')).toEqual({ ok: true, state: 'known', value: 0 });
  });

  it('should read each language with its own separators, as exact hundredths', () => {
    expect(v('1,234.56', 'en')).toEqual({ ok: true, state: 'known', value: 123456 });
    for (const l of ['pt-BR', 'es', 'de'] as const)
      expect(v('1.234,56', l), l).toEqual({ ok: true, state: 'known', value: 123456 });
    expect(v('.5')).toEqual({ ok: true, state: 'known', value: 50 });
    expect(v('12.3')).toEqual({ ok: true, state: 'known', value: 1230 });
    // Exact well beyond float trouble: 0.1 + 0.2 style amounts and Practice's 9-digit amounts.
    expect(v('0.29')).toEqual({ ok: true, state: 'known', value: 29 });
    expect(v('999,999,999.99')).toEqual({ ok: true, state: 'known', value: 99_999_999_999 });
  });

  it('should take CLP in whole pesos only, and IDR and COP with up to two decimals', () => {
    expect(v('1.000', 'es', 'CLP')).toEqual({ ok: true, state: 'known', value: 100_000 });
    expect(v('1.000,25', 'es', 'CLP')).toEqual({ ok: false, reason: 'tooPrecise' });
    expect(v('10.5', 'en', 'CLP')).toEqual({ ok: false, reason: 'tooPrecise' });
    for (const c of ['IDR', 'COP'] as const) {
      expect(v('1.25', 'en', c), c).toEqual({ ok: true, state: 'known', value: 125 });
      expect(v('1.255', 'en', c), c).toEqual({ ok: false, reason: 'tooPrecise' });
    }
  });

  it('should refuse signs, exponents, letters, stray or misplaced separators, and anything above the ceiling', () => {
    for (const bad of [
      '-5',
      '+5',
      '1e3',
      'NaN',
      'Infinity',
      '5 000',
      '5 USD',
      '1,23.4',
      '12,34,567',
      '1.2.3',
      '1,234,56',
      ',',
      '0x10',
      '١٢٣',
    ])
      expect(v(bad), bad).toEqual({ ok: false, reason: 'invalid' });
    expect(v('12.345')).toEqual({ ok: false, reason: 'tooPrecise' });
    expect(v('100,000,000,000.00')).toEqual({ ok: true, state: 'known', value: MAX_AMOUNT });
    expect(v('100,000,000,000.01')).toEqual({ ok: false, reason: 'tooLarge' });
    expect(v('99999999999999999999')).toEqual({ ok: false, reason: 'tooLarge' });
  });

  it('should round-trip every currency through the formatter in all four languages', () => {
    for (const currency of CURRENCIES)
      for (const locale of ['en', 'pt-BR', 'es', 'de'] as const) {
        const value = currency === 'CLP' ? 123_400 : 123_456;
        const shown = formatMoney(value, locale, currency);
        expect(shown, `${currency} ${locale}`).toContain(currency);
        const digits = shown.replace(/[^\d.,]/g, '').replace(/^[.,]+|[.,]+$/g, '');
        expect(parseMoney(digits, locale, currency), `${currency} ${locale}: ${shown}`).toEqual({
          ok: true,
          state: 'known',
          value,
        });
      }
  });
});

describe('formatMoney', () => {
  it('should never hide a cent, and show CLP without decimals', () => {
    expect(formatMoney(1001, 'en', 'USD')).toMatch(/10\.01/);
    expect(formatMoney(1000, 'de', 'EUR')).toMatch(/10,00/);
    expect(formatMoney(100_000, 'es', 'CLP')).not.toMatch(/,\d\d/);
  });
});

describe("Dot's follow-up on #1205: exact formatting, bounded and strict parsing", () => {
  it('should keep the last cent of the largest safe amount, and the sign of a negative difference', () => {
    expect(formatMoney(Number.MAX_SAFE_INTEGER, 'en', 'USD')).toContain('90,071,992,547,409.91');
    expect(formatMoney(Number.MAX_SAFE_INTEGER, 'de', 'EUR')).toContain('90.071.992.547.409,91');
    const negative = formatMoney(-1234, 'en', 'USD');
    expect(negative).toContain('12.34');
    expect(negative).toMatch(/^-|−/);
    expect(formatMoney(-5, 'pt-BR', 'BRL')).toContain('0,05');
    expect(() => formatMoney(0.5, 'en', 'USD')).toThrow();
  });

  it('should refuse an unknown language or currency at runtime instead of guessing a grammar', () => {
    for (const [l, c] of [
      ['fr', 'USD'],
      ['en', 'XXX'],
      [undefined, 'USD'],
    ] as const) {
      expect(() => parseMoney('1', l as never, c as never)).toThrow();
      expect(() => formatMoney(1, l as never, c as never)).toThrow();
    }
  });

  it('should refuse a very long input before any big arithmetic, and an ambiguous leading zero', () => {
    const t = performance.now();
    expect(v('9'.repeat(100_000))).toEqual({ ok: false, reason: 'tooLarge' });
    expect(performance.now() - t).toBeLessThan(500);
    for (const bad of ['007', '00', '0,001.00', '01.50'])
      expect(v(bad), bad).toEqual({ ok: false, reason: 'invalid' });
    expect(v('0')).toEqual({ ok: true, state: 'known', value: 0 });
    expect(v('0.50')).toEqual({ ok: true, state: 'known', value: 50 });
  });
});

describe('formatMoney without decimal-string support (Dot, #1205)', () => {
  it('should never hand Intl a decimal string or a divided float, and keep large signed values and CLP exact', () => {
    const seen: unknown[] = [];
    const real = Intl.NumberFormat.prototype.formatToParts;
    Intl.NumberFormat.prototype.formatToParts = function (this: Intl.NumberFormat, x?: unknown) {
      seen.push(x);
      return real.call(this, x as number);
    } as typeof real;
    try {
      expect(formatMoney(-Number.MAX_SAFE_INTEGER, 'en', 'USD')).toMatch(
        /^-USD\s90,071,992,547,409\.91$/
      );
      expect(formatMoney(-5, 'es', 'EUR')).toMatch(/^-0,05\sEUR$/);
      expect(formatMoney(12_345_678_900, 'de', 'CLP')).toMatch(/^123\.456\.789\sCLP$/);
      expect(() => formatMoney(12_345_678_950, 'de', 'CLP')).toThrow();
    } finally {
      Intl.NumberFormat.prototype.formatToParts = real;
    }
    for (const x of seen) {
      expect(typeof x).toBe('number');
      expect(Number.isInteger(x as number)).toBe(true); // whole units only, never a fraction or a string
    }
  });
});
