/**
 * What a reader finds in each open panel (gate TOOL-PANEL-1, docs #415): the approved words in four languages, nothing
 * that sells or advises, and the figures of the tool page. Each panel is drawn with exactly the texts its page sends.
 *
 * @vitest-environment happy-dom
 */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { IntlProvider } from 'react-intl';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { SUPPORTED_LOCALES, type SupportedLocale } from '@diboas/i18n/server';

vi.mock('@/lib/analytics', () => ({ analyticsService: { track: vi.fn() } }));
vi.mock('@/components/UI/LocaleLink', () => ({
  LocaleLink: ({ href, children }: React.PropsWithChildren<{ href: string }>) => (
    <a href={href}>{children}</a>
  ),
}));

import { analyticsService } from '@/lib/analytics';
import { CompoundInterestCalculator } from '@/components/Sections/CompoundInterestCalculator';
import { loadPageNamespaces } from '@/lib/i18n/pageNamespaceLoader';
import { loadPanelMessages } from '@/lib/tools/panelMessages';
import { compoundToolSettings, PANELS, type PanelTool } from '@/lib/tools/panels';
import { ToolPanel } from '..';

const TOOLS = Object.keys(PANELS) as PanelTool[];
const CASES = TOOLS.flatMap((tool) => SUPPORTED_LOCALES.map((l) => [tool, l] as const));

