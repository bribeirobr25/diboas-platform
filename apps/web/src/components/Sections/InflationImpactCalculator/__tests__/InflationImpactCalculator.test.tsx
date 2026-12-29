/**
 * InflationImpactCalculator with its real catalogues, engine and market snapshot (docs #415,
 * register 5.820 / 5.1042): amounts and figures in the page's language, and the contextual
 * presentation that lessons and the Practice app use.
 *
 * @vitest-environment happy-dom
 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { IntlProvider } from 'react-intl';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SupportedLocale } from '@diboas/i18n/config';
import { loadPageNamespaces } from '@/lib/i18n/pageNamespaceLoader';
import { FALLBACK_MARKET_DATA } from '@/lib/market-data/constants';
import { formatPercent } from '@/lib/compound-interest';
import { InflationImpactCalculator } from '../InflationImpactCalculator';

let locale: SupportedLocale = 'en';
vi.mock('@/components/Providers', () => ({ useLocale: () => ({ locale }) }));
const analytics = vi.hoisted(() => vi.fn());
vi.mock('@/hooks/useCalculatorAnalytics', () => ({ useCalculatorAnalytics: analytics }));

const LOCALES = ['en', 'pt-BR', 'es', 'de'] as const;
const NAMESPACES = ['tools-shared', 'tools-inflation-impact'];
const RATES = FALLBACK_MARKET_DATA.inflationRates.rates;

type Props = Parameters<typeof InflationImpactCalculator>[0];

async function show(at: SupportedLocale, props: Props = {}) {
  locale = at;
  const messages = await loadPageNamespaces(at, NAMESPACES);
  const { container } = render(
    <IntlProvider
      locale={at}
      messages={messages}
      onError={(e) => {
        throw e;
      }}
    >
      <InflationImpactCalculator {...props} />
    </IntlProvider>
  );
  const fields = () => screen.getAllByRole('textbox') as HTMLInputElement[];
  const type = (amount: string, years?: string) => {
    fireEvent.change(fields()[0], { target: { value: amount } });
    if (years !== undefined) fireEvent.change(fields()[1], { target: { value: years } });
  };
  /** Text with ordinary spaces: a formatted amount holds a hard one. */
  const plain = (e: Element | null) => (e?.textContent ?? '').replace(/\u00a0|\u202f/g, ' ');
  return {
    container,
    messages,
    fields,
    type,
    country: (name: RegExp) => fireEvent.click(screen.getByRole('button', { name })),
    output: () => container.querySelector('[class*="output"]')!,
    text: () => plain(container),
    cards: () =>
      [...container.querySelectorAll('[class*="contextualCard"]')].map((c) =>
        [...c.children].map(plain)
      ),
    notes: () => [...container.querySelectorAll('li')].map(plain),
  };
}

afterEach(() => {
  cleanup();
  analytics.mockClear();
});

