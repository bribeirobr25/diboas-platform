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
  const [expenses, savings] = screen.getAllByRole('textbox');
  const type = (spend: string, save: string) => {
    fireEvent.change(expenses, { target: { value: spend } });
    fireEvent.change(savings, { target: { value: save } });
  };
  return { container, type, expenses, text: () => container.textContent ?? '' };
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

  it('should say what is wrong and show no result for an unclear amount', async () => {
    const page = await show('de');
    page.type('2.70', '270');
    expect(page.expenses.getAttribute('aria-invalid')).toBe('true');
    expect(screen.getByRole('alert').textContent).toContain('1.500,50');
    expect(page.text()).not.toContain('Ziel:');
  });

  it('should show the ceiling when a larger amount is typed', async () => {
    const page = await show('en');
    page.type('5,000,000', '270');
    expect((page.expenses as HTMLInputElement).value).toBe('1000000');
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
