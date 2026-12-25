/**
 * ASSET-STATES-1 (C2-S G5, `5.855`) · the asset-history result says which state it is in.
 *
 * The service is mocked (plan §6.5), and one integration test drives the REAL service class with
 * a series load that fails and then recovers. Covered: every reason renders its state; "Try
 * again" really reloads; while the service's retry window is open the state is "Try again in a
 * minute" (a line, no button) and the button returns when it passes; our own error says "we
 * have been notified" only after the report, once per signature; focus goes to a named target;
 * the live region carries state messages only; the texts render with the real catalogue (no
 * unresolved placeholder); the 13 approved texts ×4 are pinned whole (W-D plan §4, D9).
 *
 * @vitest-environment happy-dom
 */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { createIntl, createIntlCache } from 'react-intl';
import { stripComments } from '@diboas/test-support';

const svc = vi.hoisted(() => ({
  get: vi.fn(),
  getMonthlySeries: vi.fn(),
  retryAvailableAt: vi.fn(() => null as number | null),
}));
const engine = vi.hoisted(() => ({ dca: vi.fn(), lump: vi.fn(), years: vi.fn() }));
const capture = vi.hoisted(() => vi.fn());
/** 'ids' echoes keys (and values); 'en' formats with the real English catalogue. */
const i18n = vi.hoisted(() => ({ mode: 'ids' as 'ids' | 'en' }));
const seriesChunk = vi.hoisted(() => ({ fail: false }));

const EN = (() => {
  const file = path.resolve(
    process.cwd(),
    '../../packages/i18n/translations/en/tools-asset-history.json'
  );
  const flat: Record<string, string> = {};
  const walk = (o: Record<string, unknown>, p: string) => {
    for (const [k, v] of Object.entries(o)) {
      if (typeof v === 'string') flat[`${p}${k}`] = v;
      else if (v && typeof v === 'object') walk(v as Record<string, unknown>, `${p}${k}.`);
    }
  };
  walk(JSON.parse(fs.readFileSync(file, 'utf8')), 'tools-asset-history.');
  return createIntl(
    {
      locale: 'en',
      messages: flat,
      onError: (e) => {
        throw e;
      },
    },
    createIntlCache()
  );
})();