/** By hand, as the founder approved them on 2026-12-25 (L13_TEXTS_415). */
const OPEN: Record<PanelTool, Record<string, string>> = {
  'compound-lesson': {
    en: 'Try the compound interest example',
    'pt-BR': 'Experimentar o exemplo de juros compostos',
    es: 'Probar el ejemplo de interés compuesto',
    de: 'Zinseszins-Beispiel ausprobieren',
  },
  'compound-interest': {
    en: 'Try: Compound Interest',
    'pt-BR': 'Experimentar: Juros compostos',
    es: 'Probar: Interés compuesto',
    de: 'Ausprobieren: Zinseszins',
  },
  'goal-savings': {
    en: 'Try: Goal-Based Savings',
    'pt-BR': 'Experimentar: Poupança por metas',
    es: 'Probar: Ahorro por metas',
    de: 'Ausprobieren: Zielsparen',
  },
};
const EVERYWHERE: Record<string, string[]> = {
  en: [
    "Explore an example without leaving this page. These are the tool's own starting numbers; use invented ones if you like.",
    'Close calculator',
    'Open the complete tool on the website',
  ],
  'pt-BR': [
    'Explore um exemplo sem sair desta tela. Estes são os números iniciais da própria ferramenta; se quiser, use valores inventados.',
    'Fechar ferramenta',
    'Abrir a ferramenta completa no site',
  ],
  es: [
    'Explora un ejemplo sin salir de esta página. Estas son las cifras iniciales de la propia herramienta; si quieres, usa cifras inventadas.',
    'Cerrar herramienta',
    'Abrir la herramienta completa en la web',
  ],
  de: [
    'Probiere ein Beispiel aus, ohne diese Seite zu verlassen. Das sind die Startwerte des Rechners; du kannst auch ausgedachte Beträge verwenden.',
    'Rechner schließen',
    'Vollständigen Rechner auf der Website öffnen',
  ],
};
/** Bank line, the three scenario lines, then the assumptions. The last one only where the rate is a dollar rate. */
const COMPOUND: Record<string, { lines: string[]; notes: string[]; currency: string }> = {
  en: {
    lines: [
      'Estimated bank-rate reference',
      ...[7, 10, 14].map((r) => `Illustrative scenario (${r}%)`),
    ],
    notes: [
      'What this example assumes',
      'Each example uses the same rate every year. Real results change from year to year and can be negative.',
      'The bank reference is an estimate for the language of this page, not the rate of your account.',
      'Costs, taxes and rising prices are not included.',
      'Not financial advice. Past performance does not guarantee future results. All investments involve risk; you may lose money.',
    ],
    currency: 'The three scenario rates are in US dollars.',
  },
  'pt-BR': {
    lines: [
      'Referência bancária estimada',
      ...[7, 10, 14].map((r) => `Cenário ilustrativo (${r}%) · taxa em USD`),
    ],
    notes: [
      'O que este exemplo supõe',
      'Cada exemplo usa a mesma taxa todos os anos. Os resultados reais mudam de um ano para outro e podem ser negativos.',
      'A referência bancária é uma estimativa para o idioma desta página, não a taxa da sua conta.',
      'Custos, impostos e aumento de preços não estão incluídos.',
      'Não é recomendação financeira. Desempenho passado não garante resultados futuros. Todo investimento envolve risco; você pode perder dinheiro.',
    ],
    currency: 'As taxas dos três cenários são em dólar.',
  },
  es: {
    lines: [
      'Referencia bancaria estimada',
      ...[7, 10, 14].map((r) => `Escenario ilustrativo (${r}%) · tipo en USD`),
    ],
    notes: [
      'Qué supone este ejemplo',
      'Cada ejemplo usa el mismo tipo todos los años. Los resultados reales cambian de un año a otro y pueden ser negativos.',
      'La referencia bancaria es una estimación para el idioma de esta página, no el tipo de tu cuenta.',
      'No se incluyen gastos, impuestos ni la subida de precios.',
      'No es asesoramiento financiero. Rentabilidades pasadas no garantizan resultados futuros. Toda inversión implica riesgo; puedes perder dinero.',
    ],
    currency: 'Los tipos de los tres escenarios están en dólares.',
  },
  de: {
    lines: [
      'Geschätzter Bankzins als Referenz',
      ...[7, 10, 14].map((r) => `Beispielannahme (${r}%) · Zins in USD`),
    ],
    notes: [
      'Was dieses Beispiel annimmt',
      'Jedes Beispiel rechnet jedes Jahr mit demselben Zinssatz. Echte Ergebnisse ändern sich von Jahr zu Jahr und können negativ sein.',
      'Der Bankzins ist eine Schätzung für die Sprache dieser Seite, nicht der Zinssatz deines Kontos.',
      'Kosten, Steuern und steigende Preise sind nicht enthalten.',
      'Keine Finanzberatung. Vergangene Wertentwicklungen garantieren keine zukünftigen Ergebnisse. Jede Anlage ist mit Risiko verbunden; du kannst Geld verlieren.',
    ],
    currency: 'Die Zinssätze der drei Beispiele gelten in US-Dollar.',
  },
};
/** Strategy names of the tool pages, promises, advice, pressure, sign-up. "Optimistic" names a hope, "your bank" a judgement. */
const NEVER =
  /strateg|estrat[eé]gi|envelope|conservative|conservador|konservativ|optimis|otimis|optimist|your bank|(seu|tu) banco|deine bank|guaranteed|garantid[oa]\b|garantizad|garantiert(?!e)|you should|voc[eê] dever?ia|deber[ií]as|du solltest|e-?mail|sign up|cadastr|reg[ií]strate|anmeld|share|compartilh|compart[ie]|teilen/i;
const AMOUNT_ERROR: Record<string, string> = {
  en: 'Enter an amount like 1,500 or 1,500.50.',
  'pt-BR': 'Digite um valor como 1.500 ou 1.500,50.',
  es: 'Escribe un importe como 1.500 o 1.500,50.',
  de: 'Gib einen Betrag wie 1.500 oder 1.500,50 ein.',
};

/** The visible name of the amount: for repeated amounts, for one deposit. */
const FIELD: Record<string, [string, string]> = {
  en: ['Amount', 'Initial deposit'],
  'pt-BR': ['Valor', 'Depósito inicial'],
  es: ['Cantidad', 'Depósito inicial'],
  de: ['Betrag', 'Einmalige Einlage'],
};
/** Talk 1 only; not in English, whose currency is the dollar. */
const DIFFERS: Record<string, string> = {
  'pt-BR':
    'A ferramenta completa também inclui uma variação suposta do câmbio. Por isso, os resultados dela são diferentes.',
  es: 'La herramienta completa incluye además una variación supuesta del tipo de cambio. Por eso, sus resultados son distintos.',
  de: 'Der vollständige Rechner bezieht auch eine angenommene Änderung des Wechselkurses ein. Deshalb zeigt er andere Ergebnisse.',
};

