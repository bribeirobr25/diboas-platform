// @vitest-environment happy-dom
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { IntlProvider } from 'react-intl';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getMessages } from '@/i18n/loadMessages';
import { grantPlayMoney, resetSandbox } from '@/lib/ledgerClient';
import { GoalNewScreen } from '../GoalNewScreen';

const { push, create } = vi.hoisted(() => ({ push: vi.fn(), create: vi.fn() }));

vi.mock('@/lib/ledgerClient', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/ledgerClient')>()),
  createGoal: create,
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push, replace: push, back: vi.fn() }),
}));

/**
 * REQUIREMENT (WCAG 3.3.1 / 1.3.1; 2026-10-18 lane audit): a field-level error is tied to
 * its field — the field reports `aria-invalid` and is described by its own message — so a
 * screen-reader user who lands on it hears what is wrong. An untouched or valid field
 * carries neither attribute (no red on untouched).
 */
const renderNew = () =>
  render(
    <IntlProvider locale="en" messages={getMessages('en')}>
      <GoalNewScreen locale="en" />
    </IntlProvider>
  );

describe('GoalNewScreen — errors are tied to their fields', () => {
  beforeEach(() => {
    resetSandbox();
    grantPlayMoney(100, 'USD', 'b2c');
  });

  function targetStep() {
    const view = renderNew();
    fireEvent.change(screen.getByLabelText('Goal name'), { target: { value: 'Trip' } });
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    return view;
  }
  function review() {
    fireEvent.change(document.querySelector('#goal-target')!, { target: { value: '500' } });
    fireEvent.change(screen.getByLabelText('Month'), { target: { value: '0' } });
    fireEvent.change(screen.getByLabelText('Year'), {
      target: { value: String(new Date().getFullYear() + 1) },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
  }
  it('associates the full currency area with its amount field', () => {
    const { container } = targetStep();
    for (const id of ['goal-target', 'goal-fund', 'goal-monthly']) {
      if (id === 'goal-fund') review();
      const field = container.querySelector<HTMLInputElement>('#' + id)!;
      const area = field.closest('label');
      expect(area?.control).toBe(field);
    }
  });

  it('should mark nothing invalid before a field is touched', () => {
    const { container } = targetStep();
    expect(container.querySelectorAll('[aria-invalid]')).toHaveLength(0);
  });

  it('should tie the target and starting-amount errors to their own fields', () => {
    const { container } = targetStep();
    const target = container.querySelector<HTMLInputElement>('#goal-target')!;
    for (const [id, value, text] of [
      ['goal-target', '0', 'The target needs to be a positive amount.'],
      ['goal-fund', '5000', 'That is more than your working money right now.'],
    ] as const) {
      if (id === 'goal-fund') review();
      const field =
        id === 'goal-target' ? target : container.querySelector<HTMLInputElement>('#goal-fund')!;
      fireEvent.change(field, { target: { value } });
      expect(field.getAttribute('aria-invalid')).toBe('true');
      const described = document.getElementById(field.getAttribute('aria-describedby') ?? '');
      expect(described?.textContent).toBe(text);
    }
    expect(screen.getByRole('alert')).toBeTruthy();
  });

  it('should clear the tie once the value is valid again', () => {
    const { container } = targetStep();
    const target = container.querySelector<HTMLInputElement>('#goal-target')!;
    fireEvent.change(target, { target: { value: '0' } });
    fireEvent.change(target, { target: { value: '500' } });
    expect(target.hasAttribute('aria-invalid')).toBe(false);
    expect(target.hasAttribute('aria-describedby')).toBe(false);
  });
});

describe('Goal creation guidance and submission', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetSandbox();
    grantPlayMoney(100, 'USD', 'b2c');
  });

  let actualCreate: typeof import('@/lib/ledgerClient').createGoal;
  beforeEach(async () => {
    actualCreate = (
      await vi.importActual<typeof import('@/lib/ledgerClient')>('@/lib/ledgerClient')
    ).createGoal;
    create.mockImplementation(actualCreate);
  });
  function setup(locale: 'en' | 'pt-BR' | 'de' | 'es' = 'en') {
    const messages = getMessages(locale);
    render(
      <IntlProvider locale={locale} messages={messages}>
        <GoalNewScreen locale={locale} />
      </IntlProvider>
    );
    const field = (label: string) => screen.getByLabelText(messages['goalNew.' + label]);
    const set = (label: string, value: string) =>
      fireEvent.change(field(label), { target: { value } });
    const submit = screen.getByRole('button', {
      name: messages['goalNew.next'],
    }) as HTMLButtonElement;
    const year = String(new Date().getFullYear() + 1);
    const complete = () => {
      set('nameLabel', 'Trip');
      fireEvent.click(submit);
      set('targetLabel', '250');
      set('monthLabel', '0');
      set('yearLabel', year);
      fireEvent.click(submit);
    };
    return {
      set,
      submit,
      complete,
      year,
      messages,
      fund: () => document.querySelector<HTMLInputElement>('#goal-fund')!,
    };
  }

  it('keeps the scenario editable across Back and applies the suggestion without a ledger write', () => {
    const { set, submit, year } = setup();
    fireEvent.click(screen.getByRole('button', { name: 'Education' }));
    set('nameLabel', 'Course');
    fireEvent.click(submit);
    fireEvent.change(screen.getByRole('slider'), { target: { value: '5000' } });
    expect((screen.getByLabelText('Target amount') as HTMLInputElement).value).toBe('5000');
    set('monthLabel', String(new Date().getMonth()));
    set('yearLabel', year);
    fireEvent.click(submit);
    const monthly = () =>
      screen.getByLabelText('Monthly contribution (optional)') as HTMLInputElement;
    fireEvent.change(monthly(), { target: { value: '-' } });
    expect(submit.disabled).toBe(true);
    fireEvent.change(monthly(), { target: { value: '300' } });
    expect(screen.getByText(/72%/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    fireEvent.click(submit);
    expect(monthly().value).toBe('300');
    fireEvent.click(screen.getByRole('button', { name: /Use .* per month/ }));
    expect(monthly().value).toBe('416.67');
    expect(screen.getByText(/100%/)).toBeTruthy();
    expect(create).not.toHaveBeenCalled();
    fireEvent.change(monthly(), { target: { value: '500' } });
    expect(screen.getByText(/You could reach your goal by/)).toBeTruthy();
  });
  it('guides missing fields in order without flagging untouched inputs', () => {
    const { set, submit, year } = setup();
    const hint = (text: string) => {
      expect(submit.disabled).toBe(true);
      expect(screen.getByRole('status').textContent).toBe(text);
      expect(document.querySelector('[aria-invalid]')).toBeNull();
    };
    set('nameLabel', '  ');
    hint('Give the goal a name. It is the reason the money moves.');
    set('nameLabel', 'Trip');
    fireEvent.click(submit);
    hint('Enter your target amount.');
    set('targetLabel', '250');
    hint('Choose a month and year.');
    set('monthLabel', '0');
    hint('Choose a year.');
    set('monthLabel', '');
    set('yearLabel', year);
    hint('Choose a month.');
    set('targetLabel', '0');
    expect(screen.getByRole('alert').textContent).toContain('positive amount');
    expect(screen.queryByText('Choose a month.')).toBeNull();
    set('targetLabel', '250');
    hint('Choose a month.');
    set('monthLabel', '0');
    expect(submit.disabled).toBe(false);
    set('targetLabel', '');
    hint('Enter your target amount.');
  });

  function targetStep() {
    const view = renderNew();
    fireEvent.change(screen.getByLabelText('Goal name'), { target: { value: 'Trip' } });
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    return view;
  }
  function review() {
    fireEvent.change(document.querySelector('#goal-target')!, { target: { value: '500' } });
    fireEvent.change(screen.getByLabelText('Month'), { target: { value: '0' } });
    fireEvent.change(screen.getByLabelText('Year'), {
      target: { value: String(new Date().getFullYear() + 1) },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
  }
  it('associates concurrent errors and restores guidance when they clear', () => {
    const { set, submit, messages } = setup();
    set('nameLabel', 'Trip');
    fireEvent.click(submit);
    set('targetLabel', '0');
    set('monthLabel', '0');
    set('yearLabel', String(new Date().getFullYear()));

    expect(screen.getByRole('alert').textContent).toContain(messages['goalNew.errorHorizon']);
    expect(document.querySelectorAll('[aria-invalid="true"]')).toHaveLength(3);
    expect(screen.getByRole('status').textContent).toBe('');
    set('targetLabel', '250');
    set('yearLabel', '');

    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByRole('status').textContent).toBe('Choose a year.');
    expect(submit.getAttribute('aria-describedby')).toBe(screen.getByRole('status').id);
  });

  it.each(['en', 'pt-BR', 'de', 'es'] as const)(
    'rejects negative funding and recovers in %s',
    async (locale) => {
      const { complete, submit, fund: getFund, messages } = setup(locale);
      expect(screen.getByRole('status').textContent).toBe(messages['goalNew.errorName']);
      complete();
      const fund = getFund();
      expect(screen.getByRole('status').textContent).toBe('');
      expect(submit.disabled).toBe(false);
      for (const value of ['101', '-50', '101', locale === 'en' ? '-0.01' : '-0,01']) {
        fireEvent.change(fund, { target: { value } });
        expect(submit.disabled).toBe(true);
        expect(fund.getAttribute('aria-invalid')).toBe('true');
        const reason =
          messages[value === '101' ? 'goalNew.errorFund' : 'goalNew.errorNegativeFund'];
        expect(reason).toBeTruthy();
        expect(
          document.getElementById(fund.getAttribute('aria-describedby') ?? '')?.textContent
        ).toBe(reason);
        fireEvent.click(submit);
        expect(create).not.toHaveBeenCalled();
        expect(push).not.toHaveBeenCalled();
      }
      fireEvent.change(fund, { target: { value: '100' } });
      expect(fund.hasAttribute('aria-invalid')).toBe(false);
      expect(fund.hasAttribute('aria-describedby')).toBe(false);
      expect(screen.queryByRole('alert')).toBeNull();
      expect(submit.disabled).toBe(false);
      fireEvent.click(submit);
      fireEvent.click(submit);
      expect(create).toHaveBeenCalledTimes(1);
      expect(create).toHaveBeenCalledWith(expect.objectContaining({ fundAmount: 100 }));
      await waitFor(() => expect(push).toHaveBeenCalledTimes(1));
      expect(push).toHaveBeenCalledWith('/' + locale);
    }
  );

  it('preserves the draft on rejection and prevents an uncertain retry', async () => {
    const { complete, submit } = setup();
    complete();
    create.mockImplementationOnce(() => {
      throw new Error('Rejected');
    });
    fireEvent.click(submit);
    expect(screen.getByRole('alert')).toBeTruthy();
    expect((document.querySelector('#goal-fund') as HTMLInputElement).value).toBe('');
    create.mockReturnValueOnce('unknown');
    fireEvent.click(submit);
    await screen.findByText(/Creation unconfirmed/);
    expect(push).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Goals' }));
    expect(push).toHaveBeenCalledWith('/en');
    expect(create).toHaveBeenCalledTimes(2);
  });
  it.each(['', '0', '50'])('preserves a valid starting amount "%s"', (value) => {
    const { complete, submit, fund: getFund } = setup();
    complete();
    const fund = getFund();
    fireEvent.change(fund, { target: { value } });
    fireEvent.click(submit);
    expect(create).toHaveBeenCalledWith(expect.objectContaining({ fundAmount: Number(value) }));
  });
});
