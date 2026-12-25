/**
 * Currency Depreciation inside Gold's 1944 and 1971, Asset History inside "Growth is not a straight line" (gate
 * TOOL-PANEL-1, docs #415): the approved words in four languages, equal cards measured alike, nothing that sells or
 * advises. Drawn with exactly the texts their pages send.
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
import { AssetHistoryCalculator } from '@/components/Sections/AssetHistoryCalculator';
import { CurrencyDepreciationCalculator } from '@/components/Sections/CurrencyDepreciationCalculator';
import { loadPageNamespaces } from '@/lib/i18n/pageNamespaceLoader';
import { loadPanelMessages } from '@/lib/tools/panelMessages';
import { ToolPanel } from '..';
import { AMOUNT_ERROR, EVERYWHERE, NEVER, OPEN, withTexts, words } from './panelSupport';

type Tool = 'currency-depreciation' | 'asset-history';
const TOOLS: Tool[] = ['currency-depreciation', 'asset-history'];
const CASES = TOOLS.flatMap((tool) => SUPPORTED_LOCALES.map((l) => [tool, l] as const));

/**
 * By hand from the approved list (L13_TEXTS_415). The figures were worked out apart, with exact decimals, from the
 * tool's own example: 50,000 reais or 10,000 euros, 5 years, a yearly change of 6.21% and 0.55%, a bank rate of 6.83%
 * and 2.3%, and 10% a year in dollars. Every one is measured in dollars at today's exchange rate.
 */
const CURRENCY: Record<
  string,
  { heading: string; measure: string; cards: string[]; notes: string[]; usd: string; two: string }
