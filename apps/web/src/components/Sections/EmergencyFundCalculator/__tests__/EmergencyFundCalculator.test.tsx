/**
 * EmergencyFundCalculator with its real catalogues, engine and market snapshot (docs #415,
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
import { EmergencyFundCalculator } from '../EmergencyFundCalculator';

let locale: SupportedLocale = 'en';
vi.mock('@/components/Providers', () => ({ useLocale: () => ({ locale }) }));
vi.mock('@/hooks/useCalculatorAnalytics', () => ({ useCalculatorAnalytics: () => {} }));

const LOCALES = ['en', 'pt-BR', 'es', 'de'] as const;

async function show(at: SupportedLocale, presentation?: 'standard' | 'contextual') {
  locale = at;
  const messages = await loadPageNamespaces(at, ['tools-shared', 'tools-emergency-fund']);
  const { container } = render(
    <IntlProvider
      locale={at}
      messages={messages}
      onError={(e) => {
        throw e;
      }}
    >
      <EmergencyFundCalculator presentation={presentation} />
    </IntlProvider>
  );
  const [expenses, savings, months] = screen.getAllByRole('textbox') as HTMLInputElement[];
  const type = (spend: string, save: string) => {
    fireEvent.change(expenses, { target: { value: spend } });
    fireEvent.change(savings, { target: { value: save } });
  };
  const output = () => container.querySelector('[class*="output"]');
  return {
    container,
    type,
    expenses,
    savings,
    months,
    output,
    text: () => container.textContent ?? '',
  };
}

afterEach(cleanup);

describe('EmergencyFundCalculator: numbers in the page language', () => {
  it('should read grouped thousands as thousands, not as a decimal', async () => {
    const de = await show('de');
    de.type('2.700', '270');
    expect(de.text()).toContain('Ziel: 16.200');
    const same = de.text();
    de.type('2700', '270');
    expect(de.text()).toBe(same);
  });

  it.each(['pt-BR', 'es', 'de'] as const)('should write decimals with a comma (%s)', async (at) => {
    const page = await show(at);
    page.type('1500', '400');
    expect(page.text()).toMatch(/\d,\d (anos|años|Jahre)/);
    expect(page.text()).toMatch(/\d,\d\d%/);
    expect(page.text()).not.toMatch(/\d\.\d{1,2}(?!\d)/);
  });

  it.each([
    ['en', '1 month', 'months'],
    ['pt-BR', '1 mês', 'meses'],
    ['es', '1 mes', 'meses'],
    ['de', '1 Monat', 'Monate'],
  ] as const)('should write one month in the singular (%s)', async (at, one, many) => {
    const page = await show(at);
    page.type('500', '3100');
    expect(page.text()).toContain(one);
    expect(page.text()).not.toContain(`1 ${many}`);
  });

  it.each(['expenses', 'savings'] as const)(
    'should say what is wrong and show no result once an unclear amount is left (%s)',
    async (field) => {
      const page = await show('de');
      page.type('2700', '270');
      fireEvent.change(page[field], { target: { value: '2.70' } });
      fireEvent.blur(page[field]);
      expect(page[field].getAttribute('aria-invalid')).toBe('true');
      expect(screen.getByRole('alert').textContent).toContain('1.500,50');
      expect(page.text()).not.toContain('Ziel:');
      fireEvent.change(page[field], { target: { value: '2.700' } });
      expect(screen.queryByRole('alert')).toBeNull();
      expect(page.output()!.className).not.toMatch(/waiting/i);
    }
  );

  it('should not complain while a grouped amount is being typed, nor show a result for it', async () => {
    const page = await show('de');
    page.type('2700', '270');
    for (const [text, clear] of [
      ['2', true],
      ['2.', false],
      ['2.7', false],
      ['2.70', false],
      ['2.700', true],
    ] as const) {
      fireEvent.change(page.savings, { target: { value: text } });
      expect(screen.queryByRole('alert'), text).toBeNull();
      // Hidden but in place: the page does not jump.
      expect(/waiting/i.test(page.output()!.className), text).toBe(!clear);
      expect(/≈/.test(page.text()), text).toBe(clear);
    }
  });

  it.each([
    ['en', null],
    ['pt-BR', /≈ \$1\.\d{3} /],
    ['es', /≈ \$\d\.?\d{3} /],
    ['de', /≈ \$\d\.\d{3} /],
  ] as const)('should write the dollar value the way %s does', async (at, badge) => {
    const page = await show(at);
    page.type('9000', '6000');
    if (badge) expect(page.text()).toMatch(badge);
    else expect(page.text()).not.toContain('≈');
  });

  it('should show the ceiling when a larger amount is typed', async () => {
    const page = await show('en');
    page.type('5,000,000', '270');
    expect(page.expenses.value).toBe('1000000');
  });
});

describe('EmergencyFundCalculator: months of expenses', () => {
  it('should keep what is typed and use only a number between the bounds', async () => {
    const page = await show('en');
    page.type('1000', '400');
    const months = (value: string) => {
      fireEvent.change(page.months, { target: { value } });
      return page.months.value;
    };
    // Clearing the 6 to type a 3 used to give 1, then 13.
    expect(months('')).toBe('');
    expect(page.output()!.className).toMatch(/waiting/i);
    expect(months('3')).toBe('3');
    expect(page.output()!.className).not.toMatch(/waiting/i);
    expect(page.text()).toContain('Target: $3,000');
    expect(months('1')).toBe('1');
    expect(months('12')).toBe('12');
    expect(page.text()).toContain('Target: $12,000');
  });

  it.each(['0', '', '4.5'])(
    'should go back to the last number when the field is left (%j)',
    async (typed) => {
      const page = await show('en');
      page.type('1000', '400');
      fireEvent.change(page.months, { target: { value: typed } });
      expect(page.output()!.className).toMatch(/waiting/i);
      fireEvent.blur(page.months);
      expect(page.months.value).toBe('6');
      expect(page.text()).toContain('Target: $6,000');
      expect(page.output()!.className).not.toMatch(/waiting/i);
    }
  );

  it('should show the highest number for a larger one', async () => {
    const page = await show('en');
    page.type('1000', '400');
    fireEvent.change(page.months, { target: { value: '99' } });
    expect(page.months.value).toBe('24');
    expect(page.text()).toContain('Target: $24,000');
  });

  it('should not turn with the mouse wheel, as a number field does', async () => {
    expect((await show('en')).months.type).toBe('text');
  });
});

describe('EmergencyFundCalculator: contextual presentation', () => {
  const CASES = [
    ['a normal case', '1500', '400'],
    ['more than 30 years', '3000', '20'],
    ['out of reach', '900000', '1'],
    ['nothing saved', '1500', '0'],
  ] as const;

  it.each(LOCALES.flatMap((at) => CASES.map((c) => [at, ...c] as const)))(
    'should use neutral words only (%s, %s)',
    async (at, _name, spend, save) => {
      const page = await show(at, 'contextual');
      page.type(spend, save);
      const messages = await loadPageNamespaces(at, ['tools-shared', 'tools-emergency-fund']);
      const disclaimer = messages['tools-emergency-fund.contextual.disclaimer'];
      expect(page.text()).toContain(disclaimer);
      const rest = page.text().replace(disclaimer, '');
      expect(rest).not.toMatch(/diBoaS|conserv|konserv|\{|undefined|NaN/i);
      for (const key of [
        'output.withDiboas',
        'output.withBank',
        'output.saved',
        'output.noResult',
        'output.unreachable',
      ])
        expect(rest).not.toContain(messages[`tools-emergency-fund.${key}`]);
      expect(rest).not.toContain(messages['tools-shared.warnings.over30Years']);
    }
  );

  it.each(LOCALES)('should calculate exactly what the standard one does (%s)', async (at) => {
    // Read element by element: joined text would glue "7,9 Jahre" to the next word.
    const times = (root: HTMLElement) =>
      [...root.querySelectorAll('p, span')]
        .filter((e) => e.children.length === 0)
        .map((e) => (e.textContent ?? '').replace(/^[^:]*: /, ''))
        .filter((t) =>
          /^\d+(?:[.,]\d)? (?:years?|months?|anos?|mês|meses|años?|mes|Jahre|Monate?)$/.test(t)
        );
    const standard = await show(at);
    standard.type('2200', '150');
    const want = times(standard.container);
    cleanup();
    const page = await show(at, 'contextual');
    page.type('2200', '150');
    expect(want).toHaveLength(3);
    expect(times(page.container)).toEqual(want);
  });

  it.each(LOCALES)(
    'should state inflation, and the currency only where it counts (%s)',
    async (at) => {
      const page = await show(at, 'contextual');
      page.type('1500', '400');
      expect(page.container.querySelectorAll('li')).toHaveLength(at === 'en' ? 2 : 3);
    }
  );

  const cards = (root: HTMLElement) =>
    [...root.querySelectorAll('[class*="contextualCard"]')].map((c) => c.textContent ?? '');

  it.each(LOCALES)(
    'should show the figures it calculates with, each in its place (%s)',
    async (at) => {
      const { rates, inflationRates, exchangeRates } = FALLBACK_MARKET_DATA;
      const percent = (value: number) => formatPercent(value, at);
      const page = await show(at, 'contextual');
      page.type('1500', '400');
      const [first, second] = cards(page.container);
      const notes = [...page.container.querySelectorAll('li')].map((li) => li.textContent ?? '');
      expect(first).toContain(` ${percent(7)} `);
      expect(/US|dólar/.test(first)).toBe(at !== 'en');
      expect(second).toContain(percent(rates.bankRates[at].savings));
      expect(notes[0]).toContain(` ${percent(inflationRates.rates[at].average5y * 100)} `);
      if (at !== 'en') {
        const currency = at === 'pt-BR' ? 'BRL' : 'EUR';
        const change = exchangeRates.rates[currency].annualDepreciation * 100;
        expect(notes[1]).toContain(` ${percent(change)} `);
      }
    }
  );

  it('should say "more than 30 years" in the card it is true for, and only there', async () => {
    const page = await show('pt-BR', 'contextual');
    page.type('1500', '40');
    let [first, second] = cards(page.container);
    expect(first).toMatch(/1\d,\d anos/);
    expect(first).not.toContain('mais de 30 anos');
    expect(second).toMatch(/3\d,\d anos/);
    expect(second).toContain('mais de 30 anos');
    page.type('1500', '400');
    [first, second] = cards(page.container);
    expect(first + second).not.toContain('mais de 30 anos');
  });

  it('should change from months to years at twelve', async () => {
    const page = await show('en');
    const seen = new Set<string>();
    for (let save = 700; save <= 1000; save += 5) {
      page.type('1500', String(save));
      for (const e of page.container.querySelectorAll('p[class*="resultValue"]'))
        seen.add(e.textContent ?? '');
    }
    expect(seen).toContain('11 months');
    expect(seen).toContain('1.0 years');
    expect([...seen].join()).not.toMatch(/1[2-9] months/);
  });

  it('should show no result for expenses of nothing', async () => {
    const page = await show('en', 'contextual');
    page.type('', '400');
    expect(cards(page.container)).toEqual([]);
    expect(page.container.querySelectorAll('li')).toHaveLength(0);
  });

  it('should give both results the same style', async () => {
    const page = await show('en', 'contextual');
    page.type('1500', '400');
    const [first, second] = page.container.querySelectorAll('[class*="contextualCard"]');
    expect(first.className).toBe(second.className);
    expect([...first.children].map((e) => e.className)).toEqual(
      [...second.children].map((e) => e.className)
    );
  });
});
