import Decimal from 'decimal.js';
import type { SandboxLocale } from '@/i18n/config';

/** Unformatted editable amounts. Reject grouping rather than guessing the intended scale. */
export function draftAmount(raw: string, locale: SandboxLocale) {
  const text = raw.trim();
  if (!text) return 0;
  const canonical = locale === 'en' ? text : text.includes('.') ? '' : text.replace(',', '.');
  if (!/^-?(?:\d+(?:\.\d{1,2})?|\.\d{1,2})$/.test(canonical)) return NaN;
  const value = new Decimal(canonical);
  return value.abs().lte('999999999999.99') ? value.toNumber() : NaN;
}

export function goalPlan(target: number, initial: number, monthly: number, months: number) {
  if (
    ![target, initial, monthly].every((v) => Number.isFinite(v) && v >= 0) ||
    !target ||
    !Number.isInteger(months) ||
    months < 1 ||
    months > 480
  )
    return null;
  const sum = new Decimal(monthly).times(months);
  const projected = sum.plus(initial);
  const gap = Decimal.max(0, new Decimal(target).minus(projected));
  // Contribution-only schedule. No market rate, strategy or held balance.
  const remaining = Decimal.max(0, new Decimal(target).minus(initial));
  const when = remaining.isZero()
    ? 0
    : monthly === 0
      ? null
      : remaining.div(monthly).ceil().toNumber();
  if (projected.times(100).gt(Number.MAX_SAFE_INTEGER)) return null;
  const ceiling = remaining.times(100).div(months).ceil().div(100);
  return {
    sum: sum.toFixed(2),
    projected: projected.toFixed(2),
    gap: gap.toFixed(2),
    needed: ceiling.toNumber(),
    ratio: Decimal.min(1, projected.div(target)).toDecimalPlaces(4, Decimal.ROUND_DOWN).toNumber(),
    completion: when,
    start: Decimal.min(1, new Decimal(initial).div(target)).toNumber(),
  };
}