> = {
  en: {
    heading: 'Three examples with the same starting amount',
    two: 'Two examples with the same starting amount',
    measure:
      'Every amount is its value in US dollars, written in EUR at today’s exchange rate. That way they can be compared.',
    cards: [
      'If kept in cash€9,729Value in US dollars if EUR changes 0.55% a year against the dollar. The change can go in either direction.',
      'Estimated bank-rate reference€10,9012.3% local bank rate',
      'Illustrative USD-return scenario€16,105Assumed rate: 10% a year in US dollars, based on the long-run total return of the S&P 500 (1928–2024). Not a forecast; the value can fall, including below what was put in.',
    ],
    notes: [
      'The yearly change is an assumption based on past years. It can turn out differently.',
      'Each example uses the same rate every year. Real results change from year to year and can be negative.',
      'Costs, taxes and rising prices are not included.',
      'The complete tool does not convert the bank and dollar examples this way, so those figures differ there.',
      'Not financial advice.',
    ],
    usd: 'The US dollar is widely used internationally. Exchange rates can change in either direction. Choose a supported currency to explore the dated example.',
  },
  'pt-BR': {
    heading: 'Três exemplos com o mesmo valor inicial',
    two: 'Dois exemplos com o mesmo valor inicial',
    measure:
      'Cada valor é o equivalente em dólares, escrito em BRL pela cotação de hoje. Assim dá para comparar.',
    cards: [
      'Se ficar em dinheiroR$ 36.995Valor em dólares se BRL variar 6,21% ao ano frente ao dólar. A variação pode ir nos dois sentidos.',
      'Referência bancária estimadaR$ 51.4776,83% taxa local',
      'Cenário ilustrativo de rendimento em USDR$ 80.526Taxa suposta: 10% ao ano em dólares, com base no retorno total de longo prazo do S&P 500 (1928–2024). Não é uma previsão; o valor pode cair, inclusive abaixo do que foi aplicado.',
    ],
    notes: [
      'A variação anual é uma hipótese baseada em anos passados. Ela pode ser diferente.',
      'Cada exemplo usa a mesma taxa todos os anos. Os resultados reais mudam de um ano para outro e podem ser negativos.',
      'Custos, impostos e aumento de preços não estão incluídos.',
      'A ferramenta completa não converte assim os exemplos do banco e do dólar. Por isso, esses números são diferentes lá.',
      'Não é recomendação financeira.',
    ],
    usd: 'O dólar americano é muito usado internacionalmente. O câmbio pode mudar nos dois sentidos. Escolha uma moeda disponível para explorar o exemplo com as datas indicadas.',
  },
  es: {
    heading: 'Tres ejemplos con el mismo importe inicial',
    two: 'Dos ejemplos con el mismo importe inicial',
    measure:
      'Cada importe es su valor en dólares, escrito en EUR al tipo de cambio de hoy. Así se pueden comparar.',
    cards: [
      'Si lo dejas en efectivo9729 €Valor en dólares si EUR varía un 0,55% al año frente al dólar. La variación puede ir en ambos sentidos.',
      'Referencia bancaria estimada10.901 €2,3% tipo local',
      'Escenario ilustrativo de rendimiento en USD16.105 €Tipo supuesto: 10% al año en dólares, basado en la rentabilidad total a largo plazo del S&P 500 (1928–2024). No es una previsión; el valor puede bajar, incluso por debajo de lo aportado.',
    ],
    notes: [
      'La variación anual es un supuesto basado en años pasados. Puede ser distinta.',
      'Cada ejemplo usa el mismo tipo todos los años. Los resultados reales cambian de un año a otro y pueden ser negativos.',
      'No se incluyen gastos, impuestos ni la subida de precios.',
      'La herramienta completa no convierte así los ejemplos del banco y del dólar. Por eso, esas cifras son distintas allí.',
      'No es asesoramiento financiero.',
    ],
    usd: 'El dólar estadounidense se usa mucho a nivel internacional. Los tipos de cambio pueden variar en ambos sentidos. Elige una moneda disponible para explorar el ejemplo con sus fechas.',
  },
  de: {
    heading: 'Drei Beispiele mit demselben Ausgangsbetrag',
    two: 'Zwei Beispiele mit demselben Ausgangsbetrag',
    measure:
      'Jeder Betrag zeigt den Wert in US-Dollar, geschrieben in EUR zum heutigen Wechselkurs. So lassen sie sich vergleichen.',
    cards: [
      'Wenn bar gehalten9.729 €Wert in US-Dollar, wenn sich EUR um 0,55% pro Jahr gegenüber dem Dollar verändert. Die Veränderung kann in beide Richtungen gehen.',
      'Geschätzter Bankzins als Referenz10.901 €2,3% lokale Bankrate',
      'Beispiel mit angenommener USD-Rendite16.105 €Angenommener Zins: 10% pro Jahr in US-Dollar, auf Basis der langfristigen Gesamtrendite des S&P 500 (1928–2024). Keine Prognose; der Wert kann fallen, auch unter das Eingezahlte.',
    ],
    notes: [
      'Die jährliche Veränderung ist eine Annahme, die auf vergangenen Jahren beruht. Sie kann anders ausfallen.',
      'Jedes Beispiel rechnet jedes Jahr mit demselben Zinssatz. Echte Ergebnisse ändern sich von Jahr zu Jahr und können negativ sein.',
      'Kosten, Steuern und steigende Preise sind nicht enthalten.',
      'Der vollständige Rechner rechnet das Bank- und das Dollar-Beispiel nicht so um. Deshalb stehen dort andere Zahlen.',
      'Keine Finanzberatung.',
    ],
    usd: 'Der US-Dollar wird international häufig genutzt. Wechselkurse können sich in beide Richtungen verändern. Wähle eine verfügbare Währung, um das Beispiel für den angegebenen Zeitraum anzusehen.',
  },
};
const PLACE: Record<string, [follows: string, year: string]> = {
  en: [
    'The calculation follows the country or currency chosen in this tool, not automatically where you live.',
    'This tool uses recent data. It does not calculate 1944.',
  ],
  'pt-BR': [
    'O cálculo segue o país ou a moeda selecionada nesta ferramenta, não automaticamente onde você mora.',
    'Esta ferramenta usa dados recentes. Ela não calcula 1944.',
  ],
  es: [
    'El cálculo sigue el país o la moneda elegidos en esta herramienta, no automáticamente donde vives.',
    'Esta herramienta usa datos recientes. No calcula 1944.',
  ],
  de: [
    'Die Berechnung richtet sich nach dem im Rechner ausgewählten Land oder der Währung, nicht automatisch nach deinem Wohnort.',
    'Dieser Rechner nutzt aktuelle Daten. Er berechnet nicht das Jahr 1944.',
  ],
};
/** Above the cards; the two cards of one amount (put in, and its value today with the change); below them. */
const ASSETS: Record<string, { past: string; put: string; today: RegExp; notes: string[] }> = {
  en: {
    past: 'These are past figures of one asset. Another start year gives a different result, and the past does not say what comes next.',
    put: 'What you put in$100',
    today: /^S&P 500 since January 2016 · \+\d+(\.\d)?%\$\d+$/,
    notes: ['reinvested dividends', 'Past performance, not a forecast.'],
  },
  'pt-BR': {
    past: 'Estes são números passados de um ativo. Outro ano inicial dá outro resultado, e o passado não diz o que vem depois.',
    put: 'O que você investiuR$ 500',
    today: /^S&P 500 desde janeiro 2016 · \+\d+(,\d)?%R\$ [\d.]+$/,
    notes: ['dividendos reinvestidos', 'Desempenho passado, não uma previsão.'],
  },
  es: {
    past: 'Son cifras pasadas de un activo. Otro año inicial da otro resultado, y el pasado no dice lo que vendrá.',
    put: 'Lo que invertiste100 €',
    today: /^S&P 500 desde enero 2016 · \+\d+(,\d)?%\d+ €$/,
    notes: ['dividendos reinvertidos', 'Rendimiento pasado, no una previsión.'],
  },
  de: {
    past: 'Das sind vergangene Zahlen eines einzelnen Werts. Ein anderes Startjahr ergibt ein anderes Ergebnis, und die Vergangenheit sagt nicht, was kommt.',
    put: 'Was du investiert hast100 €',
    today: /^S&P 500 seit Januar 2016 · \+\d+(,\d)?%\d+ €$/,
    notes: ['reinvestierte Dividenden', 'Vergangene Wertentwicklung, keine Prognose.'],
  },
};