const texts: Record<string, Record<string, string>> = {};
beforeAll(async () => {
  await Promise.all(
    CASES.map(async ([tool, l]) => {
      texts[`${tool} ${l}`] = await loadPanelMessages(l, tool);
    })
  );
  await Promise.all(
    SUPPORTED_LOCALES.map(async (l) => {
      texts[l] = await loadPageNamespaces(l, ['learn-compound-interest', 'tools-shared', 'common']);
    })
  );
});
afterEach(cleanup);

/** A text that is asked for and missing stops the test, also one nobody sees. */
const withTexts = (
  locale: SupportedLocale,
  messages: Record<string, string>,
  ui: React.ReactNode
) =>
  render(
    <IntlProvider
      locale={locale}
      messages={messages}
      onError={(err) => {
        throw err;
      }}
    >
      {ui}
    </IntlProvider>
  );
const openPanel = async (tool: PanelTool, locale: SupportedLocale) => {
  withTexts(locale, texts[`${tool} ${locale}`], <ToolPanel tool={tool} />);
  fireEvent.click(screen.getByRole('button', { name: OPEN[tool][locale] }));
  const region = await screen.findByRole('region', { name: OPEN[tool][locale] });
  await within(region).findByRole('table');
  return region;
};
/** Everything read or heard: texts, names and explanations. */
const words = (root: Element) =>
  [
    ...[...root.querySelectorAll('*')].flatMap((el) => [
      ...[...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent ?? ''),
      ...['aria-label', 'title', 'alt', 'aria-valuetext', 'placeholder'].map(
        (name) => el.getAttribute(name) ?? ''
      ),
    ]),
  ].filter((text) => text.trim() !== '');
const amount = (root: HTMLElement) =>
  root.querySelector<HTMLInputElement>('input[inputmode="decimal"]')!;
const cells = (root: Element) =>
  [...root.querySelectorAll('tbody td')].map((cell) => cell.textContent);

