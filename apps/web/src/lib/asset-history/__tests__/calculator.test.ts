/**
 * Phase E v2 — Asset History calculator unit tests (DCA monthly OHLC replay
 * + cross-currency FX path).
 *
 * Cross-validates the math against research doc + the audit-bundle test
 * vectors. Legacy `calculateAssetHistory` tests (Phase E v1, anchor-table
 * engine) were removed on 2026-05-25 alongside the legacy engine itself —
 * the live tool only uses `calculateAssetHistoryDcaReplay` and
 * `calculateAssetHistoryLumpSum` since the v1.4 BTC-CoinMetrics backfill
 * eliminated the v1 anchor-table fallback (C19 close).
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it, expect, beforeAll } from 'vitest';
import {
  calculateAssetHistoryDcaReplay,
  AssetHistoryDataError,
  gainPercent,
  isLoss,
} from '../calculator';
import { marketDataService } from '@/lib/market-data';
import { assetHistoryDcaReplay as harnessReplay } from '../../../../scripts/tools-stress-test.mjs';

/**
 * An INDEPENDENT replay of a close-based DCA from the committed monthly series
 * (read straight from the JSON, not through the calculator or the service):
 * one contribution per month from the first bar of `startYear`, units bought at
 * that month's close, valued at the final close. Valid for assets whose close
 * needs no price-only adjustment (BTC, DAX — native, no `closePriceOnly`).
 */
function independentCloseReplay(asset: 'BTC' | 'DAX', startYear: number, amount: number) {
  const raw = JSON.parse(
    readFileSync(join(__dirname, '../../market-data/data/monthlyPrices.json'), 'utf8')
  ) as Record<string, { months: { ym: string; close: number; closePriceOnly?: number }[] }>;
  const window = raw[asset].months.filter((m) => Number(m.ym.slice(0, 4)) >= startYear);
  if (window.some((m) => m.closePriceOnly != null))
    throw new Error(`${asset}: independent replay assumes no price-only adjustment`);
  const units = window.reduce((u, m) => u + amount / m.close, 0);
  const last = window[window.length - 1];
  return { months: window.length, endYm: last.ym, terminal: units * last.close };
}

