/**
 * regime-engine.mjs — the PURE regime computation (P2, Stage 3 of the
 * automation plan: "one compute, two entry points").
 *
 * Extracted verbatim from `data-fetchers/compute-regime.mjs` (2026-07-11) so
 * the manual CLI and the market-refresh pipeline import the SAME functions —
 * Principle 4 (DRY): there is no second implementation to drift. All P1
 * guards travel with the extraction (F-M2 expected-month gate, F-M3 anchors).
 *
 * This module performs NO network and NO filesystem I/O — callers inject the
 * series. Signal semantics, thresholds, and the strict-Friday / candle-lock
 * conventions are LOCKED per doc 02 §5.1/§8 and must not be changed here
 * without a methodology decision.
 *
 * Plan: docs/audit/MARKET_REFRESH_AUDIT_AND_AUTOMATION_PLAN_2026-07-11.md §B.
 */

// ===========================================================================
// Strict-Friday weekly resampling — LOCKED CONVENTION
// ===========================================================================

/**
 * Resample a daily series to confirmed weekly Friday closes ONLY.
 *
 * A Friday is a candidate only once its UTC day is over (5.625, K05: the
 * chosen conservative convention, not proof of any provider's final close).
 * Run on a Friday, a provider already carries that day's still-moving value,
 * and "the latest weekly close" must never be an intra-week value
 * (docs/integrations/market-editorial.md). For each candidate Friday:
 *   - If the Friday date itself is in the data → use that value.
 *   - Else if any Mon-Thu of that week is in the data → use the most recent
 *     prior trading day of that week (handles bank holidays falling on Friday).
 *   - Else → SKIP.
 * Tuesday and Wednesday runs (Monday and Tuesday before plan MP-3b) are unaffected: their
 * last Friday is already over.
 *
 * @param {Array<[Date, number]>} daily — sorted ascending by date
 * @param {Date} today — injected clock (pipeline passes run time)
 * @returns {Array<[Date, number]>} — confirmed Friday closes, ascending
 */
export function strictFridayCloses(daily, today) {
  if (!daily.length) return [];
  const byDate = new Map();
  for (const [d, v] of daily) {
    byDate.set(d.toISOString().slice(0, 10), v);
  }
  const fridays = [];
  const first = daily[0][0];
  const last = daily[daily.length - 1][0];
  // The start of today's UTC day: a Friday counts only if it lies before it.
  const todayStart = new Date(
    Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate())
  );
  let cur = new Date(first);
  while (cur.getUTCDay() !== 5) cur.setUTCDate(cur.getUTCDate() + 1);
  while (cur <= last && cur < todayStart) {
    const fridayKey = cur.toISOString().slice(0, 10);
    if (byDate.has(fridayKey)) {
      fridays.push([new Date(cur), byDate.get(fridayKey)]);
    } else {
      for (let back = 1; back <= 4; back += 1) {
        const candidate = new Date(cur);
        candidate.setUTCDate(candidate.getUTCDate() - back);
        const key = candidate.toISOString().slice(0, 10);
        if (byDate.has(key)) {
          fridays.push([new Date(cur), byDate.get(key)]);
          break;
        }
      }
    }
    cur.setUTCDate(cur.getUTCDate() + 7);
  }
  return fridays;
}

// ===========================================================================
// Indicator math
// ===========================================================================

export function ema(series, period) {
  const alpha = 2 / (period + 1);
  let e = series[0];
  for (let i = 1; i < series.length; i += 1) {
    e = alpha * series[i] + (1 - alpha) * e;
  }
  return e;
}

export function sma(series, period) {
  const slice = series.slice(-period);
  return slice.reduce((s, v) => s + v, 0) / slice.length;
}

