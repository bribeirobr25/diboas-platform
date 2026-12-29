#!/usr/bin/env node
/**
 * Tools Stress Test — comprehensive scenario coverage (2026-05-23).
 *
 * Runs default + happy-path + edge-case + negative scenarios across all 11
 * /tools calculators × 4 locales. Output drives docs/tech/TOOLS_VALIDATION.md.
 *
 * Usage:
 *   node apps/web/scripts/tools-stress-test.mjs [--out path]
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDirectInvocation } from './market-refresh/lib/invocation.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, '..', 'src', 'lib', 'market-data', 'data');
const monthlyPrices = JSON.parse(
  fs.readFileSync(path.join(DATA_DIR, 'monthlyPrices.json'), 'utf8')
);
const monthlyFx = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'monthlyFx.json'), 'utf8'));

// F1 invariant (2026-05-23): catches Yahoo partial-trailing-bar duplicates
// re-introduced by future pull runs. See audit finding F1.
function assertUniqueYm(label, dataset) {
  for (const code of Object.keys(dataset)) {
    const months = dataset[code]?.months;
    if (!months || !months.length) continue;
    const unique = new Set(months.map((m) => m.ym));
    if (unique.size !== months.length) {
      const seen = new Set();
      const dupes = [];
      for (const m of months) {
        if (seen.has(m.ym)) dupes.push(m.ym);
        seen.add(m.ym);
      }
      throw new Error(
        `${label}.${code}: ${months.length} rows but only ${unique.size} unique ym (duplicates: ${[...new Set(dupes)].join(', ')})`
      );
    }
  }
}
assertUniqueYm('monthlyPrices', monthlyPrices);
assertUniqueYm('monthlyFx', monthlyFx);

// ────────────────────────────────────────────────────────────────────────
// FALLBACK_MARKET_DATA mirror (synced with apps/web/src/lib/market-data/constants.ts)
// ────────────────────────────────────────────────────────────────────────
export const FALLBACK = {
  bankRates: {
    en: { savings: 0.38, savingsHighYield: 4.1 },
    'pt-BR': { savings: 6.83, savingsCurrent: 6.17, selicAnnualPct: 14.5, trMonthlyPct: 0.0 },
    es: { savings: 2.0 },
    de: { savings: 2.3 },
  },
  scenarioRates: { conservative: 7, historical: 10, optimistic: 14 },
  inflationRates: {
    en: { current: 0.038, average5y: 0.045, cumulativeSince2010: 0.523, average16y: 0.0262 },
    'pt-BR': { current: 0.0439, average5y: 0.059, cumulativeSince2010: 1.45, average16y: 0.0565 },
    de: { current: 0.029, average5y: 0.041, cumulativeSince2010: 0.41, average16y: 0.0212 },
    es: { current: 0.035, average5y: 0.041, cumulativeSince2010: 0.41, average16y: 0.0212 },
  },
  exchangeRates: {
    BRL: { annualDepreciation: 0.0621 },
    // FX-16 D1 (Bar 2026-05-26): forward annualDepreciation moved from 1.23%
    // to 0.55%. The retrospective card computes its yearly rate from the anchors (5.854).
    EUR: { annualDepreciation: 0.0055 },
    // 14 new currencies (FX-16 D1+D8 / Bar 2026-05-26). Forward calibration
    // assumptions per `docs/tools/usd_fx_projection_model_consolidated.md` §6.
    GBP: { annualDepreciation: 0.009 },
    CAD: { annualDepreciation: 0.0057 },
    AUD: { annualDepreciation: 0.0075 },
    JPY: { annualDepreciation: 0.015 },
    INR: { annualDepreciation: 0.033 },
    MXN: { annualDepreciation: 0.0275 },
    ZAR: { annualDepreciation: 0.0473 },
    KRW: { annualDepreciation: 0.0153 },
    SGD: { annualDepreciation: -0.007 },
    HKD: { annualDepreciation: 0 },
    AED: { annualDepreciation: 0 },
    ILS: { annualDepreciation: -0.0023 },
    CHF: { annualDepreciation: -0.0179 },
    PLN: { annualDepreciation: 0.0119 },
  },
};
/**
 * The scenario rates every calculation reads (post-merge audit, 2026-11-11): they were typed as
 * 7/10/14 (and 0.07/0.1) at ~30 call sites, so the check that this table equals the product's
 * proved nothing. Percent, as the product's SCENARIO_RATES.
 */
const RATES = FALLBACK.scenarioRates;

const LOCALE_CURRENCY = { en: 'USD', 'pt-BR': 'BRL', es: 'EUR', de: 'EUR' };

// ────────────────────────────────────────────────────────────────────────
// Formula library (mirror of lib/market-data/formulas/)
// ────────────────────────────────────────────────────────────────────────
const annualToMonthly = (r) => Math.pow(1 + r, 1 / 12) - 1;

function lumpSumFV(p, r, y) {
  return p * Math.pow(1 + r, y);
}

export function annuityFV(pmt, r, n) {
  if (n <= 0 || pmt <= 0) return 0;
  const i = annualToMonthly(r);
  return i === 0 ? pmt * n : (pmt * (Math.pow(1 + i, n) - 1)) / i;
}

function purchasingPower(amt, y, infl) {
  return infl <= 0 ? amt : amt / Math.pow(1 + infl, y);
}

function selectInflationRate(locale, horizonMonths) {
  return horizonMonths <= 24
    ? FALLBACK.inflationRates[locale].current
    : FALLBACK.inflationRates[locale].average5y;
}

function deriveHorizonMatchedCAGR(currency, horizonYears) {
  const fx = monthlyFx[currency];
  if (!fx?.months?.length || fx.months.length < 12) return 0;
  const desired = Math.max(12, Math.round(horizonYears * 12));
  const win = Math.min(desired, fx.months.length);
  const sliced = fx.months.slice(-win);
  const s = sliced[0]?.closeLocalPerUsd;
  const e = sliced[sliced.length - 1]?.closeLocalPerUsd;
  if (!s || !e || s <= 0 || e <= 0) return 0;
  return Math.pow(e / s, 1 / ((sliced.length - 1) / 12)) - 1;
}

function resolveDep(currency, years) {
  // FX-16 D1 priority (Bar 2026-05-26): calibrated constant wins over live
  // FX derivation. The live derivation is semantically a retrospective
  // endpoint-pair CAGR and was producing 1.23% for EUR (the retired PT3
  // value); calibrated constant is 0.55% (the locked forward assumption).
  // See `apps/web/src/lib/market-data/formulas/horizonMatchedCagr.ts` for
  // the full rationale.
  if (!currency || currency === 'USD') return 0;
  const calibrated = FALLBACK.exchangeRates[currency]?.annualDepreciation;
  if (typeof calibrated === 'number') return calibrated;
  const live = deriveHorizonMatchedCAGR(currency, years);
  return live;
}

export function effRate(usdPct, locale, years) {
  const currency = LOCALE_CURRENCY[locale];
  const dep = resolveDep(currency, years);
  return (1 + usdPct / 100) * (1 + dep) - 1;
}