const plain = (text: string | null | undefined) => (text ?? '').replace(/[\u00a0\u202f]/g, ' ');
const texts: Record<string, Record<string, string>> = {};
beforeAll(async () => {
  for (const [tool, l] of CASES) texts[`${tool} ${l}`] = await loadPanelMessages(l, tool);
  for (const l of SUPPORTED_LOCALES)
    texts[l] = await loadPageNamespaces(l, [
      'tools-currency-depreciation',
      'tools-asset-history',
      'tools-shared',
      'common',
    ]);
});
afterEach(cleanup);

const openPanel = async (tool: Tool, l: SupportedLocale) => {
  where.locale = l;
  withTexts(
    l,
    texts[`${tool} ${l}`],
    <ToolPanel tool={tool} storyYear={tool === 'currency-depreciation' ? 1944 : undefined} />
  );
  fireEvent.click(screen.getByRole('button', { name: OPEN[tool][l] }));
  const region = await screen.findByRole('region', { name: OPEN[tool][l] });
  await waitFor(() => expect(cards(region).length).toBeGreaterThan(1));
  return region;
};
const cards = (root: Element) =>
  [...root.querySelectorAll('[class*="cards"] > *')].map((card) => plain(card.textContent));
const amount = (root: Element) =>
  root.querySelector<HTMLInputElement>('input[inputmode="decimal"]')!;
const type = (field: Element, value: string) => fireEvent.change(field, { target: { value } });
const choose = (root: Element, value: string) => {
  const select = [...root.querySelectorAll('select')].find((el) =>
    [...el.options].some((o) => o.value === value)
  )!;
  fireEvent.change(select, { target: { value } });
};
const figures = (root: Element) =>
  [...root.querySelectorAll('[class*="cards"] [class*="value"]')].map((el) =>
    plain(el.textContent)
  );

