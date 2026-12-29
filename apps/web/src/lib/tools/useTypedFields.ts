'use client';
/**
 * The two kinds of field most calculators have, ready for an `<input>`: an amount and a small whole
 * number (register 5.820). How a typed text becomes a number is `useTypedNumber`; these add the
 * value itself and the input's attributes.
 *
 * Not in the barrel: the barrel is also read by server components.
 */
import { useState } from 'react';
import type { SupportedLocale } from '@diboas/i18n/config';
import { parseAmountInput } from './amountInput';
import type { NumberInputBounds } from './clampInput';
import { useTypedNumber } from './useTypedNumber';

const TEXT_FIELD = { type: 'text', autoComplete: 'off' } as const;

export function useTypedAmount(initial: number, max: number, locale: SupportedLocale) {
  const [value, setValue] = useState(initial);
  const { isWaiting, isInvalid, field } = useTypedNumber({
    value,
    min: 0,
    max,
    read: (text) => parseAmountInput(text, locale),
    format: String,
    onValue: setValue,
    onLeave: 'explain',
  });

  /** `id` also names the help text (`-help`) and the message (`-error`) below the field. */
  const inputProps = (id: string) => ({
    ...TEXT_FIELD,
    ...field,
    id,
    inputMode: 'decimal' as const,
    'aria-invalid': isInvalid || undefined,
    'aria-describedby': isInvalid ? `${id}-error` : `${id}-help`,
  });
  return { value, isOpen: isWaiting, isInvalid, inputProps };
}

/** A small whole number, such as months or years. "2.5" is none, and must never become 25. */
export function useTypedCount(initial: number, { min, max }: NumberInputBounds) {
  const [value, setValue] = useState(initial);
  const { isWaiting, field } = useTypedNumber({
    value,
    min,
    max,
    read: (text) => (/^\d{1,9}$/.test(text.trim()) ? Number(text) : null),
    format: String,
    onValue: setValue,
    onLeave: 'restore',
  });

  const inputProps = (id: string) => ({
    ...TEXT_FIELD,
    ...field,
    id,
    inputMode: 'numeric' as const,
    'aria-describedby': `${id}-help`,
  });
  return { value, isOpen: isWaiting, inputProps };
}