function derivePoupancaRate(selicPct, trMonthlyPct = 0) {
  if (!Number.isFinite(selicPct) || selicPct < 0) return 0;
  const trMo = trMonthlyPct / 100;
  if (selicPct > 8.5) return Math.pow(1 + 0.005 + trMo, 12) - 1;
  return 0.7 * (selicPct / 100) + (Math.pow(1 + trMo, 12) - 1);
}

function monthsToTarget(target, monthly, annualRate, annualInfl = 0, initial = 0) {
  if (monthly <= 0 && initial <= 0) return Infinity;
  const r = annualToMonthly(annualRate);
  const i = annualToMonthly(annualInfl);
  let bal = initial,
    tgt = target;
  for (let m = 1; m <= 1200; m++) {
    tgt *= 1 + i;
    bal = bal * (1 + r) + monthly;
    if (bal >= tgt) return m;
  }
  return Infinity;
}

function cadenceToMonthly(amount, cadence) {
  switch (cadence) {
    case 'oneTime':
      return 0;
    case 'daily':
      return (amount * 365) / 12;
    case 'weekly':
      return (amount * 52) / 12;
    case 'monthly':
      return amount;
    case 'quarterly':
      return amount / 3;
    case 'semiAnnual':
      return amount / 6;
    case 'yearly':
      return amount / 12;
  }
}

// Asset native currency map (mirror of calculator.ts ASSET_NATIVE_CURRENCY).
const ASSET_NATIVE_CCY = {
  BTC: 'USD',
  SP500: 'USD',
  QQQ: 'USD',
  MSCI_WORLD: 'USD',
  GOLD: 'USD',
  TLT: 'USD',
  IBOVESPA: 'BRL',
  DAX: 'EUR',
};

// Forward-fill FX lookup (mirror of calculator.ts buildFxLookup).
function buildFxLookup(fromCcy, toCcy) {
  if (fromCcy === toCcy) return () => 1;
  if (fromCcy !== 'USD' && toCcy !== 'USD') {
    const toUsd = buildFxLookup(fromCcy, 'USD');
    const fromUsd = buildFxLookup('USD', toCcy);
    return (ym) => toUsd(ym) * fromUsd(ym);
  }
  const seriesCcy = fromCcy === 'USD' ? toCcy : fromCcy;
  const series = monthlyFx[seriesCcy];
  if (!series || !series.months.length) {
    throw new Error(`monthlyFx[${seriesCcy}] required for cross-currency calc`);
  }
  const sortedYms = series.months.map((b) => b.ym).sort();
  const map = new Map(series.months.map((b) => [b.ym, b.closeLocalPerUsd]));
  const direction = fromCcy === 'USD' ? 'mul' : 'div';
  return (ym) => {
    let v = map.get(ym);
    if (v === undefined) {
      // Binary forward-fill: largest ym <= requested
      let lo = 0,
        hi = sortedYms.length - 1,
        found = -1;
      while (lo <= hi) {
        const mid = (lo + hi) >> 1;
        if (sortedYms[mid] <= ym) {
          found = mid;
          lo = mid + 1;
        } else {
          hi = mid - 1;
        }
      }
      if (found === -1) throw new Error(`monthlyFx[${seriesCcy}] no usable rate for ${ym}`);
      v = map.get(sortedYms[found]);
    }
    return direction === 'mul' ? v : 1 / v;
  };
}

// Asset history monthly replay (cross-currency aware as of 2026-05-23).
/** The end month every asset-history scenario uses when none is passed (see computeScenarios). */
let DEFAULT_END_YM = null;

export function assetHistoryDcaReplay(
  asset,
  startYear,
  amount,
  basis = 'total_return',
  displayCurrency = 'USD',
  { endYm = DEFAULT_END_YM } = {}
) {
  const series = monthlyPrices[asset]?.months;
  if (!series) return null;
  const startIdx = series.findIndex((m) => parseInt(m.ym.slice(0, 4), 10) === startYear);
  if (startIdx === -1) return { error: `no data for ${asset} in ${startYear}` };
  // A product-truth gate is pinned to an end month (5.853), so a monthly append never moves it.
  const endIdx = endYm == null ? series.length - 1 : series.findIndex((m) => m.ym === endYm);
  if (endIdx === -1) return { error: `no data for ${asset} in ${endYm}` };
  const window = series.slice(startIdx, endIdx + 1);
  const assetCcy = ASSET_NATIVE_CCY[asset];
  const fxIn = displayCurrency === assetCcy ? null : buildFxLookup(displayCurrency, assetCcy);
  const fxOut = displayCurrency === assetCcy ? null : buildFxLookup(assetCcy, displayCurrency);
  let unitsClose = 0,
    unitsLow = 0,
    unitsHigh = 0;
  for (const m of window) {
    const usePriceOnly = basis === 'price_only' && m.closePriceOnly != null;
    const close = usePriceOnly ? m.closePriceOnly : m.close;
    let effHigh = m.high;
    let effLow = m.low;
    if (basis === 'total_return' && m.closePriceOnly != null && m.closePriceOnly > 0) {
      const factor = m.close / m.closePriceOnly;
      effHigh = m.high * factor;
      effLow = m.low * factor;
    }
    if (close <= 0 || effLow <= 0 || effHigh <= 0) continue;
    const amountInAssetCcy = fxIn ? amount * fxIn(m.ym) : amount;
    unitsClose += amountInAssetCcy / close;
    unitsLow += amountInAssetCcy / effLow;
    unitsHigh += amountInAssetCcy / effHigh;
  }
  const final = window[window.length - 1];
  const finalUsePriceOnly = basis === 'price_only' && final.closePriceOnly != null;
  const finalPrice = finalUsePriceOnly ? final.closePriceOnly : final.close;
  const fxBack = fxOut ? fxOut(final.ym) : 1;
  const confidence = asset === 'BTC' ? (startYear <= 2012 ? 'LOW' : 'MEDIUM') : 'HIGH';
  return {
    months: window.length,
    totalContributed: amount * window.length,
    terminalValue: Math.round(unitsClose * finalPrice * fxBack),
    rangeLow: Math.round(unitsHigh * finalPrice * fxBack),
    rangeHigh: Math.round(unitsLow * finalPrice * fxBack),
    confidence,
    basis,
    displayCurrency,
    startYm: window[0].ym,
    endYm: final.ym,
  };
}

