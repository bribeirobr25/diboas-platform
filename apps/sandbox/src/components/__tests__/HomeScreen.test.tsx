// @vitest-environment happy-dom
import { project } from '@diboas/banking';
import { render, screen, within } from '@testing-library/react';
import { IntlProvider } from 'react-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  accomplishGoal,
  createGoal,
  getLedgerState,
  grantPlayMoney,
  pauseGoal,
  resetSandbox,
  resolveSimulatedExpense,
} from '@/lib/ledgerClient';
import { SANDBOX_LOCALES, type SandboxLocale } from '@/i18n/config';
import { getMessages } from '@/i18n/loadMessages';
import { oneOfEachLog } from '@/test/ledgerFixture';
import { HomeScreen } from '../HomeScreen';

/**
 * Home (mockup 02). Covers the money-jobs strip, whose third column reports a
 * ledger bucket that currently has no producer.
 */
const M = {
  'home.playBalance': 'Play balance',
  'home.available': 'Available',
  'home.working': 'Working',
  'home.emergencyReserve': 'Emergency reserve',
  'home.goalsTitle': 'Goals',
  'home.viewAll': 'View all',
  'home.createGoal': 'Create goal',
  'home.noGoalsTitle': 'No goals yet',
  'home.noGoalsBody': 'Start with one.',
  'home.weeklyTitle': 'This week',
  'home.weeklyNote': 'Collect.',
  'home.systemTitle': 'Your system',
  'home.systemNote': 'Decide.',
  'home.timeMachineTitle': 'Time machine',
  'home.timeMachineNote': 'Advance.',
  'home.simDay': 'Day {day}',
  'home.monthTitle': 'Month report',
  'home.monthNote': 'Where it went.',
  'home.eventTitle': 'A practice scenario is waiting',
  'home.eventNote': 'No rush.',
};

const renderHome = (
  locale: SandboxLocale = 'en',
  messages: Record<string, string> = M,
  state = getLedgerState()
) =>
  render(
    <IntlProvider locale={locale} messages={messages} onError={() => {}}>
      <HomeScreen locale={locale} state={state} />
    </IntlProvider>
  );

describe('HomeScreen — the money-jobs strip', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-08-03T09:00:00Z'));
    resetSandbox();
    grantPlayMoney(10_000, 'USD', 'b2c');
  });

  afterEach(() => vi.useRealTimers());

  it('should NOT show an emergency reserve that no flow can ever fill', () => {
    createGoal({
      name: 'Emergency fund',
      icon: 'shield',
      targetAmount: 5000,
      horizonMonths: 12,
      fundAmount: 2500,
    });
    renderHome();
    // The cushion bucket's only writer was JobsSplitSet, emitted by the MVP-0
    // chain deleted in the R1 re-audit. Rendering it told a user whose goal is
    // named "Emergency fund" — and holds 2,500 — that their reserve was 0.00.
    expect(Number(getLedgerState().buckets.cushion)).toBe(0);
    expect(screen.queryByText('Emergency reserve')).toBeNull();
    // The two columns that DO carry real money stay.
    expect(screen.getByText('Available')).toBeTruthy();
    expect(screen.getByText('Working')).toBeTruthy();
  });

  it('should count uninvested goal cash in the play balance', () => {
    createGoal({
      name: 'Trip',
      icon: 'plane',
      targetAmount: 5000,
      horizonMonths: 12,
      fundAmount: 3000,
    });
    const { container } = renderHome();
    // The Phase-1 audit's real bug: funding a goal moved cash out of working
    // and the headline silently understated the user's money. (The hero splits
    // the integer and the cents into separate spans, so read the block.)
    expect(container.textContent).toContain('10,000');
  });
});

/** G8–G12 (§4.8–4.12): these are reachable surfaces even in an empty Practice. */
const continuityRoutes = ['/weekly', '/rules', '/month', '/time-machine'];

function renderedRoutes(): (string | null)[] {
  return screen.getAllByRole('link').map((link) => link.getAttribute('href'));
}