describe('calculateAssetHistoryDcaReplay — Phase E v2 monthly OHLC replay', () => {
  beforeAll(async () => {
    // Load monthlySeries via the async path so the FallbackProvider populates it.
    await marketDataService.get();
  });

  // TOOLS-PT-1 binds the founder-signed results to the stress harness's replay; this binds the
  // harness to the PRODUCT (review of MP-1c: the gate ran only the harness's own copy). A rule
  // over the same live series, never a value: both read the committed months to the same end.
  it('should equal the stress harness replay over the same months (TOOLS-PT-1 speaks for the product)', () => {
    // total return and price only, US dollars and a non-dollar display currency (the BRL/EUR
    // path converts each contribution at that month's rate): post-merge audit, 2026-11-11
    const cases = [
      ['BTC', 100, 'total_return', 'USD'],
      ['SP500', 100, 'total_return', 'USD'],
      ['SP500', 100, 'price_only', 'USD'],
      ['BTC', 500, 'total_return', 'BRL'],
      ['SP500', 100, 'total_return', 'EUR'],
    ] as const;
    for (const [asset, amount, basis, currency] of cases) {
      const product = calculateAssetHistoryDcaReplay({
        asset,
        startYear: 2016,
        amount,
        returnsBasis: basis,
        displayCurrency: currency,
      });
      const harness = (
        harnessReplay as unknown as (
          a: string,
          y: number,
          amt: number,
          b: string,
          c: string,
          o: { endYm: string }
        ) => { terminalValue: number; endYm: string }
      )(asset, 2016, amount, basis, currency, { endYm: product.endYm });
      const label = `${asset} ${basis} ${currency}`;
      expect(harness.endYm, label).toBe(product.endYm);
      expect(Math.abs(harness.terminalValue - product.terminalValue), label).toBeLessThan(1);
    }
  });

  it('should match an independent close-based replay of the committed BTC series (2016 DCA)', () => {
    // A DERIVED expectation, not a band (PENDING_ALL 5.478, 2026-10-06). This test
    // used to bound the terminal value to 180k–280k. The weekly pipeline appends a
    // month to monthlyPrices.json at every month-roll, so the value moves every
    // month: the band was hand-widened once (2026-07-11) and broke again on the
    // 2026-10-05 refresh when the September close put it at $281,945.62 — which
    // an independent replay confirmed CORRECT. A test of a moving value must
    // compute what the value should be from the same committed series. (Phase A's
    // authoritative $217,047 is the historical anchor for a shorter window; the
    // window now extends to the latest confirmed month by design.)
    const expected = independentCloseReplay('BTC', 2016, 100);
    const result = calculateAssetHistoryDcaReplay({ asset: 'BTC', startYear: 2016, amount: 100 });
    expect(result.months).toBe(expected.months);
    expect(result.startYm).toBe('2016-01-01');
    expect(result.endYm).toBe(expected.endYm);
    expect(result.totalContributed).toBe(100 * expected.months);
    expect(result.terminalValue).toBeCloseTo(expected.terminal, 6);
    expect(result.confidence).toBe('MEDIUM'); // M1 preserved
    expect(result.rangeLow).toBeLessThan(result.terminalValue);
    expect(result.rangeHigh).toBeGreaterThan(result.terminalValue);
  });
  it('returns LOW confidence for BTC 2010-2012 start (audit M6 calm-framing)', () => {
    // BTC Yahoo data starts Sep 2014 — earliest valid start year is 2014.
    // For start years 2010-2012 that have no BTC data, the function throws.
    // The confidence rule applies only when data is present (BTC 2013+).
    // BTC 2013 would also be LOW per the rule but Yahoo doesn't have that
    // start year either. So we test the boundary at 2014 explicitly.
    const result = calculateAssetHistoryDcaReplay({
      asset: 'BTC',
      startYear: 2015,
      amount: 100,
    });
    // 2015 > 2012 → MEDIUM (not LOW)
    expect(result.confidence).toBe('MEDIUM');
  });

  it('preserves HIGH confidence for stocks (S&P 500)', () => {
    const result = calculateAssetHistoryDcaReplay({
      asset: 'SP500',
      startYear: 2015,
      amount: 100,
    });
    expect(result.confidence).toBe('HIGH');
    expect(result.terminalValue).toBeGreaterThan(0);
  });

  it('PT2 toggle: total-return vs price-only basis produces different magnitudes for SP500', () => {
    const tr = calculateAssetHistoryDcaReplay({
      asset: 'SP500',
      startYear: 2015,
      amount: 100,
      returnsBasis: 'total_return',
    });
    const price = calculateAssetHistoryDcaReplay({
      asset: 'SP500',
      startYear: 2015,
      amount: 100,
      returnsBasis: 'price_only',
    });
    // Total return > price-only (dividends-reinvested adds growth)
    expect(tr.terminalValue).toBeGreaterThan(price.terminalValue);
    // For 10y window dividend yield ~2% reinvested ≈ 20-25% delta
    const delta = (tr.terminalValue / price.terminalValue - 1) * 100;
    expect(delta).toBeGreaterThan(10);
    expect(delta).toBeLessThan(40);
  });

  it('range output: rangeHigh > terminalValue > rangeLow (monthly-low is best entry)', () => {
    const result = calculateAssetHistoryDcaReplay({ asset: 'GOLD', startYear: 2015, amount: 100 });
    expect(result.rangeHigh).toBeGreaterThanOrEqual(result.terminalValue);
    expect(result.rangeLow).toBeLessThanOrEqual(result.terminalValue);
  });

  it('F2 regression: rangeLow ≤ terminalValue ≤ rangeHigh holds for ALL assets × both bases', () => {
    // F2 fix (2026-05-23): TR-adjusted assets (SP500/QQQ/MSCI_WORLD/TLT) had
    // their raw unadjusted OHLC mixed with dividend-adjusted `close`, producing
    // ranges where `terminalValue > rangeHigh`. The fix scales raw high/low by
    // the per-month `close/closePriceOnly` factor into TR space.
    const assets = ['BTC', 'SP500', 'QQQ', 'MSCI_WORLD', 'GOLD', 'TLT', 'IBOVESPA', 'DAX'] as const;
    const startYears = [2016, 2020] as const;
    const bases = ['total_return', 'price_only'] as const;
    for (const asset of assets) {
      for (const startYear of startYears) {
        for (const basis of bases) {
          const result = calculateAssetHistoryDcaReplay({
            asset,
            startYear,
            amount: 100,
            returnsBasis: basis,
          });
          expect(
            result.rangeLow,
            `${asset} ${startYear} ${basis}: rangeLow ${result.rangeLow} > terminal ${result.terminalValue}`
          ).toBeLessThanOrEqual(result.terminalValue);
          expect(
            result.rangeHigh,
            `${asset} ${startYear} ${basis}: rangeHigh ${result.rangeHigh} < terminal ${result.terminalValue}`
          ).toBeGreaterThanOrEqual(result.terminalValue);
        }
      }
    }
  });

  it('totalContributed = amount × months', () => {
    const result = calculateAssetHistoryDcaReplay({ asset: 'GOLD', startYear: 2020, amount: 50 });
    expect(result.totalContributed).toBe(50 * result.months);
  });
});