function assetHistoryLumpSum(
  asset,
  startYear,
  amount,
  basis = 'total_return',
  displayCurrency = 'USD',
  { endYm = DEFAULT_END_YM } = {}
) {
  const series = monthlyPrices[asset]?.months;
  if (!series) return null;
  const startIdx = series.findIndex((m) => parseInt(m.ym.slice(0, 4), 10) === startYear);
  if (startIdx === -1) return { error: `no data for ${asset} in ${startYear}` };
  const start = series[startIdx];
  const endIdx = endYm == null ? series.length - 1 : series.findIndex((m) => m.ym === endYm);
  if (endIdx === -1) return { error: `no data for ${asset} in ${endYm}` };
  const final = series[endIdx];
  const startPrice =
    basis === 'price_only' && start.closePriceOnly != null ? start.closePriceOnly : start.close;
  const finalPrice =
    basis === 'price_only' && final.closePriceOnly != null ? final.closePriceOnly : final.close;
  // Cross-currency lump-sum (2026-05-23): convert at start FX → grow → convert back at end FX.
  const assetCcy = ASSET_NATIVE_CCY[asset];
  const fxStart =
    displayCurrency === assetCcy ? 1 : buildFxLookup(displayCurrency, assetCcy)(start.ym);
  const fxEnd =
    displayCurrency === assetCcy ? 1 : buildFxLookup(assetCcy, displayCurrency)(final.ym);
  const amountInAssetCcy = amount * fxStart;
  const terminalInAssetCcy = amountInAssetCcy * (finalPrice / startPrice);
  const terminalInDisplay = terminalInAssetCcy * fxEnd;
  return {
    months: series.length - startIdx,
    totalContributed: amount,
    terminalValue: Math.round(terminalInDisplay),
    startYm: start.ym,
    endYm: final.ym,
    confidence: asset === 'BTC' && startYear <= 2012 ? 'LOW' : asset === 'BTC' ? 'MEDIUM' : 'HIGH',
    basis,
    displayCurrency,
  };
}

function projectCardFeeSavings(monthlyVolume, processorFeeRate, avgTx) {
  if (monthlyVolume < 0 || processorFeeRate < 0) return null;
  const monthlyFee = monthlyVolume * processorFeeRate;
  return {
    monthlyFee: Math.round(monthlyFee * 100) / 100,
    annualFee: Math.round(monthlyFee * 12 * 100) / 100,
    diboasSavings: Math.round(monthlyFee * 12 * 100) / 100,
    perTxFee: avgTx > 0 ? Math.round(avgTx * processorFeeRate * 100) / 100 : null,
  };
}

// ────────────────────────────────────────────────────────────────────────
// Scenario runners — one per tool, returning array of {label, input, output, expectation, status}
// ────────────────────────────────────────────────────────────────────────
const LOCALES = ['en', 'pt-BR', 'es', 'de'];

function runCompoundInterest() {
  const scenarios = [];
  // Defaults per locale
  const defaults = {
    en: { amount: 5, cadence: 'daily', years: 12 },
    'pt-BR': { amount: 25, cadence: 'daily', years: 12 },
    es: { amount: 3, cadence: 'daily', years: 12 },
    de: { amount: 4, cadence: 'daily', years: 12 },
  };
  for (const loc of LOCALES) {
    const i = defaults[loc];
    const monthly = cadenceToMonthly(i.amount, i.cadence);
    const months = i.years * 12;
    scenarios.push({
      category: 'default',
      label: `default ${loc}`,
      input: { ...i, locale: loc },
      output: {
        monthlyEq: Math.round(monthly * 100) / 100,
        bank: Math.round(annuityFV(monthly, FALLBACK.bankRates[loc].savings / 100, months)),
        conservative: Math.round(
          annuityFV(monthly, effRate(RATES.conservative, loc, i.years), months)
        ),
        historical: Math.round(annuityFV(monthly, effRate(RATES.historical, loc, i.years), months)),
        optimistic: Math.round(annuityFV(monthly, effRate(RATES.optimistic, loc, i.years), months)),
      },
    });
  }
  // Cadence sweep
  for (const cad of [
    'oneTime',
    'daily',
    'weekly',
    'monthly',
    'quarterly',
    'semiAnnual',
    'yearly',
  ]) {
    const amount = cad === 'oneTime' ? 10000 : 200;
    const monthly = cadenceToMonthly(amount, cad);
    scenarios.push({
      category: 'happy-cadence',
      label: `cadence=${cad}`,
      input: { amount, cadence: cad, years: 10, locale: 'en' },
      output: {
        monthlyEq: Math.round(monthly * 100) / 100,
        historical:
          cad === 'oneTime'
            ? Math.round(lumpSumFV(amount, RATES.historical / 100, 10))
            : Math.round(annuityFV(monthly, RATES.historical / 100, 120)),
      },
    });
  }
  // Edge: minimum amount per locale (exercises FX hedge at tiny scale)
  for (const loc of LOCALES) {
    scenarios.push({
      category: 'edge-min',
      label: `${loc}: amount=0.01 × 1y monthly`,
      input: { amount: 0.01, cadence: 'monthly', years: 1, locale: loc },
      output: {
        historical: Math.round(annuityFV(0.01, effRate(RATES.historical, loc, 1), 12) * 100) / 100,
        effRate: Math.round(effRate(RATES.historical, loc, 1) * 10000) / 100 + '%',
      },
    });
  }
  // Edge: max amount + max years per locale
  for (const loc of LOCALES) {
    scenarios.push({
      category: 'edge-max',
      label: `${loc}: INPUT_BOUNDS.amount.max × 14% × 40y oneTime`,
      input: { amount: 1_000_000_000, cadence: 'oneTime', years: 40, locale: loc },
      output: {
        lumpSumFV_optimistic: lumpSumFV(1_000_000_000, effRate(RATES.optimistic, loc, 40), 40),
        effRate: Math.round(effRate(RATES.optimistic, loc, 40) * 10000) / 100 + '%',
      },
    });
  }
  // Edge: pt-BR retirement R$7.34M (PT1 acceptance)
  scenarios.push({
    category: 'PT-acceptance',
    label: 'pt-BR R$2000/mo × 25y (PT1 Bar-signed)',
    input: { amount: 2000, cadence: 'monthly', years: 25, locale: 'pt-BR' },
    output: {
      historical: Math.round(annuityFV(2000, effRate(RATES.historical, 'pt-BR', 25), 300)),
    },
  });
  // PT3: de €400/mo × 25y
  scenarios.push({
    category: 'PT-acceptance',
    label: 'de €400/mo × 25y (PT3 Bar-signed)',
    input: { amount: 400, cadence: 'monthly', years: 25, locale: 'de' },
    output: { historical: Math.round(annuityFV(400, effRate(RATES.historical, 'de', 25), 300)) },
  });
  // Negative: amount=0 per locale
  for (const loc of LOCALES) {
    scenarios.push({
      category: 'negative-zero',
      label: `${loc}: amount=0`,
      input: { amount: 0, cadence: 'monthly', years: 10, locale: loc },
      output: { historical: 0, note: 'calculator validates >0; engine returns 0 FV' },
    });
  }
  return scenarios;
}

function runRetirement() {
  return [
    {
      category: 'default',
      label: 'default en',
      input: { amount: 500, years: 25, locale: 'en' },
      output: { historical: Math.round(annuityFV(500, RATES.historical / 100, 300)) },
    },
    {
      category: 'default',
      label: 'default pt-BR (PT1 Bar-signed)',
      input: { amount: 2000, years: 25, locale: 'pt-BR' },
      output: {
        historical: Math.round(annuityFV(2000, effRate(RATES.historical, 'pt-BR', 25), 300)),
      },
    },
    {
      category: 'default',
      label: 'default de (PT3 Bar-signed)',
      input: { amount: 400, years: 25, locale: 'de' },
      output: { historical: Math.round(annuityFV(400, effRate(RATES.historical, 'de', 25), 300)) },
    },
    {
      category: 'default',
      label: 'default es',
      input: { amount: 400, years: 25, locale: 'es' },
      output: { historical: Math.round(annuityFV(400, effRate(RATES.historical, 'es', 25), 300)) },
    },
    {
      category: 'edge-young',
      label: '$100/mo × 40y starting young',
      input: { amount: 100, years: 40, locale: 'en' },
      output: { historical: Math.round(annuityFV(100, RATES.historical / 100, 480)) },
    },
    {
      category: 'edge-shorter',
      label: '$1000/mo × 10y',
      input: { amount: 1000, years: 10, locale: 'en' },
      output: { historical: Math.round(annuityFV(1000, RATES.historical / 100, 120)) },
    },
  ];
}

