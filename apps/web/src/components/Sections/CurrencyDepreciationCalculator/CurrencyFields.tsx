'use client';

/** The fields of Currency Depreciation: the same ones on the tool page and inside a story (docs #415). */
import { useId, useMemo, useState } from 'react';
import { useTranslation } from '@diboas/i18n/client';
import { Select } from '@diboas/ui';
import {
  CURRENCY_DEPRECIATION_OPTIONS,
  type CurrencyDepreciationOption,
} from '@/lib/currency-depreciation';
import { LOCALE_CURRENCY, type SupportedLocale } from '@/lib/market-data';
import {
  CURRENCY_DEPRECIATION_AMOUNT_BOUNDS,
  CURRENCY_DEPRECIATION_DEFAULTS,
  CURRENCY_DEPRECIATION_YEARS_BOUNDS,
} from '@/lib/tools';
import { useTypedAmount, useTypedCount } from '@/lib/tools/useTypedFields';
import styles from './CurrencyDepreciationCalculator.module.css';

export const homeCurrency = (locale: SupportedLocale) =>
  (LOCALE_CURRENCY[locale] ?? 'USD') as CurrencyDepreciationOption;

/** FX-16 D7: the currency of the page's language first, the others by the alphabet. */
const orderedOptions = (home: CurrencyDepreciationOption): CurrencyDepreciationOption[] => [
  home,
  ...CURRENCY_DEPRECIATION_OPTIONS.filter((c) => c !== home).sort(),
];

export function useCurrencyFields(
  locale: SupportedLocale,
  initialCurrency: CurrencyDepreciationOption
) {
  const [currency, setCurrency] = useState(initialCurrency);
  const amount = useTypedAmount(
    CURRENCY_DEPRECIATION_DEFAULTS.amount[locale],
    CURRENCY_DEPRECIATION_AMOUNT_BOUNDS.max,
    locale
  );
  const years = useTypedCount(
    CURRENCY_DEPRECIATION_DEFAULTS.years,
    CURRENCY_DEPRECIATION_YEARS_BOUNDS
  );
  const input = useMemo(
    () => ({ amount: amount.value, years: years.value, currency }),
    [amount.value, years.value, currency]
  );
  return { locale, input, currency, setCurrency, amount, years };
}

interface CurrencyFieldsProps {
  fields: ReturnType<typeof useCurrencyFields>;
  amountLabel: string;
  /** Not in the view of past years, which has its own dates. */
  showYears?: boolean;
  currencyHelp?: string;
  yearsHelp?: string;
}

export function CurrencyFields({
  fields,
  amountLabel,
  showYears = true,
  currencyHelp,
  yearsHelp,
}: CurrencyFieldsProps) {
  const intl = useTranslation();
  const t = (key: string) => intl.formatMessage({ id: `tools-currency-depreciation.${key}` });
  const { locale, currency, setCurrency, amount, years } = fields;
  const options = useMemo(() => orderedOptions(homeCurrency(locale)), [locale]);
  const baseId = useId();
  const currencyId = `${baseId}-currency`;
  const amountId = `${baseId}-amount`;
  const yearsId = `${baseId}-years`;

  return (
    <div className={styles.inputsRow}>
      <div className={styles.field}>
        <label htmlFor={currencyId} className={styles.label}>
          {t('inputs.currencyLabel')}
        </label>
        <Select
          id={currencyId}
          value={currency}
          onChange={(e) => setCurrency(e.target.value as CurrencyDepreciationOption)}
          aria-describedby={currencyHelp ? `${currencyId}-help` : undefined}
        >
          {options.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </Select>
        {currencyHelp ? (
          <span id={`${currencyId}-help`} className={styles.help}>
            {currencyHelp}
          </span>
        ) : null}
      </div>
      <div className={styles.field}>
        <label htmlFor={amountId} className={styles.label}>
          {amountLabel}
        </label>
        <input
          {...amount.inputProps(amountId)}
          aria-describedby={amount.isInvalid ? `${amountId}-error` : undefined}
          className={styles.numberInput}
        />
        {amount.isInvalid ? (
          <span id={`${amountId}-error`} className={styles.fieldError} role="alert">
            {intl.formatMessage({ id: 'tools-shared.inputs.amountInvalid' })}
          </span>
        ) : null}
      </div>
      {showYears ? (
        <div className={styles.field}>
          <label htmlFor={yearsId} className={styles.label}>
            {t('inputs.yearsLabel')}
          </label>
          <input
            {...years.inputProps(yearsId)}
            aria-describedby={yearsHelp ? `${yearsId}-help` : undefined}
            className={styles.numberInput}
          />
          {yearsHelp ? (
            <span id={`${yearsId}-help`} className={styles.help}>
              {yearsHelp}
            </span>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
