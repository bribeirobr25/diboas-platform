/**
 * line-reading.mjs: where a figure stands against the line it is compared with, and which
 * sentence and how many decimals say it truthfully (docs #368, PR T; 5.1144 items 2 and 3).
 *
 * The REAL figures decide, never the printed ones:
 *   - `exact`  the two are equal, so neither "above" nor "below" is true;
 *   - `close`  they differ, but still print the same with MAX_DIGITS decimals, or the gap in
 *              percent that the sentence quotes would print as zero;
 *   - `apart`  they print differently, with the decimals named in `digits`.
 *
 * Nothing here changes a state or a point: it reads the engine's record and picks words.
 *
 * PURE: no network, no filesystem.
 */

/** Two decimals at most (founder, 2026-12-23, #1114): past that, words say it, never more digits. */
export const MAX_DIGITS = 2;

/** Sub-100 values are rates and read with two decimals; prices and indices read whole. */
const scaleDigits = (v) => (Math.abs(v) < 100 ? 2 : 0);

/**
 * Per measure: its figure, its line, the usual decimals, the side that adds points, and whether its
 * sentences quote the gap between the two in percent.
 */
const LINES = {
  'BTC-01': { value: 'close', line: 'ema20', counts: 'above', unit: 'usd', gap: true },
  'BTC-02': { value: 'close', line: 'sma50', counts: 'above', unit: 'usd', gap: true },
  'BTC-03': { value: 'rsiCurrent', line: 'rsiPrev', counts: 'above', digits: 0 },
  'BTC-04': { value: 'stochK', line: 'threshold', counts: 'above', digits: 0, lineDefault: 10 },
  'MAC-01': { value: 'close', line: 'ema20', counts: 'below', digits: 2, gap: true },
  'MAC-02': { value: 'close', line: 'ema20', counts: 'below', unit: '%' },
  'REL-01': { value: 'ratio', line: 'ema20', counts: 'above', digits: 2 },
  'REL-02': { value: 'ratio', line: 'ema20', counts: 'above', digits: 2 },
  'REL-03': { value: 'close', line: 'ema20', counts: 'above' },
};

const formatters = new Map();
/** A figure in a locale. `signDisplay: negative` keeps "-0" off the page. */
export function num(value, locale, digits = 0) {
  const key = `${locale}|${digits}`;
  if (!formatters.has(key)) {
    formatters.set(
      key,
      new Intl.NumberFormat(locale, {
        minimumFractionDigits: digits,
        maximumFractionDigits: digits,
        signDisplay: 'negative',
      })
    );
  }
  return formatters.get(key).format(value);
}

/** The fewest decimals, from `from` up, with which `a` and `b` print differently; null if none do. */
export function digitsApart(a, b, from) {
  for (let digits = from; digits <= MAX_DIGITS; digits += 1) {
    if (num(a, 'en-US', digits) !== num(b, 'en-US', digits)) return digits;
  }
  return null;
}

/**
 * How a figure stands to a plain number the sentence names (0, or 50 for the dollar's strength):
 * `above` or `below` when it differs but would print as that number, so words must say it; null
 * when its digits say it, with `digits` the fewest that do.
 */
export function readNear(value, mark, from) {
  const digits = value === mark ? from : digitsApart(value, mark, from);
  if (digits !== null) return { near: null, digits };
  return { near: value > mark ? 'above' : 'below', digits: MAX_DIGITS };
}

/** The year's change in M2 is none, or real but would print as zero: words say it, not "0.0%". */
export const isYearInWords = (sig) =>
  sig?.id === 'MAC-03' &&
  Number.isFinite(sig.values?.roc12m) &&
  (sig.values.roc12m === 0 || readNear(sig.values.roc12m, 0, 1).near !== null);

/**
 * @param {{id: string, values?: Record<string, any>}|undefined|null} sig
 * @returns {{kind: 'exact'|'close'|'apart', side: 'above'|'below'|null, counts: 'above'|'below',
 *            value: number, unit: string|undefined, digits: number}|null}
 *          null for a measure without a line (M2, the ETF one) or without figures
 */
export function readLine(sig) {
  const spec = LINES[sig?.id];
  const value = sig?.values?.[spec?.value];
  const line = sig?.values?.[spec?.line] ?? spec?.lineDefault;
  if (!spec || !Number.isFinite(value) || !Number.isFinite(line)) return null;
  const base = spec.digits ?? Math.max(scaleDigits(value), scaleDigits(line));
  const common = { counts: spec.counts, unit: spec.unit, value };
  if (value === line) return { ...common, kind: 'exact', side: null, digits: base };
  const side = value > line ? 'above' : 'below';
  const digits = digitsApart(value, line, base);
  const gapHidden = spec.gap && digitsApart(((value - line) / line) * 100, 0, 0) === null;
  if (digits === null || gapHidden) return { ...common, kind: 'close', side, digits: base };
  // Money has cents or none: never "$60,000.5".
  return {
    ...common,
    kind: 'apart',
    side,
    digits: spec.unit === 'usd' && digits === 1 ? 2 : digits,
  };
}

/** The month's change in M2: exactly none, too small to show, or shown. */
function monthlyChangeKind(sig) {
  const mom = sig?.values?.mom;
  if (!Number.isFinite(mom)) return null;
  if (mom === 0) return 'exact';
  return digitsApart(mom, 0, 0) === null ? 'close' : 'apart';
}

/** The edge sentence of a measure's row on the Bitcoin page, or null for the ordinary one. */
export function scoredEdgeKey(sig) {
  if (sig?.state !== 'ACTIVE' && sig?.state !== 'INACTIVE') return null;
  const kind = readLine(sig)?.kind;
  const counts = sig.state === 'ACTIVE' ? 'counts' : 'adds_nothing';
  // Without a point the dollar's sentence states its whole condition, so it stays true.
  if (sig.id === 'MAC-01')
    return kind === 'close' && counts === 'counts' ? 'close.MAC-01.counts' : null;
  if (kind === 'exact')
    return ['BTC-03', 'BTC-04'].includes(sig.id) ? `exact.${sig.id}` : 'exact.average';
  if (kind === 'close') return sig.id === 'BTC-03' ? `close.BTC-03.${counts}` : `close.${counts}`;
  return null;
}

/** The edge sentence of a condition's row on /market/backdrop, or null. */
export function stateReadEdgeKey(sig) {
  const kind = readLine(sig)?.kind;
  if (sig?.id === 'MAC-02' && (kind === 'exact' || kind === 'close')) return `${kind}.MAC-02.state`;
  if (sig?.id === 'MAC-01' && kind === 'close' && sig.state === 'ACTIVE')
    return 'close.MAC-01.state';
  return null;
}

/** The edge sentence of a condition in the detail paragraph of /market/backdrop, or null. */
export function stateDepthEdgeKey(sig) {
  if (sig?.id === 'MAC-03') {
    const kind = monthlyChangeKind(sig);
    // A year too small to print has words of its own in the ordinary neutral sentence.
    if (kind === 'exact')
      return sig.state === 'ACTIVE' && !isYearInWords(sig) ? 'exact.MAC-03.state' : null;
    return kind === 'close' ? 'close.MAC-03.state' : null;
  }
  const kind = readLine(sig)?.kind;
  return kind === 'exact' || kind === 'close' ? `${kind}.${sig.id}.state` : null;
}
