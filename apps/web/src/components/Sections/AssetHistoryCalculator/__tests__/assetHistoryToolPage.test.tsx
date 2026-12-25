/**
 * What Asset History's own page shares, counts and says (docs #415). Its fields and sums also serve a story since then,
 * so a change made for the story must not quietly change the page. Real calculation, real data, real texts.
 *
 * @vitest-environment happy-dom
 */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { IntlProvider } from 'react-intl';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const { where, shared, counted, moment } = vi.hoisted(() => ({
  where: { locale: 'en' },
  shared: vi.fn(),
  counted: vi.fn(),
  moment: vi.fn(),
}));
vi.mock('@/components/Providers', () => ({ useLocale: () => where }));
vi.mock('@/hooks/useResultShare', () => ({
  useResultShare: (input: unknown) => {
    shared(input);
    return { share: () => {}, copied: false };
  },
}));
vi.mock('@/hooks/useCalculatorAnalytics', () => ({ useCalculatorAnalytics: counted }));
vi.mock('@/components/Sections/ResultMoment', () => ({
  ResultMoment: (props: unknown) => {
    moment(props);
    return <div data-testid="result" />;
  },
}));

import { calculateAssetHistoryDcaReplay, calculateAssetHistoryLumpSum } from '@/lib/asset-history';
import { loadPageNamespaces } from '@/lib/i18n/pageNamespaceLoader';
import { AssetHistoryCalculatorDefault } from '../variants/Default/Default';

type Locale = 'en' | 'de';
const texts = {} as Record<Locale, Record<string, string>>;
beforeAll(async () => {
  for (const l of ['en', 'de'] as const)
    texts[l] = await loadPageNamespaces(l, ['tools-asset-history', 'tools-shared', 'common']);
});
beforeEach(() => {
  shared.mockClear();
  counted.mockClear();
  moment.mockClear();
});
afterEach(cleanup);

async function open(locale: Locale = 'en') {
  where.locale = locale;
  render(
    <IntlProvider
      locale={locale}
      messages={texts[locale]}
      onError={(e) => {
        throw e;
      }}
    >
      <AssetHistoryCalculatorDefault />
    </IntlProvider>
  );
  await waitFor(() => expect(moment).toHaveBeenCalled());
  const [asset, year] = screen.getAllByRole('combobox') as HTMLSelectElement[];
  const amount = screen.getByRole('textbox') as HTMLInputElement;
  return {
    choose: (a: string, y: number) => {
      fireEvent.change(asset, { target: { value: a } });
      fireEvent.change(year, { target: { value: String(y) } });
    },
    press: (name: string) => fireEvent.click(screen.getByRole('button', { name })),
    type: (value: string) => fireEvent.change(amount, { target: { value } }),
    leave: () => fireEvent.blur(amount),
    amount,
  };
}
const last = (mock: typeof shared) => mock.mock.lastCall!;
const EN = {
  once: 'Lump sum',
  monthly: 'Monthly DCA',
  price: 'Price only',
};

describe('the page of Asset History', () => {
  it('should share the end value, not what was put in, and call a gain a gain', async () => {
    const page = await open();
    page.press(EN.once);
    page.choose('SP500', 2016);
    const result = calculateAssetHistoryLumpSum({
      asset: 'SP500',
      startYear: 2016,
      amount: 100,
      returnsBasis: 'total_return',
      displayCurrency: 'USD',
    });
    expect(result.terminalValue).toBeGreaterThan(200);
    expect(last(shared)[0]).toMatchObject({
      toolKey: 'asset-history',
      value: result.terminalValue,
      currency: 'USD',
      tone: 'positive',
    });
    const card = last(moment)[0];
    expect(card.headlineTone).toBe('positive');
    expect(card.headlineCaption).toMatch(/\+\d/);
    expect(card.share).toBeDefined();
  });

  it('should share a German reader’s result in euros', async () => {
    await open('de');
    expect(last(shared)[0]).toMatchObject({ currency: 'EUR', locale: 'de' });
  });

  it('should never draw or share a loss as a win', async () => {
    const page = await open();
    page.press(EN.once);
    page.choose('TLT', 2021);
    page.press(EN.price);
    const result = calculateAssetHistoryLumpSum({
      asset: 'TLT',
      startYear: 2021,
      amount: 100,
      returnsBasis: 'price_only',
      displayCurrency: 'USD',
    });
    expect(result.terminalValue).toBeLessThan(result.totalContributed);
    expect(last(shared)[0]).toMatchObject({ value: result.terminalValue, tone: 'negative' });
    const card = last(moment)[0];
    expect(card.headlineTone).toBe('negative');
    expect(card.headlineCaption).toMatch(/-\d/);
    expect(card.headlineCaption).not.toMatch(/\+-?\d/);
  });

  it('should show only the range, and nothing to share, where the data are too uncertain for one figure', async () => {
    const page = await open();
    page.press(EN.monthly);
    page.choose('BTC', 2011);
    const result = calculateAssetHistoryDcaReplay({
      asset: 'BTC',
      startYear: 2011,
      amount: 100,
      returnsBasis: 'total_return',
      displayCurrency: 'USD',
    });
    expect(result.confidence).toBe('LOW');
    const card = last(moment)[0];
    expect(card.headlineOverride).toMatch(/^\$[\d,]+ – \$[\d,]+$/);
    expect(card.headlineTone).toBe('neutral');
    expect(card.share).toBeUndefined();
    expect(card.chart).toBeUndefined();
    expect(last(shared)[0].tone).toBe('neutral');
  });

  it('should count what was worked out, and count at all', async () => {
    const page = await open();
    page.press(EN.once);
    page.choose('GOLD', 2015);
    const [tool, locale, signature, isCounted] = last(counted);
    expect([tool, locale, isCounted]).toEqual(['asset-history', 'en', true]);
    expect(JSON.parse(signature)).toEqual({
      asset: 'GOLD',
      startYear: 2015,
      mode: 'lumpSum',
      returnsBasis: 'total_return',
      amount: 100,
    });
  });

  it('should ask for an amount in an emptied field, and explain a misspelt one, also right after', async () => {
    const page = await open();
    page.type('');
    page.leave();
    expect(
      screen.getAllByText('Enter an amount to see how it would have turned out.').length
    ).toBeGreaterThan(0);
    expect(screen.queryByRole('alert')).toBeNull();
    // What was there before is an empty field, not the last amount.
    page.type('x');
    page.leave();
    expect(screen.getByRole('alert').textContent).toBe('Enter an amount like 1,500 or 1,500.50.');
    expect(screen.queryByText('Enter an amount to see how it would have turned out.')).toBeNull();
    expect(page.amount.getAttribute('aria-invalid')).toBe('true');
  });
});