function runGoalSavings() {
  return [
    {
      category: 'default',
      label: 'default en',
      input: { amount: 200, years: 10, locale: 'en' },
      output: { historical: Math.round(annuityFV(200, RATES.historical / 100, 120)) },
    },
    {
      category: 'default',
      label: 'default pt-BR',
      input: { amount: 1000, years: 10, locale: 'pt-BR' },
      output: {
        historical: Math.round(annuityFV(1000, effRate(RATES.historical, 'pt-BR', 10), 120)),
      },
    },
    {
      category: 'longer-horizon',
      label: 'en 20y',
      input: { amount: 200, years: 20, locale: 'en' },
      output: { historical: Math.round(annuityFV(200, RATES.historical / 100, 240)) },
    },
  ];
}

function runEmergencyFund() {
  const scenarios = [];
  // Defaults
  const defaults = {
    en: { exp: 2900, sav: 300, mult: 6 },
    'pt-BR': { exp: 2700, sav: 270, mult: 6 },
    es: { exp: 1500, sav: 150, mult: 6 },
    de: { exp: 2000, sav: 200, mult: 6 },
  };
  for (const loc of LOCALES) {
    const i = defaults[loc];
    const target = i.exp * i.mult;
    const bankApy = FALLBACK.bankRates[loc].savings / 100;
    const infl = FALLBACK.inflationRates[loc].average5y;
    const horizonYrs = Math.max(1, target / (i.sav * 12));
    const dibApy = effRate(RATES.historical, loc, horizonYrs);
    scenarios.push({
      category: 'default',
      label: `default ${loc}`,
      input: { ...i, locale: loc },
      output: {
        target,
        diboasMonths: monthsToTarget(target, i.sav, dibApy, infl),
        bankMonths: monthsToTarget(target, i.sav, bankApy, infl),
      },
    });
  }
  // Edge: bank rate vs inflation per locale (some unreachable, some fine)
  for (const loc of LOCALES) {
    const target = loc === 'pt-BR' ? 30000 : 15000;
    const sav = loc === 'pt-BR' ? 500 : 100;
    const bankApy = FALLBACK.bankRates[loc].savings / 100;
    const infl = FALLBACK.inflationRates[loc].average5y;
    scenarios.push({
      category: 'edge-bank-vs-inflation',
      label: `${loc}: bank ${(bankApy * 100).toFixed(2)}% vs infl ${(infl * 100).toFixed(1)}%, target ${target} sav ${sav}/mo`,
      input: { exp: target / 12, sav, mult: 12, locale: loc },
      output: {
        bankBeatsInflation: bankApy > infl,
        bankMonths: monthsToTarget(target, sav, bankApy, infl),
        diboasMonths: monthsToTarget(
          target,
          sav,
          effRate(RATES.historical, loc, horizon0(target, sav)),
          infl
        ),
      },
    });
  }
  // Edge: very high savings (fast reach) per locale
  for (const loc of LOCALES) {
    const target = loc === 'pt-BR' ? 15000 : 3000;
    const sav = loc === 'pt-BR' ? 25000 : 5000;
    scenarios.push({
      category: 'edge-fast',
      label: `${loc}: exp small sav large (fast)`,
      input: { exp: target / 3, sav, mult: 3, locale: loc },
      output: {
        diboasMonths: monthsToTarget(
          target,
          sav,
          effRate(RATES.historical, loc, 1),
          FALLBACK.inflationRates[loc].average5y
        ),
      },
    });
  }
  // Negative: savings=0 per locale
  for (const loc of LOCALES) {
    scenarios.push({
      category: 'negative-zero',
      label: `${loc}: sav=0 → unreachable`,
      input: { exp: 2900, sav: 0, mult: 6, locale: loc },
      output: { diboasMonths: Infinity, note: 'calculator returns null/blank' },
    });
  }
  return scenarios;
}
function horizon0(target, monthly) {
  return Math.max(1, target / (monthly * 12));
}

function runTimeToTarget() {
  const scenarios = [];
  for (const loc of LOCALES) {
    const target = loc === 'pt-BR' ? 250000 : loc === 'en' ? 50000 : 40000;
    const contrib = loc === 'pt-BR' ? 1000 : loc === 'en' ? 250 : 200;
    const horizonYrs = Math.max(1, target / (contrib * 12));
    scenarios.push({
      category: 'default',
      label: `default ${loc}`,
      input: { target, contribution: contrib, locale: loc },
      output: {
        bankMonths: monthsToTarget(target, contrib, FALLBACK.bankRates[loc].savings / 100),
        conservativeMonths: monthsToTarget(
          target,
          contrib,
          effRate(RATES.conservative, loc, horizonYrs)
        ),
        historicalMonths: monthsToTarget(
          target,
          contrib,
          effRate(RATES.historical, loc, horizonYrs)
        ),
        optimisticMonths: monthsToTarget(
          target,
          contrib,
          effRate(RATES.optimistic, loc, horizonYrs)
        ),
      },
    });
  }
  // Edge: contribution=0 with positive initial (growth-only) per locale
  for (const loc of LOCALES) {
    const initial = loc === 'pt-BR' ? 50000 : 10000;
    const target = loc === 'pt-BR' ? 100000 : 20000;
    const ccy = LOCALE_CURRENCY[loc];
    scenarios.push({
      category: 'edge-growth-only',
      label: `${loc}: contrib=0 initial=${initial} ${ccy} target=${target}`,
      input: { target, initialAmount: initial, contribution: 0, locale: loc },
      output: {
        historicalMonths: monthsToTarget(target, 0, effRate(RATES.historical, loc, 10), 0, initial),
      },
    });
  }
  // Edge: target unreachable per locale (1200-month cap)
  for (const loc of LOCALES) {
    const target = loc === 'pt-BR' ? 50_000_000 : 10_000_000;
    scenarios.push({
      category: 'edge-unreachable',
      label: `${loc}: target=${target} contrib=100/mo`,
      input: { target, contribution: 100, locale: loc },
      output: {
        historicalMonths: monthsToTarget(target, 100, effRate(RATES.historical, loc, 100)),
        note: '1200-month cap → Infinity',
      },
    });
  }
  return scenarios;
}

