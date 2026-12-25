'use client';
/**
 * A percentage and a small whole number for calculators that keep their own form state (register
 * 5.820); amounts are `useControlledAmount`. Not in `useTypedFields.ts`: Practice packs that file.
 */
import type { SupportedLocale } from '@diboas/i18n/config';
import type { NumberInputBounds } from './clampInput';
import { useTypedNumber, type TypedNumber } from './useTypedNumber';

interface ControlledNumber {
  value: number;
  bounds: NumberInputBounds;
  onValue: (value: number) => void;
}

/** A rate has no thousands, so a comma and a dot are both its decimal sign in every language; ".5" is 0.5. */
const PERCENT = /^(?=[.,]?\d)(\d{0,3})(?:[.,](\d{0,4}))?\s*%?$/;

export function useControlledPercent({
  value,
  bounds,
  onValue,
  locale,
}: ControlledNumber & { locale: SupportedLocale }): TypedNumber {
  return useTypedNumber({
    value,
    min: bounds.min,
    max: bounds.max,
    read: (text) => {
      const match = PERCENT.exec(text.trim());
      return match ? Number(`${match[1] || '0'}.${match[2] || '0'}`) : null;
    },
    format: (rate) => (locale === 'en' ? String(rate) : String(rate).replace('.', ',')),
    onValue,
    onLeave: 'restore',
  });
}

/** Months or years. "2.5" is no whole number, and must never become 25. */
export function useControlledCount({ value, bounds, onValue }: ControlledNumber): TypedNumber {
  return useTypedNumber({
    value,
    min: bounds.min,
    max: bounds.max,
    read: (text) => (/^\d{1,9}$/.test(text.trim()) ? Number(text) : null),
    format: String,
    onValue,
    onLeave: 'restore',
  });
}