describe('HomeScreen — surviving orientation and continuity duties', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-08-03T09:00:00Z'));
    resetSandbox();
    grantPlayMoney(10_000, 'USD', 'b2c');
  });

  afterEach(() => vi.useRealTimers());

  // R-3 and SHELL: the actual app catalog, localized destinations and readable balance
  // are required in each locale; changing the layout must not change the message.
  it.each(SANDBOX_LOCALES)('should preserve the empty Home in %s', (locale) => {
    const messages = getMessages(locale);
    const before = structuredClone(getLedgerState());
    renderHome(locale, messages);
    const formatter = new Intl.NumberFormat(locale, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
    const formattedBalance = formatter.format(10_000);
    const heading = screen.getByRole('heading', {
      level: 1,
      name: (name) => name.startsWith(messages['home.playBalance']),
    });
    expect(heading.textContent).toBe(`${messages['home.playBalance']} ${formattedBalance}`);
    const goalsTitle = messages['home.goalsTitle'];
    expect(screen.getByRole('heading', { level: 2, name: goalsTitle })).toBeTruthy();
    for (const id of [
      'home.available',
      'home.working',
      'home.noGoalsTitle',
      'home.noGoalsBody',
      'home.weeklyTitle',
      'home.weeklyNote',
      'home.systemTitle',
      'home.systemNote',
      'home.monthTitle',
      'home.monthNote',
      'home.timeMachineTitle',
      'home.timeMachineNote',
    ]) {
      expect(screen.getByText(messages[id])).toBeTruthy();
    }
    expect(screen.getByText(formattedBalance)).toBeTruthy();
    expect(screen.getByText(formatter.format(0))).toBeTruthy();
    expect(screen.getByText(messages['home.simDay'].replace('{day}', '0'))).toBeTruthy();
    const createLink = screen.getByRole('link', { name: messages['home.createGoal'] });
    expect(createLink.getAttribute('href')).toBe(`/${locale}/goals/new`);
    expect(renderedRoutes()).toEqual(
      ['/goals/new', ...continuityRoutes].map((route) => `/${locale}${route}`)
    );
    expect(screen.queryByText(messages['home.viewAll'])).toBeNull();
    expect(screen.queryByText(messages['home.eventTitle'])).toBeNull();
    expect(screen.queryByText(messages['home.emergencyReserve'])).toBeNull();
    // CI-N3: orientation is a read of committed state, not a financial action.
    expect(getLedgerState()).toEqual(before);
  });

  // Board §6a and the surviving legacy split: hide an absent reserve, not actual money.
  it('should retain a nonzero legacy emergency reserve', () => {
    const state = project(oneOfEachLog().slice(0, 2));
    expect(state.buckets.cushion).toBe('2000.00');
    renderHome('en', getMessages('en'), state);
    expect(screen.getByText('Emergency reserve')).toBeTruthy();
    expect(screen.getByText('2,000.00')).toBeTruthy();
    expect(screen.getByText('8,000.00')).toBeTruthy();
  });

  // W-17d and D-e: retain inactive and completed goals; do not hide their money.
  it('should keep active, paused and accomplished goals and their entry points', () => {
    const active = createGoal({
      name: 'Trip',
      icon: 'plane',
      targetAmount: 5000,
      horizonMonths: 12,
      fundAmount: 1000,
    });
    const paused = createGoal({
      name: 'Reserve',
      icon: 'shield',
      targetAmount: 5000,
      horizonMonths: 12,
      fundAmount: 2000,
    });
    pauseGoal(paused);
    const accomplished = createGoal({
      name: 'Course',
      icon: 'target',
      targetAmount: 1000,
      horizonMonths: 12,
      fundAmount: 1000,
    });
    accomplishGoal(accomplished, 'held-as-cash');

    const state = getLedgerState();
    expect(state.goals.map((goal) => goal.status)).toEqual(['active', 'paused', 'accomplished']);
    const messages = getMessages('en');
    renderHome('en', messages);

    expect(renderedRoutes()).toEqual([
      '/en/goals',
      `/en/goals/${active}`,
      `/en/goals/${paused}`,
      `/en/goals/${accomplished}`,
      '/en/goals/new',
      ...continuityRoutes.map((route) => `/en${route}`),
    ]);
    for (const name of ['Trip', 'Reserve', 'Course']) {
      expect(screen.getByText(name)).toBeTruthy();
    }
    expect(screen.getByText(messages['goalsList.pausedLine1'])).toBeTruthy();
    expect(screen.queryByText(messages['goalsList.pausedLine2'])).toBeNull();
    expect(screen.getByText(messages['goalsList.status.accomplished'])).toBeTruthy();
    expect(screen.getByText('6,000.00')).toBeTruthy();
    expect(screen.getByText('4,000.00')).toBeTruthy();
    expect(screen.queryByText(messages['home.noGoalsTitle'])).toBeNull();
  });

  // D-s §5, G11 and RD-9: week 3 is wall-clock anchored; postponement is
  // absence of resolution. One quiet entry until resolved, then none.
  it('should retain the due scenario without creating a second reminder', () => {
    vi.setSystemTime(new Date('2026-08-16T09:00:00Z'));
    const early = renderHome();
    expect(renderedRoutes()).toEqual(
      ['/goals/new', ...continuityRoutes].map((route) => `/en${route}`)
    );
    early.unmount();

    vi.setSystemTime(new Date('2026-08-17T09:00:00Z'));
    const due = renderHome();
    const routes = ['/goals/new', '/practice-event', ...continuityRoutes];
    const expected = routes.map((route) => `/en${route}`);
    expect(renderedRoutes()).toEqual(expected);
    expect(screen.getByText(M['home.eventNote'])).toBeTruthy();
    due.unmount();

    vi.setSystemTime(new Date('2026-10-12T09:00:00Z'));
    const postponed = renderHome();
    expect(renderedRoutes()).toEqual(expected);
    expect(screen.getByText(M['home.eventNote'])).toBeTruthy();
    postponed.unmount();

    expect(
      resolveSimulatedExpense({
        eventInstanceId: 'unexpected_expense:w3',
        eventType: 'unexpected_expense',
        amount: 1500,
        via: { path: 'available' },
      })
    ).toEqual({ ok: true });
    renderHome();
    expect(renderedRoutes()).toEqual(
      ['/goals/new', ...continuityRoutes].map((route) => `/en${route}`)
    );
    expect(screen.queryByText(M['home.eventTitle'])).toBeNull();
  });
});