export function rsi(closes, period = 14) {
  if (closes.length < period + 1) return null;
  const gains = [];
  const losses = [];
  for (let i = 1; i < closes.length; i += 1) {
    const d = closes[i] - closes[i - 1];
    gains.push(Math.max(d, 0));
    losses.push(Math.max(-d, 0));
  }
  let avgG = gains.slice(0, period).reduce((s, v) => s + v, 0) / period;
  let avgL = losses.slice(0, period).reduce((s, v) => s + v, 0) / period;
  for (let i = period; i < gains.length; i += 1) {
    avgG = (avgG * (period - 1) + gains[i]) / period;
    avgL = (avgL * (period - 1) + losses[i]) / period;
  }
  // Degenerate windows, kept distinct (PENDING_ALL 5.364, founder-ruled
  // 2026-09-15). `avgL === 0` used to return 100 for BOTH of these:
  //
  //   * every period gained            -> 100 is right, that IS maximum strength
  //   * nothing moved at all           -> 100 is a claim from no information
  //
  // A flat window has no relative strength to report, and reporting maximum
  // strength for it is the same defect class as scoring a signal from an absent
  // ledger. `stochRsiK` below already answers its own degenerate window with the
  // neutral midpoint (`rmax === rmin ? 50`); the two functions now agree about
  // what "no information" means instead of disagreeing.
  if (avgG === 0 && avgL === 0) return 50;
  if (avgL === 0) return 100;
  return 100 - 100 / (1 + avgG / avgL);
}

export function stochRsiK(closes, rsiPeriod = 14, stochPeriod = 14, kSmooth = 3) {
  const rsis = [];
  for (let end = rsiPeriod + 1; end <= closes.length; end += 1) {
    rsis.push(rsi(closes.slice(0, end), rsiPeriod));
  }
  const stochRaw = [];
  for (let end = stochPeriod; end <= rsis.length; end += 1) {
    const window = rsis.slice(end - stochPeriod, end);
    const rmin = Math.min(...window);
    const rmax = Math.max(...window);
    stochRaw.push(rmax === rmin ? 50 : ((rsis[end - 1] - rmin) / (rmax - rmin)) * 100);
  }
  if (stochRaw.length < kSmooth) return null;
  return stochRaw.slice(-kSmooth).reduce((s, v) => s + v, 0) / kSmooth;
}

// ===========================================================================
// Freshness helpers (P1 guards — F-M2)
// ===========================================================================

/** Days after a month-roll during which the append may legitimately be pending. */
export const MONTH_APPEND_GRACE_DAYS = 3;

/** The month whose candle MUST already be appended (steps back during grace). */
export function expectedConfirmedMonthYM(now) {
  const monthsBack = now.getUTCDate() <= MONTH_APPEND_GRACE_DAYS ? 2 : 1;
  const prev = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - monthsBack, 1));
  return prev.toISOString().slice(0, 7) + '-01';
}

/** The month after `ym` (`YYYY-MM-01`). */
export function nextMonthYM(ym) {
  const [y, m] = ym.split('-').map(Number);
  return new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 7) + '-01';
}

/**
 * A monthly series may only grow by the month right after its last row
 * (2026-10-21, review gate). Before, only "not before the last row" was
 * checked, so a month nobody appended in time stayed a hole for good, and the
 * monthly averages silently spanned more calendar months than they say.
 *
 * @param {string} label — series name for the error
 * @param {string | undefined} lastYm — the last row's month (undefined for an empty series)
 * @param {string} ym — the month about to be appended
 */
export function assertNextMonth(label, lastYm, ym) {
  if (lastYm === undefined) return;
  if (ym <= lastYm) throw new Error(`${label}: ${ym} is not after the last row ${lastYm}`);
  const next = nextMonthYM(lastYm);
  if (ym !== next) {
    throw new Error(
      `${label}: ${ym} does not follow the last row ${lastYm} (expected ${next}); ` +
        `append the missing month(s) first — a gap would make the monthly averages span extra months`
    );
  }
}

