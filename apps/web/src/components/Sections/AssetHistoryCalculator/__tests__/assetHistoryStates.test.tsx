/**
 * ASSET-STATES-1 (C2-S G5, `5.855`) · the asset-history result says which state it is in.
 *
 * The service is mocked (plan §6.5): every reason renders its state, "Try again" really reloads,
 * the retry pauses honestly while the service's retry window is open and comes back when it
 * passes, our own error says "we have been notified" only after the report went out, focus goes
 * to a named target, the live region carries state messages only, and the 13 approved texts ×4
 * are pinned whole (W-D plan §4, DR-2026-11-17-market-cleanup-wd-decisions D9).
 *
 * @vitest-environment happy-dom
 */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';

const svc = vi.hoisted(() => ({
  get: vi.fn(),
  getMonthlySeries: vi.fn(),
  retryAvailableAt: vi.fn(() => null as number | null),
}));
const engine = vi.hoisted(() => ({ dca: vi.fn(), lump: vi.fn(), years: vi.fn() }));
const capture = vi.hoisted(() => vi.fn());

vi.mock('@diboas/i18n/client', () => ({
  useTranslation: () => ({
    formatMessage: ({ id }: { id: string }, values?: Record<string, unknown>) =>
      values ? `${id} ${JSON.stringify(values)}` : id,
  }),
}));
vi.mock('@/components/Providers', () => ({ useLocale: () => ({ locale: 'en' }) }));
vi.mock('@/hooks/useCalculatorAnalytics', () => ({ useCalculatorAnalytics: () => {} }));
vi.mock('@/hooks/useResultShare', () => ({
  useResultShare: () => ({ share: () => {}, copied: false }),
}));
vi.mock('@/components/Sections/ResultMoment', () => ({
  ResultMoment: ({ headlineValue }: { headlineValue: number }) => (
    <div data-testid="result">{headlineValue}</div>
  ),
}));
vi.mock('@/lib/errors/ErrorReportingService', () => ({
  errorReportingService: { captureException: capture },
}));
vi.mock('@/lib/market-data', () => ({ marketDataService: svc }));
vi.mock('@/lib/asset-history', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/asset-history')>();
  return {
    ...real,
    calculateAssetHistoryDcaReplay: engine.dca,
    calculateAssetHistoryLumpSum: engine.lump,
    assetHistoryStartYears: engine.years,
    assetHistoryFirstPartialMonth: () => null,
  };
});

import { AssetHistoryDataError } from '@/lib/asset-history';
import { AssetHistoryCalculatorDefault } from '../variants/Default/Default';

const S = 'tools-asset-history.states.';
const RESULT = {
  terminalValue: 4242,
  totalContributed: 1000,
  confidence: 'HIGH',
  startYm: '2016-01-01',
  months: 10,
  rangeLow: 4000,
  rangeHigh: 4500,
};
const notLoaded = () => new AssetHistoryDataError('not-loaded', 'test');

beforeEach(() => {
  svc.get.mockReset().mockResolvedValue({});
  svc.retryAvailableAt.mockReset().mockReturnValue(null);
  engine.dca.mockReset().mockReturnValue(RESULT);
  engine.lump.mockReset().mockReturnValue(RESULT);
  engine.years.mockReset().mockImplementation((_a: string, c: number[]) => c);
  capture.mockReset();
});
afterEach(() => {
  vi.useRealTimers();
});

const liveRegion = () => document.querySelector('[aria-live="polite"]') as HTMLElement;

