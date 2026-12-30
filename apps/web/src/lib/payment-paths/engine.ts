/**
 * The pure Payment Paths engine (plan L29 §3, docs #481 §5): no React, browser, analytics, storage, network or
 * market data. Integer hundredths throughout, so nothing is rounded in v1.
 */
import {
  add,
  checkAmount,
  checkMonths,
  isKnown,
  known,
  PaymentPathsError,
  times,
  UNKNOWN,
  type Amount,
  type CurrencyCode,
} from './money';
import {
  CONTRACT,
  type MonthRow,
  type PathInput,
  type PathResult,
  type PaymentPathsInput,
  type PaymentPathsResult,
} from './types';

const value = (a: Amount) => (isKnown(a) ? a.value : null);

function validate(path: PathInput, currency: CurrencyCode, horizon: number, name: string) {
  for (const [what, a] of [
    ['upfront', path.upfront],
    ['payment', path.payment],
  ] as const)
    if (isKnown(a)) checkAmount(a.value, currency, `${name}.${what}`);
  if (path.months === 'unknown') {
    if (!path.repeatsConfirmed)
      throw new PaymentPathsError(
        'contradiction',
        `${name}: unknown number of payments needs the repeat confirmed`
      );
  } else {
    checkMonths(path.months, `${name}.months`, true);
    if (path.months === 0 && value(path.payment) !== 0)
      throw new PaymentPathsError('contradiction', `${name}: a payment needs at least one month`);
  }
  if (path.funding.kind === 'incomePerMonth') {
    checkAmount(path.funding.value, currency, `${name}.funding`);
    const p = value(path.payment);
    if (p !== null && path.funding.value > p)
      throw new PaymentPathsError('contradiction', `${name}: income share above the payment`);
  }
  for (const [i, e] of (path.extras ?? []).entries()) {
    if (isKnown(e.amount)) checkAmount(e.amount.value, currency, `${name}.extras[${i}]`);
    if (e.timing.kind !== 'unknown') checkMonths(e.timing.month, `${name}.extras[${i}].month`);
  }
  if (path.debtEnd?.kind === 'principalOnly' && isKnown(path.debtEnd.balance))
    checkAmount(path.debtEnd.balance.value, currency, `${name}.debtEnd.balance`);
  void horizon;
}