vi.mock('@diboas/i18n/client', () => ({
  useTranslation: () => ({
    formatMessage: ({ id }: { id: string }, values?: Record<string, string | number>) => {
      if (i18n.mode === 'en' && id.startsWith('tools-asset-history.')) {
        return EN.formatMessage({ id }, values);
      }
      return values ? `${id} ${JSON.stringify(values)}` : id;
    },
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
// The real service class (integration test) loads the series through these modules.
vi.mock('@/lib/market-data/data/monthlyPrices.json', () => {
  if (seriesChunk.fail) throw new Error('chunk failed to load');
  return { default: { SP500: { months: [{ ym: '2016-01-01' }] } } };
});
vi.mock('@/lib/market-data/data/monthlyFx.json', () => ({ default: {} }));
vi.mock('@/lib/market-data/data/monthlyInflation.json', () => ({ default: {} }));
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
  endYm: '2026-11',
  months: 10,
  rangeLow: 4000,
  rangeHigh: 4500,
};
const notLoaded = () => new AssetHistoryDataError('not-loaded', 'test');
const T0 = new Date('2026-11-28T12:00:00Z').getTime();

beforeEach(() => {
  i18n.mode = 'ids';
  seriesChunk.fail = false;
  svc.get.mockReset().mockResolvedValue({});
  svc.getMonthlySeries.mockReset();
  svc.retryAvailableAt.mockReset().mockReturnValue(null);
  engine.dca.mockReset().mockReturnValue(RESULT);
  engine.lump.mockReset().mockReturnValue(RESULT);
  engine.years.mockReset().mockImplementation((_a: string, c: number[]) => c);
  capture.mockReset();
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const liveRegion = () => document.querySelector('[aria-live="polite"]') as HTMLElement;
const button = (name: string) => {
  const el = screen.getByRole('button', { name });
  expect(el.tagName).toBe('BUTTON');
  return el;
};
const resultRegion = () => screen.getByRole('region');
const visible = { selector: 'p:not([aria-live])' };

describe('ASSET-STATES-1: every reason renders its state', () => {
  it('should keep a polite, atomic live region, empty at first render and never the figure', async () => {
    let resolve: (v: unknown) => void = () => {};
    svc.get.mockReturnValue(new Promise((r) => (resolve = r)));
    render(<AssetHistoryCalculatorDefault />);
    const region = liveRegion();
    expect(region.getAttribute('aria-atomic')).toBe('true');
    expect(region.textContent).toBe('');
    expect(screen.getByText(`${S}loading`, visible)).toBeTruthy();
    await act(async () => resolve({}));
    expect(await screen.findByTestId('result')).toBeTruthy();
    expect(region.textContent).toBe('');
  });

  it('should ask for an amount, tied to the amount input, when the amount is cleared', async () => {
    render(<AssetHistoryCalculatorDefault />);
    const amount = document.querySelector('input[inputmode="decimal"]') as HTMLInputElement;
    fireEvent.change(amount, { target: { value: '' } });
    const message = await screen.findByText(`${S}emptyAmount`, { selector: 'p[id]' });
    expect(amount.getAttribute('aria-describedby')).toBe(message.id);
    expect(liveRegion().textContent).toBe(`${S}emptyAmount`);
    expect(screen.queryByText(`${S}loading`)).toBeNull();
  });

  it('should say the history did not load, name the effective start year, and reload on Try again', async () => {
    // The offered years start in 2012, so the remembered 2016 IS the effective year (not the first).
    engine.years.mockImplementation((_a: string, c: number[]) => c.filter((y) => y >= 2012));
    engine.dca.mockImplementationOnce(() => {
      throw notLoaded();
    });
    render(<AssetHistoryCalculatorDefault />);
    await screen.findByTestId('asset-history-not-loaded');
    expect(screen.getByText(new RegExp(`${S}notLoadedBody.*"startYear":2016`))).toBeTruthy();
    expect(liveRegion().textContent).toBe(`${S}notLoadedTitle`);
    fireEvent.click(button(`${S}notLoadedAction`));
    expect(await screen.findByTestId('result')).toBeTruthy(); // one click shows the result
    expect(svc.get).toHaveBeenCalledTimes(2);
    expect(document.activeElement).toBe(resultRegion());
  });

  it('should name the first offered year when the remembered one is not offered', async () => {
    engine.years.mockImplementation((_a: string, c: number[]) => c.filter((y) => y >= 2018));
    engine.dca.mockImplementationOnce(() => {
      throw notLoaded();
    });
    render(<AssetHistoryCalculatorDefault />);
    await screen.findByTestId('asset-history-not-loaded');
    expect(screen.getByText(new RegExp(`${S}notLoadedBody.*"startYear":2018`))).toBeTruthy();
  });

  it('should settle into a state when get() itself rejects', async () => {
    svc.get.mockRejectedValue(new Error('the failure path threw'));
    engine.dca.mockImplementation(() => {
      throw notLoaded();
    });
    render(<AssetHistoryCalculatorDefault />);
    expect(await screen.findByTestId('asset-history-not-loaded')).toBeTruthy();
  });

  it('should show "Try again in a minute" while the window is open, then bring the button back', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true, now: T0 });
    const until = T0 + 60_000;
    engine.dca.mockImplementation(() => {
      throw notLoaded();
    });
    svc.retryAvailableAt.mockImplementation(() => (Date.now() < until ? until : null));
    render(<AssetHistoryCalculatorDefault />);
    await screen.findByText(`${S}retryPaused`, visible);
    expect(screen.queryByRole('button', { name: `${S}notLoadedAction` })).toBeNull();
    expect(screen.queryAllByRole('status')).toHaveLength(0); // one live region, not two
    expect(liveRegion().textContent).toBe(`${S}retryPaused`);
    // 5.1039's shape: flush the effect that schedules the window timer before moving the clock.
    await act(async () => {});
    await act(async () => {
      vi.advanceTimersByTime(61_000);
    });
    const back = await screen.findByRole('button', { name: `${S}notLoadedAction` });
    expect(back.tagName).toBe('BUTTON');
    expect(liveRegion().textContent).toBe(`${S}notLoadedTitle`); // announced again
  });

  it('should clear the retry timer when the tool unmounts while paused (R-1)', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true, now: T0 });
    engine.dca.mockImplementation(() => {
      throw notLoaded();
    });
    svc.retryAvailableAt.mockReturnValue(T0 + 60_000);
    const { unmount } = render(<AssetHistoryCalculatorDefault />);
    await screen.findByText(`${S}retryPaused`, visible);
    // 5.1039's shape: flush the effect that schedules the window timer before moving the clock.
    await act(async () => {});
    const before = vi.getTimerCount();
    unmount();
    expect(vi.getTimerCount()).toBeLessThan(before);
  });

  it('should announce the reload after a retry, and only then', async () => {
    engine.dca.mockImplementationOnce(() => {
      throw notLoaded();
    });
    let resolve: (v: unknown) => void = () => {};
    render(<AssetHistoryCalculatorDefault />);
    await screen.findByTestId('asset-history-not-loaded');
    svc.get.mockReturnValueOnce(new Promise((r) => (resolve = r)));
    fireEvent.click(button(`${S}notLoadedAction`));
    expect(liveRegion().textContent).toBe(`${S}loading`);
    await act(async () => resolve({}));
    expect(await screen.findByTestId('result')).toBeTruthy();
  });

  it('should say "we have been notified" only after our error was reported, once per signature', async () => {
    engine.dca.mockImplementation(() => {
      throw new TypeError('boom');
    });
    const seenAtCapture: boolean[] = [];
    capture.mockImplementation(() => {
      seenAtCapture.push(document.body.textContent?.includes(`${S}ownErrorBody`) ?? false);
    });
    render(<AssetHistoryCalculatorDefault />);
    await screen.findByTestId('asset-history-own-error');
    expect(seenAtCapture).toEqual([false]); // the text was not on the page when it was reported
    expect(liveRegion().textContent).toBe(`${S}ownErrorBody`);
    const amount = document.querySelector('input[inputmode="decimal"]') as HTMLInputElement;
    for (const value of ['200', '300', '400']) {
      fireEvent.change(amount, { target: { value } });
      expect(screen.getByTestId('asset-history-own-error')).toBeTruthy(); // no flicker
    }
    expect(capture).toHaveBeenCalledTimes(1); // one bug, one report
    fireEvent.click(button(`${S}ownErrorAction`));
    expect(document.activeElement?.id).toMatch(/-startYear$/);
  });

  it('should offer the first covered year for an uncovered start year, and focus the result', async () => {
    engine.dca.mockImplementationOnce(() => {
      throw new AssetHistoryDataError('no-year', 'test', 2019);
    });
    render(<AssetHistoryCalculatorDefault />);
    await screen.findByTestId('asset-history-uncovered-year');
    expect(liveRegion().textContent).toBe(`${S}uncoveredYearTitle`);
    fireEvent.click(button(`${S}uncoveredYearAction {"firstYear":2019}`));
    expect(await screen.findByTestId('result')).toBeTruthy();
    expect(engine.dca.mock.calls.at(-1)?.[0].startYear).toBe(2019);
    expect(document.activeElement).toBe(resultRegion());
  });

  it('should not offer a first year the picker does not list (it could not move the picker)', async () => {
    engine.years.mockImplementation((_a: string, c: number[]) => c.filter((y) => y >= 2014));
    engine.dca.mockImplementation(() => {
      throw new AssetHistoryDataError('no-year', 'test', 2009);
    });
    render(<AssetHistoryCalculatorDefault />);
    await screen.findByTestId('asset-history-no-year');
    expect(screen.queryByTestId('asset-history-uncovered-year')).toBeNull();
  });

  it.each([
    ['no-series', null],
    ['fx-gap', null],
    ['no-year', null], // a year error with no first year has no year to offer
  ] as const)(
    'should say the prices are incomplete for "%s" and move focus to the asset',
    async (reason, first) => {
      engine.dca.mockImplementation(() => {
        throw new AssetHistoryDataError(reason, 'test', first);
      });
      render(<AssetHistoryCalculatorDefault />);
      await screen.findByTestId('asset-history-no-year');
      expect(liveRegion().textContent).toMatch(new RegExp(`^${S}noYearBody`));
      fireEvent.click(button(`${S}noYearAction`));
      expect(document.activeElement?.id).toMatch(/-asset$/);
    }
  );
});

