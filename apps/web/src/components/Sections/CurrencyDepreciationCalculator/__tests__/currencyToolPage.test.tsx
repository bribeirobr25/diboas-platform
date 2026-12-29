/**
 * What Currency Depreciation's own page shares, counts and says (docs #415). Its fields and sums also serve a story
 * since then, so a change made for the story must not quietly change the page. Real calculation, real data, real texts.
 *
 * @vitest-environment happy-dom
 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { IntlProvider } from 'react-intl';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const { where, shared, counted, moment } = vi.hoisted(() => ({
  moment: vi.fn(),
  where: { locale: 'en' },
  shared: vi.fn(),
  counted: vi.fn(),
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

import { loadPageNamespaces } from '@/lib/i18n/pageNamespaceLoader';
import { CurrencyDepreciationCalculator } from '../CurrencyDepreciationCalculator';

let texts: Record<string, string>;
beforeAll(async () => {
  texts = await loadPageNamespaces('pt-BR', [
    'tools-currency-depreciation',
    'tools-shared',
    'common',
  ]);
});
beforeEach(() => {
  shared.mockClear();
  counted.mockClear();
  moment.mockClear();
  where.locale = 'pt-BR';
});
afterEach(cleanup);

function open() {
  render(
    <IntlProvider
      locale="pt-BR"
      messages={texts}
      onError={(e) => {
        throw e;
      }}
    >
      <CurrencyDepreciationCalculator />
    </IntlProvider>
  );
  const [ahead, since2010] = screen.getAllByRole('tab');
  const fields = () => screen.getAllByRole('textbox') as HTMLInputElement[];
  return {
    ahead,
    since2010,
    fields,
    choose: (currency: string) =>
      fireEvent.change(screen.getByRole('combobox'), { target: { value: currency } }),
    label: () => document.querySelector(`label[for="${fields()[0].id}"]`)!.textContent,
  };
}
const last = (mock: typeof shared) => mock.mock.lastCall!;

describe('the page of Currency Depreciation', () => {
  it('should share the dollar example in the chosen currency, with its years', () => {
    const page = open();
    // Its value in dollars at today's exchange rate, worked out apart: 50,000 × 1.1^5 (`5.1185`).
    const { value, ...rest } = last(shared)[0];
    expect(rest).toMatchObject({ toolKey: 'currency-depreciation', currency: 'BRL', years: 5 });
    expect(Math.round(value)).toBe(80526);
    page.choose('JPY');
    expect(last(shared)[0].currency).toBe('JPY');
  });

  it('should measure cash, bank and dollar alike, and say how (5.1185)', () => {
    const page = open();
    const plain = (text: unknown) => String(text).replace(/\u00a0/g, ' ');
    const shown = () => {
      const { headlineValue, headlineFormatter, supportingPoints, chart } = last(moment)[0];
      const ends = chart.series.map((line: { values: number[] }) =>
        Math.round(line.values.at(-1)!)
      );
      return {
        headline: plain(headlineFormatter(headlineValue)),
        points: supportingPoints.map((point: { value: string }) => plain(point.value)),
        ends,
      };
    };
    // By hand: 50,000 ÷ 1.0621^5 · 50,000 × (1.0683 ÷ 1.0621)^5 · 50,000 × 1.1^5, the figures inside a story too.
    expect(shown()).toEqual({
      headline: 'R$ 80.526',
      points: ['R$ 36.995', 'R$ 51.477'],
      ends: [36995, 51477, 80526],
    });
    const measure = (currency: string) =>
      `Cada valor é o equivalente em dólares, escrito em ${currency} pela cotação de hoje. Assim dá para comparar.`;
    expect(screen.getByText(measure('BRL'))).toBeDefined();
    // Without a bank reference there is no bank figure, and never a zero.
    page.choose('CHF');
    fireEvent.change(page.fields()[0], { target: { value: '10000' } });
    expect(shown().ends).toEqual([10945, 16105]);
    expect(screen.getByText(measure('CHF'))).toBeDefined();
    // With the dollar itself nothing is converted, so nothing is said.
    page.choose('USD');
    expect(shown().ends.at(-1)).toBe(16105);
    expect(screen.queryByText(measure('USD'))).toBeNull();
    fireEvent.click(page.since2010);
    page.choose('EUR');
    fireEvent.click(page.since2010);
    expect(screen.queryByText(measure('EUR'))).toBeNull();
  });

  it('should count what was worked out, in the view it was worked out in', () => {
    const page = open();
    expect(last(counted).slice(0, 2)).toEqual(['currency-depreciation', 'pt-BR']);
    expect(last(counted)[2]).toBe('forward:{"amount":50000,"years":5,"currency":"BRL"}');
    expect(last(counted)[3]).not.toBe(false);
    fireEvent.click(page.since2010);
    expect(last(counted)[2]).toBe('retrospective:{"amount":50000,"years":5,"currency":"BRL"}');
  });

  it('should speak of 2010 only in the view since 2010, and leave that view with a currency without those data', () => {
    const page = open();
    expect(page.label()).toBe('Valor em BRL');
    fireEvent.click(page.since2010);
    expect(page.label()).toBe('Valor em BRL (jan 2010)');
    expect(page.fields()).toHaveLength(1);
    expect(screen.queryByTestId('result')).toBeNull();
    page.choose('JPY');
    expect(page.label()).toBe('Valor em JPY');
    expect(page.fields()).toHaveLength(2);
    expect(page.ahead.getAttribute('aria-selected')).toBe('true');
    expect((page.since2010 as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByTestId('result')).toBeDefined();
    expect(last(counted)[2]).toMatch(/^forward:/);
  });
});