/** Last confirmed month (candle-lock §5.1): current month is always in progress. */
export function lastConfirmedMonthYM(now) {
  const prev = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
  return prev.toISOString().slice(0, 7) + '-01';
}

/** Last date of a [Date, value] series as YYYY-MM-DD, or null (F-M3 anchors). */
export function anchorOf(series) {
  if (!series || !series.length) return null;
  return series[series.length - 1][0].toISOString().slice(0, 10);
}

// ===========================================================================
// Series-depth guard (5.132d, audit 2026-08-24) — FAIL CLOSED
// ===========================================================================

/**
 * Assert a series is long enough for the metric about to be computed on it.
 *
 * WHY THIS IS A THROW AND NOT A FALLBACK — every short-series path in this
 * engine degrades SILENTLY, and two of them degrade to a WRONG SCORE rather
 * than to "unknown":
 *   - `rsi()` returns `null` below period+1, and `null < 50` is **true** in JS,
 *     so MAC-01 would award its point on a series too short to have an RSI.
 *   - `ema()` has no minimum at all: on 3 points it returns a number and calls
 *     it "EMA20", so a comparison against trend is made against a trend that
 *     was never computed.
 *   - `m2Vals[len - 13]` is `undefined` below 13 months, making the 12M ROC
 *     NaN — and `NaN > 0` is false, so MAC-03 reads as a clean INACTIVE.
 * Each of those publishes a number the data does not support. The pipeline's
 * standing convention is to stop rather than publish (F-M2 above, the quality
 * gate, the generator's empty-slot guard), so this does the same.
 *
 * @param {string} label — series name as it should appear to a human operator
 * @param {number} length — observations available
 * @param {number} required — observations the metric needs
 * @param {string} metric — what is being computed, for the operator message
 */
export function assertSeriesDepth(label, length, required, metric) {
  if (length < required) {
    throw new Error(
      `INSUFFICIENT SERIES (5.132d): ${label} has ${length} observation(s) but ` +
        `${metric} requires ${required}. Refusing to publish a value the data ` +
        `does not support. Check the upstream fetch before recomputing.`
    );
  }
}

/**
 * Weekly snapshots needed before ETF-01 can compute 4 weekly flows.
 *
 * Defined HERE (the pure engine) rather than in `etf-flows.mjs` so there is one
 * definition: `etf-flows.mjs` imports from this module, so it can re-export
 * this, whereas this module importing from it would create a cycle. A second
 * hardcoded `5` in the manual path is exactly the drift Principle 4 forbids.
 */
export const WARMUP_SNAPSHOTS = 5;

/**
 * ETF-01's ratified weight, for every route that builds an ETF-01 record OUTSIDE
 * this file (the flow ledger, its gap/warm-up records, the 2026-10-18 suspension).
 * The manual route below keeps its literal because METH-1 reads the engine's
 * `weight: N` literals from source; `methodologyAttestation.test.ts` pins this
 * constant and every route's emitted weight to the ratified value, so the two
 * cannot drift (2026-10-18 compliance pass: the flow route was unpinned).
 */
export const ETF01_WEIGHT = 2;

/**
 * The reasons an ETF-01 record can be UNAVAILABLE besides warm-up, named once.
 * Each selects its own four-locale sentence (`signal-sentences.json` variants)
 * and its own data-status row; a misspelt literal would silently fall through
 * to a different branch.
 */
export const ETF_VARIANT = Object.freeze({
  GAPPED: 'gapped',
  SUSPENDED: 'suspended',
  /** MP-12: no summary, or one that cannot be used. */
  UNREAD: 'unread',
  /** MP-12: fund-days missing or still being corrected. */
  UNSETTLED: 'unsettled',
  /** MP-12: the two providers give different results. */
  DISAGREE: 'disagree',
  /** MP-12, INACTIVE: none of the four weeks was positive. */
  NONE: 'none',
});
const WARMUP_TARGET_FOR_MANUAL = WARMUP_SNAPSHOTS;