describe.each(SUPPORTED_LOCALES)('Currency Depreciation inside a story, in %s', (l) => {
  const tool = 'currency-depreciation';

  it('should compare three equal examples, measured alike, in the approved words', async () => {
    const region = await openPanel(tool, l);
    const said = plain(region.textContent);
    const { heading, measure, cards: expected, notes } = CURRENCY[l];
    const inOrder = [EVERYWHERE[l][0], PLACE[l][1], PLACE[l][0], heading, measure, ...notes];
    const at = inOrder.map((text) => said.indexOf(text));
    expect(at, inOrder.filter((_, i) => at[i] < 0).join()).not.toContain(-1);
    expect(at).toEqual([...at].sort((a, b) => a - b));
    for (const text of EVERYWHERE[l]) expect(said).toContain(text);
    expect(cards(region)).toEqual(expected);
    const looks = [...region.querySelectorAll('[class*="cards"] > *')].map((c) => c.className);
    expect(new Set(looks).size).toBe(1);
  });

  it('should count its examples, and say only what is true of the chosen currency', async () => {
    const region = await openPanel(tool, l);
    const { heading, two, notes, usd } = CURRENCY[l];
    // A currency that rose against the dollar, without a bank reference.
    choose(region, 'CHF');
    type(amount(region), '10000');
    expect(figures(region).map((f) => f.replace(/\D/g, ''))).toEqual(['10945', '16105']);
    expect(region.textContent).toContain(two);
    expect(region.textContent).not.toContain(heading);
    // One held to the dollar by its central bank: nothing is assumed from past years, and nothing is converted.
    choose(region, 'HKD');
    expect(figures(region).map((f) => f.replace(/\D/g, ''))).toEqual(['10000', '16105']);
    expect(region.textContent).not.toContain(notes[0]);
    expect(region.textContent).not.toContain(notes[3]);
    expect(region.textContent).toContain(
      texts[l]['tools-currency-depreciation.output.depSourcePeg'].replace('{currency}', 'HKD')
    );
    // The dollar itself.
    choose(region, 'USD');
    expect(cards(region)).toEqual([]);
    expect(region.textContent).toContain(usd);
    expect(region.textContent).not.toContain(two);
  });

  it('should follow the typed amount and years: 2,700 reais in 12 years', async () => {
    const region = await openPanel(tool, l);
    choose(region, 'BRL');
    type(amount(region), l === 'en' ? '2,700' : '2.700');
    type(region.querySelector('input[inputmode="numeric"]')!, '12');
    expect(figures(region).map((f) => f.replace(/\D/g, ''))).toEqual(['1310', '2895', '8474']);
  });

  it('should show the cash figure of the tool page, which measures it the same way', async () => {
    const region = await openPanel(tool, l);
    const page = withTexts(l, texts[l], <CurrencyDepreciationCalculator />).container;
    for (const root of [region, page]) {
      choose(root, 'BRL');
      type(amount(root), '4000');
    }
    expect(plain(page.textContent)).toContain(figures(region)[0]);
    // The tool page takes the change from the same place, and no longer says otherwise.
    expect(plain(page.textContent)).toContain(CURRENCY[l].notes[0]);
    expect(plain(page.textContent)).not.toMatch(/CAGR/);
  });
});

