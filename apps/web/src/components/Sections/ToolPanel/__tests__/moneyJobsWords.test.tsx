/**
 * Money Jobs inside a talk (gate TOOL-PANEL-1, docs #415): the approved words in four languages, the free split only,
 * and the figures of the tool page. Drawn with exactly the texts its page sends.
 *
 * @vitest-environment happy-dom
 */
import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { SUPPORTED_LOCALES, type SupportedLocale } from '@diboas/i18n/server';

const { where } = vi.hoisted(() => ({ where: { locale: 'en' } }));
vi.mock('@/lib/analytics', () => ({ analyticsService: { track: vi.fn() } }));
vi.mock('@/components/Providers', () => ({ useLocale: () => where }));
vi.mock('@/components/Sections/MoneyJobsCalculator/MoneyJobsGate', () => ({
  // Drawn as a form, so that a form inside a talk is seen.
  MoneyJobsGate: () => <form aria-label="gate" />,
}));
vi.mock('@/components/UI/LocaleLink', () => ({
  LocaleLink: ({ href, children }: React.PropsWithChildren<{ href: string }>) => (
    <a href={href}>{children}</a>
  ),
}));

import { analyticsService } from '@/lib/analytics';
import { MoneyJobsCalculator } from '@/components/Sections/MoneyJobsCalculator';
import { MoneyJobsContextual } from '@/components/Sections/MoneyJobsCalculator/MoneyJobsContextual';
import { loadPageNamespaces } from '@/lib/i18n/pageNamespaceLoader';
import { loadPanelMessages } from '@/lib/tools/panelMessages';
import { ToolPanel } from '..';
import { AMOUNT_ERROR, EVERYWHERE, NEVER, OPEN, withTexts, words } from './panelSupport';

type Tool = 'money-jobs' | 'budget-example';
const CASES = SUPPORTED_LOCALES.flatMap((l) =>
  (['money-jobs', 'budget-example'] as const).map((tool) => [tool, l] as const)
);

/**
 * By hand from the approved list (L13_TEXTS_415). The amounts are the tool's own example, worked out by hand: income
 * 6,000 / 6,000 / 2,800 / 3,200; essentials 62%, 61%, 56%, 47% of it; 35% of the rest goes to the reserve, whose
 * target is six months of essentials; the model uses 75% of what is left then.
 */