/**
 * A manual ETF-01 verdict of ACTIVE/INACTIVE is a claim about how many of the
 * trailing 4 weekly aggregates were positive — doc 02 §8.3 scores on exactly
 * that count. The manual file has no such field, so if an operator states a
 * verdict without it we refuse the run rather than render "in n/a of the last
 * 4 weeks". UNAVAILABLE needs no count (its templates use {snapshots}).
 */
export function assertManualPositives(state, manual) {
  if (state !== 'ACTIVE' && state !== 'INACTIVE') return 0;
  const p = manual?.positives;
  if (!Number.isInteger(p) || p < 0 || p > 4) {
    throw new Error(
      `ETF-01 manual entry declares state ${state} but no valid \`positives\` ` +
        `(got ${JSON.stringify(p)}). doc 02 §8.3 scores on how many of the trailing 4 ` +
        `weekly aggregates were positive, so an ACTIVE/INACTIVE verdict must state it as ` +
        `an integer 0-4 in etf01-manual.json. Refusing to publish an unsupported count.`
    );
  }
  return p;
}

// ===========================================================================
// Signal evaluations (pure — series injected)
// ===========================================================================

export function evaluateBtcStructure(btcMonths, today) {
  const lastConfirmedYm = lastConfirmedMonthYM(today);
  // P1 guard (F-M2): "latest present" is never silently "latest expected".
  const expectedYm = expectedConfirmedMonthYM(today);
  if (!btcMonths.some((m) => m.ym === expectedYm)) {
    throw new Error(
      `STALE INPUT (F-M2): monthlyPrices.json BTC is missing the expected confirmed ` +
        `monthly candle ${expectedYm} (grace of ${MONTH_APPEND_GRACE_DAYS} days after ` +
        `month-roll has passed). Append the candle per the /market playbook before computing.`
    );
  }
  const closes = btcMonths.filter((m) => m.ym <= lastConfirmedYm).map((m) => m.close);
  const lastClose = closes[closes.length - 1];
  const prevClose = closes[closes.length - 2];
  // Month-over-month price move of the confirmed close — the honest number for
  // the plain-layer "gave back about a quarter in June" line (Stage 4).
  const monthMovePct = prevClose ? ((lastClose - prevClose) / prevClose) * 100 : 0;
  // 50 is the deepest requirement on this array, so it subsumes the RSI(14)
  // minimum of 16 — a second assert here could never fire (self-audit).
  assertSeriesDepth('BTC monthly closes', closes.length, 50, '50M SMA + EMA20 + RSI(14)');
  const ema20 = ema(closes, 20);
  const sma50 = sma(closes, 50);
  const rsiCurrent = rsi(closes, 14);
  const rsiPrev = rsi(closes.slice(0, -1), 14);
  const stochK = stochRsiK(closes);
  const monthAnchor = btcMonths.filter((m) => m.ym <= lastConfirmedYm).at(-1).ym;
  return [
    {
      id: 'BTC-01',
      state: lastClose > ema20 ? 'ACTIVE' : 'INACTIVE',
      weight: 2,
      detail: `close ${fmtUsd(lastClose)} vs 20M EMA ${fmtUsd(ema20)}`,
      values: {
        close: lastClose,
        ema20,
        gapPct: ((lastClose - ema20) / ema20) * 100,
        monthMovePct,
      },
      anchor: monthAnchor,
      anchorKind: 'monthly',
    },
    {
      id: 'BTC-02',
      state: lastClose > sma50 ? 'ACTIVE' : 'INACTIVE',
      weight: 2,
      detail: `close ${fmtUsd(lastClose)} vs 50M SMA ${fmtUsd(sma50)}`,
      values: { close: lastClose, sma50, gapPct: ((lastClose - sma50) / sma50) * 100 },
      anchor: monthAnchor,
      anchorKind: 'monthly',
    },
    {
      id: 'BTC-03',
      state: rsiCurrent > rsiPrev ? 'ACTIVE' : 'INACTIVE',
      weight: 1,
      detail: `RSI current ${rsiCurrent.toFixed(2)} vs prev ${rsiPrev.toFixed(2)}`,
      values: { rsiCurrent, rsiPrev },
      anchor: monthAnchor,
      anchorKind: 'monthly',
    },
    {
      id: 'BTC-04',
      state: stochK > 10 ? 'ACTIVE' : 'INACTIVE',
      weight: 1,
      detail: `Stoch-RSI %K ${stochK.toFixed(2)} vs threshold 10`,
      values: { stochK, threshold: 10 },
      anchor: monthAnchor,
      anchorKind: 'monthly',
    },
  ];
}