describe.each(SUPPORTED_LOCALES)('Asset History inside a story, in %s', (l) => {
  const tool = 'asset-history';
  /** The first select names the asset, the second the year, the two pairs of buttons the way and the dividends. */
  const press = (root: Element, way: 'lumpSum' | 'monthlyDca') =>
    fireEvent.click(
      within(root as HTMLElement).getByRole('button', {
        name: texts[l][`tools-asset-history.inputs.modeOptions.${way}`],
      })
    );

  it('should open on one amount in US shares, as figures without a chart', async () => {
    const region = await openPanel(tool, l);
    const { past, put, today, notes } = ASSETS[l];
    expect(region.textContent).toContain(past);
    const [first, second, ...more] = cards(region);
    expect(first).toBe(put);
    expect(second).toMatch(today);
    expect(more).toEqual([]);
    for (const note of notes) expect(region.textContent).toContain(note);
    expect(region.querySelectorAll('svg:not([class*="lucide"]), canvas, figure')).toHaveLength(0);
  });

  it('should give the figures of the tool page for the same choices, one amount or monthly', async () => {
    const region = await openPanel(tool, l);
    const page = withTexts(l, texts[l], <AssetHistoryCalculator />).container;
    for (const [asset, way] of [
      ['GOLD', 'monthlyDca'],
      ['BTC', 'lumpSum'],
      ['TLT', 'lumpSum'],
    ] as const) {
      for (const root of [region, page]) {
        choose(root, asset);
        press(root, way);
        type(amount(root), l === 'en' ? '2,700' : '2.700');
      }
      const now = figures(region);
      expect(now).toHaveLength(way === 'monthlyDca' ? 3 : 2);
      await waitFor(() => {
        for (const figure of now) expect(plain(page.textContent), asset).toContain(figure);
      });
    }
  });

  it('should show a range, and no single number, where one would be false', async () => {
    const region = await openPanel(tool, l);
    choose(region, 'BTC');
    choose(region, '2011');
    press(region, 'monthlyDca');
    const now = figures(region);
    expect(now).toHaveLength(2);
    expect(now[1]).toMatch(/ – /);
    expect(region.textContent).not.toMatch(/\+\d/);
    expect(region.textContent).toContain(texts[l]['tools-asset-history.output.uncertaintyLow']);
  });
});

describe.each(CASES)('panel %s in %s', (tool, l) => {
  it('should never sell, advise, press or explain by mouse alone, whatever is chosen', async () => {
    const region = await openPanel(tool, l);
    const picks = tool === 'asset-history' ? ['BTC', 'GOLD', 'TLT', 'DAX'] : ['JPY', 'AED', 'USD'];
    for (const pick of picks) {
      choose(region, pick);
      for (const text of words(region)) {
        expect(text).not.toMatch(NEVER);
        expect(text).not.toMatch(/\{\w+\}|^tools-[a-z]|\d\s+%/);
      }
    }
    expect(region.querySelectorAll('form, input[type="email"], [title]')).toHaveLength(0);
    expect(within(region).getAllByRole('link')).toHaveLength(1);
  });

  it('should hide the result of a half-typed amount, and explain it once left', async () => {
    const region = await openPanel(tool, l);
    const shown = region.querySelector('[class*="cards"]')!;
    type(amount(region), l === 'en' ? '1,50' : '1.50');
    expect(shown.closest('[class*="aiting"]')).not.toBeNull();
    expect(within(region).queryByRole('alert')).toBeNull();
    fireEvent.blur(amount(region));
    expect(within(region).getByRole('alert').textContent).toBe(AMOUNT_ERROR[l]);
    expect(amount(region).getAttribute('aria-describedby')).toBe(
      within(region).getByRole('alert').id
    );
    type(amount(region), '300');
    expect(within(region).queryByRole('alert')).toBeNull();
    expect(region.querySelector('[class*="cards"]')!.closest('[class*="aiting"]')).toBeNull();
    // Every description a field points at exists.
    for (const el of region.querySelectorAll('[aria-describedby]'))
      expect(document.getElementById(el.getAttribute('aria-describedby')!)).not.toBeNull();
  });

  it('should send no event of its own', async () => {
    vi.mocked(analyticsService.track).mockClear();
    const region = await openPanel(tool, l);
    type(amount(region), '77');
    await new Promise((r) => setTimeout(r, 1200));
    expect(analyticsService.track).not.toHaveBeenCalled();
  });
});
