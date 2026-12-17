/**
 * signal-slots.mjs: the locale-formatted template slots for a signal and the
 * renderer that refuses to ship an empty slot. Moved out of generate.mjs
 * unchanged (5.1133 build, refactor step) so the composed paragraphs can be
 * tested through pure functions; generate.mjs imports them.
 *
 * PURE: no network, no filesystem.
 */
import { fill } from './group-summaries.mjs';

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
function num(value, locale, digits = 0) {
  return new Intl.NumberFormat(locale, {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value);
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
  const scaleDigits = (x) => (x < 100 ? 2 : 0);
  const slots = {
    monthName: monthName(sig.anchor, locale),
    close: v.close != null ? num(v.close, locale, scaleDigits(v.close)) : '',
    ema20: v.ema20 != null ? num(v.ema20, locale, scaleDigits(v.ema20)) : '',
    sma50: v.sma50 != null ? num(v.sma50, locale, scaleDigits(v.sma50)) : '',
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
    mom: v.mom != null ? num(Math.abs(v.mom), locale, 0) : '',
    momSigned: v.mom != null ? num(v.mom, locale, 0) : '',
    // PRECISE variants for the /market/backdrop depth sentences. `scaleDigits`
    // rounds >=100 to whole numbers, which is right for a BTC price but makes
    // the dollar index read as a whole-number gap when the real distance was
    // under one percent. Separate slots rather than a changed rule: the scored
    // view's published sentences must not move (5.141).
    closePrecise: v.close != null ? num(v.close, locale, 2) : '',
    ema20Precise: v.ema20 != null ? num(v.ema20, locale, 2) : '',
    gapAbsPrecise: gapAbsOf(v) != null ? num(gapAbsOf(v), locale, 2) : '',
    priorGapAbsPrecise:
      gapAbsOf(prior?.values) != null ? num(gapAbsOf(prior.values), locale, 2) : '',
    // The prior LEVEL, for rates. A relative gap is the natural framing for an
    // index (the dollar sat a fraction of a percent above its trend) but ambiguous
    // for a yield: a relative gap printed beside two yield levels reads
    // as a third level. The level itself is unambiguous and directly
    // comparable. Found by simulating a MAC-02 flip, which today's all-holding
    // data never exercises (self-audit 2026-08-24).
    priorClosePrecise: prior?.values?.close != null ? num(prior.values.close, locale, 2) : '',
    rsiCur: v.rsiCurrent != null ? num(v.rsiCurrent, locale) : '',
    rsiPrev: v.rsiPrev != null ? num(v.rsiPrev, locale) : '',
    stochK: v.stochK != null ? num(v.stochK, locale) : '',
    rsi: v.rsi != null ? num(v.rsi, locale) : '',
    roc12m: v.roc12m != null ? num(v.roc12m, locale, 1) : '',
    ratio: v.ratio != null ? num(v.ratio, locale, 3) : '',
    ratioEma: v.ema20 != null ? num(v.ema20, locale, 3) : '',
    positives: v.positives != null ? String(v.positives) : '',
    snapshots: v.snapshots != null ? String(v.snapshots) : '',
    warmupTarget: v.warmupTarget != null ? String(v.warmupTarget) : '',
    // 5.301: the length of a non-weekly interval, for the gapped ETF sentence.
    gapDays: v.gapDays != null ? String(v.gapDays) : '',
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
 * A gap that rounds to zero at two decimals still reads as zero, a true statement of a
 * negligible gap.
 */
const ONE_DECIMAL = new Intl.NumberFormat('en-US', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
  useGrouping: false,
});
export function gapDigits(gap) {
  const shown = Number(ONE_DECIMAL.format(Math.abs(gap)));
  if (shown >= 10) return 0;
  if (shown === 0) return 2;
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
