/**
 * Inflation Impact inside three stories and Gold's 1821 (gate TOOL-PANEL-1, docs #415): the approved words in four
 * languages, two equal cards, the numbers the tool page starts with, and nothing about investing. Drawn with exactly the
 * texts their pages send.
 *
 * @vitest-environment happy-dom
 */
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { SUPPORTED_LOCALES, type SupportedLocale } from '@diboas/i18n/server';

const { where } = vi.hoisted(() => ({ where: { locale: 'en' } }));
vi.mock('@/lib/analytics', () => ({ analyticsService: { track: vi.fn() } }));
vi.mock('@/components/Providers', () => ({ useLocale: () => where }));
vi.mock('@/components/UI/LocaleLink', () => ({
  LocaleLink: ({ href, children }: React.PropsWithChildren<{ href: string }>) => (
    <a href={href}>{children}</a>
  ),
}));

import { analyticsService } from '@/lib/analytics';
import { InflationImpactCalculator } from '@/components/Sections/InflationImpactCalculator';
import { loadPageNamespaces } from '@/lib/i18n/pageNamespaceLoader';
import type { NotCalculated } from '@/lib/tools/panels';
import { loadPanelMessages } from '@/lib/tools/panelMessages';
import { ToolPanel } from '..';
import { AMOUNT_ERROR, EVERYWHERE, NEVER, OPEN, SHELTER, withTexts, words } from './panelSupport';

/**
 * By hand from the approved lists (L13_TEXTS_415, L21). The figures were worked out apart, with exact decimals: 1,000
 * dollars or euros, 5,000 reais, 10 years, and 4.5%, 5.9% and 4.1% a year.
 */
const APPROVED: Record<
  SupportedLocale,
  { year: string; cases: string; follows: string; cards: string[]; rate: string; notes: string[] }
> = {
  en: {
    year: 'This tool uses recent data. It does not calculate 1923.',
    cases: 'This tool uses recent data. It does not calculate the cases in this story.',
    follows:
      'The calculation follows the country or currency chosen in this tool, not automatically where you live.',
    cards: [
      'The same purchase in 10 years$1,553It costs $1,000 today.',
      "The same $1,000 in 10 years$644What it would buy, in today's prices.",
    ],
    rate: 'Prices rise 4.5% a year: the 5-year average in the United States, as of April 2026.',
    notes: [
      'What this example assumes',
      'The example uses the same rate every year. Real prices can rise more or less, and a single item can differ from the average.',
      'This is an assumption, not a forecast.',
      'Educational projection only. Not financial advice.',
    ],
  },
  'pt-BR': {
    year: 'Esta ferramenta usa dados recentes. Ela não calcula 1923.',
    cases: 'Esta ferramenta usa dados recentes. Ela não calcula os casos desta história.',
    follows:
      'O cálculo segue o país ou a moeda selecionada nesta ferramenta, não automaticamente onde você mora.',
    cards: [
      'A mesma compra daqui a 10 anosR$ 8.870Hoje custa R$ 5.000.',
      'Esse valor de R$ 5.000 daqui a 10 anosR$ 2.818Quanto compraria, a preços de hoje.',
    ],
    rate: 'Os preços sobem 5,9% ao ano: a média de 5 anos no Brasil, até abril de 2026.',
    notes: [
      'O que este exemplo supõe',
      'O exemplo usa a mesma taxa todos os anos. Na realidade, os preços podem subir mais ou menos, e um item pode fugir da média.',
      'É uma hipótese, não uma previsão.',
      'Apenas projeção educativa. Não é orientação financeira.',
    ],
  },
  es: {
    year: 'Esta herramienta usa datos recientes. No calcula 1923.',
    cases: 'Esta herramienta usa datos recientes. No calcula los casos de esta historia.',
    follows:
      'El cálculo sigue el país o la moneda elegidos en esta herramienta, no automáticamente donde vives.',
    cards: [
      'La misma compra dentro de 10 años1495 €Hoy cuesta 1000 €.',
      'Este importe de 1000 € dentro de 10 años669 €Lo que compraría, a precios de hoy.',
    ],
    rate: 'Los precios suben un 4,1% al año: la media de 5 años en España, hasta abril de 2026.',
    notes: [
      'Qué supone este ejemplo',
      'El ejemplo usa la misma tasa todos los años. En realidad, los precios pueden subir más o menos, y un producto puede alejarse de la media.',
      'Es un supuesto, no una previsión.',
      'Solo proyección educativa. No es asesoramiento financiero.',
    ],
  },
  de: {
    year: 'Dieser Rechner nutzt aktuelle Daten. Er berechnet nicht das Jahr 1923.',
    cases:
      'Dieser Rechner nutzt aktuelle Daten. Die Fälle aus dieser Geschichte berechnet er nicht.',
    follows:
      'Die Berechnung richtet sich nach dem im Rechner ausgewählten Land oder der Währung, nicht automatisch nach deinem Wohnort.',
    cards: [
      'Dieselbe Anschaffung in 10 Jahren1.495 €Heute kostet sie 1.000 €.',
      'Dieser Betrag von 1.000 € in 10 Jahren669 €So viel wäre er in heutigen Preisen wert.',
    ],
    rate: 'Die Preise steigen um 4,1% pro Jahr: der 5-Jahres-Durchschnitt in Deutschland, Stand April 2026.',
    notes: [
      'Was dieses Beispiel annimmt',
      'Das Beispiel rechnet jedes Jahr mit derselben Rate. Tatsächlich können Preise stärker oder schwächer steigen, und einzelne Dinge können vom Durchschnitt abweichen.',
      'Das ist eine Annahme, keine Prognose.',
      'Nur als Bildungsprojektion. Keine Anlageberatung.',
    ],
  },
};