describe('ASSET-STATES-1: with the REAL service class', () => {
  it('should pause after a failed series load, then reload for real when the window passes', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true, now: T0 });
    const { Logger } =
      await vi.importActual<typeof import('@/lib/monitoring/Logger')>('@/lib/monitoring/Logger');
    vi.spyOn(Logger, 'warn').mockImplementation(() => {});
    const { MarketDataServiceImpl } = await vi.importActual<
      typeof import('@/lib/market-data/service')
    >('@/lib/market-data/service');
    const { FALLBACK_MARKET_DATA } = await vi.importActual<
      typeof import('@/lib/market-data/constants')
    >('@/lib/market-data/constants');
    const { toClientSnapshot } = await vi.importActual<
      typeof import('@/lib/market-data/clientSnapshot')
    >('@/lib/market-data/clientSnapshot');
    const real = new MarketDataServiceImpl({
      fetch: async () => {
        throw new Error('the provider must not be called for the series');
      },
      isAvailable: async () => true,
    });
    real.primeCache(toClientSnapshot({ ...FALLBACK_MARKET_DATA })); // the tools layout's snapshot
    svc.get.mockImplementation(() => real.get());
    svc.retryAvailableAt.mockImplementation(() => real.retryAvailableAt());
    engine.dca.mockImplementation(() => {
      if (!real.getMonthlySeries()) throw notLoaded();
      return RESULT;
    });
    seriesChunk.fail = true;
    render(<AssetHistoryCalculatorDefault />);
    // The first view already says "in a minute": a click now could not load (the window is open).
    await screen.findByText(`${S}retryPaused`, visible);
    expect(screen.queryByRole('button', { name: `${S}notLoadedAction` })).toBeNull();
    seriesChunk.fail = false; // the network recovers
    // 5.1039's shape: flush the effect that schedules the window timer before moving the clock.
    await act(async () => {});
    await act(async () => {
      vi.advanceTimersByTime(61_000);
    });
    fireEvent.click(await screen.findByRole('button', { name: `${S}notLoadedAction` }));
    expect(await screen.findByTestId('result')).toBeTruthy(); // one click, a real reload
  });
});