function runAssetHistory() {
  const scenarios = [];
  // Helper: map locale → displayCurrency (mirror of Default.tsx logic).
  const localeToCcy = (l) => (l === 'pt-BR' ? 'BRL' : l === 'es' || l === 'de' ? 'EUR' : 'USD');
  // Defaults — each locale now does the FX-path conversion (BRL/EUR users
  // get results in their local currency, not USD numbers with foreign symbol).
  for (const loc of LOCALES) {
    const ccy = localeToCcy(loc);
    const r = assetHistoryDcaReplay('BTC', 2016, loc === 'pt-BR' ? 500 : 100, 'total_return', ccy);
    scenarios.push({
      category: 'default',
      label: `BTC 2016 DCA default ${loc}`,
      input: {
        asset: 'BTC',
        startYear: 2016,
        mode: 'monthlyDca',
        amount: loc === 'pt-BR' ? 500 : 100,
        locale: loc,
        displayCurrency: ccy,
      },
      output: r,
    });
  }
  // All 8 assets at 2016 DCA $100/mo
  for (const asset of ['BTC', 'SP500', 'QQQ', 'MSCI_WORLD', 'GOLD', 'TLT', 'IBOVESPA', 'DAX']) {
    const r = assetHistoryDcaReplay(asset, 2016, 100);
    scenarios.push({
      category: 'happy-asset-sweep',
      label: `${asset} 2016 DCA $100/mo`,
      input: { asset, startYear: 2016, mode: 'monthlyDca', amount: 100 },
      output: r,
    });
  }
  // BTC 2010 DCA — LOW confidence range (M6 calm-framing)
  scenarios.push({
    category: 'M6-low-confidence',
    label: 'BTC 2010 DCA $100/mo',
    input: { asset: 'BTC', startYear: 2010, mode: 'monthlyDca', amount: 100 },
    output: assetHistoryDcaReplay('BTC', 2010, 100),
    note: 'expected: error (BTC Yahoo data starts Sep 2014); 2010 BTC handled by legacy path with research-anchored range',
  });
  // BTC 2014 first available year for BTC
  scenarios.push({
    category: 'edge-data-floor',
    label: 'BTC 2014 DCA $100/mo (starts 2014-01 post-v1.4 CoinMetrics backfill)',
    input: { asset: 'BTC', startYear: 2014, mode: 'monthlyDca', amount: 100 },
    output: assetHistoryDcaReplay('BTC', 2014, 100),
  });
  // PT2 toggle: SP500 total return vs price only
  const trCase = assetHistoryDcaReplay('SP500', 2010, 100, 'total_return');
  const priceCase = assetHistoryDcaReplay('SP500', 2010, 100, 'price_only');
  scenarios.push({
    category: 'PT2-toggle',
    label: 'SP500 2010 DCA $100/mo — TR vs price-only delta',
    input: { asset: 'SP500', startYear: 2010, mode: 'monthlyDca', amount: 100 },
    output: {
      totalReturn: trCase?.terminalValue,
      priceOnly: priceCase?.terminalValue,
      deltaPct:
        trCase && priceCase
          ? Math.round((trCase.terminalValue / priceCase.terminalValue - 1) * 100 * 100) / 100
          : null,
    },
  });
  // Lump sum vs DCA (F6 landed v2 schema 2026-05-23: input carries
  // explicit `lumpSumAmount` + `dcaAmount`; `amount` field removed).
  const lump = assetHistoryLumpSum('BTC', 2016, 12200);
  const dca = assetHistoryDcaReplay('BTC', 2016, 100);
  scenarios.push({
    category: 'mode-comparison',
    label: 'BTC 2016 lump $12,200 vs DCA $100/mo (same contributed)',
    input: { asset: 'BTC', startYear: 2016, lumpSumAmount: 12200, dcaAmount: 100 },
    output: { lumpSum: lump?.terminalValue, dca: dca?.terminalValue },
    note: 'Compound input: lumpSum leg uses lumpSumAmount (one-time at 2016-01-01 close); DCA leg uses dcaAmount per month × 125 months. Auditor implementations key into each leg via the explicit fields. F6 schema split landed 2026-05-23 v2 vectors per Auditor 4 finding.',
  });
  // 2026 start — only 6 months
  scenarios.push({
    category: 'edge-recent',
    label: 'SP500 2026 DCA $100/mo (only 6 months)',
    input: { asset: 'SP500', startYear: 2026, mode: 'monthlyDca', amount: 100 },
    output: assetHistoryDcaReplay('SP500', 2026, 100),
  });
  // Negative: invalid asset (would throw)
  scenarios.push({
    category: 'negative-bad-asset',
    label: 'invalid asset "FOO"',
    input: { asset: 'FOO', startYear: 2016, mode: 'monthlyDca', amount: 100 },
    output: { error: 'AssetHistoryDataError: no monthly series for FOO' },
  });
  return scenarios;
}

function runInflationImpact() {
  const scenarios = [];
  // Defaults
  for (const loc of LOCALES) {
    const amt = loc === 'pt-BR' ? 5000 : 1000;
    const yrs = 10;
    const inflRate = selectInflationRate(loc, yrs * 12);
    scenarios.push({
      category: 'default',
      label: `${loc} forward default`,
      input: { amount: amt, years: yrs, locale: loc },
      output: {
        cashRealValue: Math.round(purchasingPower(amt, yrs, inflRate)),
        loss: Math.round(amt - purchasingPower(amt, yrs, inflRate)),
        // the conservative scenario rate — founder F-6 ruling 2026-07-11 (was the historical one)
        investedNominal: Math.round(lumpSumFV(amt, RATES.conservative / 100, yrs)),
        investedReal: Math.round(
          lumpSumFV(amt, RATES.conservative / 100, yrs) / Math.pow(1 + inflRate, yrs)
        ),
      },
    });
  }
  // Retrospective mode
  for (const loc of LOCALES) {
    const amt = loc === 'pt-BR' ? 5000 : 1000;
    const cum = FALLBACK.inflationRates[loc].cumulativeSince2010;
    scenarios.push({
      category: 'retrospective',
      label: `${loc} since 2010`,
      input: { amount: amt, locale: loc, mode: 'retrospective' },
      output: {
        equivalentToday: Math.round(amt * (1 + cum)),
        purchasingPowerLost: Math.round(amt - amt / (1 + cum)),
      },
    });
  }
  // Edge: 2-year horizon per locale (uses .current vs .average5y)
  for (const loc of LOCALES) {
    const inflShort = selectInflationRate(loc, 24); // ≤ 24mo → .current
    const inflLong = selectInflationRate(loc, 25); // > 24mo → .average5y
    scenarios.push({
      category: 'edge-boundary-24mo',
      label: `${loc}: 2y uses .current ${(inflShort * 100).toFixed(2)}%; 3y uses .average5y ${(inflLong * 100).toFixed(2)}%`,
      input: { amount: 1000, years: 2, locale: loc },
      output: {
        inflRateAt24mo: inflShort,
        inflRateAt25mo: inflLong,
        cashRealValueAt2y: Math.round(purchasingPower(1000, 2, inflShort) * 100) / 100,
      },
    });
  }
  // Edge: 30-year horizon per locale
  for (const loc of LOCALES) {
    const infl = FALLBACK.inflationRates[loc].average5y;
    scenarios.push({
      category: 'edge-long',
      label: `${loc}: 30y at average5y inflation`,
      input: { amount: 1000, years: 30, locale: loc },
      output: {
        realValue: Math.round(purchasingPower(1000, 30, infl)),
        purchasingPowerLossPct: Math.round((1 - 1 / Math.pow(1 + infl, 30)) * 10000) / 100 + '%',
      },
    });
  }
  return scenarios;
}

