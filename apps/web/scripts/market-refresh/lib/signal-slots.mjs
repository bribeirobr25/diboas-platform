/**
 * signal-slots.mjs: the locale-formatted template slots for a signal and the
 * renderer that refuses to ship an empty slot. Moved out of generate.mjs
 * unchanged (5.1133 build, refactor step) so the composed paragraphs can be
 * tested through pure functions; generate.mjs imports them.
 *
 * PURE: no network, no filesystem.
 */
import { fill } from './group-summaries.mjs';
import { digitsApart, digitsNotZero, MAX_DIGITS, num, readLine } from './line-reading.mjs';

const MONTHS = {
  en: 'January February March April May June July August September October November December'.split(
    ' '
  ),
  'pt-BR':
    'janeiro fevereiro março abril maio junho julho agosto setembro outubro novembro dezembro'.split(
      ' '
    ),
  es: 'enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre'.split(
    ' '
  ),
  de: 'Januar Februar März April Mai Juni Juli August September Oktober November Dezember'.split(
    ' '
  ),
};
function monthName(ym, locale) {
  if (!ym) return '';
  const m = Number(ym.slice(5, 7)) - 1;
  return MONTHS[locale][m] ?? '';
}

/** Which side of its line a figure is on. */
const SIDE = {
  above: { en: 'above', 'pt-BR': 'acima', es: 'por encima', de: 'über' },
  below: { en: 'below', 'pt-BR': 'abaixo', es: 'por debajo', de: 'unter' },
};

/** A figure with its unit, as the measure cards write it (5.858 for the dollar sign). */
function withUnit(text, unit, locale) {
  if (unit === '%') return `${text}%`;
  if (unit !== 'usd') return text;
  if (locale === 'en') return `$${text}`;
  return locale === 'pt-BR' ? `US$ ${text}` : `${text} $`;
}

/**
 * Locale-formatted template slots for a signal.
 *
 * Extracted 2026-08-24 so the /market/backdrop depth sentences render through
 * the SAME formatter and the SAME empty-slot guard as the scored view's signal
 * sentences (Principle 4). `prior` supplies the previous run's reading for the
 * "after sitting {priorGapAbsPrecise}% above it a week earlier" clause.
 */