const SAYS: Record<string, string[]> = {
  en: [
    'THE SPLIT',
    '$2,280 remains after estimated essentials in this example.',
    'Emergency Fund: $798',
    'Essentials$3,720Essential expenses in this example: rent, food and bills.',
    'Working money$2,280Estimated amount left after essential expenses; other obligations may still need to be covered.',
    'Emergency Fund$798In this example, this part goes to an emergency fund first. Example target: $22,320. Already there: $0.',
    'Modelled amount $1,112',
    'Maximum under these assumptions $1,482',
    'Why less than the maximum? Slack is part of the plan.',
    'Educational split, not financial advice. Your numbers, your call.',
  ],
  'pt-BR': [
    'A DIVISÃO',
    'R$ 2.340 sobram depois das despesas essenciais estimadas neste exemplo.',
    'Reserva de Emergência: R$ 819',
    'EssenciaisR$ 3.660Despesas essenciais deste exemplo: aluguel, alimentação e contas.',
    'Dinheiro que trabalhaR$ 2.340Valor estimado que sobra depois das despesas essenciais; ainda pode haver outras obrigações a pagar.',
    'Reserva de EmergênciaR$ 819Neste exemplo, esta parte vai primeiro para uma reserva de emergência. Meta do exemplo: R$ 21.960. Já guardado: R$ 0.',
    'Valor do modelo R$ 1.141',
    'Máximo nestas hipóteses R$ 1.521',
    'Por que menos que o máximo? Folga faz parte do plano.',
    'Divisão educativa, não é conselho financeiro. Os números são seus, a decisão também.',
  ],
  es: [
    'EL REPARTO',
    '1232 € quedan tras los gastos esenciales estimados en este ejemplo.',
    'Fondo de emergencia: 431 €',
    'Esenciales1568 €Gastos esenciales de este ejemplo: vivienda, alimentación y facturas.',
    'Dinero que trabaja1232 €Importe estimado que queda tras los gastos esenciales; puede haber otras obligaciones pendientes.',
    'Fondo de emergencia431 €En este ejemplo, esta parte va primero a un fondo de emergencia. Objetivo del ejemplo: 9408 €. Ya ahorrado: 0 €.',
    'Importe del modelo 601 €',
    'Máximo con estos supuestos 801 €',
    '¿Por qué menos que el máximo? El margen forma parte del plan.',
    'Reparto educativo, no es asesoramiento financiero. Los números son tuyos, la decisión también.',
  ],
  de: [
    'DIE AUFTEILUNG',
    '1.696 € bleiben in diesem Beispiel nach den geschätzten notwendigen Ausgaben übrig.',
    'Notgroschen: 594 €',
    'Essenzielles1.504 €Notwendige Ausgaben in diesem Beispiel: Miete, Essen und Rechnungen.',
    'Arbeitendes Geld1.696 €Geschätzter Rest nach den notwendigen Ausgaben; weitere Verpflichtungen können noch offen sein.',
    'Notgroschen594 €In diesem Beispiel geht dieser Teil zuerst in einen Notgroschen. Ziel im Beispiel: 9.024 €. Schon vorhanden: 0 €.',
    'Modellbetrag 827 €',
    'Höchstbetrag unter diesen Annahmen 1.102 €',
    'Warum weniger als das Maximum? Spielraum gehört zum Plan.',
    'Eine Aufteilung zum Lernen, keine Finanzberatung. Deine Zahlen, deine Entscheidung.',
  ],
};
/** The emergency fund is already full (founder 2026-12-25). */
const FULL: Record<string, string> = {
  en: 'Emergency Fund$0In this example, the emergency fund is already at its target, so nothing goes there.',
  'pt-BR':
    'Reserva de EmergênciaR$ 0Neste exemplo, a reserva de emergência já está na meta, então nada vai para ela.',
  es: 'Fondo de emergencia0 €En este ejemplo, el fondo de emergencia ya está en su objetivo, así que no recibe nada.',
  de: 'Notgroschen0 €In diesem Beispiel ist der Notgroschen schon am Ziel, deshalb geht nichts dorthin.',
};
const NOTHING_LEFT: Record<string, string> = {
  en: "This month, your money's job is holding you up.No guilt. Essentials come first; the split can wait for a lighter month.",
  'pt-BR':
    'Esse mês, a função do seu dinheiro é te segurar.Sem culpa. Os essenciais vêm primeiro; a divisão pode esperar um mês mais leve.',
  es: 'Este mes, la función de tu dinero es sostenerte.Sin culpa. Lo esencial va primero; el reparto puede esperar a un mes más ligero.',
  de: 'Diesen Monat ist die Aufgabe deines Geldes, dich zu tragen.Ohne schlechtes Gewissen. Das Essenzielle kommt zuerst; die Aufteilung kann auf einen leichteren Monat warten.',
};
/** What waiting costs, a suggestion, diBoaS as the place for the money, and the business side: only on the tool page. */
const TOOL_PAGE_ONLY =
  /inflation|inflação|inflaci[oó]n|diBoaS|suggest|sugest|sugerenc|vorschlag|business|negócio|empresa|unternehmen|\bhas no job|ideal\b/i;

const plain = (text: string | null | undefined) => (text ?? '').replace(/[\u00a0\u202f]/g, ' ');
const texts: Record<string, Record<string, string>> = {};
beforeAll(async () => {
  for (const [tool, l] of CASES) texts[`${tool} ${l}`] = await loadPanelMessages(l, tool);
  for (const l of SUPPORTED_LOCALES)
    texts[l] = await loadPageNamespaces(l, ['tools-money-jobs', 'tools-shared', 'common']);
});
afterEach(cleanup);

const amounts = (root: Element) => [
  ...root.querySelectorAll<HTMLInputElement>('input[inputmode="decimal"]'),
];
const type = (field: HTMLInputElement, value: string) =>
  fireEvent.change(field, { target: { value } });
const openPanel = async (tool: Tool, l: SupportedLocale) => {
  where.locale = l;
  withTexts(l, texts[`${tool} ${l}`], <ToolPanel tool={tool} />);
  fireEvent.click(screen.getByRole('button', { name: OPEN[tool][l] }));
  const region = await screen.findByRole('region', { name: OPEN[tool][l] });
  await within(region).findAllByRole('slider');
  return region;
};
const results = (region: Element) => region.querySelector('[class*="results"]')!;