const plain = (text: string | null | undefined) => (text ?? '').replace(/[\u00a0\u202f]/g, ' ');
const sent: Record<string, Record<string, string>> = {};
const all: Record<string, Record<string, string>> = {};
beforeAll(async () => {
  for (const l of SUPPORTED_LOCALES) {
    sent[l] = await loadPanelMessages(l, 'inflation-impact');
    all[l] = await loadPageNamespaces(l, ['tools-inflation-impact', 'tools-shared']);
  }
});
afterEach(cleanup);

const cards = (root: Element) =>
  [...root.querySelectorAll('[class*="contextualCard"]')].map((card) => plain(card.textContent));
const openPanel = async (l: SupportedLocale, notCalculated?: NotCalculated) => {
  where.locale = l;
  withTexts(l, sent[l], <ToolPanel tool="inflation-impact" notCalculated={notCalculated} />);
  const name = OPEN['inflation-impact'][l];
  fireEvent.click(screen.getByRole('button', { name }));
  const region = await screen.findByRole('region', { name });
  await waitFor(() => expect(cards(region)).toHaveLength(2));
  return region;
};
const field = (root: Element, mode: 'decimal' | 'numeric') =>
  root.querySelector<HTMLInputElement>(`input[inputmode="${mode}"]`)!;
const type = (input: Element, value: string) => fireEvent.change(input, { target: { value } });
const countries = (root: Element) => within(root as HTMLElement).getByRole('group');

describe.each(SUPPORTED_LOCALES)('Inflation Impact inside a story, in %s', (l) => {
  it('should show the approved words in their order, and what it does not calculate', async () => {
    const { year, cases, follows, cards: expected, rate, notes } = APPROVED[l];
    for (const [what, note, other] of [
      [1923, year, cases],
      ['cases', cases, year],
    ] as const) {
      const region = await openPanel(l, what);
      const said = plain(region.textContent);
      const order = [EVERYWHERE[l][0], note, follows, ...expected, notes[0], rate];
      const at = [...order, ...notes.slice(1)].map((text) => said.indexOf(text));
      expect(at).not.toContain(-1);
      expect(at).toEqual([...at].sort((a, b) => a - b));
      for (const text of EVERYWHERE[l]) expect(said).toContain(text);
      expect(said).not.toContain(other);
      expect(cards(region)).toEqual(expected);
      cleanup();
    }
    expect(plain((await openPanel(l)).textContent)).not.toContain(year.split('.')[0]);
  });

  it('should start with the numbers of the tool page, untouched, and give its figure', async () => {
    const region = await openPanel(l);
    const page = withTexts(l, all[l], <InflationImpactCalculator />).container;
    for (const mode of ['decimal', 'numeric'] as const)
      expect(field(region, mode).value).toBe(field(page, mode).value);
    expect(field(region, 'numeric').value).toBe('10');
    const chosen = (root: Element) =>
      countries(root).querySelector('[aria-pressed="true"]')?.textContent;
    expect(chosen(region)).toBeTruthy();
    expect(chosen(region)).toBe(chosen(page));
    const bought = region.querySelectorAll('[class*="contextualValue"]')[1].textContent;
    expect(plain(page.textContent)).toContain(plain(bought));
  });

  it('should follow the amount, the years and the country: 2,700 in 12 years in Brazil', async () => {
    const region = await openPanel(l);
    fireEvent.click(countries(region).querySelectorAll('button')[1]);
    type(field(region, 'decimal'), l === 'en' ? '2,700' : '2.700');
    type(field(region, 'numeric'), '12');
    const values = [...region.querySelectorAll('[class*="contextualValue"]')];
    expect(values.map((v) => v.textContent!.replace(/\D/g, ''))).toEqual(['5372', '1357']);
  });

  it('should draw both cards alike, and never sell, advise or explain by mouse alone', async () => {
    const region = await openPanel(l, 1923);
    const looks = [...region.querySelectorAll('[class*="contextualCard"]')].map((card) =>
      [card, ...card.children].map((el) => [el.className, el.getAttribute('style')])
    );
    expect(looks[1]).toEqual(looks[0]);
    for (const button of countries(region).querySelectorAll('button')) {
      fireEvent.click(button);
      for (const text of words(region)) {
        expect(text).not.toMatch(NEVER);
        expect(text).not.toMatch(SHELTER);
        expect(text).not.toMatch(/invest|anleg|\{\w+\}|^tools-[a-z]|\d\s+%/i);
      }
    }
    expect(region.querySelectorAll('form, input[type="email"], [title]')).toHaveLength(0);
    expect(within(region).getAllByRole('link')).toHaveLength(1);
  });

  it('should hide the result of a half-typed amount, and explain it once left', async () => {
    const region = await openPanel(l);
    const amount = field(region, 'decimal');
    type(amount, l === 'en' ? '1,50' : '1.50');
    expect(region.querySelector('[class*="outputWaiting"]')).not.toBeNull();
    fireEvent.blur(amount);
    expect(within(region).getByRole('alert').textContent).toBe(AMOUNT_ERROR[l]);
    expect(cards(region)).toEqual([]);
    type(amount, '300');
    expect(within(region).queryByRole('alert')).toBeNull();
    expect(cards(region)).toHaveLength(2);
  });

  it('should send no event, and remember nothing that was typed', async () => {
    vi.mocked(analyticsService.track).mockClear();
    localStorage.clear();
    sessionStorage.clear();
    const region = await openPanel(l);
    type(field(region, 'decimal'), '77');
    await new Promise((r) => setTimeout(r, 1200));
    expect(analyticsService.track).not.toHaveBeenCalled();
    expect([localStorage.length, sessionStorage.length]).toEqual([0, 0]);
    expect(document.cookie).toBe('');
  });
});
