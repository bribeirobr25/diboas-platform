import { useEffect, useRef, useState, type ChangeEvent } from 'react';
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
 * Runs `then` when the reader's press has ended, or at once without one. A field is left when a button is pressed, not
 * when it is let go: a message that moves the page in between takes the button away from under the finger.
 */
function useAfterPress(then: () => void): () => void {
  const latest = useRef(then);
  const isPressed = useRef(false);
  const isDue = useRef(false);
  useEffect(() => {
    latest.current = then;
  });
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const press = (event: MouseEvent) => {
      isPressed.current = event.button === 0;
    };
    const release = () => {
      isPressed.current = false;
      if (!isDue.current) return;
      isDue.current = false;
      // The click follows the release in the same moment.
      timer = setTimeout(() => latest.current());
    };
    const ends = ['mouseup', 'dragend', 'keydown'] as const;
    document.addEventListener('mousedown', press, true);
    for (const end of ends) document.addEventListener(end, release, true);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('mousedown', press, true);
      for (const end of ends) document.removeEventListener(end, release, true);
    };
  }, []);
  return () => {
    if (isPressed.current) isDue.current = true;
    else latest.current();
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
  // The slider may have set a number during the press.
  const explain = useAfterPress(() => setWasLeft(isWaiting));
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
        else explain();
      },
    },
  };
}

/** Ten digits or more, grouped or not: past the limit in every language, so the field shows the limit. */
const TOO_LONG = /^(\d{10,}|\d{1,3}([.,]\d{3}){3,})$/;

const CURRENCY = /^(R\$|[€$])|(R\$|[€$])$/g;
/** "2 700": a space (also the narrow ones a page writes) between groups of three. */
const SPACED = /^\d{1,3}(\s\d{3})+(?=$|[.,]\d{1,2}$)/;

/** The amount without what people copy along with it: a currency sign, spaces between the thousands. */
const bare = (text: string) =>
  text
    .trim()
    .replace(CURRENCY, '')
    .trim()
    .replace(SPACED, (groups) => groups.replace(/\s/g, '')) || text;

/** An amount of money, read and shown with the separators of the page's language. */
export function useControlledAmount({
  locale,
  ...options
}: Pick<TypedNumberOptions, 'value' | 'min' | 'max' | 'onValue'> & {
  locale: SupportedLocale;
}): TypedNumber {
  return useTypedNumber({
    ...options,
    read: (text) => {
      const amount = bare(text);
      return TOO_LONG.test(amount) ? Infinity : parseAmountInput(amount, locale);
    },
    format: (value) => (locale === 'en' ? String(value) : String(value).replace('.', ',')),
    onLeave: 'explain',
  });
}
