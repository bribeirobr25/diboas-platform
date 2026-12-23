/**
 * signal-slots.mjs: the locale-formatted template slots for a signal and the
 * renderer that refuses to ship an empty slot. Moved out of generate.mjs
 * unchanged (5.1133 build, refactor step) so the composed paragraphs can be
 * tested through pure functions; generate.mjs imports them.
 *
 * PURE: no network, no filesystem.
 */
import { fill } from './group-summaries.mjs';
import { num, readLine, readNear } from './line-reading.mjs';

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

/**
 * Words for a figure that differs from a number but would print as that number (#1114): the
 * dollar's strength beside 50, its average beside its price, and the year's change in M2.
 */
const NEAR_FIFTY = {
  above: {
    en: 'just over 50',
    'pt-BR': 'pouco mais de 50',
    es: 'poco más de 50',
    de: 'knapp über 50',
  },
  below: {
    en: 'just under 50',
    'pt-BR': 'pouco menos de 50',
    es: 'poco menos de 50',
    de: 'knapp unter 50',
  },
};
/** Keyed by the side the PRICE is on, so the average is on the other one. */
const NEAR_AVERAGE = {
  above: {
    en: 'very slightly lower',
    'pt-BR': 'só um pouquinho menor',
    es: 'muy ligeramente menor',
    de: 'nur ganz knapp darunter',
  },
  below: {
    en: 'very slightly higher',
    'pt-BR': 'só um pouquinho maior',
    es: 'muy ligeramente mayor',
    de: 'nur ganz knapp darüber',
  },
};
const YEAR_LARGER = {
  shown: {
    en: (x) => `${x}% larger`,
    'pt-BR': (x) => `${x}% maior`,
    es: (x) => `un ${x}% mayor`,
    de: (x) => `um ${x}% höher`,
  },
  near: {
    en: 'very slightly larger',
    'pt-BR': 'só um pouquinho maior',
    es: 'muy ligeramente mayor',
    de: 'nur minimal höher',
  },
};
const YEAR_CHANGE = {
  shown: {
    en: (x) => `changed by ${x}%`,
    'pt-BR': (x) => `variou ${x}%`,
    es: (x) => `varió un ${x}% interanual`,
    de: (x) => `hat sich im Jahresvergleich um ${x}% verändert`,
  },
  above: {
    en: 'grew very slightly',
    'pt-BR': 'cresceu muito pouco',
    es: 'creció muy poco en un año',
    de: 'ist im Jahresvergleich nur minimal gewachsen',
  },
  below: {
    en: 'shrank very slightly',
    'pt-BR': 'encolheu muito pouco',
    es: 'bajó muy poco en un año',
    de: 'ist im Jahresvergleich nur minimal geschrumpft',
  },
  none: {
    en: 'did not change',
    'pt-BR': 'não mudou',
    es: 'no cambió en un año',
    de: 'hat sich im Jahresvergleich nicht verändert',
  },
};

/** The year's change in M2, as the two halves of a sentence that use it. */
function yearSlots(roc, locale) {
  if (roc == null) return { yearLarger: '', yearChange: '' };
  const { near, digits } = readNear(roc, 0, 1);
  const shown = num(roc, locale, digits);
  return {
    // Used only when the year is up.
    yearLarger: near ? YEAR_LARGER.near[locale] : YEAR_LARGER.shown[locale](shown),
    yearChange:
      near || roc === 0 ? YEAR_CHANGE[near ?? 'none'][locale] : YEAR_CHANGE.shown[locale](shown),
  };
}

function averageLevel(line, printed, locale) {
  if (line?.kind === 'close') return NEAR_AVERAGE[line.side][locale];
  return locale === 'de' ? `bei ${printed}` : printed;
}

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
  const pace = line?.kind === 'apart' ? line.digits : 0;
  const ofFifty = v.rsi != null ? readNear(v.rsi, 50, 0) : null;
  const ofMonth = v.mom != null ? readNear(v.mom, 0, 0).digits : 0;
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
    mom: v.mom != null ? num(Math.abs(v.mom), locale, ofMonth) : '',
    momSigned: v.mom != null ? num(v.mom, locale, ofMonth) : '',
    // PRECISE variants for the /market/backdrop depth sentences. `scaleDigits`
    // rounds >=100 to whole numbers, which is right for a BTC price but makes
    // the dollar index read as a whole-number gap when the real distance was
    // under one percent. Separate slots rather than a changed rule: the scored
    // view's published sentences must not move (5.141).
    closePrecise: v.close != null ? num(v.close, locale, 2) : '',
    ema20Precise: v.ema20 != null ? num(v.ema20, locale, 2) : '',
    // The average beside its price: a level, or words when the two would print the same.
    averageLevel: v.ema20 == null ? '' : averageLevel(line, num(v.ema20, locale, 2), locale),
    gapAbsPrecise: gapAbsOf(v) != null ? num(gapAbsOf(v), locale, 2) : '',
    priorGapAbsPrecise:
      gapAbsOf(prior?.values) != null ? num(gapAbsOf(prior.values), locale, 2) : '',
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
    priorClosePrecise: prior?.values?.close != null ? num(prior.values.close, locale, 2) : '',
    rsiCur: v.rsiCurrent != null ? num(v.rsiCurrent, locale, pace) : '',
    rsiPrev: v.rsiPrev != null ? num(v.rsiPrev, locale, pace) : '',
    stochK: v.stochK != null ? num(v.stochK, locale, pace) : '',
    // The dollar's strength is read against 50, so 49.7 must not print as "50".
    rsi: ofFifty
      ? ofFifty.near
        ? NEAR_FIFTY[ofFifty.near][locale]
        : num(v.rsi, locale, ofFifty.digits)
      : '',
    roc12m: v.roc12m != null ? num(v.roc12m, locale, readNear(v.roc12m, 0, 1).digits) : '',
    ...yearSlots(v.roc12m, locale),
    ratio: v.ratio != null ? num(v.ratio, locale, 2) : '',
    ratioEma: v.ema20 != null ? num(v.ema20, locale, 2) : '',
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
 * A gap that would still read as zero is never printed: the "only just" sentence is used.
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

export function gapAbsOf(v) {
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