function runCurrencyDepreciation() {
  const scenarios = [];
  for (const loc of LOCALES) {
    const ccy = LOCALE_CURRENCY[loc];
    const amt = loc === 'pt-BR' ? 50000 : 10000;
    const yrs = 5;
    const bankApy = FALLBACK.bankRates[loc].savings / 100;
    const dep = resolveDep(ccy, yrs);
    scenarios.push({
      category: 'default',
      label: `${loc} forward default`,
      input: { amount: amt, years: yrs, currency: ccy, locale: loc },
      output: {
        cashIdle: amt,
        bankFV: Math.round(lumpSumFV(amt, bankApy, yrs)),
        diboasFV: Math.round(lumpSumFV(amt, (1 + RATES.historical / 100) * (1 + dep) - 1, yrs)),
        depreciationRate: Math.round(dep * 10000) / 100 + '%',
      },
    });
  }
  // pt-BR 10-year horizon (PT1 magnitude)
  scenarios.push({
    category: 'PT1-context',
    label: 'pt-BR R$50k × 10y (longer horizon → higher dep)',
    input: { amount: 50000, years: 10, currency: 'BRL', locale: 'pt-BR' },
    output: {
      diboasFV: Math.round(
        lumpSumFV(50000, (1 + RATES.historical / 100) * (1 + resolveDep('BRL', 10)) - 1, 10)
      ),
    },
  });
  // USD = no hedge
  scenarios.push({
    category: 'edge-usd',
    label: 'USD selected (no depreciation)',
    input: { amount: 10000, years: 5, currency: 'USD', locale: 'en' },
    output: {
      diboasFV: Math.round(lumpSumFV(10000, RATES.historical / 100, 5)),
      depreciationRate: '0%',
    },
  });
  return scenarios;
}

function runCardFees() {
  const scenarios = [];
  const defaults = {
    en: { vol: 50000, fee: 0.029, tx: 75 },
    'pt-BR': { vol: 250000, fee: 0.03, tx: 250 },
    es: { vol: 40000, fee: 0.008, tx: 60 },
    de: { vol: 40000, fee: 0.008, tx: 60 },
  };
  for (const loc of LOCALES) {
    const i = defaults[loc];
    scenarios.push({
      category: 'default',
      label: `default ${loc} (Phase H fees)`,
      input: { monthlyVolume: i.vol, processorFeePct: i.fee * 100, avgTx: i.tx, locale: loc },
      output: projectCardFeeSavings(i.vol, i.fee, i.tx),
    });
  }
  // Edge: zero volume per locale
  for (const loc of LOCALES) {
    scenarios.push({
      category: 'edge-zero',
      label: `${loc}: monthlyVolume=0`,
      input: { monthlyVolume: 0, processorFeePct: defaults[loc].fee * 100, locale: loc },
      output: projectCardFeeSavings(0, defaults[loc].fee, 0),
    });
  }
  // Edge: very large volume per locale (B2B chain)
  for (const loc of LOCALES) {
    const vol = loc === 'pt-BR' ? 5_000_000 : 1_000_000;
    scenarios.push({
      category: 'edge-large',
      label: `${loc}: ${vol.toLocaleString('en-US')}/mo × ${defaults[loc].fee * 100}%`,
      input: { monthlyVolume: vol, processorFeePct: defaults[loc].fee * 100, locale: loc },
      output: projectCardFeeSavings(vol, defaults[loc].fee, 0),
    });
  }
  // IFR cap context: ES/DE at 0.8% (Phase H) vs US 2.9%
  scenarios.push({
    category: 'phase-h-IFR',
    label: 'EU IFR effective MSC vs US Stripe rate — same volume',
    input: { monthlyVolume: 50000, note: 'ES/DE 0.008 vs en 0.029' },
    output: {
      US_annual: projectCardFeeSavings(50000, 0.029, 75).annualFee,
      ES_DE_annual: projectCardFeeSavings(50000, 0.008, 60).annualFee,
      diBoaSSavingsDelta:
        projectCardFeeSavings(50000, 0.029, 75).annualFee -
        projectCardFeeSavings(50000, 0.008, 60).annualFee,
    },
  });
  // Edge: 0% fee
  scenarios.push({
    category: 'edge-no-fee',
    label: 'processorFee=0% (e.g., debit-only with US Durbin cap fully absorbed)',
    input: { monthlyVolume: 50000, processorFeePct: 0 },
    output: projectCardFeeSavings(50000, 0, 0),
  });
  return scenarios;
}

function runIdleCash() {
  const scenarios = [];
  const defaults = {
    en: { cash: 100000, yrs: 3, bank: 0.38 },
    'pt-BR': { cash: 500000, yrs: 3, bank: 6.83 },
    es: { cash: 80000, yrs: 3, bank: 2.0 },
    de: { cash: 80000, yrs: 3, bank: 2.3 },
  };
  for (const loc of LOCALES) {
    const i = defaults[loc];
    const dibApy = effRate(RATES.conservative, loc, i.yrs); // Idle Cash uses CONSERVATIVE not Historical
    scenarios.push({
      category: 'default',
      label: `default ${loc}`,
      input: { idleCash: i.cash, years: i.yrs, bankYieldPct: i.bank, locale: loc },
      output: {
        bankFV: Math.round(lumpSumFV(i.cash, i.bank / 100, i.yrs)),
        diboasFV: Math.round(lumpSumFV(i.cash, dibApy, i.yrs)),
        diboasEffectiveAPY: Math.round(dibApy * 10000) / 100 + '%',
        deltaOverHorizon: Math.round(
          lumpSumFV(i.cash, dibApy, i.yrs) - lumpSumFV(i.cash, i.bank / 100, i.yrs)
        ),
      },
    });
  }
  // Edge: zero idle cash per locale
  for (const loc of LOCALES) {
    scenarios.push({
      category: 'edge-zero',
      label: `${loc}: idleCash=0`,
      input: { idleCash: 0, years: 3, bankYieldPct: defaults[loc].bank, locale: loc },
      output: { bankFV: 0, diboasFV: 0, note: 'calculator returns null when idle <= 0' },
    });
  }
  // Edge: very long horizon per locale (10y) to expose hedge compounding
  for (const loc of LOCALES) {
    const i = defaults[loc];
    const dibApy = effRate(RATES.conservative, loc, 10);
    scenarios.push({
      category: 'edge-long',
      label: `${loc}: idleCash 10y at conservative+hedge`,
      input: { idleCash: i.cash, years: 10, bankYieldPct: i.bank, locale: loc },
      output: {
        bankFV: Math.round(lumpSumFV(i.cash, i.bank / 100, 10)),
        diboasFV: Math.round(lumpSumFV(i.cash, dibApy, 10)),
        delta: Math.round(lumpSumFV(i.cash, dibApy, 10) - lumpSumFV(i.cash, i.bank / 100, 10)),
      },
    });
  }
  // User overrides bank yield to high-yield (en HYSA 4.10%)
  scenarios.push({
    category: 'happy-hysa',
    label: 'en $100k × 5y, user override 4.10% HYSA',
    input: { idleCash: 100000, years: 5, bankYieldPct: 4.1, locale: 'en' },
    output: {
      bankFV: Math.round(lumpSumFV(100000, 0.041, 5)),
      diboasFV: Math.round(lumpSumFV(100000, RATES.conservative / 100, 5)),
    },
  });
  // Negative: negative idle cash per locale
  for (const loc of LOCALES) {
    scenarios.push({
      category: 'negative',
      label: `${loc}: idleCash=-1000 (invalid)`,
      input: { idleCash: -1000, years: 3, bankYieldPct: defaults[loc].bank, locale: loc },
      output: { note: 'calculator clamps to 0 via handleChange; engine rejects negative' },
    });
  }
  return scenarios;
}