describe('ASSET-STATES-1: every reason renders its state', () => {
  it('should keep a polite, atomic live region, empty at first render and never the figure', async () => {
    let resolve: (v: unknown) => void = () => {};
    svc.get.mockReturnValue(new Promise((r) => (resolve = r)));
    render(<AssetHistoryCalculatorDefault />);
    const region = liveRegion();
    expect(region.getAttribute('aria-atomic')).toBe('true');
    expect(region.textContent).toBe('');
    await act(async () => resolve({}));
    expect(await screen.findByTestId('result')).toBeTruthy();
    expect(region.textContent).toBe('');
  });

  it('should ask for an amount, tied to the amount input, when the amount is cleared', async () => {
    render(<AssetHistoryCalculatorDefault />);
    const amount = document.querySelector('input[type="number"]') as HTMLInputElement;
    fireEvent.change(amount, { target: { value: '' } });
    const message = await screen.findByText(`${S}emptyAmount`, { selector: 'p[id]' });
    expect(liveRegion().textContent).toBe(`${S}emptyAmount`);
    expect(amount.getAttribute('aria-describedby')).toBe(message.id);
  });

  it('should say the history did not load, with the effective start year, and reload on Try again', async () => {
    engine.years.mockImplementation((_a: string, c: number[]) => c.filter((y) => y >= 2018));
    engine.dca.mockImplementationOnce(() => {
      throw notLoaded();
    });
    render(<AssetHistoryCalculatorDefault />);
    await screen.findByTestId('asset-history-not-loaded');
    expect(screen.getByText(new RegExp(`${S}notLoadedBody.*"startYear":2018`))).toBeTruthy();
    expect(liveRegion().textContent).toBe(`${S}notLoadedTitle`);
    fireEvent.click(screen.getByText(`${S}notLoadedAction`));
    expect(await screen.findByTestId('result')).toBeTruthy(); // one click shows the result
    expect(svc.get).toHaveBeenCalledTimes(2);
    expect(document.activeElement?.getAttribute('tabindex')).toBe('-1'); // the result area
  });

  it('should pause the retry while the window is open, then bring the button back', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true, now: new Date('2026-11-28T12:00:00Z') });
    const until = Date.now() + 60_000;
    engine.dca.mockImplementation(() => {
      throw notLoaded();
    });
    svc.retryAvailableAt.mockImplementation(() => (Date.now() < until ? until : null));
    render(<AssetHistoryCalculatorDefault />);
    await screen.findByTestId('asset-history-not-loaded');
    fireEvent.click(screen.getByText(`${S}notLoadedAction`)); // a retry inside the window
    await screen.findByText(`${S}retryPaused`, { selector: '[role="status"]' });
    expect(screen.queryByText(`${S}notLoadedAction`)).toBeNull(); // a status line, not a button
    expect(liveRegion().textContent).toBe(`${S}retryPaused`);
    await act(async () => {
      vi.advanceTimersByTime(61_000);
    });
    expect(await screen.findByText(`${S}notLoadedAction`)).toBeTruthy();
    expect(liveRegion().textContent).toBe(`${S}notLoadedTitle`); // announced again
  });

  it('should say "we have been notified" only after our error was reported', async () => {
    engine.dca.mockImplementation(() => {
      throw new TypeError('boom');
    });
    const seenAtCapture: boolean[] = [];
    capture.mockImplementation(() => {
      seenAtCapture.push(document.body.textContent?.includes(`${S}ownErrorBody`) ?? false);
    });
    render(<AssetHistoryCalculatorDefault />);
    await screen.findByTestId('asset-history-own-error');
    expect(capture).toHaveBeenCalledTimes(1);
    expect(seenAtCapture).toEqual([false]); // the text was not on the page when it was reported
    fireEvent.click(screen.getByText(`${S}ownErrorAction`));
    expect(document.activeElement?.id).toMatch(/-startYear$/);
  });

  it('should offer the first covered year for an uncovered start year', async () => {
    engine.dca.mockImplementationOnce(() => {
      throw new AssetHistoryDataError('no-year', 'test', 2019);
    });
    render(<AssetHistoryCalculatorDefault />);
    await screen.findByTestId('asset-history-uncovered-year');
    fireEvent.click(screen.getByText(`${S}uncoveredYearAction {"firstYear":2019}`));
    expect(await screen.findByTestId('result')).toBeTruthy();
    expect(engine.dca.mock.calls.at(-1)?.[0].startYear).toBe(2019);
  });

  it.each(['no-series', 'fx-gap'] as const)(
    'should say the prices are incomplete for "%s" and move focus to the asset',
    async (reason) => {
      engine.dca.mockImplementation(() => {
        throw new AssetHistoryDataError(reason, 'test');
      });
      render(<AssetHistoryCalculatorDefault />);
      await screen.findByTestId('asset-history-no-year');
      fireEvent.click(screen.getByText(`${S}noYearAction`));
      expect(document.activeElement?.id).toMatch(/-asset$/);
    }
  );
});

// The 13 approved texts ×4, pinned whole (W-D plan §4; a deviation goes to the founder).
const PINS: Record<string, string> = {
  en: 'b53cfa44e86aa53c93c43bbe486fd10f7c99661c60705d8aeb9ad36b40029d93',
  'pt-BR': '41d05ca2bbacff70bae8c5d135e9d4407443e83c83d57ef2d3debda866011984',
  es: 'a70fb6a025463d12a06f92a62ac4d76b3502a094b052ea2b4e4b783f5005761e',
  de: 'bebe516421d6419fb12daf11395f1e9e9b694483acc4de7f97cc6734e9cd4a9b',
};
describe('ASSET-STATES-1: the approved copy', () => {
  it.each(Object.keys(PINS))('should hold the 13 approved texts in %s', (locale) => {
    const file = path.resolve(
      process.cwd(),
      `../../packages/i18n/translations/${locale}/tools-asset-history.json`
    );
    const states = JSON.parse(fs.readFileSync(file, 'utf8')).states as Record<string, string>;
    expect(Object.keys(states)).toHaveLength(13);
    const digest = createHash('sha256').update(JSON.stringify(states)).digest('hex');
    expect(digest).toBe(PINS[locale]);
  });
});
