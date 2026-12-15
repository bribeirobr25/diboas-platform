'use client';

import { useMemo, useState, useRef } from 'react';
import { useRouter } from 'next/navigation';
import Decimal from 'decimal.js';
import { FormattedMessage, useIntl } from 'react-intl';
import { GOAL_ICONS, GOAL_NAME_MAX_LENGTH, validateGoalDraft } from '@diboas/investing';
import type { SandboxLocale } from '@/i18n/config';
import { CURRENCY_SYMBOL } from '@/i18n/config';
import { useLedger } from '@/hooks/useLedger';
import { useFormatters } from '@/hooks/useFormatters';
import { GoalPlanReview } from './GoalPlanReview';
import { LucideIcon } from './LucideIcon';
import { draftAmount, goalPlan } from '@/view/goalPlan';
import { announceGoal } from '@/lib/goalCreationNotice';
import { createGoal, getLedgerState, flush } from '@/lib/ledgerClient';
import styles from './GoalNewScreen.module.css';

const categories = [GOAL_ICONS[0], GOAL_ICONS[1], GOAL_ICONS[3]] as const;
const MONTHS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
const YEARS_AHEAD = 40; // matches GOAL_HORIZON_MAX_MONTHS (480 = 40y)

export function GoalNewScreen({ locale }: { locale: SandboxLocale }) {
  const intl = useIntl();
  /* "0,00" in pt-BR/de/es, "0.00" in en. It was hardcoded as "0.00", so the
     field sat under a R$ 10.000,00 hint showing a dot decimal — the app
     contradicting its own number format in the same glance. */
  const zeroPlaceholder = intl.formatNumber(0, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  const router = useRouter();
  const state = useLedger();
  // The ledger's currency, never the locale's: a reader who switches locale
  // still holds the currency they were granted, so a locale-derived symbol
  // would prefix the input with "R$" directly above a "US$" balance line.
  const symbol = CURRENCY_SYMBOL[state.currency];
  const { money } = useFormatters(state.currency);

  const now = new Date();
  const nowYear = now.getFullYear();
  const nowMonth = now.getMonth();
  const years = useMemo(
    () => Array.from({ length: YEARS_AHEAD + 1 }, (_, i) => nowYear + i),
    [nowYear]
  );

  const [name, setName] = useState('');
  const [target, setTarget] = useState('');
  const [month, setMonth] = useState<number | ''>('');
  const [year, setYear] = useState<number | ''>('');
  const [fund, setFund] = useState('');
  const [icon, setIcon] = useState<(typeof categories)[number]>(categories[0]);
  const [monthly, setMonthly] = useState('');
  const [step, setStep] = useState(1);
  const [failure, setFailure] = useState('');
  const guard = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const edit = (v: number) =>
    intl.formatNumber(v, { useGrouping: false, maximumFractionDigits: 2 });
  function move(next: number) {
    setStep(next);
    setFailure('');
    heading.current?.focus();
  }
  const [submitted, setSubmitted] = useState(false);

  const available = useMemo(() => new Decimal(state.buckets.working), [state.buckets.working]);
  const targetValue = draftAmount(target, locale) || 0;
  const fundValue = draftAmount(fund, locale);
  const horizonSet = month !== '' && year !== '';
  const horizonMonths = horizonSet ? (Number(year) - nowYear) * 12 + (Number(month) - nowMonth) : 0;

  const draftErrors = useMemo(
    () => validateGoalDraft({ name, icon, targetAmount: targetValue, horizonMonths }),
    [name, icon, targetValue, horizonMonths]
  );

  const nameValid = name.trim().length > 0;
  const horizonValid = horizonSet && !draftErrors.includes('horizon_out_of_range');
  const monthlyValue = draftAmount(monthly, locale);
  const plan = goalPlan(targetValue, fundValue, monthlyValue, horizonMonths);
  const fundError = !Number.isFinite(fundValue)
    ? 'goalNew.errorIncompleteFund'
    : fundValue < 0
      ? 'goalNew.errorNegativeFund'
      : fundValue > 0 && !available.gte(fundValue)
        ? 'goalNew.errorFund'
        : null;
  const canSubmit = nameValid && targetValue > 0 && horizonValid && !fundError && !!plan;

  // Errors surface only once the relevant field is touched (no red on untouched).
  const targetError = target !== '' && targetValue <= 0;
  const horizonError = horizonSet && draftErrors.includes('horizon_out_of_range');
  const errors: string[] = [];
  if (step === 3 && !fundError && !plan) errors.push('goalNew.invalidMonthly');
  if (failure) errors.push(failure);
  if (step === 2 && targetError) errors.push('goalNew.errorTarget');
  if (step === 2 && horizonError) errors.push('goalNew.errorHorizon');
  if (step === 3 && fundError) errors.push(fundError);

  function nextHint() {
    if (submitted || errors.length > 0) return null;
    if (!nameValid) return 'goalNew.errorName';
    if (step !== 2) return null;
    if (target === '') return 'goalNew.hintTarget';
    if (month === '' && year === '') return 'goalNew.hintDate';
    if (month === '') return 'goalNew.hintMonth';
    if (year === '') return 'goalNew.hintYear';
    return null;
  }
  const hint = nextHint();
  /* Each message is tied to its field (2026-10-18 lane audit, WCAG 3.3.1/1.3.1): the
     field reports `aria-invalid` and points at its own message, so a screen-reader user
     who lands on it hears what is wrong — not only the one-off alert. */
  const errorDomId = (id: string) => `goalnew-${id.replace('goalNew.', '')}`;
  const invalid = (id: string | null) =>
    id ? { 'aria-invalid': true as const, 'aria-describedby': errorDomId(id) } : {};

  async function submit() {
    if (guard.current) return;
    if (step < 3) {
      move(step + 1);
      return;
    }
    if (!canSubmit || !plan) return;
    const checkDate = new Date();
    if (checkDate.getFullYear() !== nowYear || checkDate.getMonth() !== nowMonth) {
      move(2);
      return;
    }
    const before = getLedgerState();
    if (!new Decimal(before.buckets.working).gte(fundValue)) {
      setFailure('goalNew.errorFund');
      return;
    }
    guard.current = true;
    setSubmitted(true);
    let id: string;
    try {
      id = createGoal({
        name,
        icon,
        targetAmount: targetValue,
        horizonMonths,
        fundAmount: fundValue,
      });
    } catch {
      const unchanged = getLedgerState().goals.length === before.goals.length;
      guard.current = !unchanged;
      setFailure(unchanged ? 'goalNew.retry' : 'goalNew.uncertain');
      setSubmitted(false);
      return;
    }
    // Drain queued writes. Only the current Practice session is acknowledged.
    await flush().catch(() => undefined);
    const session = getLedgerState();
    const created = session.goals.find((g) => g.goalId === id);
    if (!created || before.goals.some((g) => g.goalId === id)) {
      setFailure('goalNew.uncertain');
      setSubmitted(false);
      return;
    }
    announceGoal(session, {
      goalId: id,
      partial: !new Decimal(created.cash).eq(fundValue),
      projected: plan.projected,
      ratio: plan.ratio,
    });
    router.replace('/' + locale);
  }
  if (submitted)
    return (
      <section className={styles.hero} role="status">
        <LucideIcon name={icon} size={36} />
        <h1>
          <FormattedMessage id="goalNew.pending" values={{ name }} />
        </h1>
      </section>
    );
  const disabled =
    step === 1
      ? !nameValid
      : step === 2
        ? !(targetValue > 0 && horizonValid)
        : !canSubmit || failure === 'goalNew.uncertain';
  const monthName = (m: number) => intl.formatDate(new Date(nowYear, m, 1), { month: 'long' });

  return (
    <section className={styles.wrap} aria-labelledby="goalnew-title">
      <header className={styles.head}>
        <progress
          className={styles.progress}
          value={step}
          max={3}
          aria-label={intl.formatMessage({ id: 'goalNew.title' })}
        />
        <h1 ref={heading} tabIndex={-1} id="goalnew-title" className={styles.title}>
          <FormattedMessage
            id={step === 1 ? 'goalNew.title' : step === 2 ? 'goalNew.when' : 'goalNew.review'}
          />
        </h1>
        <p className={styles.subtitle}>
          {step === 1 ? (
            <FormattedMessage id="goalNew.subtitle" />
          ) : (
            <>
              <LucideIcon name={icon} size={20} /> {name}
            </>
          )}
        </p>
      </header>

      {step === 1 && (
        <>
          <div className={styles.hero}>
            <LucideIcon name={icon} size={38} />
            <strong>{name}</strong>
          </div>
          <div className={styles.choices}>
            {categories.map((choice, index) => (
              <button
                type="button"
                key={choice}
                aria-pressed={choice === icon}
                onClick={() => setIcon(choice)}
              >
                <LucideIcon name={choice} size={20} />
                <FormattedMessage
                  id={['goalNew.travel', 'goalNew.house', 'goalNew.study'][index]}
                />
              </button>
            ))}
          </div>
          <div className={styles.field}>
            <label className={styles.label} htmlFor="goal-name">
              <FormattedMessage id="goalNew.nameLabel" />
            </label>
            <input
              id="goal-name"
              className={styles.input}
              value={name}
              maxLength={GOAL_NAME_MAX_LENGTH}
              onChange={(e) => setName(e.target.value)}
              placeholder={intl.formatMessage({ id: 'goalNew.namePlaceholder' })}
            />
          </div>
        </>
      )}
      {step === 2 && (
        <>
          <div className={styles.field}>
            <label className={styles.label} htmlFor="goal-target">
              <FormattedMessage id="goalNew.targetLabel" />
            </label>
            <label className={styles.amountInput}>
              <span className={styles.amountPrefix} aria-hidden>
                {symbol}
              </span>
              <input
                id="goal-target"
                className={styles.amountField}
                type="text"
                inputMode="decimal"
                value={target}
                onChange={(e) => setTarget(e.target.value)}
                {...invalid(targetError ? 'goalNew.errorTarget' : null)}
                placeholder={zeroPlaceholder}
              />
            </label>
          </div>

          <input
            className={styles.progress}
            type="range"
            min={1}
            max={Math.max(20000, targetValue)}
            value={targetValue || 1}
            aria-label={intl.formatMessage({ id: 'goalNew.slider' })}
            aria-valuetext={money(targetValue)}
            onChange={(e) => setTarget(e.target.value)}
          />
          <fieldset className={styles.field}>
            <legend className={styles.label}>
              <FormattedMessage id="goalNew.horizonLabel" />
            </legend>
            <div className={styles.row}>
              <div className={styles.selectField}>
                <span className={styles.subLabel}>
                  <FormattedMessage id="goalNew.monthLabel" />
                </span>
                <select
                  className={styles.select}
                  value={month}
                  onChange={(e) => setMonth(e.target.value === '' ? '' : Number(e.target.value))}
                  aria-label={intl.formatMessage({ id: 'goalNew.monthLabel' })}
                  {...invalid(horizonError ? 'goalNew.errorHorizon' : null)}
                >
                  <option value="">{intl.formatMessage({ id: 'goalNew.monthLabel' })}</option>
                  {MONTHS.map((m) => (
                    <option key={m} value={m}>
                      {monthName(m)}
                    </option>
                  ))}
                </select>
              </div>
              <div className={styles.selectField}>
                <span className={styles.subLabel}>
                  <FormattedMessage id="goalNew.yearLabel" />
                </span>
                <select
                  className={styles.select}
                  value={year}
                  onChange={(e) => setYear(e.target.value === '' ? '' : Number(e.target.value))}
                  aria-label={intl.formatMessage({ id: 'goalNew.yearLabel' })}
                  {...invalid(horizonError ? 'goalNew.errorHorizon' : null)}
                >
                  <option value="">{intl.formatMessage({ id: 'goalNew.yearLabel' })}</option>
                  {years.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </fieldset>
          {horizonValid && (
            <span>
              <FormattedMessage id="goalNew.duration" values={{ months: horizonMonths }} />
            </span>
          )}
        </>
      )}
      {step === 3 && (
        <>
          <strong>
            {money(targetValue)} · {month !== '' && monthName(month)} {year}
          </strong>

          <div className={styles.field}>
            <label className={styles.label} htmlFor="goal-fund">
              <FormattedMessage id="goalNew.startingLabel" />{' '}
              <span className={styles.optional}>
                <FormattedMessage id="goalNew.optional" />
              </span>
            </label>
            <span className={styles.subLabel}>
              <FormattedMessage id="goalNew.startingFrom" />
            </span>
            <label className={styles.amountInput}>
              <span className={styles.amountPrefix} aria-hidden>
                {symbol}
              </span>
              <input
                id="goal-fund"
                className={styles.amountField}
                type="text"
                inputMode="decimal"
                value={fund}
                onChange={(e) => setFund(e.currentTarget.value)}
                {...invalid(fundError)}
                placeholder={zeroPlaceholder}
              />
            </label>
            <p className={styles.hint}>
              <FormattedMessage
                id="goalNew.fundAvailable"
                values={{ amount: money(state.buckets.working) }}
              />
            </p>
          </div>

          <div className={styles.field}>
            <label htmlFor="goal-monthly" className={styles.label}>
              <FormattedMessage id="goalNew.monthly" />
            </label>
            <label className={styles.amountInput}>
              <span aria-hidden="true">{symbol}</span>
              <input
                id="goal-monthly"
                inputMode="decimal"
                className={styles.amountField}
                value={monthly}
                placeholder={zeroPlaceholder}
                onChange={(e) => setMonthly(e.target.value)}
                {...invalid(!plan && !fundError ? 'goalNew.invalidMonthly' : null)}
              />
            </label>
            <span className={styles.hint}>
              <FormattedMessage id="goalNew.simulation" />
            </span>
          </div>
          {plan && (
            <GoalPlanReview
              plan={plan}
              months={horizonMonths}
              currency={state.currency}
              onApply={() => setMonthly(edit(plan.needed))}
            />
          )}
        </>
      )}
      {errors.length > 0 ? (
        <ul className={styles.errors} role="alert">
          {errors.map((id) => (
            <li key={id} id={errorDomId(id)}>
              <FormattedMessage id={id} />
            </li>
          ))}
        </ul>
      ) : null}

      <div className={styles.actions}>
        {step > 1 && failure !== 'goalNew.uncertain' && (
          <button type="button" onClick={() => move(step - 1)}>
            <FormattedMessage id="goalNew.previous" />
          </button>
        )}
        {failure === 'goalNew.uncertain' && (
          <button type="button" onClick={() => router.replace('/' + locale)}>
            <FormattedMessage id="home.goalsTitle" />
          </button>
        )}
        <button
          type="button"
          className={styles.createBtn}
          onClick={submit}
          disabled={disabled}
          aria-describedby={hint ? 'goalnew-hint' : undefined}
        >
          <FormattedMessage id={step === 3 ? 'goalNew.createCta' : 'goalNew.next'} />
        </button>
      </div>
      <div role="status" id="goalnew-hint" className={styles.hint}>
        {hint ? <FormattedMessage id={hint} /> : null}
      </div>
    </section>
  );
}
