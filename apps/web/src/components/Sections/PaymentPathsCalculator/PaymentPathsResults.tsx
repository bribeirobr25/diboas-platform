'use client';

/**
 * The two paths side by side (plan L29 §4): one semantic table, two equal columns, rows grouped as "what it costs" and
 * "where the money comes from". No winner and no colour that means anything; an unknown value says so in words.
 */
import type { SupportedLocale } from '@diboas/i18n/config';
import { formatMoney, type Amount, type FormOutcome, type PathResult } from '@/lib/payment-paths';
import styles from './PaymentPathsCalculator.module.css';

type Result = Extract<FormOutcome, { kind: 'result' }>;

interface Props {
  outcome: Result;
  locale: SupportedLocale;
  t: (key: string, values?: Record<string, string | number>) => string;
}

/** The one neutral sentence on the difference, also what the page announces (never "save" or "better"). */
export function differenceSentence(
  { result, horizon }: Result,
  locale: SupportedLocale,
  t: Props['t']
): string {
  const d = result.difference;
  if (d.basis === 'hidden')
    return t(
      d.reason === 'timingUnresolved' ? 'difference.hiddenTiming' : 'difference.hiddenIncomplete'
    );
  const scope = d.basis === 'fullTerms' ? 'full' : 'period';
  const sign = d.value > 0 ? 'More' : d.value < 0 ? 'Less' : 'Same';
  return t(`difference.${scope}${sign}`, {
    amount: formatMoney(Math.abs(d.value), locale, result.currency),
    month: horizon,
  });
}

export function PaymentPathsResults({ outcome, locale, t }: Props) {
  const { result, input, horizon, months } = outcome;
  const money = (hundredths: number) => formatMoney(hundredths, locale, result.currency);
  const cell = (a: Amount | null) =>
    a === null
      ? t('output.shortCell')
      : a.state === 'known'
        ? money(a.value)
        : t('output.unknownCell');
  const debt = input.mode === 'debt';
  const labels = { now: t('output.now'), overTime: t('output.later') };

  const monthly = (path: 'now' | 'overTime') => {
    const p = input[path].payment;
    if (path === 'now') return t('output.none');
    if (p.state !== 'known') return t('output.unknownCell');
    return months === null
      ? t('output.perMonth', { amount: money(p.value) })
      : t('output.monthlyTimes', { amount: money(p.value), count: months });
  };

  const rows: { group: 'cost' | 'money'; label: string; now: string; overTime: string }[] = [
    {
      group: 'cost',
      label: t('output.costThrough', { month: horizon }),
      now: cell(result.now.costToHorizon),
      overTime: cell(result.overTime.costToHorizon),
    },
    {
      group: 'cost',
      label: t('output.full'),
      now: cell(result.now.fullTotal),
      overTime: cell(result.overTime.fullTotal),
    },
    {
      group: 'cost',
      label: t('output.today'),
      now: cell(result.now.paidToday),
      overTime: cell(result.overTime.paidToday),
    },
    {
      group: 'cost',
      label: t('output.monthly'),
      now: monthly('now'),
      overTime: monthly('overTime'),
    },
    {
      group: 'money',
      label: t('output.leftToday'),
      now: cell(result.now.leftToday),
      overTime: cell(result.overTime.leftToday),
    },
    {
      group: 'money',
      label: t('output.income'),
      now: cell(result.now.incomeUsed),
      overTime: cell(result.overTime.incomeUsed),
    },
    {
      group: 'money',
      label: t('output.leftAtH'),
      now: cell(result.now.leftAtHorizon),
      overTime: cell(result.overTime.leftAtHorizon),
    },
  ];
  if (debt)
    rows.push({
      group: 'money',
      label: t('output.debt'),
      now: cell(result.now.debtLeft),
      overTime: cell(result.overTime.debtLeft),
    });

  const difference = differenceSentence(outcome, locale, t);

  const gapNote = (path: 'now' | 'overTime', r: PathResult) => {
    const gap = r.firstShortfall;
    if (!gap) return null;
    const text =
      gap.month === 0
        ? t('output.gapNow', { amount: money(gap.gap) })
        : t('output.gapMonth', { amount: money(gap.gap), month: gap.month });
    return `${labels[path]}: ${text}`;
  };
  const notes = [
    gapNote('now', result.now),
    gapNote('overTime', result.overTime),
    debt && (result.now.firstShortfall || result.overTime.firstShortfall) ? t('debt.advice') : null,
    result.now.flags.timingUnresolved || result.overTime.flags.timingUnresolved
      ? t('output.knownTiming')
      : null,
    result.overTime.fullTotal.state !== 'known'
      ? t(debt ? 'output.noFull' : 'output.noFullPurchase')
      : null,
    t('output.balanceNote'),
    t('output.approx'),
  ].filter((n): n is string => n !== null);

  const group = (g: 'cost' | 'money') => (
    <tbody key={g} role="rowgroup">
      <tr role="row">
        <th scope="rowgroup" role="rowheader" colSpan={3} className={styles.groupHeader}>
          {t(g === 'cost' ? 'output.groupCost' : 'output.groupMoney')}
        </th>
      </tr>
      {rows
        .filter((r) => r.group === g)
        .map((r) => (
          <tr key={r.label} role="row">
            <th scope="row" role="rowheader" className={styles.rowHeader}>
              {r.label}
            </th>
            <td role="cell" data-label={labels.now}>
              {r.now}
            </td>
            <td role="cell" data-label={labels.overTime}>
              {r.overTime}
            </td>
          </tr>
        ))}
    </tbody>
  );

  return (
    <div className={styles.results}>
      <p className={styles.period}>
        {t('output.period', { month: horizon, currency: result.currency })}
      </p>
      <table className={styles.table} role="table">
        <caption className={styles.caption}>{t('output.title')}</caption>
        <thead role="rowgroup">
          <tr role="row">
            <td role="cell" />
            <th scope="col" role="columnheader">
              {labels.now}
            </th>
            <th scope="col" role="columnheader">
              {labels.overTime}
            </th>
          </tr>
        </thead>
        {group('cost')}
        {group('money')}
      </table>
      <p className={styles.difference}>{difference}</p>
      <ul className={styles.notes}>
        {notes.map((n) => (
          <li key={n}>{n}</li>
        ))}
      </ul>
    </div>
  );
}