describe.each(CASES)('panel %s in %s', (tool, l) => {
  it('should show the free split in the approved words, with the tool’s own example', async () => {
    const region = await openPanel(tool, l);
    for (const text of EVERYWHERE[l]) expect(region.textContent).toContain(text);
    let rest = plain(results(region).textContent);
    for (const part of SAYS[l]) {
      expect(rest.startsWith(part), `${part}\n≠\n${rest}`).toBe(true);
      rest = rest.slice(part.length);
    }
    expect(rest).toBe('');
  });

  it('should stay kind when nothing is left over, and offer no next step', async () => {
    const region = await openPanel(tool, l);
    type(amounts(region)[1], '9999');
    const status = [...region.querySelectorAll('[role="status"]')].at(-1)!;
    expect(status.textContent).toBe(NOTHING_LEFT[l]);
    expect(region.querySelectorAll('[class*="jobCard"]')).toHaveLength(0);
    expect(within(region).getAllByRole('link')).toHaveLength(1);
  });

  it('should never sell, advise, press or ask for an address, in any state', async () => {
    const region = await openPanel(tool, l);
    for (const essentials of ['1000', '9999', 'x']) {
      type(amounts(region)[1], essentials);
      for (const text of words(region)) {
        expect(text).not.toMatch(NEVER);
        expect(text).not.toMatch(TOOL_PAGE_ONLY);
        expect(text).not.toMatch(/\{\w+\}|^tools-[a-z]/);
      }
    }
    expect(region.querySelectorAll('form, input[type="email"], [title]')).toHaveLength(0);
    expect(within(region).getAllByRole('link')).toHaveLength(1);
    expect(within(region).getAllByRole('button')).toHaveLength(1);
  });

  it('should hide the result of a half-typed amount in each field, and explain it once left', async () => {
    const region = await openPanel(tool, l);
    for (const field of amounts(region)) {
      const before = field.value;
      type(field, l === 'en' ? '1,50' : '1.50');
      expect(results(region).className).toContain('waiting');
      expect(within(region).queryByRole('alert')).toBeNull();
      fireEvent.blur(field);
      expect(within(region).getByRole('alert').textContent).toBe(AMOUNT_ERROR[l]);
      type(field, before);
      expect(within(region).queryByRole('alert')).toBeNull();
      expect(results(region).className).not.toContain('waiting');
    }
  });

  it('should tell a screen reader what a full reserve changes', async () => {
    const region = await openPanel(tool, l);
    const heard = () => plain([...region.querySelectorAll('[role="status"]')].at(-1)!.textContent);
    const before = heard();
    type(amounts(region)[2], '30000');
    expect(heard()).not.toBe(before);
    const none = { en: '$0', 'pt-BR': 'R$ 0', es: '0 €', de: '0 €' }[l];
    expect(heard().endsWith(`: ${none}`)).toBe(true);
  });

  it('should suggest no more than is missing', async () => {
    const region = await openPanel(tool, l);
    ['3000', '2000', '11999'].forEach((value, i) => type(amounts(region)[i], value));
    const [one, rest] = {
      en: ['$1', '$999'],
      'pt-BR': ['R$ 1', 'R$ 999'],
      es: ['1 €', '999 €'],
      de: ['1 €', '999 €'],
    }[l];
    const heard = plain([...region.querySelectorAll('[role="status"]')].at(-1)!.textContent);
    expect(heard.endsWith(`: ${one}`)).toBe(true);
    expect(plain(results(region).textContent)).toContain(rest);
  });

  it('should send no event of its own', async () => {
    vi.mocked(analyticsService.track).mockClear();
    const region = await openPanel(tool, l);
    type(amounts(region)[0], '7000');
    await new Promise((r) => setTimeout(r, 1200));
    expect(analyticsService.track).not.toHaveBeenCalled();
  });
});