describe('ASSET-STATES-1: the texts as they render', () => {
  it.each([
    ['not loaded', () => notLoaded(), "The price history didn't load"],
    ['uncovered year', () => new AssetHistoryDataError('no-year', 't', 2019), 'begin in 2019'],
    ['incomplete prices', () => new AssetHistoryDataError('fx-gap', 't'), 'complete prices for'],
    ['our own error', () => new TypeError('boom'), 'we have been notified'],
  ] as const)(
    '%s: the real catalogue, no unresolved placeholder',
    async (_name, error, expected) => {
      i18n.mode = 'en';
      engine.dca.mockImplementation(() => {
        throw error();
      });
      render(<AssetHistoryCalculatorDefault />);
      const region = resultRegion();
      await vi.waitFor(() => expect(region.textContent).toContain(expected));
      expect(document.body.textContent).not.toMatch(/\{(asset|startYear|firstYear)\}/);
    }
  );

  it('should write every state key literally in the component (never built from a state name)', () => {
    const file = 'src/components/Sections/AssetHistoryCalculator/AssetHistoryTool.tsx';
    const code = stripComments(fs.readFileSync(path.join(process.cwd(), file), 'utf8'), file);
    const keys = Object.keys(
      JSON.parse(
        fs.readFileSync(
          path.resolve(
            process.cwd(),
            '../../packages/i18n/translations/en/tools-asset-history.json'
          ),
          'utf8'
        )
      ).states
    );
    for (const key of keys) expect(code, key).toContain(`'states.${key}'`);
    expect(code).not.toMatch(/states\.\$\{/);
  });

  it('should give every action a target of at least 44 px', () => {
    const css = fs.readFileSync(
      path.join(
        process.cwd(),
        'src/components/Sections/AssetHistoryCalculator/AssetHistoryCalculator.module.css'
      ),
      'utf8'
    );
    const tokens = fs.readFileSync(
      path.join(process.cwd(), 'src/styles/design-tokens.css'),
      'utf8'
    );
    const start = css.indexOf('.stateAction {');
    const block = css.slice(start, css.indexOf('}', start));
    for (const prop of ['min-height', 'min-width']) {
      const token = block.match(new RegExp(`${prop}:\\s*var\\((--[a-z0-9-]+)\\)`))?.[1];
      expect(token, prop).toBeTruthy();
      const px = Number(tokens.match(new RegExp(`${token}:\\s*(\\d+)px`))?.[1]);
      expect(px, `${prop} ${token}`).toBeGreaterThanOrEqual(44);
    }
  });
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
