/**
 * ASSET-STATES-1 (C2-S G5, `5.855`) · the engine says WHY it cannot compute.
 *
 * The service is mocked with a tiny synthetic series (never the pipeline-written data): each
 * missing piece throws `AssetHistoryDataError` with its reason, and lump-sum mode no longer
 * dereferences missing series with a `!` (it surfaced as a TypeError, so the tool showed our own
 * error for a load that had simply not finished).
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const series = vi.hoisted(() => ({ value: undefined as unknown }));
vi.mock('@/lib/market-data/service', () => ({
  marketDataService: { getMonthlySeries: () => series.value },
}));

import {
  AssetHistoryDataError,
  calculateAssetHistoryDcaReplay,
  calculateAssetHistoryLumpSum,
  firstYearOfMonths,
} from '../calculator';

const bars = (from: number, to: number) =>
  Array.from({ length: (to - from + 1) * 12 }, (_, i) => ({
    ym: `${from + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}-01`,
    open: 1 + i,
    high: 1 + i,
    low: 1 + i,
    close: 1 + i,
  }));
const args = (over: Record<string, unknown> = {}) =>
  ({ asset: 'SP500', startYear: 2016, amount: 100, displayCurrency: 'USD', ...over }) as never;

const reasonOf = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    return e instanceof AssetHistoryDataError ? { reason: e.reason, firstYear: e.firstYear } : e;
  }
  return 'no throw';
};

beforeEach(() => {
  series.value = {
    assets: { SP500: { basis: 'price', source: 's', note: 'x', months: bars(2014, 2020) } },
    fx: {},
    inflation: {},
  };
});

describe('the engine names the reason', () => {
  it.each([
    ['DCA', calculateAssetHistoryDcaReplay],
    ['lump sum', calculateAssetHistoryLumpSum],
  ] as const)('%s: not loaded, no series, no year (with the first year), FX gap', (_m, fn) => {
    series.value = undefined;
    expect(reasonOf(() => fn(args()))).toEqual({ reason: 'not-loaded', firstYear: null });
    series.value = { assets: {}, fx: {}, inflation: {} };
    expect(reasonOf(() => fn(args()))).toEqual({ reason: 'no-series', firstYear: null });
    series.value = {
      assets: { SP500: { basis: 'price', source: 's', note: 'x', months: bars(2014, 2020) } },
      fx: {},
      inflation: {},
    };
    expect(reasonOf(() => fn(args({ startYear: 2010 })))).toEqual({
      reason: 'no-year',
      firstYear: 2014,
    });
    expect(reasonOf(() => fn(args({ displayCurrency: 'BRL' })))).toEqual({
      reason: 'fx-gap',
      firstYear: null,
    });
  });

  it.each([
    ['DCA', calculateAssetHistoryDcaReplay],
    ['lump sum', calculateAssetHistoryLumpSum],
  ] as const)(
    '%s: an FX series that starts inside the window is an FX gap, an empty asset series no series',
    (_m, fn) => {
      const fxFrom2017 = bars(2017, 2020).map((b) => ({
        ym: b.ym,
        closeLocalPerUsd: 5,
        closeUsdPerLocal: 0.2,
      }));
      series.value = {
        assets: { SP500: { basis: 'price', source: 's', note: 'x', months: bars(2014, 2020) } },
        fx: { BRL: { source: 's', basis: 'x', note: 'x', months: fxFrom2017 } },
        inflation: {},
      };
      expect(reasonOf(() => fn(args({ displayCurrency: 'BRL' })))).toEqual({
        reason: 'fx-gap',
        firstYear: null,
      });
      series.value = {
        assets: { SP500: { basis: 'price', source: 's', note: 'x', months: [] } },
        fx: {},
        inflation: {},
      };
      expect(reasonOf(() => fn(args()))).toEqual({ reason: 'no-series', firstYear: null });
    }
  );

  it('should find the first covered year as pure code', () => {
    expect(firstYearOfMonths(bars(2012, 2013))).toBe(2012);
    expect(firstYearOfMonths([])).toBeNull();
    expect(firstYearOfMonths(undefined)).toBeNull();
  });
});
