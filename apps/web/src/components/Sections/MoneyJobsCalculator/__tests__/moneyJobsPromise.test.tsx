/**
 * The sign-up box of Money Jobs promises what the plan then shows, no more (docs #452, F06), and a full or missing
 * emergency fund is said as what it is. The real form, texts and calculation; only the network is left out.
 *
 * @vitest-environment happy-dom
 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { IntlProvider } from 'react-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SupportedLocale } from '@diboas/i18n/server';

const { where } = vi.hoisted(() => ({ where: { locale: 'en' } }));
vi.mock('@/lib/analytics', () => ({ analyticsService: { track: vi.fn() } }));
vi.mock('@/lib/utils/fetchWithRetry', () => ({ fetchWithRetry: vi.fn() }));
vi.mock('@/components/Providers', () => ({ useLocale: () => where }));
vi.mock('@/components/UI/LocaleLink', () => ({
  LocaleLink: ({ href, children }: React.PropsWithChildren<{ href: string }>) => (
    <a href={href}>{children}</a>
  ),
}));

import { MoneyJobsCalculator } from '../MoneyJobsCalculator';
import { loadPageNamespaces } from '@/lib/i18n/pageNamespaceLoader';
import { POSITION_STORAGE_KEYS } from '@/lib/waitingList/constants';

const LOCALES = ['en', 'pt-BR', 'es', 'de'] as const;

/** By hand. */
const SAYS = {
  en: {
    timeline: 'When your emergency fund reaches its target',
    projections: 'What your working money could become in 5 and 10 years',
    runway: 'Your runway read and what protects it',
    idleComparison: 'What your ideal excess could earn in 12 months, compared with your bank',
    nextSteps: 'The next step for each job',
    full: 'Your emergency fund is fully funded. All your working money is free for other goals.',
    fund: 'Emergency Fund',
  },
  'pt-BR': {
    timeline: 'Quando sua reserva de emergência chega à meta',
    projections: 'O que seu dinheiro que trabalha pode virar em 5 e 10 anos',
    runway: 'Sua leitura de runway e o que a protege',
    idleComparison:
      'Quanto seu excedente ideal poderia render em 12 meses, em comparação com o seu banco',
    nextSteps: 'O próximo passo de cada função',
    full: 'Sua reserva de emergência está completa. Todo o seu dinheiro que trabalha fica livre para outros objetivos.',
    fund: 'Reserva de Emergência',
  },
  es: {
    timeline: 'Cuándo llega tu fondo de emergencia a su meta',
    projections: 'En qué podría convertirse tu dinero que trabaja en 5 y 10 años',
    runway: 'Tu lectura de runway y qué la protege',
    idleComparison:
      'Cuánto podría generar tu excedente ideal en 12 meses, en comparación con tu banco',
    nextSteps: 'El siguiente paso de cada función',
    full: 'Tu fondo de emergencia está completo. Todo tu dinero que trabaja queda libre para otros objetivos.',
    fund: 'Fondo de emergencia',
  },
  de: {
    timeline: 'Wann dein Notgroschen sein Ziel erreicht',
    projections: 'Was dein arbeitendes Geld in 5 und 10 Jahren werden könnte',
    runway: 'Deine Runway-Einschätzung und was sie schützt',
    idleComparison:
      'Was dein idealer Überschuss in 12 Monaten erwirtschaften könnte, verglichen mit deiner Bank',
    nextSteps: 'Der nächste Schritt für jede Aufgabe',
    full: 'Dein Notgroschen ist voll. Dein gesamtes arbeitendes Geld ist frei für andere Ziele.',
    fund: 'Notgroschen',
  },
} as const;

/** Fields in the order of the page: income, essentials, savings; or revenue, burn, cash. */
type State = { side: 'personal' | 'business'; amounts: [string, string, string] };
const STATES = {
  'a fund to fill': { side: 'personal', amounts: ['3000', '2000', '100'] },
  'a fund one short of its target': { side: 'personal', amounts: ['3000', '2000', '11999'] },
  'a full fund': { side: 'personal', amounts: ['3000', '2000', '12000'] },
  'a full fund but for some cents': { side: 'personal', amounts: ['3000', '2000', '11999.60'] },
  'no essentials': { side: 'personal', amounts: ['3000', '0', '0'] },
  'a business on its runway': { side: 'business', amounts: ['4000', '10000', '30000'] },
  'a business with spare cash': { side: 'business', amounts: ['20000', '10000', '90000'] },
  'a business with spare cash that earns nothing to see': {
    side: 'business',
    amounts: ['20000', '10000', '30001'],
  },
  'a business without spare cash': { side: 'business', amounts: ['20000', '10000', '1000'] },
} satisfies Record<string, State>;