function runMoneyJobs() {
  // Tool #11 — Money Jobs (M5). Constants mirror MONEY_JOBS_MODEL
  // (apps/web/src/lib/money-jobs/personalSplit.ts — attested Bar 2026-07-10).
  const MODEL = {
    essentialsShare: { en: 0.62, 'pt-BR': 0.61, es: 0.56, de: 0.47 },
    cushionMonths: 6,
    prudenceFactor: 0.75,
    floorCoverageMonths: 3,
    cushionStep: { highRate: 0.35, normalRate: 0.25, fundedThreshold: 0.25 },
    runwayComfortMonths: 12,
    dignityFloorRatio: 0.05,
  };
  const P_DEFAULTS = { en: 6000, 'pt-BR': 6000, es: 2800, de: 3200 };
  const B_DEFAULTS = {
    en: { revenue: 30000, burn: 25000, cash: 250000 },
    'pt-BR': { revenue: 120000, burn: 100000, cash: 600000 },
    es: { revenue: 25000, burn: 22000, cash: 200000 },
    de: { revenue: 28000, burn: 24000, cash: 220000 },
  };

  function personal(income, essentials, savings, loc) {
    const surplus = income - essentials;
    const dignity = surplus <= income * MODEL.dignityFloorRatio;
    const cushionTarget = essentials * MODEL.cushionMonths;
    const funded = cushionTarget > 0 ? savings / cushionTarget : 1;
    const rate = dignity
      ? 0
      : funded < MODEL.cushionStep.fundedThreshold
        ? MODEL.cushionStep.highRate
        : funded < 1
          ? MODEL.cushionStep.normalRate
          : 0;
    const effSurplus = dignity ? 0 : surplus;
    // Never more than is missing (docs #452), both in whole units as the page shows them (5.1190).
    const missing = Math.max(0, Math.round(cushionTarget) - Math.round(savings));
    const contribution = Math.min(Math.round(effSurplus * rate), missing);
    const workingMax = effSurplus - contribution;
    // M4 reconcile invariant: floor + contribution + workingMax === income
    // (outside the dignity state). A drift here is a model regression.
    if (!dignity && Math.abs(essentials + contribution + workingMax - income) > 1e-9) {
      throw new Error(
        `moneyJobs M4 reconcile violated: ${loc} income=${income} essentials=${essentials}`
      );
    }
    const jobless = Math.max(0, surplus);
    const inflRate = selectInflationRate(loc, 5 * 12);
    return {
      floor: essentials,
      cushionTarget,
      cushionRate: rate,
      cushionContribution: Math.round(contribution),
      workingMax: Math.round(workingMax),
      workingIdeal: Math.round(workingMax * MODEL.prudenceFactor),
      joblessMoney: jobless,
      joblessCost5y:
        jobless > 0 ? Math.round(jobless - purchasingPower(jobless, 5, inflRate)) : null,
      dignityState: dignity,
    };
  }

  function business(revenue, burn, cash, loc) {
    const operatingFloor = burn * MODEL.floorCoverageMonths;
    const excess = Math.max(0, cash - operatingFloor);
    const netBurn = burn - revenue;
    const cashPositive = netBurn <= 0;
    const runwayMonths = cashPositive ? null : cash / netBurn;
    const runwayMode = !cashPositive && runwayMonths < MODEL.runwayComfortMonths;
    const inflRate = selectInflationRate(loc, 5 * 12);
    return {
      operatingFloor,
      excess,
      excessIdeal: Math.round(excess * MODEL.prudenceFactor),
      idleExcessCost5y:
        excess > 0 ? Math.round(excess - purchasingPower(excess, 5, inflRate)) : null,
      netBurn,
      cashPositive,
      runwayMonths: runwayMonths === null ? null : Math.round(runwayMonths * 10) / 10,
      grossCoverageMonths: Math.round((cash / burn) * 10) / 10,
      runwayMode,
    };
  }

  const scenarios = [];
  // Personal defaults ×4 locales (essentials pre-filled from the attested share)
  for (const loc of LOCALES) {
    const income = P_DEFAULTS[loc];
    const essentials = Math.round(income * MODEL.essentialsShare[loc]);
    scenarios.push({
      category: 'default-personal',
      label: `default ${loc} (essentials pre-fill ${MODEL.essentialsShare[loc]})`,
      input: {
        monthlyIncome: income,
        monthlyEssentials: essentials,
        currentSavings: 0,
        locale: loc,
      },
      output: personal(income, essentials, 0, loc),
    });
  }
  // Business defaults ×4 locales (pt-BR mirrors the campaign vignette 600k/100k/120k)
  for (const loc of LOCALES) {
    const b = B_DEFAULTS[loc];
    scenarios.push({
      category: 'default-business',
      label: `default business ${loc}`,
      input: { monthlyRevenue: b.revenue, monthlyBurn: b.burn, cashOnHand: b.cash, locale: loc },
      output: business(b.revenue, b.burn, b.cash, loc),
    });
  }
  // Safety-first step transitions at the exact thresholds (decision 2)
  for (const funded of [0.249, 0.25, 0.999, 1.0]) {
    const income = 6000;
    const essentials = 3000;
    const savings = essentials * MODEL.cushionMonths * funded;
    scenarios.push({
      category: 'edge-step',
      label: `en: funded ratio ${funded} → rate ${personal(income, essentials, savings, 'en').cushionRate}`,
      input: {
        monthlyIncome: income,
        monthlyEssentials: essentials,
        currentSavings: savings,
        locale: 'en',
      },
      output: personal(income, essentials, savings, 'en'),
    });
  }
  // Dignity state (F3): essentials ≥ income, and thin-surplus boundary at 5%
  scenarios.push({
    category: 'edge-dignity',
    label: 'en: essentials = income → dignity, engine never throws',
    input: { monthlyIncome: 3000, monthlyEssentials: 3000, currentSavings: 0, locale: 'en' },
    output: personal(3000, 3000, 0, 'en'),
  });
  scenarios.push({
    category: 'edge-dignity',
    label: 'en: surplus exactly 5% of income → dignity (boundary is <=)',
    input: { monthlyIncome: 3000, monthlyEssentials: 2850, currentSavings: 0, locale: 'en' },
    output: personal(3000, 2850, 0, 'en'),
  });
  // Bounds: max income, min income
  scenarios.push({
    category: 'edge-max',
    label: 'en: income at 1M bound',
    input: { monthlyIncome: 1000000, monthlyEssentials: 620000, currentSavings: 0, locale: 'en' },
    output: personal(1000000, 620000, 0, 'en'),
  });
  scenarios.push({
    category: 'edge-min',
    label: 'en: income 1 (min bound), essentials 0',
    input: { monthlyIncome: 1, monthlyEssentials: 0, currentSavings: 0, locale: 'en' },
    output: personal(1, 0, 0, 'en'),
  });
  // B2B: campaign case (600k cash / 120k net burn = 5mo → runway mode)
  scenarios.push({
    category: 'runway-mode',
    label: 'pt-BR: 600k cash, 120k net burn → 5mo runway, runway-led',
    input: { monthlyRevenue: 0, monthlyBurn: 120000, cashOnHand: 600000, locale: 'pt-BR' },
    output: business(0, 120000, 600000, 'pt-BR'),
  });
  // B2B: runway boundary — exactly 12 months is comfortable (strict <)
  scenarios.push({
    category: 'runway-boundary',
    label: 'en: runway exactly 12.0 → NOT runway mode (decision 9 strict boundary)',
    input: { monthlyRevenue: 0, monthlyBurn: 10000, cashOnHand: 120000, locale: 'en' },
    output: business(0, 10000, 120000, 'en'),
  });
  scenarios.push({
    category: 'runway-boundary',
    label: 'en: runway 11.9999 → runway mode',
    input: { monthlyRevenue: 0, monthlyBurn: 10000, cashOnHand: 119999, locale: 'en' },
    output: business(0, 10000, 119999, 'en'),
  });
  // B2B: cash-positive never enters runway mode
  scenarios.push({
    category: 'cash-positive',
    label: 'en: revenue > burn → runway null, runwayMode false',
    input: { monthlyRevenue: 40000, monthlyBurn: 25000, cashOnHand: 50000, locale: 'en' },
    output: business(40000, 25000, 50000, 'en'),
  });
  // Negative/invalid: engine contract returns null (documented, not computed here)
  scenarios.push({
    category: 'negative',
    label: 'invalid inputs (income<=0, burn<=0, negatives, NaN)',
    input: { monthlyIncome: -1, locale: 'en' },
    output: { note: 'engine returns null; UI clamps via MONEY_JOBS_*_BOUNDS' },
  });
  return scenarios;
}

