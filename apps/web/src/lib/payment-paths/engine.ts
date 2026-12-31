/**
 * The pure Payment Paths engine (plan L29 §3, docs #481 §5): no React, browser, analytics, storage, network or
 * market data. Integer hundredths throughout, so nothing is rounded in the comparison. Every input goes through
 * `decodeInput` first, whoever calls.
 */
import { decodeInput } from './decode';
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
  type ExtraCost,
  type MonthRow,
  type PathInput,
  type PathResult,
  type PaymentPathsResult,
} from './types';

const value = (a: Amount) => (isKnown(a) ? a.value : null);
const monthOf = (e: ExtraCost) => (e.timing.kind === 'unknown' ? null : e.timing.month);

function validate(path: PathInput, currency: CurrencyCode, name: string) {
  for (const [what, a] of [
    ['upfront', path.upfront],
    ['payment', path.payment],
  ] as const)
    if (isKnown(a)) checkAmount(a.value, currency, `${name}.${what}`);
  if (path.months !== 'unknown') {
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
    const m = monthOf(e);
    if (m !== null) checkMonths(m, `${name}.extras[${i}].month`);
  }
  if (path.debtEnd?.kind === 'principalOnly') {
    if (isKnown(path.debtEnd.balance))
      checkAmount(path.debtEnd.balance.value, currency, `${name}.debtEnd.balance`);
    // No interest and no fees means no extra costs: an extra on this path is refused, never silently left out of the
    // debt left (Dot's review of #1205).
    if ((path.extras ?? []).some((e) => e.amount.state !== 'excluded'))
      throw new PaymentPathsError(
        'contradiction',
        `${name}: a principal-only debt has no extra costs`
      );
  }
}

function runPath(
  path: PathInput,
  available: Amount,
  horizon: number,
  mode: 'purchase' | 'debt'
): PathResult {
  const C0 = value(path.upfront);
  const p = value(path.payment);
  // Unknown count: an assumption through the horizon only when the repeat is confirmed; otherwise no schedule at all.
  const scheduleUnknown = path.months === 'unknown' && !path.repeatsConfirmed;
  const N = path.months === 'unknown' ? horizon : path.months;
  const all = path.extras ?? [];
  const excluded = all.filter((e) => e.amount.state === 'excluded');
  const counted = all.filter((e) => e.amount.state !== 'excluded');
  const timed = counted.filter((e) => monthOf(e) !== null);
  const untimed = counted.filter((e) => monthOf(e) === null);
  const extraIn = (t: number) => timed.filter((e) => monthOf(e) === t);
  const paymentIn = (t: number) => (t <= N ? (p ?? 0) : 0);
  const extrasDue = (t: number) => extraIn(t).reduce((s, e) => add(s, value(e.amount) ?? 0), 0);

  // Costs. Within the horizon only what falls within it must be known; the full total needs everything.
  const knownToHorizon = timed.every((e) => (monthOf(e) as number) > horizon || isKnown(e.amount));
  const costKnown = C0 !== null && p !== null && !scheduleUnknown && knownToHorizon;
  const dated = (upTo: number) => {
    let total = C0 ?? 0;
    for (let t = 1; t <= upTo; t++) total = add(total, paymentIn(t), extrasDue(t));
    return total;
  };
  const lastMonth = Math.max(N, ...timed.map((e) => monthOf(e) as number));
  const fullKnown =
    C0 !== null &&
    p !== null &&
    path.months !== 'unknown' &&
    counted.every((e) => isKnown(e.amount));
  const costToHorizon = costKnown ? known(dated(horizon)) : UNKNOWN;
  const fullTotal = fullKnown
    ? known(add(dated(lastMonth), ...untimed.map((e) => value(e.amount) ?? 0)))
    : UNKNOWN;

  // Funding, month by month.
  const f = path.funding;
  const incomeShare = (t: number) => {
    const share =
      f.kind === 'income' ? paymentIn(t) : f.kind === 'incomePerMonth' ? (t <= N ? f.value : 0) : 0;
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

  const timingUnresolved = untimed.length > 0;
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
          const fromIncome = incomeShare(t);
          const fromStartingMoney = add(paymentIn(t), extrasDue(t)) - fromIncome;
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

  // Debt left: never 0 where the path has a gap, never before every required payment is made, never inferred.
  let debtLeft: Amount | null = null;
  if (mode === 'debt') {
    const end = path.debtEnd ?? { kind: 'unknown' };
    const funded = firstShortfall === null && leftAtHorizon !== null && isKnown(leftAtHorizon);
    // Every payment of the path falls within the horizon, is known, and nothing is left out or undated.
    const allDueByHorizon =
      path.months !== 'unknown' &&
      N <= horizon &&
      excluded.length === 0 &&
      untimed.length === 0 &&
      timed.every((e) => (monthOf(e) as number) <= horizon && isKnown(e.amount));
    if (end.kind === 'settles') {
      debtLeft = funded && allDueByHorizon ? known(0) : UNKNOWN;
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
    incomeUsed: scheduleUnknown ? UNKNOWN : incomeUsed,
    leftToday,
    leftAtHorizon,
    firstShortfall,
    debtLeft,
    untimed: untimed.map((e) => e.amount),
    excluded,
    series,
    flags: {
      periodAssumption: path.months === 'unknown' && !scheduleUnknown,
      timingUnresolved,
      scheduleUnknown,
      excludesCosts: excluded.length > 0,
    },
  };
}

/**
 * Compares paying now with paying over time. The input is decoded at runtime first (it may come from a bundle);
 * anything invalid is a typed `PaymentPathsError`.
 */
export function comparePaths(raw: unknown): PaymentPathsResult {
  const input = decodeInput(raw);
  checkMonths(input.horizon, 'horizon');
  if (isKnown(input.available)) checkAmount(input.available.value, input.currency, 'available');
  validate(input.now, input.currency, 'now');
  validate(input.overTime, input.currency, 'overTime');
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
