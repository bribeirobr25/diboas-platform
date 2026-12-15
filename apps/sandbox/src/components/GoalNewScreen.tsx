'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import Decimal from 'decimal.js';
import { FormattedMessage, useIntl } from 'react-intl';
import { GOAL_ICONS, GOAL_NAME_MAX_LENGTH, validateGoalDraft } from '@diboas/investing';
import type { SandboxLocale } from '@/i18n/config';
import { CURRENCY_SYMBOL } from '@/i18n/config';
import { useLedger } from '@/hooks/useLedger';
import { useFormatters } from '@/hooks/useFormatters';
import { createGoal } from '@/lib/ledgerClient';
import styles from './GoalNewScreen.module.css';

/** Plain goals get a neutral default icon — the per-type icons arrive with the
 *  challenge-framed goals (D-6); mockup 12 offers no icon picker. */
const DEFAULT_ICON = GOAL_ICONS[0];
const MONTHS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
const YEARS_AHEAD = 40; // matches GOAL_HORIZON_MAX_MONTHS (480 = 40y)

/**
 * Create a goal (G1; mockup 12). The plain, framing-independent creation form
 * (D-6): name -> target amount -> time horizon (month + year) -> optional
 * starting amount from Available -> Create goal. Wired to the built ledger
 * (`createGoal`, emitting GoalCreated + optional GoalFunded); the goal then
 * appears on Home. Strategy entry ("put money to work") is a separate later
 * flow, not folded into creation (the challenge-framed goal-detail + strategy
 * catalog are Phase-2 / D-6). Creating routes to Home (goal-detail G2 deferred).
 */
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
  const [badFundInput, setBadFundInput] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const available = useMemo(() => new Decimal(state.buckets.working), [state.buckets.working]);
  const targetValue = Number(target) || 0;
  const fundValue = Number(fund) || 0;
  const horizonSet = month !== '' && year !== '';
  const horizonMonths = horizonSet ? (Number(year) - nowYear) * 12 + (Number(month) - nowMonth) : 0;

  const draftErrors = useMemo(
    () => validateGoalDraft({ name, icon: DEFAULT_ICON, targetAmount: targetValue, horizonMonths }),
    [name, targetValue, horizonMonths]
  );

  const nameValid = name.trim().length > 0;
  const horizonValid = horizonSet && !draftErrors.includes('horizon_out_of_range');
  // A number input can report an empty value while the user is still typing a sign.
  const fundError = badFundInput
    ? 'goalNew.errorIncompleteFund'
    : fundValue < 0
      ? 'goalNew.errorNegativeFund'
      : fundValue > 0 && !available.gte(fundValue)
        ? 'goalNew.errorFund'
        : null;
  const canSubmit = nameValid && targetValue > 0 && horizonValid && !fundError;

  // Errors surface only once the relevant field is touched (no red on untouched).
  const targetError = target !== '' && targetValue <= 0;
  const horizonError = horizonSet && draftErrors.includes('horizon_out_of_range');
  const errors: string[] = [];
  if (targetError) errors.push('goalNew.errorTarget');
  if (horizonError) errors.push('goalNew.errorHorizon');
  if (fundError) errors.push(fundError);

  function nextHint() {
    if (submitted || errors.length > 0) return null;
    if (!nameValid) return 'goalNew.errorName';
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

  function submit() {
    if (!canSubmit || submitted) return;
    setSubmitted(true);
    createGoal({
      name,
      icon: DEFAULT_ICON,
      targetAmount: targetValue,
      horizonMonths,
      fundAmount: fundValue,
    });
    router.push(`/${locale}`);
  }

  const monthName = (m: number) => intl.formatDate(new Date(nowYear, m, 1), { month: 'long' });

  return (
    <section className={styles.wrap} aria-labelledby="goalnew-title">
      <header className={styles.head}>
        <h1 id="goalnew-title" className={styles.title}>
          <FormattedMessage id="goalNew.title" />
        </h1>
        <p className={styles.subtitle}>
          <FormattedMessage id="goalNew.subtitle" />
        </p>
      </header>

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
            type="number"
            inputMode="decimal"
            min={0}
            value={target}
            onChange={(e) => setTarget(e.target.value)}
            {...invalid(targetError ? 'goalNew.errorTarget' : null)}
            placeholder={zeroPlaceholder}
          />
        </label>
      </div>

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
            type="number"
            inputMode="decimal"
            min={0}
            value={fund}
            onInput={(e) => setBadFundInput(e.currentTarget.validity.badInput)}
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

      {errors.length > 0 ? (
        <ul className={styles.errors} role="alert">
          {errors.map((id) => (
            <li key={id} id={errorDomId(id)}>
              <FormattedMessage id={id} />
            </li>
          ))}
        </ul>
      ) : null}

      <button
        type="button"
        className={styles.createBtn}
        onClick={submit}
        disabled={!canSubmit || submitted}
        aria-describedby={hint ? 'goalnew-hint' : undefined}
      >
        <FormattedMessage id="goalNew.createCta" />
      </button>
      <div role="status" id="goalnew-hint" className={styles.hint}>
        {hint ? <FormattedMessage id={hint} /> : null}
      </div>
    </section>
  );
}