/**
 * Months of M2 the 12-month rate of change needs: this month and the same
 * month a year earlier, so 13 consecutive monthly rows (5.626).
 */
export const M2_MONTHS_FOR_ROC = 13;

/**
 * The input contract of a monthly series the engine computes a year-on-year
 * change from (5.626, K03/K04). It throws, naming the problem, when a value is
 * not finite and positive, a date is not the first day of a month (UTC), the
 * dates are not strictly ascending (a repeated month included), or the last
 * `months` rows are not consecutive calendar months. The last rule is what
 * makes "the row 12 back" the same month a year earlier, instead of trusting
 * that 13 rows span 12 months. It changes no score: it decides which data the
 * score may be computed from, and it can stop a run.
 *
 * @param {string} label
 * @param {Array<[Date, number]>} series — ascending
 * @param {number} months — how many trailing rows must be consecutive
 */
export function assertMonthlyContract(label, series, months) {
  const fail = (why) => {
    throw new Error(`INVALID SERIES (5.626): ${label} ${why}. Refusing to compute from it.`);
  };
  let prevKey = null;
  series.forEach(([d, v], i) => {
    const t = d instanceof Date ? d.getTime() : NaN;
    if (!Number.isFinite(t)) fail(`row ${i} has no valid date`);
    if (d.getUTCDate() !== 1 || t % 86_400_000 !== 0)
      fail(`row ${i} (${d.toISOString()}) is not the first day of a month`);
    if (!Number.isFinite(v) || v <= 0)
      fail(`has a non-finite or non-positive value at ${d.toISOString().slice(0, 7)}`);
    const key = d.getUTCFullYear() * 12 + d.getUTCMonth();
    if (prevKey !== null && key === prevKey)
      fail(`repeats the month ${d.toISOString().slice(0, 7)}`);
    if (prevKey !== null && key < prevKey)
      fail(`is not in ascending order at ${d.toISOString().slice(0, 7)}`);
    prevKey = key;
  });
  const tail = series.slice(-months);
  for (let i = 1; i < tail.length; i += 1) {
    const a = tail[i - 1][0];
    const b = tail[i][0];
    if (b.getUTCFullYear() * 12 + b.getUTCMonth() !== a.getUTCFullYear() * 12 + a.getUTCMonth() + 1)
      fail(
        `skips from ${a.toISOString().slice(0, 7)} to ${b.toISOString().slice(0, 7)} within the last ${months} months`
      );
  }
}