describe.each(SUPPORTED_LOCALES)('the panel and the tool page in %s', (l) => {
  it('should give the same figures for the same amounts, typed in the language of the page', async () => {
    const region = await openPanel('money-jobs', l);
    const page = withTexts(l, texts[l], <MoneyJobsCalculator />).container;
    const figures = (root: Element) => [
      ...amounts(root).map((field) => field.value),
      ...[
        ...root.querySelectorAll('[class*="jobValue"], [class*="bandLegend"] [class*="mono"]'),
      ].map((el) => plain(el.textContent)),
    ];
    const start = figures(page);
    expect(start.length).toBe(8);
    expect(figures(region)).toEqual(start);
    const [income, own] = l === 'en' ? ['7,000', '2,700.50'] : ['7.000', '2.700,50'];
    for (const root of [region, page]) {
      type(amounts(root)[0], income);
      type(amounts(root)[1], own);
      type(amounts(root)[2], '500');
    }
    expect(figures(page)).not.toEqual(start);
    expect(figures(region)).toEqual(figures(page));
    // 7,000 less 2,700.50: seven thousand, never seven.
    expect(figures(region)[4].replace(/\D/g, '')).toMatch(/^4(299|300)$/);
  });

  it('should say that a full emergency fund gets nothing, and show no fund without a target', async () => {
    const region = await openPanel('money-jobs', l);
    const jobs = () =>
      [...region.querySelectorAll('[class*="jobCard"]')].map((card) => plain(card.textContent));
    const [income, essentials, savings] = amounts(region);
    type(income, '2000');
    type(essentials, '1000');
    // The target is six months: 6,000. One short of it still gets a part.
    type(savings, '5999');
    expect(jobs()[2]).toMatch(/5[.,]?999/);
    for (const full of ['6000', '9000']) {
      type(savings, full);
      expect(jobs()).toHaveLength(3);
      expect(jobs()[2]).toBe(FULL[l]);
    }
    type(essentials, '0');
    expect(jobs()).toHaveLength(2);
    expect(region.textContent).not.toContain(FULL[l].slice(-30));
    expect(region.querySelector('[role="status"]')!.textContent).not.toContain(
      SAYS[l][2].split(':')[0]
    );
  });

  it('should let the essentials follow the income until the reader sets them', async () => {
    const region = await openPanel('money-jobs', l);
    const [income, essentials] = amounts(region);
    const share = { en: 620, 'pt-BR': 610, es: 560, de: 470 }[l];
    type(income, '1000');
    expect(essentials.value).toBe(String(share));
    fireEvent.change(within(region).getByRole('slider'), { target: { value: '300' } });
    expect(essentials.value).toBe('300');
    type(income, '2000');
    expect(essentials.value).toBe('300');
  });
});

/** The Practice app draws the same component with `isShort`; the talks never do (docs #415, plan P33). */
describe.each(SUPPORTED_LOCALES)('the bar and the full fund in %s', (l) => {
  const [modelled, maximum, why] = SAYS[l].slice(6, 9);
  const fund = SAYS[l][2].split(':')[0];

  it('should stay in the talks, also when the fund is full', async () => {
    const region = await openPanel('money-jobs', l);
    type(amounts(region)[2], '900000');
    const text = plain(results(region).textContent);
    for (const label of [modelled, maximum])
      expect(text).toContain(label.replace(/[\d.,€$R ]+$/, ''));
    expect(text).toContain(why);
    expect(region.querySelectorAll('[class*="jobCard"]')).toHaveLength(3);
  });

  it('should be gone with the setting, and the card that would say 0', () => {
    where.locale = l;
    const { container } = withTexts(l, texts[`money-jobs ${l}`], <MoneyJobsContextual isShort />);
    const seen = () => plain(results(container).textContent);
    for (const part of [...SAYS[l].slice(0, 6), SAYS[l][9]]) expect(seen()).toContain(part);
    for (const part of [modelled, maximum, why]) expect(seen()).not.toContain(part);
    type(amounts(container)[2], '900000');
    expect(container.querySelectorAll('[class*="jobCard"]')).toHaveLength(2);
    expect(seen()).not.toContain(fund);
  });

  it('should have no card for a part that is rounded to 0', () => {
    where.locale = l;
    const { container } = withTexts(l, texts[`money-jobs ${l}`], <MoneyJobsContextual isShort />);
    type(amounts(container)[0], '10');
    type(amounts(container)[1], '9');
    expect(container.querySelectorAll('[class*="jobCard"]')).toHaveLength(2);
    expect(plain(results(container).textContent)).not.toContain(fund);
  });
});
