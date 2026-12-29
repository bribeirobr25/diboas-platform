/**
 * MoneyJobsCalculator — render contract (spec §9 component rows).
 *
 * i18n is mocked to id-echo (`tools-money-jobs.headline.kicker …`), so
 * assertions target message IDs + engine-derived numbers, not copy. The
 * engines run REAL (fallback market-data snapshot) — this test locks the
 * component-to-engine wiring: default split render, dignity state (F3),
 * mode toggle, business runway mode (decision 9), cash-positive coverage
 * card, and the unlock → plan path with Conservative leading (C4).
 *
 * @vitest-environment happy-dom
 */

import { afterEach, describe, it, expect, vi, beforeEach } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MoneyJobsCalculator } from '../MoneyJobsCalculator';

let mockLocale = 'en';

vi.mock('@diboas/i18n/client', () => ({
  useTranslation: () => ({
    formatMessage: ({ id }: { id: string }, values?: Record<string, unknown>) =>
      values ? `${id} ${JSON.stringify(values)}` : id,
  }),
}));
vi.mock('@/components/Providers', () => ({
  useLocale: () => ({ locale: mockLocale }),
}));
vi.mock('@/components/UI', () => ({
  SegmentedControl: ({
    value,
    onChange,
    options,
  }: {
    value: string;
    onChange: (v: string) => void;
    options: Array<{ value: string; label: string }>;
  }) => (
    <div data-testid="mode-control" data-value={value}>
      {options.map((o) => (
        <button key={o.value} type="button" onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  ),
}));
vi.mock('@/components/UI/LocaleLink', () => ({
  LocaleLink: ({ href, children }: { href: string; children: React.ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));
const { measured } = vi.hoisted(() => ({ measured: vi.fn() }));
vi.mock('@/hooks/useCalculatorAnalytics', () => ({ useCalculatorAnalytics: measured }));
vi.mock('@/hooks/useResultShare', () => ({
  useResultShare: () => ({ share: vi.fn(), copied: false }),
}));
vi.mock('../MoneyJobsGate', () => ({
  MoneyJobsGate: ({ unlocked, onUnlocked }: { unlocked: boolean; onUnlocked: () => void }) =>
    unlocked ? null : (
      <>
        <input data-testid="gate-address" />
        <button type="button" data-testid="gate-unlock" onClick={onUnlocked}>
          unlock
        </button>
      </>
    ),
}));

function setEssentials(value: number) {
  // Two controls carry the essentials label (A1: number field + slider) —
  // drive the number field.
  const inputs = screen.getAllByLabelText(
    'tools-money-jobs.inputs.essentialsLabel'
  ) as HTMLInputElement[];
  const numberInput = inputs.find((el) => el.type === 'text');
  fireEvent.change(numberInput as HTMLInputElement, { target: { value: String(value) } });
}

afterEach(cleanup);

describe('MoneyJobsCalculator', () => {
  beforeEach(() => {
    mockLocale = 'en';
  });

  it('renders the free split for the en default (headline, cost line, 3 jobs, band explainer, gate)', () => {
    render(<MoneyJobsCalculator />);
    expect(screen.getByText('tools-money-jobs.headline.kicker')).toBeTruthy();
    // en default: income 6000, essentials 0.62 pre-fill → surplus 2280 above dignity floor
    expect(screen.queryByTestId('dignity-state')).toBeNull();
    expect(screen.getByText(/costLine\.personal/)).toBeTruthy();
    expect(screen.getByText('tools-money-jobs.jobs.essentials.label')).toBeTruthy();
    expect(screen.getByText('tools-money-jobs.jobs.working.label')).toBeTruthy();
    expect(screen.getByText(/jobs\.emergencyFund\.label/)).toBeTruthy();
    // C2: band explains its own gap
    expect(screen.getByText('tools-money-jobs.band.explainer')).toBeTruthy();
    // C3: tool disclaimer on the free surface
    expect(screen.getByText('tools-money-jobs.disclaimer')).toBeTruthy();
    // A3: gate present, plan not rendered pre-unlock
    expect(screen.getByTestId('gate-unlock')).toBeTruthy();
    expect(screen.queryByTestId('personal-plan')).toBeNull();
  });

  it('enters the dignity state when essentials reach income, and exits when lowered (F3)', () => {
    render(<MoneyJobsCalculator />);
    setEssentials(6000);
    expect(screen.getByTestId('dignity-state')).toBeTruthy();
    // Dignity: split, gate and share all suppressed — one caring next step.
    expect(screen.queryByTestId('gate-unlock')).toBeNull();
    expect(screen.queryByText('tools-money-jobs.jobs.essentials.label')).toBeNull();
    setEssentials(3000);
    expect(screen.queryByTestId('dignity-state')).toBeNull();
    expect(screen.getByTestId('gate-unlock')).toBeTruthy();
  });

  it('unlocking reveals the personal plan with Conservative leading the projections (C4)', () => {
    render(<MoneyJobsCalculator />);
    fireEvent.click(screen.getByTestId('gate-unlock'));
    const plan = screen.getByTestId('personal-plan');
    expect(plan).toBeTruthy();
    const rows = plan.querySelectorAll('tbody tr');
    expect(rows.length).toBe(3);
    expect(rows[0]?.textContent).toContain('tools-shared.scenarios.conservative');
    expect(rows[1]?.textContent).toContain('tools-shared.scenarios.historical');
    expect(rows[2]?.textContent).toContain('tools-shared.scenarios.optimistic');
  });

  it('marks every projection rate in USD outside en, even when the emergency fund is already funded', () => {
    // W-B audit 2026-11-12: the plan's own `hedged` is false when the fund is already funded,
    // but the table still comes from the hedged engine; the marker follows the locale.
    mockLocale = 'pt-BR';
    render(<MoneyJobsCalculator />);
    const savings = screen.getByLabelText(
      'tools-money-jobs.inputs.savingsLabel'
    ) as HTMLInputElement;
    fireEvent.change(savings, { target: { value: '1000000' } });
    fireEvent.click(screen.getByTestId('gate-unlock'));
    const rows = screen.getByTestId('personal-plan').querySelectorAll('tbody tr th');
    expect(rows.length).toBe(3);
    for (const row of rows) expect(row.textContent).toContain('tools-shared.scenarios.usdSuffix');
  });

  it('shows no USD marker on the projection rates in en', () => {
    mockLocale = 'en';
    render(<MoneyJobsCalculator />);
    fireEvent.click(screen.getByTestId('gate-unlock'));
    const rows = screen.getByTestId('personal-plan').querySelectorAll('tbody tr th');
    for (const row of rows) expect(row.textContent).not.toContain('usdSuffix');
  });

  it('holds the BR dollar line behind the gate and shows the hedge sentence beside it (C1)', () => {
    mockLocale = 'pt-BR';
    render(<MoneyJobsCalculator />);
    expect(screen.queryByText(/brDollarLine/)).toBeNull();
    fireEvent.click(screen.getByTestId('gate-unlock'));
    const line = screen.getByText(/brDollarLine/);
    expect(line.textContent).toContain('tools-money-jobs.plan.brDollarBothWays');
  });

  it('mode toggle renders the business surface; en default (cash-positive) shows coverage, not runway', () => {
    render(<MoneyJobsCalculator />);
    fireEvent.click(screen.getByText('tools-money-jobs.mode.business'));
    // en business default: revenue 30k > burn 25k → cash-positive
    expect(screen.getByText('tools-money-jobs.jobs.coverage.label')).toBeTruthy();
    expect(screen.queryByTestId('runway-mode')).toBeNull();
    expect(screen.getByText('tools-money-jobs.jobs.operatingFloor.label')).toBeTruthy();
  });

  it('initialMode="business" honors decision 6 (?for=business arrivals)', () => {
    render(<MoneyJobsCalculator initialMode="business" />);
    expect(screen.getByTestId('mode-control').getAttribute('data-value')).toBe('business');
  });

  it('pt-BR business default enters runway mode: sell suppressed, runway-led plan on unlock (decision 9)', () => {
    mockLocale = 'pt-BR';
    render(<MoneyJobsCalculator initialMode="business" />);
    // pt-BR default: burn 100k, revenue 120k → cash-positive… so force the
    // campaign vignette: revenue 0, burn 120k, cash 600k → runway 5mo.
    fireEvent.change(screen.getByLabelText('tools-money-jobs.inputs.revenueLabel'), {
      target: { value: '0' },
    });
    fireEvent.change(screen.getByLabelText('tools-money-jobs.inputs.burnLabel'), {
      target: { value: '120000' },
    });
    expect(screen.getByTestId('runway-mode')).toBeTruthy();
    // Invest framing suppressed: no band, no share row on the free surface.
    expect(screen.queryByText('tools-money-jobs.band.explainer')).toBeNull();
    fireEvent.click(screen.getByTestId('gate-unlock'));
    const plan = screen.getByTestId('business-plan');
    expect(plan.textContent).toContain('plan.runwayLed');
    // Idle-cash comparison HELD in runway mode.
    expect(plan.textContent).not.toContain('plan.idleComparison');
  });
});

describe('the amounts of the tool page', () => {
  const INPUT = 'tools-money-jobs.inputs.';
  const all = (name: string) => screen.getAllByLabelText<HTMLInputElement>(`${INPUT}${name}Label`);
  const field = (name: string) => all(name).find((el) => el.type === 'text')!;
  const slider = () => all('essentials').find((el) => el.type === 'range')!;
  const enter = (name: string, value: string) =>
    fireEvent.change(field(name), { target: { value } });
  const results = (root: Element) => root.querySelector('[class*="results"]')!.className;
  const toBusiness = () => fireEvent.click(screen.getByText('tools-money-jobs.mode.business'));

  beforeEach(() => {
    mockLocale = 'de';
    measured.mockClear();
  });

  it('should measure what is on the screen: the side and its amounts', () => {
    render(<MoneyJobsCalculator />);
    const last = () => JSON.parse(measured.mock.lastCall![2]);
    expect(measured.mock.lastCall!.slice(0, 2)).toEqual(['money-jobs', 'de']);
    enter('income', '7.000');
    enter('essentials', '2.700,50');
    enter('savings', '500');
    expect(last()).toMatchObject({
      mode: 'personal',
      monthlyIncome: 7000,
      monthlyEssentials: 2700.5,
      currentSavings: 500,
    });
    toBusiness();
    enter('cash', '300.000');
    expect(last()).toMatchObject({ mode: 'business', cash: 300000 });
  });

  it('should hide the result of a half-typed amount in every field of both sides, and say why', () => {
    const { container } = render(<MoneyJobsCalculator />);
    for (const [side, names] of [
      ['personal', ['income', 'essentials', 'savings']],
      ['business', ['revenue', 'burn', 'cash']],
    ] as const) {
      if (side === 'business') toBusiness();
      for (const name of names) {
        const before = field(name).value;
        const help = field(name).getAttribute('aria-describedby');
        enter(name, '1.50');
        expect(results(container), name).toContain('waiting');
        expect(field(name).getAttribute('aria-invalid')).toBeNull();
        fireEvent.blur(field(name));
        expect(field(name).getAttribute('aria-invalid')).toBe('true');
        const message = document.getElementById(field(name).getAttribute('aria-describedby')!);
        expect(message?.textContent).toBe('tools-shared.inputs.amountInvalid');
        enter(name, before);
        expect(results(container), name).not.toContain('waiting');
        expect(field(name).getAttribute('aria-describedby')).toBe(help);
      }
    }
  });

  it('should take the limits of each amount', () => {
    const { container } = render(<MoneyJobsCalculator />);
    const isWaiting = (name: string, value: string) => {
      const before = field(name).value;
      enter(name, value);
      const waits = results(container).includes('waiting');
      const shown = field(name).value;
      enter(name, before);
      return [waits, shown];
    };
    expect(isWaiting('income', '0')).toEqual([true, '0']);
    expect(isWaiting('essentials', '0')).toEqual([false, '0']);
    expect(isWaiting('savings', '0')).toEqual([false, '0']);
    expect(isWaiting('income', '2.000.000')).toEqual([false, '1000000']);
    expect(isWaiting('savings', '2.000.000')).toEqual([false, '2.000.000']);
    toBusiness();
    expect(isWaiting('burn', '0')).toEqual([true, '0']);
    expect(isWaiting('revenue', '0')).toEqual([false, '0']);
    expect(isWaiting('cash', '20.000.000')).toEqual([false, '20.000.000']);
  });

  it('should read the business amounts in the language of the page', () => {
    render(<MoneyJobsCalculator initialMode="business" />);
    enter('revenue', '4.000');
    enter('burn', '10.000');
    enter('cash', '30.000');
    // 30,000 for a gap of 6,000 a month: five months.
    expect(screen.getByText('tools-money-jobs.jobs.runway.value {"months":"5,0"}')).toBeTruthy();
  });

  it('should let the slider run to the income and stand at the essentials, read aloud as money', () => {
    render(<MoneyJobsCalculator />);
    const says = () => [slider().max, slider().value, slider().getAttribute('aria-valuetext')];
    expect(says()).toEqual(['3200', '1504', '1.504\u00a0€']);
    enter('income', '9.000');
    enter('essentials', '2.000');
    expect(says()).toEqual(['9000', '2000', '2.000\u00a0€']);
    enter('essentials', '9.500');
    expect(says()).toEqual(['9000', '9000', '9.000\u00a0€']);
  });

  it('should keep its own words, its share button and its form', () => {
    const { container } = render(<MoneyJobsCalculator />);
    for (const id of ['jobs.essentials.meaning', 'jobs.working.meaning', 'share.cta'])
      expect(screen.getByText(`tools-money-jobs.${id}`)).toBeTruthy();
    expect(screen.getByText(/band\.ideal/).textContent).toMatch(/^tools-money-jobs\.band\.ideal/);
    expect(screen.getByTestId('gate-unlock')).toBeTruthy();
    expect(container.textContent).not.toContain('contextual');
  });

  it('should keep the address typed in the form when the side changes', () => {
    render(<MoneyJobsCalculator />);
    const address = screen.getByTestId<HTMLInputElement>('gate-address');
    address.value = 'typed';
    toBusiness();
    expect(screen.getByTestId('gate-address')).toBe(address);
    fireEvent.click(screen.getByText('tools-money-jobs.mode.personal'));
    expect(screen.getByTestId('gate-address')).toBe(address);
  });

  it('should fill the band to three quarters: the model leaves a quarter free', () => {
    const { container } = render(<MoneyJobsCalculator />);
    expect(container.querySelector<HTMLElement>('[class*="bandFillIdeal"]')!.style.width).toBe(
      '75%'
    );
  });

  it('should keep every amount on the way to the business side and back', () => {
    render(<MoneyJobsCalculator />);
    enter('income', '4.000');
    enter('essentials', '1.000');
    enter('savings', '250');
    toBusiness();
    fireEvent.click(screen.getByText('tools-money-jobs.mode.personal'));
    expect(['income', 'essentials', 'savings'].map((name) => field(name).value)).toEqual([
      '4.000',
      '1.000',
      '250',
    ]);
  });
});
