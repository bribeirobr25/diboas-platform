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
import { AMOUNT_ERROR, EVERYWHERE, NEVER, OPEN, SHELTER, withTexts, words } from './panelSupport';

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
      'If kept in cash€9,729Value in US dollars if one US dollar costs 0.55% more in EUR every year. The exchange rate can go in either direction.',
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
    usd: 'The US dollar is widely used internationally. Exchange rates can change in either direction. Choose another currency to see the examples.',
  },
  'pt-BR': {
    heading: 'Três exemplos com o mesmo valor inicial',
    two: 'Dois exemplos com o mesmo valor inicial',
    measure:
      'Cada valor é o equivalente em dólares, escrito em BRL pela cotação de hoje. Assim dá para comparar.',
    cards: [
      'Se ficar em dinheiroR$ 36.995Valor em dólares se o dólar ficar 6,21% mais caro em BRL a cada ano. O câmbio pode ir nos dois sentidos.',
      'Referência bancária estimadaR$ 51.477taxa bancária local de 6,83%',
      'Cenário ilustrativo de rendimento em USDR$ 80.526Taxa suposta: 10% ao ano em dólares, com base no retorno total de longo prazo do S&P 500 (1928–2024). Não é uma previsão; o valor pode cair, inclusive abaixo do que foi aplicado.',
    ],
    notes: [
      'A variação anual é uma hipótese baseada em anos passados. Ela pode ser diferente.',
      'Cada exemplo usa a mesma taxa todos os anos. Os resultados reais mudam de um ano para outro e podem ser negativos.',
      'Custos, impostos e aumento de preços não estão incluídos.',
      'A ferramenta completa não converte assim os exemplos do banco e do dólar. Por isso, esses números são diferentes lá.',
      'Não é recomendação financeira.',
    ],
    usd: 'O dólar americano é muito usado internacionalmente. O câmbio pode mudar nos dois sentidos. Escolha outra moeda para ver os exemplos.',
  },
  es: {
    heading: 'Tres ejemplos con el mismo importe inicial',
    two: 'Dos ejemplos con el mismo importe inicial',
    measure:
      'Cada importe es su valor en dólares, escrito en EUR al tipo de cambio de hoy. Así se pueden comparar.',
    cards: [
      'Si lo dejas en efectivo9729 €Valor en dólares si el dólar cuesta un 0,55% más en EUR cada año. El tipo de cambio puede ir en ambos sentidos.',
      'Referencia bancaria estimada10.901 €tipo bancario local del 2,3%',
      'Escenario ilustrativo de rendimiento en USD16.105 €Tipo supuesto: 10% al año en dólares, basado en la rentabilidad total a largo plazo del S&P 500 (1928–2024). No es una previsión; el valor puede bajar, incluso por debajo de lo aportado.',
    ],
    notes: [
      'La variación anual es un supuesto basado en años pasados. Puede ser distinta.',
      'Cada ejemplo usa el mismo tipo todos los años. Los resultados reales cambian de un año a otro y pueden ser negativos.',
      'No se incluyen gastos, impuestos ni la subida de precios.',
      'La herramienta completa no convierte así los ejemplos del banco y del dólar. Por eso, esas cifras son distintas allí.',
      'No es asesoramiento financiero.',
    ],
    usd: 'El dólar estadounidense se usa mucho a nivel internacional. Los tipos de cambio pueden variar en ambos sentidos. Elige otra moneda para ver los ejemplos.',
  },
  de: {
    heading: 'Drei Beispiele mit demselben Ausgangsbetrag',
    two: 'Zwei Beispiele mit demselben Ausgangsbetrag',
    measure:
      'Jeder Betrag zeigt den Wert in US-Dollar, geschrieben in EUR zum heutigen Wechselkurs. So lassen sie sich vergleichen.',
    cards: [
      'Wenn bar gehalten9.729 €Wert in US-Dollar, wenn ein US-Dollar jedes Jahr 0,55% mehr in EUR kostet. Der Wechselkurs kann sich in beide Richtungen verändern.',
      'Geschätzter Bankzins als Referenz10.901 €2,3% lokaler Bankzins',
      'Beispiel mit angenommener USD-Rendite16.105 €Angenommener Zins: 10% pro Jahr in US-Dollar, auf Basis der langfristigen Gesamtrendite des S&P 500 (1928–2024). Keine Prognose; der Wert kann fallen, auch unter das Eingezahlte.',
    ],
    notes: [
      'Die jährliche Veränderung ist eine Annahme, die auf vergangenen Jahren beruht. Sie kann anders ausfallen.',
      'Jedes Beispiel rechnet jedes Jahr mit demselben Zinssatz. Echte Ergebnisse ändern sich von Jahr zu Jahr und können negativ sein.',
      'Kosten, Steuern und steigende Preise sind nicht enthalten.',
      'Der vollständige Rechner rechnet das Bank- und das Dollar-Beispiel nicht so um. Deshalb stehen dort andere Zahlen.',
      'Keine Finanzberatung.',
    ],
    usd: 'Der US-Dollar wird international häufig genutzt. Wechselkurse können sich in beide Richtungen verändern. Wähle eine andere Währung, um die Beispiele zu sehen.',
  },
};
/** The cash card of a currency that rose (CHF, 1.79% a year) and of one held to the dollar; the note for two examples. */
const DIRECTION: Record<string, { falls: string; same: string; differs: string }> = {
  en: {
    falls:
      'Value in US dollars if one US dollar costs 1.79% less in CHF every year. The exchange rate can go in either direction.',
    same: 'Value in US dollars if the exchange rate stays the same.',
    differs:
      'The complete tool does not convert the dollar example this way, so that figure differs there.',
  },
  'pt-BR': {
    falls:
      'Valor em dólares se o dólar ficar 1,79% mais barato em CHF a cada ano. O câmbio pode ir nos dois sentidos.',
    same: 'Valor em dólares se o câmbio ficar igual.',
    differs:
      'A ferramenta completa não converte assim o exemplo do dólar. Por isso, esse número é diferente lá.',
  },
  es: {
    falls:
      'Valor en dólares si el dólar cuesta un 1,79% menos en CHF cada año. El tipo de cambio puede ir en ambos sentidos.',
    same: 'Valor en dólares si el tipo de cambio no varía.',
    differs:
      'La herramienta completa no convierte así el ejemplo del dólar. Por eso, esa cifra es distinta allí.',
  },
  de: {
    falls:
      'Wert in US-Dollar, wenn ein US-Dollar jedes Jahr 1,79% weniger in CHF kostet. Der Wechselkurs kann sich in beide Richtungen verändern.',
    same: 'Wert in US-Dollar, wenn der Wechselkurs gleich bleibt.',
    differs:
      'Der vollständige Rechner rechnet das Dollar-Beispiel nicht so um. Deshalb steht dort eine andere Zahl.',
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

/** Shares priced in dollars, the German index in euros and the Brazilian one in reais, beside figures in another currency or not. */
const BASIS: Record<string, { own: string; basis: string; exchange: string; ends: RegExp }> = {
  en: {
    own: 'SP500',
    basis: 'The figures are in USD.',
    exchange: 'The figures are in USD, so changes in the exchange rate are included.',
    ends: /The data end in [A-Z][a-z]+ 20\d\d\. ?Costs, taxes and rising prices are not included\./,
  },
  'pt-BR': {
    own: 'IBOVESPA',
    basis: 'Os números estão em BRL.',
    exchange: 'Os números estão em BRL, por isso incluem a variação do câmbio.',
    ends: /Os dados vão até [a-zç]+ de 20\d\d\. ?Custos, impostos e aumento de preços não estão incluídos\./,
  },
  es: {
    own: 'DAX',
    basis: 'Las cifras están en EUR.',
    exchange: 'Las cifras están en EUR, así que incluyen las variaciones del tipo de cambio.',
    ends: /Los datos llegan hasta [a-z]+ de 20\d\d\. ?No se incluyen gastos, impuestos ni la subida de precios\./,
  },
  de: {
    own: 'DAX',
    basis: 'Die Zahlen sind in EUR.',
    exchange: 'Die Zahlen sind in EUR, deshalb sind Veränderungen des Wechselkurses enthalten.',
    ends: /Die Daten reichen bis [A-Zä][a-zä]+ 20\d\d\. ?Kosten, Steuern und steigende Preise sind nicht enthalten\./,
  },
};
/** One amount in Bitcoin: the notes of 2016 and of 2010. Neither may speak of a range or of monthly amounts. */
const ONCE: Record<string, [medium: string, low: string]> = {
  en: [
    'The price of this asset moved strongly in these years. Another starting month can give a very different result.',
    'Bitcoin’s price moved so strongly in its early years that another day or another place of purchase could have given a very different result. Read this as a rough figure.',
  ],
  'pt-BR': [
    'O preço deste ativo variou muito nesses anos. Outro mês inicial pode dar um resultado bem diferente.',
    'O preço do Bitcoin variou tanto nos primeiros anos que outro dia ou outro lugar de compra poderia ter dado um resultado bem diferente. Leia este número como aproximado.',
  ],
  es: [
    'El precio de este activo varió mucho en estos años. Otro mes inicial puede dar un resultado muy distinto.',
    'El precio de Bitcoin varió tanto en sus primeros años que otro día u otro lugar de compra podría haber dado un resultado muy distinto. Léelo como una cifra aproximada.',
  ],
  de: [
    'Der Preis dieses Werts hat sich in diesen Jahren stark verändert. Ein anderer Startmonat kann zu einem ganz anderen Ergebnis führen.',
    'Der Bitcoin-Preis schwankte in den ersten Jahren so stark, dass ein anderer Tag oder ein anderer Ort des Kaufs zu einem ganz anderen Ergebnis hätte führen können. Lies die Zahl als groben Wert.',
  ],
};

/** Instead of the examples, when the amount is empty. */
const EMPTY: Record<string, string> = {
  en: 'Enter an amount to see the examples.',
  'pt-BR': 'Digite um valor para ver os exemplos.',
  es: 'Escribe un importe para ver los ejemplos.',
  de: 'Gib einen Betrag ein, um die Beispiele zu sehen.',
};
/** The month the German index starts in, 2010. */
const JUNE: Record<string, RegExp> = {
  en: /^DAX.* since June 2010/,
  'pt-BR': /^DAX.* desde junho 2010/,
  es: /^DAX.* desde junio 2010/,
  de: /^DAX.* seit Juni 2010/,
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
/** How each card is drawn: its elements with their classes and styles, without the words. */
const looks = (root: Element) =>
  [...root.querySelectorAll('[class*="cards"] > *')].map((card) =>
    [card, ...card.querySelectorAll('*')]
      .map((el) => `${el.tagName}.${el.className}[${el.getAttribute('style') ?? ''}]`)
      .join()
  );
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
    expect(looks(region)).toHaveLength(3);
    expect(new Set(looks(region)).size).toBe(1);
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
    // The words go the way of the figure: more Swiss francs than at the start, because the dollar gets cheaper.
    expect(cards(region)[0]).toContain(DIRECTION[l].falls);
    expect(region.textContent).toContain(DIRECTION[l].differs);
    expect(region.textContent).not.toContain(notes[3]);
    // One held to the dollar by its central bank: nothing is assumed from past years, and nothing is converted.
    choose(region, 'HKD');
    expect(figures(region).map((f) => f.replace(/\D/g, ''))).toEqual(['10000', '16105']);
    expect(region.textContent).not.toContain(notes[0]);
    expect(region.textContent).not.toContain(notes[3]);
    expect(region.textContent).not.toContain(DIRECTION[l].differs);
    expect(cards(region)[0].endsWith(DIRECTION[l].same)).toBe(true);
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

  it('should ask for an amount when there is none, and hide what half-typed years would give', async () => {
    const region = await openPanel(tool, l);
    type(amount(region), '');
    fireEvent.blur(amount(region));
    expect(cards(region)).toEqual([]);
    const said = within(region).getByText(EMPTY[l]);
    expect(said.closest('[role="status"]')).not.toBeNull();
    type(amount(region), '300');
    expect(cards(region)).toHaveLength(3);
    expect(within(region).queryByText(EMPTY[l])).toBeNull();
    const years = region.querySelector('input[inputmode="numeric"]')!;
    type(years, '');
    expect(region.querySelector('[class*="cards"]')!.closest('[class*="aiting"]')).not.toBeNull();
    type(years, '7');
    expect(region.querySelector('[class*="cards"]')!.closest('[class*="aiting"]')).toBeNull();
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
    // A card without a note has one paragraph less; the rest is drawn alike.
    const drawn = [...region.querySelectorAll('[class*="cards"] > *')].map((card) =>
      [card, ...card.children].slice(0, 3).map((el) => [el.className, el.getAttribute('style')])
    );
    expect(drawn[0]).toHaveLength(3);
    expect(drawn[1]).toEqual(drawn[0]);
    choose(region, 'DAX');
    choose(region, '2010');
    expect(cards(region)[1]).toMatch(JUNE[l]);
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

  it('should say in which currency it counts, whether the exchange rate is in it, and where the data end', async () => {
    const region = await openPanel(tool, l);
    const { own, basis, exchange, ends } = BASIS[l];
    for (const [asset, words] of [
      [own, basis],
      [l === 'en' ? 'DAX' : 'SP500', exchange],
    ]) {
      choose(region, asset);
      expect(region.textContent, asset).toContain(words);
      expect(region.textContent).toMatch(ends);
    }
  });

  it('should not speak of a range or of monthly amounts beside one single amount', async () => {
    const region = await openPanel(tool, l);
    const page = withTexts(l, texts[l], <AssetHistoryCalculator />).container;
    const { uncertaintyLow, uncertaintyMedium } = Object.fromEntries(
      ['uncertaintyLow', 'uncertaintyMedium'].map((k) => [
        k,
        texts[l][`tools-asset-history.output.${k}`],
      ])
    );
    for (const root of [region, page]) {
      choose(root, 'BTC');
      press(root, 'lumpSum');
      for (const [i, year] of ['2016', '2010'].entries()) {
        choose(root, year);
        await waitFor(() => expect(root.textContent).toContain(ONCE[l][i]));
        expect(root.textContent).not.toContain(uncertaintyLow);
        expect(root.textContent).not.toContain(uncertaintyMedium);
      }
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
        expect(text).not.toMatch(SHELTER);
        expect(text).not.toMatch(/\{\w+\}|^tools-[a-z]|\d\s+%/);
      }
    }
    expect(region.querySelectorAll('form, input[type="email"], [title]')).toHaveLength(0);
    expect(within(region).getAllByRole('link')).toHaveLength(1);
  });

  it('should hide the result of a half-typed amount, and explain it once left', async () => {
    const region = await openPanel(tool, l);
    const shown = region.querySelector('[class*="cards"]')!;
    expect(shown.getAttribute('role')).toBe('status');
    type(amount(region), l === 'en' ? '1,50' : '1.50');
    expect(shown.closest('[class*="aiting"]')).not.toBeNull();
    expect(within(region).queryByRole('alert')).toBeNull();
    fireEvent.blur(amount(region));
    expect(within(region).getByRole('alert').textContent).toBe(AMOUNT_ERROR[l]);
    // No old result beside an amount nobody can read.
    const old = region.querySelector('[class*="cards"]');
    expect(old === null || old.closest('[class*="gone"]') !== null).toBe(true);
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

  it('should send no event of its own, and remember nothing that was typed', async () => {
    vi.mocked(analyticsService.track).mockClear();
    localStorage.clear();
    sessionStorage.clear();
    const region = await openPanel(tool, l);
    type(amount(region), '77');
    await new Promise((r) => setTimeout(r, 1200));
    expect(analyticsService.track).not.toHaveBeenCalled();
    expect([localStorage.length, sessionStorage.length]).toEqual([0, 0]);
    expect(document.cookie).toBe('');
  });
});