describe.each(CASES)('panel %s in %s', (tool, l) => {
  it('should say the approved words, and only neutral ones, in every state', async () => {
    const region = await openPanel(tool, l);
    for (const text of EVERYWHERE[l]) expect(region.textContent).toContain(text);
    if (tool === 'compound-lesson') {
      // Its figures differ from those of the tool page wherever an exchange rate counts.
      const said = [...region.querySelectorAll('p')].map((p) => p.textContent);
      for (const text of Object.values(DIFFERS))
        expect(said.includes(text)).toBe(text === DIFFERS[l]);
    } else {
      const { lines, notes, currency } = COMPOUND[l];
      expect(
        [...region.querySelectorAll('li[data-scenario]')].map((li) => li.children[1].textContent)
      ).toEqual(lines);
      for (const note of notes) expect(region.textContent).toContain(note);
      expect(region.textContent?.includes(currency)).toBe(l !== 'en');
    }
    // The three examples are drawn alike; only the bank's dots are wider.
    const widths = [...region.querySelectorAll('path[data-scenario]')].map((line) =>
      line.getAttribute('stroke-width')
    );
    expect(widths).toEqual(['6', '3', '3', '3']);
    // A field is called what the reader sees above it.
    const cadence = region.querySelector('select')!;
    for (const [choice, name] of [
      ['oneTime', FIELD[l][1]],
      ['daily', FIELD[l][0]],
    ]) {
      fireEvent.change(cadence, { target: { value: choice } });
      expect(
        within(region)
          .getAllByLabelText(name)
          .map((el) => el.getAttribute('type'))
      ).toEqual(['text', 'range']);
    }
    for (const option of [...cadence.options].map((o) => o.value)) {
      fireEvent.change(cadence, { target: { value: option } });
      await waitFor(() => expect(cadence.value).toBe(option));
      await new Promise((r) => setTimeout(r, 0));
      for (const text of words(region)) {
        expect(text).not.toMatch(NEVER);
        expect(text).not.toMatch(/\{\w+\}|^(tools-shared|learn|common)[.-]/);
        expect(text).not.toMatch(/\d\s+%/);
      }
    }
    // Nothing explained only to a mouse, nothing to fill in but the example.
    expect(region.querySelectorAll('form, input[type="email"]')).toHaveLength(0);
    expect(region.querySelectorAll('[title]')).toHaveLength(tool === 'compound-lesson' ? 3 : 0);
    expect(within(region).getAllByRole('link')).toHaveLength(1);
  });

  it('should hide the results of a half-typed amount, and explain it in the language of the page', async () => {
    const region = await openPanel(tool, l);
    const results = region.querySelector('table')!.closest('[class*="outputs"]')!.parentElement!;
    fireEvent.change(amount(region), { target: { value: l === 'en' ? '1,50' : '1.50' } });
    expect(results.className).toContain('waiting');
    expect(within(region).queryByRole('alert')).toBeNull();
    fireEvent.blur(amount(region));
    expect(within(region).getByRole('alert').textContent).toBe(AMOUNT_ERROR[l]);
    const slider = region.querySelector('input[type="range"]')!;
    expect(slider.getAttribute('aria-valuetext')).toBeNull();
    const old = cells(region);
    fireEvent.change(amount(region), { target: { value: l === 'en' ? '1,500' : '1.500' } });
    expect(within(region).queryByRole('alert')).toBeNull();
    // Never the old figures beside the new number.
    expect(results.className).toContain('waiting');
    await waitFor(() => expect(results.className).not.toContain('waiting'));
    expect(cells(region)).not.toEqual(old);
    // Half amounts are read aloud as they are.
    fireEvent.change(amount(region), { target: { value: l === 'en' ? '2.50' : '2,50' } });
    expect(slider.getAttribute('aria-valuetext')).toMatch(/2[.,]50/);
    // Too large is not misspelt: the field shows the limit.
    for (const text of ['99999999999', l === 'en' ? '1,000,000,000' : '1.000.000.000']) {
      fireEvent.change(amount(region), { target: { value: text } });
      expect(amount(region).value).toBe('1000000000');
    }
  });

  it('should send no event of its own', async () => {
    vi.mocked(analyticsService.track).mockClear();
    const region = await openPanel(tool, l);
    fireEvent.change(amount(region), { target: { value: '77' } });
    await new Promise((r) => setTimeout(r, 1200));
    expect(analyticsService.track).not.toHaveBeenCalled();
  });
});

describe('the same numbers give the same result as on the tool page', () => {
  it.each(CASES.filter(([tool]) => tool !== 'compound-lesson'))('%s in %s', async (tool, l) => {
    const region = await openPanel(tool, l);
    const key = tool as 'compound-interest' | 'goal-savings';
    const page = withTexts(
      l,
      texts[l],
      <CompoundInterestCalculator {...compoundToolSettings(key, l)} enableAnalytics={false} />
    ).container;
    expect(cells(region).length).toBeGreaterThan(3);
    const figures = (root: Element) => [
      amount(root as HTMLElement).value,
      root.querySelector<HTMLInputElement>('input[inputmode="numeric"]')!.value,
      root.querySelector('select')!.value,
      ...cells(root),
    ];
    const before = figures(page);
    expect(figures(region)).toEqual(before);
    for (const root of [region, page]) {
      fireEvent.change(amount(root as HTMLElement), { target: { value: '2700' } });
      fireEvent.change(root.querySelector('input[inputmode="numeric"]')!, {
        target: { value: '30' },
      });
    }
    await waitFor(() => {
      expect(figures(page)).not.toEqual(before);
      expect(figures(region)).toEqual(figures(page));
    });
  });
});
