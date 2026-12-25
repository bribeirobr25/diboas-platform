/**
 * Amounts as people type them (docs #415; the number-format family of register 5.820).
 *
 * `<input type="number">` reads "2.700" as 2.7, so a Portuguese, Spanish or German speaker who
 * groups thousands got a result 1,000 times too small. These fields are text fields; this reads
 * them with the separators of the page's language, as the Practice app does.
 */
import type { SupportedLocale } from '@diboas/i18n/config';

const FIRST_GROUP = /^[1-9]\d{0,2}$/;
const NEXT_GROUP = /^\d{3}$/;

/** The value, 0 for an empty field, `null` for text that is not one clear amount. */
export function parseAmountInput(text: string, locale: SupportedLocale): number | null {
  const value = text.trim();
  if (value === '') return 0;
  const [group, decimal] = locale === 'en' ? [',', '.'] : ['.', ','];
  const [whole, cents, ...rest] = value.split(decimal);
  if (rest.length > 0 || (cents !== undefined && !/^\d{1,2}$/.test(cents))) return null;
  // ".50" is half a unit; a separator alone is no number.
  const [first, ...next] = (whole === '' ? '0' : whole).split(group);
  if (next.length > 0 && !(FIRST_GROUP.test(first) && next.every((part) => NEXT_GROUP.test(part))))
    return null;
  const digits = [first, ...next].join('');
  if (!/^\d{1,15}$/.test(digits)) return null;
  return Number(`${digits}.${cents ?? '0'}`);
}