const open = async (at: SupportedLocale, { side, amounts }: State) => {
  where.locale = at;
  const messages = await loadPageNamespaces(at, [
    'common',
    'waitlist',
    'tools-shared',
    'tools-money-jobs',
  ]);
  render(
    <IntlProvider
      locale={at}
      messages={messages}
      onError={(e) => {
        throw e;
      }}
    >
      <MoneyJobsCalculator initialMode={side} />
    </IntlProvider>
  );
  const fields = screen
    .getAllByRole('textbox')
    .filter((field) => (field as HTMLInputElement).name !== 'email');
  amounts.forEach((amount, i) => fireEvent.change(fields[i], { target: { value: amount } }));
};
const box = () => screen.getAllByRole('listitem').map((line) => line.textContent);
const main = () => (document.body.textContent ?? '').replace(/\u00a0/g, ' ');
const joined = () => window.localStorage.setItem(POSITION_STORAGE_KEYS.email, 'reader@example.com');

beforeEach(() => window.localStorage.clear());
afterEach(cleanup);

describe('what the sign-up box of Money Jobs promises', () => {
  it.each(
    LOCALES.flatMap((at) =>
      (
        [
          ['a fund to fill', ['timeline', 'projections', 'nextSteps']],
          ['a fund one short of its target', ['timeline', 'projections', 'nextSteps']],
          ['a full fund', ['projections', 'nextSteps']],
          ['no essentials', ['projections', 'nextSteps']],
          ['a business on its runway', ['runway', 'nextSteps']],
          ['a business with spare cash', ['idleComparison', 'nextSteps']],
          ['a business with spare cash that earns nothing to see', ['nextSteps']],
          ['a business without spare cash', ['nextSteps']],
        ] as const
      ).map(([state, lines]) => [at, state, lines] as const)
    )
  )('should list in %s, for %s, only what comes', async (at, state, lines) => {
    await open(at, STATES[state]);
    expect(box()).toEqual(lines.map((line) => SAYS[at][line]));
  });

  it.each(Object.keys(STATES) as (keyof typeof STATES)[])(
    'should bring what it promised, no more and no less, for %s',
    async (state) => {
      await open('en', STATES[state]);
      const promised = box();
      cleanup();
      joined();
      await open('en', STATES[state]);
      const plan = (await screen.findByTestId(`${STATES[state].side}-plan`)).textContent!;
      const holds = {
        timeline: /reaches its target in about \d+ months?\./.test(plan),
        projections: /What the ideal working amount could become/.test(plan),
        runway: /Runway leads this plan/.test(plan),
        idleComparison: /Over 12 months, your ideal excess of/.test(plan),
        nextSteps: /calculator/.test(plan),
      };
      for (const [line, isThere] of Object.entries(holds))
        expect(isThere, line).toBe(promised.includes(SAYS.en[line as keyof typeof holds]));
    }
  );

  it('should keep the typed address when the side changes', async () => {
    await open('en', STATES['a fund to fill']);
    const address = () => document.querySelector<HTMLInputElement>('input[name="email"]')!;
    fireEvent.change(address(), { target: { value: 'reader@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: /business/i }));
    expect(box()).not.toContain(SAYS.en.projections);
    expect(address().value).toBe('reader@example.com');
  });
});

describe('the emergency fund on the page of Money Jobs', () => {
  it.each(LOCALES)('should say in %s that a full fund is full', async (at) => {
    await open(at, STATES['a full fund']);
    expect(main()).toContain(SAYS[at].full);
    expect(main()).not.toMatch(/12[.,]000/);
    cleanup();
    await open(at, STATES['a fund one short of its target']);
    expect(main()).not.toContain(SAYS[at].full);
    expect(screen.queryByText(SAYS[at].fund, { selector: 'p' })).not.toBeNull();
    expect(main()).toMatch(/12[.,]000/);
  });

  it.each(LOCALES)('should say nothing in %s about a fund without a target', async (at) => {
    joined();
    await open(at, STATES['no essentials']);
    await screen.findByTestId('personal-plan');
    expect(main()).not.toContain(SAYS[at].full);
    expect(screen.queryByText(SAYS[at].fund, { selector: 'p' })).toBeNull();
  });

  it('should suggest what is missing, and leave the rest for other goals', async () => {
    await open('en', STATES['a fund one short of its target']);
    expect(screen.getByText(SAYS.en.fund, { selector: 'p' }).parentElement!.textContent).toMatch(
      /^Emergency Fund\$1(?!\d|,)/
    );
    expect(main()).toContain('$999');
    expect(main()).not.toContain('$250');
  });

  it('should call a fund full when only cents are missing', async () => {
    joined();
    await open('en', STATES['a full fund but for some cents']);
    expect((await screen.findByTestId('personal-plan')).textContent).toContain(SAYS.en.full);
    expect(main()).not.toContain('$12,000');
  });

  it('should count one month as one month', async () => {
    joined();
    for (const [at, text] of [
      ['en', 'in about 1 month.'],
      ['pt-BR', 'em cerca de 1 mês.'],
      ['es', 'en alrededor de 1 mes.'],
      ['de', 'in rund 1 Monat.'],
    ] as const) {
      await open(at, STATES['a fund one short of its target']);
      expect((await screen.findByTestId('personal-plan')).textContent).toContain(text);
      cleanup();
    }
  });
});