export function signalSlots(sig, locale, prior) {
  const v = sig.values ?? {};
  // Precision follows the magnitude: sub-100 values are rates (yields, indices)
  // that need 2 decimals; large index/price values read cleaner whole. This
  // keeps a value and its own trend line at the SAME precision (the MAC-02
  // yield bug: a whole-number level printed beside its own two-decimal
  // trend line — caught in the 2026-07-11 audit).
  // 5.1144 (2): when the two would print the same, both get more decimals (lib/line-reading.mjs).
  const scaleDigits = (x) => (x < 100 ? 2 : 0);
  const line = readLine(sig);
  const priorLine = readLine(prior);
  const apart = (x) =>
    line?.kind === 'apart' ? Math.max(line.digits, scaleDigits(x)) : scaleDigits(x);
  const precise = Math.max(2, line?.kind === 'apart' ? line.digits : 0);
  // The earlier level is read against today's two figures, so it never shows fewer decimals.
  const priorPrecise = Math.max(precise, priorLine?.kind === 'apart' ? priorLine.digits : 0);
  const pace = line?.kind === 'apart' ? line.digits : 0;
  const slots = {
    monthName: monthName(sig.anchor, locale),
    close: v.close != null ? num(v.close, locale, apart(v.close)) : '',
    ema20: v.ema20 != null ? num(v.ema20, locale, apart(v.ema20)) : '',
    sma50: v.sma50 != null ? num(v.sma50, locale, apart(v.sma50)) : '',
    // 5.822: one decimal below ten percent, as the memo writes it, so the card and the
    // memo agree, and a gap under half a percent never reads as a zero gap.
    gapAbs: gapAbsOf(v) != null ? num(gapAbsOf(v), locale, gapDigits(gapAbsOf(v))) : '',
    // M2's month-over-month change in billions. TWO slots on purpose:
    // `mom` is ABSOLUTE and may only be used where the template itself supplies
    // the direction ("added roughly ${mom}bn", which fires only when the signal
    // is supportive and the change is therefore non-negative). `momSigned`
    // keeps the sign and must be used everywhere else — MAC-03 turns
    // restrictive precisely WHEN the monthly change goes negative, so an
    // absolute value there would publish a fall as a rise (self-audit
    // 2026-08-24, before it ever shipped).
    mom: v.mom != null ? num(Math.abs(v.mom), locale, digitsNotZero(v.mom, 0)) : '',
    momSigned: v.mom != null ? num(v.mom, locale, digitsNotZero(v.mom, 0)) : '',
    // PRECISE variants for the /market/backdrop depth sentences. `scaleDigits`
    // rounds >=100 to whole numbers, which is right for a BTC price but makes
    // the dollar index read as a whole-number gap when the real distance was
    // under one percent. Separate slots rather than a changed rule: the scored
    // view's published sentences must not move (5.141).
    closePrecise: v.close != null ? num(v.close, locale, precise) : '',
    ema20Precise: v.ema20 != null ? num(v.ema20, locale, precise) : '',
    gapAbsPrecise:
      gapAbsOf(v) != null ? num(gapAbsOf(v), locale, digitsNotZero(gapAbsOf(v), 2)) : '',
    priorGapAbsPrecise:
      gapAbsOf(prior?.values) != null
        ? num(gapAbsOf(prior.values), locale, digitsNotZero(gapAbsOf(prior.values), 2))
        : '',
    side: line?.side ? SIDE[line.side][locale] : '',
    priorSide: priorLine?.side ? SIDE[priorLine.side][locale] : '',
    // The side that adds points, and the figure with its unit: the edge sentences only.
    countsSide: line ? SIDE[line.counts][locale] : '',
    value: line ? withUnit(num(line.value, locale, line.digits), line.unit, locale) : '',
    // The prior LEVEL, for rates. A relative gap is the natural framing for an
    // index (the dollar sat a fraction of a percent above its trend) but ambiguous
    // for a yield: a relative gap printed beside two yield levels reads
    // as a third level. The level itself is unambiguous and directly
    // comparable. Found by simulating a MAC-02 flip, which today's all-holding
    // data never exercises (self-audit 2026-08-24).
    priorClosePrecise:
      prior?.values?.close != null ? num(prior.values.close, locale, priorPrecise) : '',
    rsiCur: v.rsiCurrent != null ? num(v.rsiCurrent, locale, pace) : '',
    rsiPrev: v.rsiPrev != null ? num(v.rsiPrev, locale, pace) : '',
    stochK: v.stochK != null ? num(v.stochK, locale, pace) : '',
    // The dollar's strength is read against 50, so 49.7 must not print as "50".
    rsi:
      v.rsi != null
        ? num(v.rsi, locale, v.rsi === 50 ? 0 : (digitsApart(v.rsi, 50, 0) ?? MAX_DIGITS))
        : '',
    roc12m: v.roc12m != null ? num(v.roc12m, locale, digitsNotZero(v.roc12m, 1)) : '',
    ratio: v.ratio != null ? num(v.ratio, locale, Math.max(3, precise)) : '',
    ratioEma: v.ema20 != null ? num(v.ema20, locale, Math.max(3, precise)) : '',
    positives: v.positives != null ? String(v.positives) : '',
  };
  // A slot left '' here is NOT checked in this function: `renderTemplate` is
  // the guard (2026-07-11 audit, the REL-03 empty-slot bug) and throws when a
  // template references a slot that resolved to ''.
  return slots;
}

/** Gap to trend as a positive percentage. MAC-02 publishes close/ema20 but no
 *  gapPct, so it is derived rather than required — the sentence needs it either
 *  way and a missing slot would (correctly) throw. */
/**
 * Decimals for a gap shown as "about X" percent (5.822): one below ten, none from ten, two when one
 * decimal would read "0.0". Decided on the value as `Intl` rounds it (the formatter `num()`
 * uses), not on `toFixed`, which rounds the binary value: 9.95 must read "10", never "10.0".
 * A gap that would still read as zero gets up to four decimals (5.1144 item 3); past that the
 * "only just" sentence is used and no gap is printed.
 */
const ONE_DECIMAL = new Intl.NumberFormat('en-US', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
  useGrouping: false,
});
export function gapDigits(gap) {
  const shown = Number(ONE_DECIMAL.format(Math.abs(gap)));
  if (shown >= 10) return 0;
  if (shown === 0) return digitsNotZero(gap, 2);
  return 1;
}

function gapAbsOf(v) {
  if (v?.gapPct != null) return Math.abs(v.gapPct);
  if (v?.close != null && v?.ema20) return Math.abs(((v.close - v.ema20) / v.ema20) * 100);
  return null;
}

/**
 * Fill a template and REFUSE to ship a hole. A slot resolving to '' means the
 * engine did not emit the value the sentence claims (the REL-03 empty-slot bug
 * — 2026-07-11 audit — where --check was blind because both sides were equally
 * empty). Fail loudly instead of publishing "the dollar closed at ".
 */
export function renderTemplate(template, slots, context) {
  const referenced = [...template.matchAll(/\{(\w+)\}/g)].map((m) => m[1]);
  const empty = referenced.filter((k) => slots[k] === '' || slots[k] == null);
  if (empty.length) {
    throw new Error(
      `${context}: template references [${empty.join(', ')}] but computed.json has ` +
        `no value for them — check the engine emits these in \`values\`.`
    );
  }
  return fill(template, slots);
}