function runBrazilPoupanca() {
  return [
    {
      category: 'current-regime',
      label: 'Selic 14.50% + TR 0',
      input: { selic: 14.5, tr: 0 },
      output: { rate: derivePoupancaRate(14.5, 0) },
    },
    {
      category: 'edge-threshold',
      label: 'Selic 8.5% (boundary, low regime)',
      input: { selic: 8.5, tr: 0 },
      output: { rate: derivePoupancaRate(8.5, 0) },
    },
    {
      category: 'edge-threshold',
      label: 'Selic 8.51% (just above, high regime)',
      input: { selic: 8.51, tr: 0 },
      output: { rate: derivePoupancaRate(8.51, 0) },
    },
    {
      category: 'low-regime',
      label: 'Selic 6% + TR 0 (low regime)',
      input: { selic: 6.0, tr: 0 },
      output: { rate: derivePoupancaRate(6.0, 0) },
    },
    {
      category: 'edge-tr-nonzero',
      label: 'Selic 14.5% + TR 0.05%/mo',
      input: { selic: 14.5, tr: 0.05 },
      output: { rate: derivePoupancaRate(14.5, 0.05) },
    },
    {
      category: 'negative',
      label: 'Selic = -1 (invalid)',
      input: { selic: -1, tr: 0 },
      output: { rate: derivePoupancaRate(-1, 0) },
    },
    {
      category: 'negative',
      label: 'Selic = NaN',
      input: { selic: NaN, tr: 0 },
      output: { rate: derivePoupancaRate(NaN, 0) },
    },
  ];
}

// ────────────────────────────────────────────────────────────────────────
// Main
// ────────────────────────────────────────────────────────────────────────
/** Write the baseline. Only when run directly, so the gates test can import the functions (5.853). */
/**
 * Every scenario's result, without writing anything (post-merge audit, 2026-11-11: the CI
 * comparison of every reference result, founder answer 8, imports this). `assetHistoryEndYm`
 * pins the asset-history scenarios to an end month, as the signed gates are, so a monthly
 * append never moves a reference result; omitted, they read to the newest month (the baseline).
 *
 * @param {{ assetHistoryEndYm?: string | null }} [opts]
 */
export function computeScenarios({ assetHistoryEndYm = null } = {}) {
  const prior = DEFAULT_END_YM;
  DEFAULT_END_YM = assetHistoryEndYm;
  try {
    return {
      compoundInterest: runCompoundInterest(),
      retirement: runRetirement(),
      goalSavings: runGoalSavings(),
      emergencyFund: runEmergencyFund(),
      timeToTarget: runTimeToTarget(),
      assetHistory: runAssetHistory(),
      inflationImpact: runInflationImpact(),
      currencyDepreciation: runCurrencyDepreciation(),
      cardFees: runCardFees(),
      idleCash: runIdleCash(),
      moneyJobs: runMoneyJobs(),
      brazilPoupanca: runBrazilPoupanca(),
    };
  } finally {
    DEFAULT_END_YM = prior;
  }
}

/** Infinity as the string "INF" (JSON has no Infinity), as the baseline and the vectors store it. */
export function sanitize(o) {
  if (o === null || o === undefined) return o;
  if (typeof o === 'number') return Number.isFinite(o) ? o : 'INF';
  if (Array.isArray(o)) return o.map(sanitize);
  if (typeof o === 'object') {
    const r = {};
    for (const k of Object.keys(o)) r[k] = sanitize(o[k]);
    return r;
  }
  return o;
}

export function main(argv = process.argv) {
  const outArg = argv.indexOf('--out');
  const outPath =
    outArg !== -1 ? argv[outArg + 1] : path.join(__dirname, 'tools-stress-test-out.json');

  const baseline = {
    generatedAt: new Date().toISOString(),
    schema: 'tools-stress-test-v1',
    inputData: {
      bankRates: FALLBACK.bankRates,
      scenarioRates: FALLBACK.scenarioRates,
      inflationRates: FALLBACK.inflationRates,
      exchangeRates: FALLBACK.exchangeRates,
      horizonMatchedDepreciations: {
        BRL_5y: deriveHorizonMatchedCAGR('BRL', 5),
        BRL_10y: deriveHorizonMatchedCAGR('BRL', 10),
        BRL_25y: deriveHorizonMatchedCAGR('BRL', 25),
        EUR_5y: deriveHorizonMatchedCAGR('EUR', 5),
        EUR_25y: deriveHorizonMatchedCAGR('EUR', 25),
      },
    },
    scenarios: computeScenarios(),
  };

  fs.writeFileSync(outPath, JSON.stringify(sanitize(baseline), null, 2));
  let totalScenarios = 0;
  for (const k of Object.keys(baseline.scenarios)) totalScenarios += baseline.scenarios[k].length;
  console.log(`Wrote ${outPath}`);
  console.log(
    `Total scenarios: ${totalScenarios} across ${Object.keys(baseline.scenarios).length} tools`
  );
}

if (isDirectInvocation(import.meta.url)) main();
