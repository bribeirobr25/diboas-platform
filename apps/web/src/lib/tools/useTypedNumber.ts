import { useState, type ChangeEvent } from 'react';
import type { SupportedLocale } from '@diboas/i18n/config';
import { parseAmountInput } from './amountInput';

interface TypedNumberOptions {
  value: number;
  min: number;
  max: number;
  /** The number a text stands for; `null` while it is not one clear number. */
  read: (text: string) => number | null;
  format: (value: number) => string;
  onValue: (value: number) => void;
  /** Leaving a field that is no number yet: explain what to type, or bring the last number back. */
  onLeave: 'explain' | 'restore';
}

export interface TypedNumber {
  /** The field says no usable number yet: results for the old one must not stand below it. */
  isWaiting: boolean;
  /** The reader left the field that way, so it is time to say it. */
  isInvalid: boolean;
  /** For a slider beside the field. */
  set: (value: number) => void;
  field: {
    value: string;
    onChange: (event: ChangeEvent<HTMLInputElement>) => void;
    onBlur: () => void;
  };
}

/**
 * A number typed as text (docs #415, register 5.820). The field keeps what was typed: `<input type="number">` read
 * "2.700" as 2.7 in the languages that group with a dot, and an emptied field jumped back to its lowest number.
 */
export function useTypedNumber(options: TypedNumberOptions): TypedNumber {
  const { value, min, max, read, format, onValue, onLeave } = options;
  const [typed, setTyped] = useState<string | null>(null);
  const [wasLeft, setWasLeft] = useState(false);

  const number = typed === null ? value : read(typed);
  const isWaiting = number === null || number < min;
  // A number changed elsewhere (the slider, a lower limit) wins over the text it no longer matches.
  const shown = typed !== null && (isWaiting || number === value) ? typed : format(value);

  return {
    isWaiting,
    isInvalid: isWaiting && wasLeft,
    set: (next) => {
      setTyped(null);
      setWasLeft(false);
      onValue(next);
    },
    field: {
      value: shown,
      onChange: (event) => {
        const next = read(event.target.value);
        // Past the limit the field shows the limit: the result never uses a number nobody sees.
        setTyped(next !== null && next > max ? format(max) : event.target.value);
        if (next === null || next < min) return;
        setWasLeft(false);
        onValue(Math.min(next, max));
      },
      onBlur: () => {
        if (!isWaiting) return;
        if (onLeave === 'restore') setTyped(null);
        else setWasLeft(true);
      },
    },
  };
}

/** Ten digits or more, grouped or not: past the limit in every language, so the field shows the limit. */
const TOO_LONG = /^(\d{10,}|\d{1,3}([.,]\d{3}){3,})$/;

/** An amount of money, read and shown with the separators of the page's language. */
export function useTypedAmount({
  locale,
  ...options
}: Pick<TypedNumberOptions, 'value' | 'min' | 'max' | 'onValue'> & {
  locale: SupportedLocale;
}): TypedNumber {
  return useTypedNumber({
    ...options,
    read: (text) => (TOO_LONG.test(text.trim()) ? Infinity : parseAmountInput(text, locale)),
    format: (value) => (locale === 'en' ? String(value) : String(value).replace('.', ',')),
    onLeave: 'explain',
  });
}