export function evaluateMacro({ dxyDaily, us10yDaily, m2Monthly }, today) {
  const dxyWeekly = strictFridayCloses(dxyDaily, today);
  const us10yWeekly = strictFridayCloses(us10yDaily, today);
  const dxyCloses = dxyWeekly.map(([, v]) => v);
  const us10yCloses = us10yWeekly.map(([, v]) => v);
  // 20 subsumes the RSI(14) minimum of 15 on the same array.
  assertSeriesDepth(
    'Broad dollar (DTWEXBGS) weekly closes',
    dxyCloses.length,
    20,
    'EMA20W + RSI(14)'
  );
  assertSeriesDepth('US10Y weekly closes', us10yCloses.length, 20, 'EMA20W');
  const dxyClose = dxyCloses[dxyCloses.length - 1];
  const dxyEma20 = ema(dxyCloses, 20);
  const dxyRsi = rsi(dxyCloses, 14);
  const us10yClose = us10yCloses[us10yCloses.length - 1];
  const us10yEma20 = ema(us10yCloses, 20);
  const m2Vals = m2Monthly.map(([, v]) => v);
  assertSeriesDepth('M2 (M2SL) monthly', m2Vals.length, M2_MONTHS_FOR_ROC, '12-month ROC');
  assertMonthlyContract('M2 (M2SL) monthly', m2Monthly, M2_MONTHS_FOR_ROC);
  const m2Current = m2Vals[m2Vals.length - 1];
  const m2_12mAgo = m2Vals[m2Vals.length - M2_MONTHS_FOR_ROC];
  const m2Prev = m2Vals[m2Vals.length - 2];
  const roc12m = (m2Current / m2_12mAgo - 1) * 100;
  const mom = m2Current - m2Prev;
  return [
    {
      id: 'MAC-01',
      state: dxyClose < dxyEma20 && dxyRsi < 50 ? 'ACTIVE' : 'INACTIVE',
      weight: 1,
      detail: `Broad dollar (DTWEXBGS) ${dxyClose.toFixed(4)} vs EMA20W ${dxyEma20.toFixed(4)} (Δ ${(((dxyClose - dxyEma20) / dxyEma20) * 100).toFixed(3)}%); RSI ${dxyRsi.toFixed(2)}`,
      values: {
        close: dxyClose,
        ema20: dxyEma20,
        gapPct: ((dxyClose - dxyEma20) / dxyEma20) * 100,
        rsi: dxyRsi,
      },
      anchor: anchorOf(dxyWeekly),
      anchorKind: 'weekly',
    },
    {
      id: 'MAC-02',
      state: us10yClose < us10yEma20 ? 'ACTIVE' : 'INACTIVE',
      weight: 1,
      detail: `US10Y ${us10yClose.toFixed(2)}% vs EMA20W ${us10yEma20.toFixed(2)}%`,
      values: { close: us10yClose, ema20: us10yEma20 },
      anchor: anchorOf(us10yWeekly),
      anchorKind: 'weekly',
    },
    {
      id: 'MAC-03',
      state: roc12m > 0 && mom >= 0 ? 'ACTIVE' : 'INACTIVE',
      weight: 1,
      detail: `M2 12M ROC ${roc12m.toFixed(2)}%, MoM ${mom > 0 ? '+' : ''}${mom.toFixed(1)}B`,
      values: { roc12m, mom },
      anchor: anchorOf(m2Monthly),
      anchorKind: 'monthly',
    },
  ];
}