function runPath(
  path: PathInput,
  available: Amount,
  horizon: number,
  mode: 'purchase' | 'debt'
): PathResult {
  const C0 = value(path.upfront);
  const p = value(path.payment);
  const N = path.months === 'unknown' ? horizon : path.months; // unknown: an assumption through the horizon
  const extras = path.extras ?? [];
  const timed = extras.filter((e) => e.timing.kind !== 'unknown');
  const untimed = extras.filter((e) => e.timing.kind === 'unknown').map((e) => e.amount);
  const extrasKnown = extras.every((e) => isKnown(e.amount));
  const timedKnown = timed.every((e) => isKnown(e.amount));
  const extraIn = (t: number) =>
    timed.filter((e) => e.timing.kind !== 'unknown' && e.timing.month === t);
  const paymentIn = (t: number) => (t <= N ? (p ?? 0) : 0);

  // Costs.
  const dated = (upTo: number) => {
    let total = C0 ?? 0;
    for (let t = 1; t <= upTo; t++)
      total = add(total, paymentIn(t), ...extraIn(t).map((e) => value(e.amount) ?? 0));
    return total;
  };
  const costKnown = C0 !== null && p !== null && timedKnown;
  const costToHorizon = costKnown ? known(dated(horizon)) : UNKNOWN;
  const fullTotal =
    costKnown && path.months !== 'unknown' && extrasKnown
      ? known(
          add(
            dated(
              Math.max(N, ...timed.map((e) => (e.timing.kind === 'unknown' ? 0 : e.timing.month)))
            ),
            ...untimed.map((u) => value(u) ?? 0)
          )
        )
      : UNKNOWN;

  // Funding, month by month.
  const f = path.funding;
  const incomeShare = (t: number) => {
    const pay = paymentIn(t);
    const share =
      f.kind === 'income' ? pay : f.kind === 'incomePerMonth' ? (t <= N ? f.value : 0) : 0;
    const extraIncome = extraIn(t)
      .filter((e) => e.fundedBy === 'income')
      .reduce((s, e) => add(s, value(e.amount) ?? 0), 0);
    return add(share, extraIncome);
  };
  const fundingKnown = f.kind !== 'unknown';
  const incomeUsed =
    fundingKnown && costKnown
      ? known(
          Array.from({ length: horizon }, (_, i) => incomeShare(i + 1)).reduce(
            (s, x) => add(s, x),
            0
          )
        )
      : UNKNOWN;

  const timingUnresolved = untimed.some((u) => u.state !== 'excluded');
  const A = value(available);
  let leftToday: Amount | null = UNKNOWN;
  let leftAtHorizon: Amount | null = UNKNOWN;
  let firstShortfall: PathResult['firstShortfall'] = null;
  const series: MonthRow[] = [];
  if (A !== null && C0 !== null) {
    if (C0 > A) {
      firstShortfall = { month: 0, gap: C0 - A };
      leftToday = null;
      leftAtHorizon = null;
    } else {
      leftToday = known(A - C0);
      if (fundingKnown && costKnown && !timingUnresolved) {
        let F = A - C0;
        for (let t = 1; t <= horizon; t++) {
          const due = add(paymentIn(t), ...extraIn(t).map((e) => value(e.amount) ?? 0));
          const fromIncome = incomeShare(t);
          const fromStartingMoney = due - fromIncome;
          if (fromStartingMoney > F) {
            firstShortfall = { month: t, gap: fromStartingMoney - F };
            break;
          }
          F -= fromStartingMoney;
          series.push({ month: t, fromStartingMoney, fromIncome, left: F });
        }
        leftAtHorizon = firstShortfall ? null : known(F);
      }
    }
  }

  // Debt left: never 0 where the path has a gap, and never inferred from what was paid.
  let debtLeft: Amount | null = null;
  if (mode === 'debt') {
    const end = path.debtEnd ?? { kind: 'unknown' };
    const funded = firstShortfall === null && leftAtHorizon !== UNKNOWN && leftAtHorizon !== null;
    if (end.kind === 'settles') {
      debtLeft = funded && N <= horizon && path.months !== 'unknown' ? known(0) : UNKNOWN;
    } else if (
      end.kind === 'principalOnly' &&
      isKnown(end.balance) &&
      p !== null &&
      path.months !== 'unknown'
    ) {
      const scheduled = add(C0 ?? 0, times(p, N));
      if (scheduled > end.balance.value)
        throw new PaymentPathsError('overpayment', 'the payments add up to more than the balance');
      debtLeft = funded
        ? known(end.balance.value - add(C0 ?? 0, times(p, Math.min(N, horizon))))
        : UNKNOWN;
    } else debtLeft = UNKNOWN;
  }

  return {
    paidToday: C0 !== null ? known(C0) : UNKNOWN,
    costToHorizon,
    fullTotal,
    incomeUsed,
    leftToday,
    leftAtHorizon,
    firstShortfall,
    debtLeft,
    untimed,
    series,
    flags: { periodAssumption: path.months === 'unknown', timingUnresolved },
  };
}

/** Compares paying now with paying over time. Throws a typed `PaymentPathsError` on any invalid input. */
export function comparePaths(input: PaymentPathsInput): PaymentPathsResult {
  if (input.contract !== CONTRACT)
    throw new PaymentPathsError('contradiction', 'unknown contract version');
  checkMonths(input.horizon, 'horizon');
  if (isKnown(input.available)) checkAmount(input.available.value, input.currency, 'available');
  validate(input.now, input.currency, input.horizon, 'now');
  validate(input.overTime, input.currency, input.horizon, 'overTime');
  const now = runPath(input.now, input.available, input.horizon, input.mode);
  const overTime = runPath(input.overTime, input.available, input.horizon, input.mode);

  let difference: PaymentPathsResult['difference'];
  const [a, b] = [now.fullTotal, overTime.fullTotal];
  if (isKnown(a) && isKnown(b)) difference = { basis: 'fullTerms', value: b.value - a.value };
  else if (now.flags.timingUnresolved || overTime.flags.timingUnresolved)
    difference = { basis: 'hidden', reason: 'timingUnresolved' };
  else if (isKnown(now.costToHorizon) && isKnown(overTime.costToHorizon))
    difference = {
      basis: 'samePeriod',
      value: overTime.costToHorizon.value - now.costToHorizon.value,
    };
  else difference = { basis: 'hidden', reason: 'incomplete' };

  return { contract: CONTRACT, currency: input.currency, now, overTime, difference };
}
