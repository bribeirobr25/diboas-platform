'use client';

import { useId, useState, type ReactNode } from 'react';
import { useTranslation } from '@diboas/i18n/client';
import type { SupportedLocale } from '@diboas/i18n/config';
import { formatCurrency } from '@/lib/compound-interest';
import { MONEY_JOBS_MODEL, type MoneyJobsPersonalInput } from '@/lib/money-jobs/personalSplit';
import {
  MONEY_JOBS_DEFAULTS,
  MONEY_JOBS_ESSENTIALS_BOUNDS,
  MONEY_JOBS_INCOME_BOUNDS,
  MONEY_JOBS_SAVINGS_BOUNDS,
} from '@/lib/tools';
import { useControlledAmount, type TypedNumber } from '@/lib/tools/useTypedNumber';
import styles from './MoneyJobsCalculator.module.css';

interface AmountFieldProps {
  label: string;
  help?: string;
  amount: TypedNumber;
  /** A slider for the same number. */
  children?: ReactNode;
}

/** One amount as people type it: "2.700" is 2700 where thousands are grouped with a dot (register 5.820). */
export function AmountField({ label, help, amount, children }: AmountFieldProps) {
  const intl = useTranslation();
  const id = useId();
  const explained = amount.isInvalid ? `${id}-error` : help ? `${id}-help` : undefined;
  const input = (
    <input
      id={id}
      type="text"
      inputMode="decimal"
      autoComplete="off"
      {...amount.field}
      aria-invalid={amount.isInvalid || undefined}
      aria-describedby={explained}
      className={styles.numberInput}
    />
  );
  return (
    <div className={styles.field}>
      <label htmlFor={id} className={styles.label}>
        {label}
      </label>
      {children ? (
        <div className={styles.sliderRow}>
          {input}
          {children}
        </div>
      ) : (
        input
      )}
      {amount.isInvalid ? (
        <span id={`${id}-error`} className={styles.fieldError} role="alert">
          {intl.formatMessage({ id: 'tools-shared.inputs.amountInvalid' })}
        </span>
      ) : null}
      {help ? (
        <span id={`${id}-help`} className={styles.help}>
          {help}
        </span>
      ) : null}
    </div>
  );
}

export interface PersonalMonth {
  input: MoneyJobsPersonalInput;
  income: TypedNumber;
  essentials: TypedNumber;
  savings: TypedNumber;
  /** A field is half typed: no result may stand below it. */
  isWaiting: boolean;
}

/**
 * The three amounts of a person's month. Essentials start from the attested share (the personalization hook) and
 * follow the income until the reader touches them; then their number wins ("estimated, adjust to your reality").
 */
export function usePersonalMonth(locale: SupportedLocale): PersonalMonth {
  const defaults = MONEY_JOBS_DEFAULTS.personal;
  const [monthlyIncome, setIncome] = useState<number>(defaults.monthlyIncome[locale]);
  const [ownEssentials, setOwnEssentials] = useState<number | null>(null);
  const [currentSavings, setSavings] = useState<number>(defaults.currentSavings[locale]);
  const monthlyEssentials =
    ownEssentials ?? Math.round(monthlyIncome * MONEY_JOBS_MODEL.essentialsShare[locale]);

  const income = useControlledAmount({
    ...MONEY_JOBS_INCOME_BOUNDS,
    value: monthlyIncome,
    locale,
    onValue: setIncome,
  });
  const essentials = useControlledAmount({
    ...MONEY_JOBS_ESSENTIALS_BOUNDS,
    value: monthlyEssentials,
    locale,
    onValue: setOwnEssentials,
  });
  const savings = useControlledAmount({
    ...MONEY_JOBS_SAVINGS_BOUNDS,
    value: currentSavings,
    locale,
    onValue: setSavings,
  });
  return {
    input: { monthlyIncome, monthlyEssentials, currentSavings, locale },
    income,
    essentials,
    savings,
    isWaiting: income.isWaiting || essentials.isWaiting || savings.isWaiting,
  };
}

export function PersonalInputs({ month }: { month: PersonalMonth }) {
  const intl = useTranslation();
  const t = (key: string) => intl.formatMessage({ id: `tools-money-jobs.inputs.${key}` });
  const { monthlyIncome, monthlyEssentials, locale } = month.input;
  const shown = Math.min(monthlyEssentials, monthlyIncome);
  return (
    <div className={styles.inputsRow}>
      <AmountField label={t('incomeLabel')} amount={month.income} />
      {/* A1: essentials = number field + dual-bound slider. The pre-fill is an estimate, and says so (attestation). */}
      <AmountField
        label={t('essentialsLabel')}
        help={t('essentialsHelp')}
        amount={month.essentials}
      >
        <input
          type="range"
          aria-label={t('essentialsLabel')}
          aria-valuetext={
            month.isWaiting
              ? undefined
              : formatCurrency(shown, locale, { maximumFractionDigits: 0 })
          }
          min={0}
          max={monthlyIncome}
          step={10}
          value={shown}
          onChange={(e) => month.essentials.set(Number(e.target.value))}
          className={styles.range}
        />
      </AmountField>
      <AmountField label={t('savingsLabel')} help={t('savingsHelp')} amount={month.savings} />
    </div>
  );
}