export function evaluateRelativeStrength({ btcDaily, goldDaily, nasdaqDaily }, today) {
  const btcWeekly = strictFridayCloses(btcDaily, today);
  const goldWeekly = strictFridayCloses(goldDaily, today);
  const nasdaqWeekly = strictFridayCloses(nasdaqDaily, today);
  const btcMap = new Map(btcWeekly.map(([d, v]) => [d.toISOString().slice(0, 10), v]));
  const goldMap = new Map(goldWeekly.map(([d, v]) => [d.toISOString().slice(0, 10), v]));
  const nasdaqMap = new Map(nasdaqWeekly.map(([d, v]) => [d.toISOString().slice(0, 10), v]));

  const bgFridays = [...btcMap.keys()].filter((d) => goldMap.has(d)).sort();
  const bgRatios = bgFridays.map((d) => btcMap.get(d) / goldMap.get(d));
  assertSeriesDepth('BTC/Gold weekly ratio', bgRatios.length, 20, 'EMA20W');
  const bgLatest = bgRatios[bgRatios.length - 1];
  const bgEma = ema(bgRatios, 20);

  const bnFridays = [...btcMap.keys()].filter((d) => nasdaqMap.has(d)).sort();
  const bnRatios = bnFridays.map((d) => btcMap.get(d) / nasdaqMap.get(d));
  assertSeriesDepth('BTC/Nasdaq weekly ratio', bnRatios.length, 20, 'EMA20W');
  const bnLatest = bnRatios[bnRatios.length - 1];
  const bnEma = ema(bnRatios, 20);

  const nasdaqCloses = nasdaqWeekly.map(([, v]) => v);
  assertSeriesDepth('Nasdaq weekly closes', nasdaqCloses.length, 20, 'EMA20W');
  const nasdaqLatest = nasdaqCloses[nasdaqCloses.length - 1];
  const nasdaqEma = ema(nasdaqCloses, 20);

  return [
    {
      id: 'REL-01',
      state: bgLatest > bgEma ? 'ACTIVE' : 'INACTIVE',
      weight: 1,
      detail: `BTC/Gold ratio ${bgLatest.toFixed(3)} vs EMA20W ${bgEma.toFixed(3)} (Yahoo GC=F substitute)`,
      values: { ratio: bgLatest, ema20: bgEma, gapPct: ((bgLatest - bgEma) / bgEma) * 100 },
      anchor: bgFridays[bgFridays.length - 1],
      anchorKind: 'weekly',
    },
    {
      id: 'REL-02',
      state: bnLatest > bnEma ? 'ACTIVE' : 'INACTIVE',
      weight: 1,
      detail: `BTC/Nasdaq ratio ${bnLatest.toFixed(3)} vs EMA20W ${bnEma.toFixed(3)}`,
      values: { ratio: bnLatest, ema20: bnEma, gapPct: ((bnLatest - bnEma) / bnEma) * 100 },
      anchor: bnFridays[bnFridays.length - 1],
      anchorKind: 'weekly',
    },
    {
      id: 'REL-03',
      state: nasdaqLatest > nasdaqEma ? 'ACTIVE' : 'INACTIVE',
      weight: 1,
      detail: `Nasdaq ${nasdaqLatest.toFixed(2)} vs EMA20W ${nasdaqEma.toFixed(2)}`,
      values: {
        close: nasdaqLatest,
        ema20: nasdaqEma,
        gapPct: ((nasdaqLatest - nasdaqEma) / nasdaqEma) * 100,
      },
      anchor: anchorOf(nasdaqWeekly),
      anchorKind: 'weekly',
    },
  ];
}

/**
 * ETF-01 from the manual input file (Stage 1: "the pipeline consumes it and
 * marks it UNAVAILABLE automatically when expired").
 *
 * @param {{state:string, detail:string, expires_at:string}|null} manual
 * @param {Date} today
 */