describe('HomeScreen — H1 semantic grouping', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-08-03T09:00:00Z'));
    resetSandbox();
    grantPlayMoney(10_000, 'USD', 'b2c');
  });

  afterEach(() => vi.useRealTimers());

  it.each(SANDBOX_LOCALES)('should group the Goal task and continuity links in %s', (locale) => {
    const messages = getMessages(locale);
    renderHome(locale, messages);

    const goals = screen.getByRole('region', { name: messages['home.goalsTitle'] });
    expect(within(goals).getByText(messages['home.noGoalsTitle'])).toBeTruthy();
    expect(within(goals).getByText(messages['home.noGoalsBody'])).toBeTruthy();
    expect(within(goals).getByRole('link').getAttribute('href')).toBe(`/${locale}/goals/new`);

    const continuity = screen.getByRole('list');
    expect(goals.contains(continuity)).toBe(false);
    expect(within(continuity).getAllByRole('listitem')).toHaveLength(4);
    expect(
      within(continuity)
        .getAllByRole('link')
        .map((link) => link.getAttribute('href'))
    ).toEqual(continuityRoutes.map((route) => `/${locale}${route}`));
  });

  it('should retain a due event inside the continuity list when a Goal exists', () => {
    const goalId = createGoal({
      name: 'Trip',
      icon: 'plane',
      targetAmount: 5000,
      horizonMonths: 12,
      fundAmount: 1000,
    });
    vi.setSystemTime(new Date('2026-08-17T09:00:00Z'));
    const messages = getMessages('en');
    renderHome('en', messages);

    const goals = screen.getByRole('region', { name: messages['home.goalsTitle'] });
    const goalList = within(goals).getByRole('list');
    expect(within(goalList).getByRole('link').getAttribute('href')).toBe(`/en/goals/${goalId}`);
    const continuity = screen.getAllByRole('list').find((list) => !goals.contains(list));
    expect(continuity).toBeDefined();
    if (!continuity) throw new Error('Missing continuity list');
    expect(within(continuity).getAllByRole('listitem')).toHaveLength(5);
    expect(
      within(continuity)
        .getAllByRole('link')
        .map((link) => link.getAttribute('href'))
    ).toEqual(['/practice-event', ...continuityRoutes].map((route) => `/en${route}`));
  });
});

it('attaches a session projection to the created goal without starting a strategy', async () => {
  resetSandbox();
  grantPlayMoney(100, 'USD', 'b2c');
  const goalId = createGoal({
    name: 'Lisbon',
    icon: 'plane',
    targetAmount: 500,
    horizonMonths: 12,
    fundAmount: 50,
  });
  const state = getLedgerState();
  const { announceGoal } = await import('@/lib/goalCreationNotice');
  announceGoal(state, { goalId, ratio: 0.82, projected: '410.00', partial: false });
  render(
    <IntlProvider locale="en" messages={getMessages('en')}>
      <HomeScreen locale="en" state={state} />
    </IntlProvider>
  );
  expect(await screen.findByText(/Lisbon created in this session/)).toBeTruthy();
  expect(screen.getByText(/82%/)).toBeTruthy();
  expect(getLedgerState().positions).toHaveLength(0);
});