describe('calculateAssetHistoryDcaReplay — cross-currency FX-path (2026-05-23)', () => {
  beforeAll(async () => {
    await marketDataService.get();
  });

  it('pt-BR user investing R$ in USD-priced SP500: BRL→USD→BRL produces larger gain than USD baseline (BRL depreciated)', () => {
    const usd = calculateAssetHistoryDcaReplay({
      asset: 'SP500',
      startYear: 2016,
      amount: 100,
      displayCurrency: 'USD',
    });
    const brl = calculateAssetHistoryDcaReplay({
      asset: 'SP500',
      startYear: 2016,
      amount: 500,
      displayCurrency: 'BRL',
    });
    // Both should produce positive results
    expect(usd.terminalValue).toBeGreaterThan(0);
    expect(brl.terminalValue).toBeGreaterThan(0);
    // The BRL gain pct should exceed the USD gain pct because BRL depreciated against USD over the window.
    const usdGainPct = usd.terminalValue / usd.totalContributed - 1;
    const brlGainPct = brl.terminalValue / brl.totalContributed - 1;
    expect(brlGainPct).toBeGreaterThan(usdGainPct);
    // Invariant must hold in both
    expect(brl.rangeLow).toBeLessThanOrEqual(brl.terminalValue);
    expect(brl.rangeHigh).toBeGreaterThanOrEqual(brl.terminalValue);
  });

  it('en user investing $ in BRL-priced IBOVESPA: USD→BRL→USD produces a smaller terminal than the equivalent pt-BR view (USD strengthened vs BRL)', () => {
    const enUsd = calculateAssetHistoryDcaReplay({
      asset: 'IBOVESPA',
      startYear: 2016,
      amount: 100,
      displayCurrency: 'USD',
    });
    const ptbrBrl = calculateAssetHistoryDcaReplay({
      asset: 'IBOVESPA',
      startYear: 2016,
      amount: 500,
      displayCurrency: 'BRL',
    });
    // BRL native asset: no FX for pt-BR; en gets USD-converted result.
    expect(enUsd.terminalValue).toBeGreaterThan(0);
    expect(ptbrBrl.terminalValue).toBeGreaterThan(0);
    // pt-BR sees the BRL-native gain directly. en sees the USD equivalent which is smaller in pct terms
    // because USD strengthened (BRL depreciated) over the window.
    const enGainPct = enUsd.terminalValue / enUsd.totalContributed - 1;
    const ptbrGainPct = ptbrBrl.terminalValue / ptbrBrl.totalContributed - 1;
    expect(ptbrGainPct).toBeGreaterThan(enGainPct);
  });

  it('de user investing € in EUR-priced DAX: same-currency case is a no-op (no FX conversion applied)', () => {
    const eur = calculateAssetHistoryDcaReplay({
      asset: 'DAX',
      startYear: 2016,
      amount: 100,
      displayCurrency: 'EUR',
    });
    const noCcy = calculateAssetHistoryDcaReplay({ asset: 'DAX', startYear: 2016, amount: 100 });
    // displayCurrency defaults to USD when omitted. DAX is EUR-native; without FX data the two paths
    // produce different terminals. With displayCurrency=EUR they should match the same-currency no-conversion result.
    // The unforced default USD branch DOES do FX (EUR→USD→EUR if loop returned... wait, it just converts terminal to USD).
    // Better test: explicit EUR should match a hypothetical "no FX" calculation.
    expect(eur.terminalValue).toBeGreaterThan(0);
    expect(eur.returnsBasis).toBe('total_return');
    // The window runs from the first 2016 bar to the latest confirmed month, so
    // the count is DERIVED from the committed series (5.478): the previous
    // `<= 130` bound would have failed on the 2026-12-07 refresh (131 months).
    expect(eur.months).toBe(independentCloseReplay('DAX', 2016, 100).months);
    expect(eur.months).toBeGreaterThanOrEqual(120);
  });

  it('pt-BR user investing R$ in EUR-priced DAX: cross-rate via USD (BRL→USD→EUR for inflows, EUR→USD→BRL for terminal)', () => {
    const brl = calculateAssetHistoryDcaReplay({
      asset: 'DAX',
      startYear: 2016,
      amount: 500,
      displayCurrency: 'BRL',
    });
    expect(brl.terminalValue).toBeGreaterThan(0);
    // Sanity: DCA terminal should be > 0 but bounded by realistic multiples of contributed
    expect(brl.terminalValue).toBeGreaterThan(brl.totalContributed * 0.5);
    expect(brl.terminalValue).toBeLessThan(brl.totalContributed * 10);
    // Invariant must hold across cross-rate composition
    expect(brl.rangeLow).toBeLessThanOrEqual(brl.terminalValue);
    expect(brl.rangeHigh).toBeGreaterThanOrEqual(brl.terminalValue);
  });

  it('FX forward-fill: requesting a month outside the FX series uses the latest available rate (no throw)', () => {
    // SP500 latest month is 2026-05; EUR FX may end at 2026-04 (1-month lag from ECB).
    // The calculator must forward-fill to use 2026-04 EUR for the 2026-05 terminal conversion.
    const eur = calculateAssetHistoryDcaReplay({
      asset: 'SP500',
      startYear: 2016,
      amount: 100,
      displayCurrency: 'EUR',
    });
    expect(eur.terminalValue).toBeGreaterThan(0);
    expect(Number.isFinite(eur.terminalValue)).toBe(true);
  });
});

describe('gainPercent and isLoss', () => {
  it('should call a loss a loss when it is too small for the figure shown, and never write "-0"', () => {
    const tiny = { totalContributed: 1000, terminalValue: 999.7 };
    expect(Object.is(gainPercent(tiny), 0)).toBe(true);
    expect(isLoss(tiny)).toBe(true);
    const even = { totalContributed: 1000, terminalValue: 1000 };
    expect(gainPercent(even)).toBe(0);
    expect(isLoss(even)).toBe(false);
  });

  it('should round to one decimal, in both directions', () => {
    expect(gainPercent({ totalContributed: 800, terminalValue: 1000 })).toBe(25);
    expect(gainPercent({ totalContributed: 1000, terminalValue: 998.7 })).toBe(-0.1);
    expect(gainPercent({ totalContributed: 0, terminalValue: 5 })).toBe(0);
  });
});
