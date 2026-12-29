import { describe, expect, it } from 'vitest';
import { parseAmountInput } from '../amountInput';

describe('parseAmountInput (docs #415)', () => {
  it.each([
    ['pt-BR', '2.700', 2700],
    ['de', '2.700', 2700],
    ['es', '1.234.567', 1234567],
    ['pt-BR', '270,50', 270.5],
    ['de', '1.500,5', 1500.5],
    ['en', '2,700', 2700],
    ['en', '270.50', 270.5],
    ['de', '2700', 2700],
    ['en', '.50', 0.5],
    ['de', ',5', 0.5],
    ['en', ' 0 ', 0],
    ['en', '', 0],
  ] as const)('should read an amount the way %s writes it: "%s"', (locale, text, value) => {
    expect(parseAmountInput(text, locale)).toBe(value);
  });

  it.each([
    ['de', '2.70'],
    ['de', '270.50'],
    ['en', '270,50'],
    ['en', '1,5,000'],
    ['pt-BR', '0.500'],
    ['de', '.500'],
    ['en', ',500'],
    ['en', '.'],
    ['de', ','],
    ['pt-BR', '1,234'],
    ['en', '1.2.3'],
    ['en', '-5'],
    ['en', '1e5'],
    ['en', 'abc'],
    ['en', '1234567890123456'],
  ] as const)('should refuse to guess an unclear amount (%s "%s")', (locale, text) => {
    expect(parseAmountInput(text, locale)).toBeNull();
  });
});