export function evaluateEtfManual(manual, today) {
  // No ledger AND no manual file = nothing was measured. INACTIVE would be a
  // CLAIM ("flows were positive in only N of 4 weeks"), and its template says
  // exactly that; UNAVAILABLE is what doc 02 §10.1 defines for "cannot
  // confirm". Score-neutral either way — `scoreSignals` only awards points for
  // ACTIVE — so this changes the published SENTENCE, not the number
  // (self-audit 2026-08-24, same honesty rule as 5.127).
  let state = 'UNAVAILABLE';
  let detail =
    'No ETF flow ledger and no manual entry — scored unavailable per doc 02 §10.1 rather than reported as a measured miss.';
  if (manual) {
    const expired = new Date(manual.expires_at) < today;
    state = expired ? 'UNAVAILABLE' : manual.state;
    detail = expired
      ? `Manual entry expired ${manual.expires_at} → UNAVAILABLE per doc 02 §10.1 (was: ${manual.detail})`
      : manual.detail;
  }
  return [
    {
      id: 'ETF-01',
      state,
      weight: 2,
      detail,
      // 5.133 (audit 2026-08-24): the ETF-01 sentence templates reference
      // {positives} (ACTIVE/INACTIVE) and {snapshots}/{warmupTarget}
      // (UNAVAILABLE). This legacy manual path emitted none, so if it were ever
      // taken the generator's empty-slot guard would throw and stop the weekly
      // automation.
      //
      // CORRECTED same day (self-audit): the first fix filled {positives} with
      // `manual?.positives ?? 'n/a'`. The manual schema has NO `positives`
      // field, so an unexpired ACTIVE/INACTIVE entry would have rendered
      // "creations outpaced redemptions in n/a of the last 4 weeks" in four
      // languages — the empty-slot guard only catches '', not 'n/a'. That
      // swapped a fail-closed stop for a published sentence the data does not
      // support, which is the opposite of what 5.133 asked for. A manual
      // ACTIVE/INACTIVE verdict is a claim about the trailing-4 count, so it
      // must SHOW that count: `assertManualPositives` refuses the run with an
      // actionable message instead.
      values: {
        positives: assertManualPositives(state, manual),
        snapshots: 0,
        warmupTarget: WARMUP_TARGET_FOR_MANUAL,
      },
      anchor: manual ? manual.entered_at?.slice(0, 10) : null,
      anchorKind: 'manual',
    },
  ];
}

// ===========================================================================
// Scoring
// ===========================================================================

export const BANDS = [
  { code: 'HOSTILE', label: 'Hostile', min: 0, max: 2 },
  { code: 'DEFENSIVE', label: 'Defensive', min: 3, max: 5 },
  { code: 'NEUTRAL_MIXED', label: 'Neutral / Mixed', min: 6, max: 8 },
  { code: 'CONSTRUCTIVE', label: 'Constructive', min: 9, max: 11 },
  { code: 'VERY_FAVORABLE', label: 'Very Favorable', min: 12, max: 14 },
];

/** The top of the ratified scale (the last band's max; METH-2 pins the bands). */
export const MAX_SCORE = BANDS[BANDS.length - 1].max;

export function scoreSignals({ btc, macro, etf, rel }) {
  const pts = (list) => list.reduce((s, x) => s + (x.state === 'ACTIVE' ? x.weight : 0), 0);
  const groupTotals = {
    btc_structure: pts(btc),
    macro_environment: pts(macro),
    institutional_demand: pts(etf),
    relative_strength: pts(rel),
  };
  const score = Object.values(groupTotals).reduce((s, v) => s + v, 0);
  const band = BANDS.find((b) => score >= b.min && score <= b.max);
  return { groupTotals, score, band };
}

/**
 * F-M3 anchor coherence: weekly anchors must sit within a 7-day window.
 * Returns { spreadDays, warning } — warning is null when coherent.
 */
export function anchorCoherence(signals) {
  const weekly = signals.filter((x) => x.anchor && x.anchorKind === 'weekly');
  if (weekly.length < 2) return { spreadDays: 0, warning: null };
  const times = weekly.map((x) => new Date(`${x.anchor}T00:00:00Z`).getTime());
  const spreadDays = (Math.max(...times) - Math.min(...times)) / 86400000;
  if (spreadDays <= 7) return { spreadDays, warning: null };
  const newest = Math.max(...times);
  const laggards = weekly
    .filter((x) => (newest - new Date(`${x.anchor}T00:00:00Z`).getTime()) / 86400000 > 7)
    .map((x) => `${x.id}@${x.anchor}`);
  return {
    spreadDays,
    warning:
      `weekly anchor spread ${spreadDays.toFixed(0)}d > 7d — mark the laggards DELAYED ` +
      `in data-status.json instead of silently mixing anchors: ${laggards.join(', ')}`,
  };
}

function fmtUsd(n) {
  return `$${Math.round(n).toLocaleString('en-US')}`;
}