describe('InflationImpactCalculator: numbers in the page language', () => {
  it('should read grouped thousands as thousands, not as a decimal', async () => {
    const de = await show('de');
    de.type('2.700', '10');
    const same = de.text();
    expect(same).toContain('1.807 €');
    de.type('2700', '10');
    expect(de.text()).toBe(same);
  });

  it.each(LOCALES)('should write the yearly rate as %s does', async (at) => {
    const page = await show(at);
    const rate = (RATES[at].average5y * 100).toFixed(1);
    expect(page.text()).toContain(`~${at === 'en' ? rate : rate.replace('.', ',')}%`);
  });

  it("should write another country's money the way the page writes numbers", async () => {
    const page = await show('en');
    page.type('2,700', '10');
    page.country(/Germany/);
    expect(page.text()).toContain('€1,807');
    expect(page.text()).not.toMatch(/\d\.\d{3}/);
  });

  it('should name the rate also for an amount of nothing', async () => {
    const page = await show('en');
    page.type('', '10');
    expect(page.text()).toContain('~4.5%');
    expect(page.text()).not.toContain('~0.0%');
  });

  it('should judge an unclear amount when the field is left, and show no result for it', async () => {
    const page = await show('de');
    const [amount] = page.fields();
    fireEvent.change(amount, { target: { value: '2.70' } });
    expect(screen.queryByRole('alert')).toBeNull();
    expect(page.output().className).toMatch(/waiting/i);
    fireEvent.blur(amount);
    expect(screen.getByRole('alert').textContent).toContain('1.500,50');
    expect(amount.getAttribute('aria-invalid')).toBe('true');
    expect(page.container.querySelector('[class*="output"]')).toBeNull();
    fireEvent.change(amount, { target: { value: '2.700' } });
    expect(screen.queryByRole('alert')).toBeNull();
    expect(page.output().className).not.toMatch(/waiting/i);
  });

  it('should keep the years as typed and settle them between 1 and 40', async () => {
    const page = await show('en');
    const years = (value: string) => {
      fireEvent.change(page.fields()[1], { target: { value } });
      return page.fields()[1].value;
    };
    // Clearing the 10 to type a 3 used to give 1, then 13.
    expect(years('')).toBe('');
    expect(page.output().className).toMatch(/waiting/i);
    expect(years('3')).toBe('3');
    expect(page.output().className).not.toMatch(/waiting/i);
    years('99');
    fireEvent.blur(page.fields()[1]);
    expect(page.fields()[1].value).toBe('40');
    expect(page.fields()[1].type).toBe('text');
  });

  it('should keep both modes and the growth comparison on its own page', async () => {
    const page = await show('en');
    page.type('1000', '10');
    // Hand-computed: 1000 / 1.045^10, and 1000 * 1.07^10 / 1.045^10.
    for (const text of ['$644', '$356', 'If you invest it instead', '$1,267'])
      expect(page.text()).toContain(text);
    page.type('1000', '');
    expect(page.output().className).toMatch(/waiting/i);
    // The half-typed year of the other mode hides nothing here.
    fireEvent.click(screen.getByRole('tab', { name: 'Since 2010' }));
    expect(page.output().className).not.toMatch(/waiting/i);
    // 1000 / 1.523
    for (const text of ['$657', '$343', '34%', '52%']) expect(page.text()).toContain(text);
  });

  it('should keep the chosen country\'s money in "Since 2010", and swap the help text', async () => {
    const page = await show('en');
    const help = () =>
      document.getElementById(page.fields()[0].getAttribute('aria-describedby')!)?.textContent;
    expect(help()).toBe(page.messages['tools-inflation-impact.inputs.amountHelp']);
    page.type('1000');
    page.country(/Germany/);
    fireEvent.click(screen.getByRole('tab', { name: 'Since 2010' }));
    expect(help()).toBe(page.messages['tools-inflation-impact.inputs.amountHelp2010']);
    // 1000 / 1.41
    expect(page.text()).toContain('€709');
    expect(page.text()).not.toContain('$');
  });

  it('should name the rate that is used, for few years and for many', async () => {
    const page = await show('pt-BR');
    page.type('1000', '2');
    expect(page.text()).toContain('~4,4%');
    page.type('1000', '3');
    expect(page.text()).toContain('~5,9%');
  });

  it('should calculate with the number the field shows, also past the ceiling', async () => {
    const page = await show('en');
    page.type('3,000,000', '10');
    expect(page.fields()[0].value).toBe('1000000');
    expect(page.text()).toContain('$643,928');
  });

  it("should begin with the example of the country's own money", async () => {
    const page = await show('en', { initialCountry: 'pt-BR' });
    expect(page.fields()[0].value).toBe('5000');
  });

  it('should tie each help text to its field, and take the message back while typing', async () => {
    const page = await show('en');
    const [amount, years] = page.fields();
    const described = (field: HTMLElement) =>
      document.getElementById(field.getAttribute('aria-describedby')!)?.textContent;
    expect(described(amount)).toContain('cash');
    expect(described(years)).toContain('~4.5%');
    fireEvent.change(amount, { target: { value: '2.70x' } });
    fireEvent.blur(amount);
    expect(described(amount)).toBe(screen.getByRole('alert').textContent);
    fireEvent.change(amount, { target: { value: '2.70' } });
    expect(screen.queryByRole('alert')).toBeNull();
    fireEvent.change(amount, { target: { value: '2.70x' } });
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('should report each result once it changes, and nothing without a result', async () => {
    const page = await show('en');
    const last = () => analytics.mock.lastCall as [string, string, string | null];
    page.type('1000', '10');
    const first = last();
    expect(first.slice(0, 2)).toEqual(['inflation-impact', 'en']);
    expect(first[2]).toContain('forward');
    page.type('1000', '11');
    expect(last()[2]).not.toBe(first[2]);
    page.type('');
    expect(last()[2]).toBeNull();
    expect(analytics.mock.lastCall![3]).toBe(true);
  });
});

describe('InflationImpactCalculator: contextual presentation', () => {
  it.each(LOCALES)('should speak about prices only, not about investing (%s)', async (at) => {
    const page = await show(at, { presentation: 'contextual' });
    expect(screen.queryAllByRole('tab')).toHaveLength(0);
    const text = page.text();
    expect(text).toContain(page.messages['tools-inflation-impact.contextual.disclaimer']);
    expect(text).not.toMatch(/diBoaS|conserv|konserv|invest|2010/i);
    expect(text).not.toMatch(/\{|undefined|NaN/);
    for (const key of ['ifYouKeepCash', 'ifYouInvest'])
      expect(text).not.toContain(page.messages[`tools-inflation-impact.output.${key}`]);
  });

  it.each([
    ['en', '2,700', ['$4,193', 'It costs $2,700 today.'], ['$1,739', 'The same $2,700']],
    [
      'pt-BR',
      '2.700',
      ['R$ 4.790', 'Hoje custa R$ 2.700.'],
      ['R$ 1.522', 'Esse valor de R$ 2.700'],
    ],
    ['es', '2.700', ['4035 €', 'Hoy cuesta 2700 €.'], ['1807 €', 'Este importe de 2700 €']],
    [
      'de',
      '2.700',
      ['4.035 €', 'Heute kostet sie 2.700 €.'],
      ['1.807 €', 'Dieser Betrag von 2.700 €'],
    ],
  ] as const)(
    'should show the later price and the later value, each in its card (%s)',
    async (at, amount, price, value) => {
      const page = await show(at, { presentation: 'contextual' });
      page.type(amount, '10');
      const [first, second] = page.cards();
      expect(first[1]).toBe(price[0]);
      expect(first[2]).toBe(price[1]);
      expect(second[1]).toBe(value[0]);
      expect(second[0]).toContain(value[1]);
      for (const card of [first, second]) expect(card[0]).toMatch(/10 (years|anos|años|Jahren)$/);
    }
  );

  it.each([
    ['en', '1 year'],
    ['pt-BR', '1 ano'],
    ['es', '1 año'],
    ['de', '1 Jahr'],
  ] as const)('should write one year in the singular (%s)', async (at, one) => {
    const page = await show(at, { presentation: 'contextual' });
    page.type('1000', '1');
    for (const [label] of page.cards()) expect(label.endsWith(one)).toBe(true);
  });

  it.each([
    ['en', 'the 12-month rate in the United States, as of April 2026.', 'the 5-year average'],
    ['pt-BR', 'a taxa de 12 meses no Brasil, até abril de 2026.', 'a média de 5 anos'],
    ['es', 'la tasa de 12 meses en España, hasta abril de 2026.', 'la media de 5 años'],
    ['de', 'die Zwölfmonatsrate in Deutschland, Stand April 2026.', 'der 5-Jahres-Durchschnitt'],
  ] as const)(
    'should name the rate, its country and its month (%s)',
    async (at, recent, average) => {
      const page = await show(at, { presentation: 'contextual' });
      page.type('1000', '2');
      expect(page.notes()[0]).toContain(formatPercent(RATES[at].current * 100, at));
      expect(page.notes()[0].endsWith(recent)).toBe(true);
      page.type('1000', '3');
      expect(page.notes()[0]).toContain(formatPercent(RATES[at].average5y * 100, at));
      expect(page.notes()[0]).toContain(average);
    }
  );

  it('should name the same month west of Greenwich', async () => {
    const zone = process.env.TZ;
    process.env.TZ = 'America/Sao_Paulo';
    try {
      const page = await show('en', { presentation: 'contextual' });
      expect(new Date('2026-04-01T00:00:00Z').getMonth()).toBe(2);
      expect(page.notes()[0]).toContain('April 2026');
    } finally {
      if (zone === undefined) delete process.env.TZ;
      else process.env.TZ = zone;
    }
  });

  it.each(LOCALES)('should name each of the four countries in %s', async (at) => {
    const page = await show(at, { presentation: 'contextual' });
    const notes = screen
      .getAllByRole('button')
      .map((button) => (fireEvent.click(button), page.notes()[0]));
    expect(notes[0]).toMatch(/United States|Estados Unidos|USA/);
    expect(notes[1]).toMatch(/Bra[sz]il/);
    expect(notes[2]).toMatch(/Spain|Espa[nñ]h?a|Spanien/);
    expect(notes[3]).toMatch(/Germany|Aleman[ih]a|Deutschland/);
  });

  it('should begin with five years, and take the price of a home in reais', async () => {
    const page = await show('pt-BR', { presentation: 'contextual' });
    expect(page.fields()[1].value).toBe('5');
    page.type('2.500.000');
    expect(page.fields()[0].value).toBe('2.500.000');
    expect(page.cards()[0][2]).toBe('Hoje custa R$ 2.500.000.');
  });

  it('should keep the cents of a small or uneven amount', async () => {
    const page = await show('en', { presentation: 'contextual' });
    page.type('0.40', '1');
    expect(page.cards()[0].slice(1)).toEqual(['$0.42', 'It costs $0.40 today.']);
    page.type('2700.50');
    expect(page.cards()[0][2]).toBe('It costs $2,700.50 today.');
    page.type('2700');
    expect(page.cards()[0][2]).toBe('It costs $2,700 today.');
  });

  it('should begin with the given country, and follow the one chosen in it', async () => {
    const page = await show('en', { presentation: 'contextual', initialCountry: 'pt-BR' });
    page.type('1000', '10');
    expect(page.cards()[0][1]).toBe('R$1,774');
    expect(page.notes()[0]).toContain('5.9%');
    page.country(/Germany/);
    expect(page.cards()[0][1]).toBe('€1,495');
    expect(page.notes()[0]).toContain('4.1%');
  });

  it('should send no statistics', async () => {
    const page = await show('en', { presentation: 'contextual' });
    page.type('1000', '10');
    expect(analytics.mock.calls.every((call) => call[3] === false)).toBe(true);
  });

  it('should show no result for an amount of nothing', async () => {
    const page = await show('en', { presentation: 'contextual' });
    page.type('');
    expect(page.cards()).toEqual([]);
    expect(page.notes()).toEqual([]);
  });

  it('should give both cards the same style and announce only them', async () => {
    const page = await show('en', { presentation: 'contextual' });
    const [first, second] = page.container.querySelectorAll('[class*="contextualCard"]');
    expect([first, ...first.children].map((e) => e.className)).toEqual(
      [second, ...second.children].map((e) => e.className)
    );
    const status = screen.getByRole('status');
    expect(status.contains(first) && status.contains(second)).toBe(true);
    expect(status.querySelector('li')).toBeNull();
  });
});
