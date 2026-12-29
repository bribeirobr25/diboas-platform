'use client';

/**
 * Emergency Fund Calculator (Tier-1 tool, 6C.3).
 *
 * Phase 2 §2.1 refactor (2026-05-25): all composition logic extracted to
 * `lib/emergency-fund/calculator.ts`. This component is now a thin renderer
 * that:
 *   1. Manages form state.
 *   2. Reads `marketDataService.getSync()` once per render.
 *   3. Delegates math to `calculateEmergencyFundTimeline(input, snapshot)`.
 *   4. Formats the result for display.
 * The split mirrors the compound-interest family pattern. Closes C11.
 */

import { useId, useMemo } from 'react';
import { useTranslation } from '@diboas/i18n/client';
import { useLocale } from '@/components/Providers';
import { useCalculatorAnalytics } from '@/hooks/useCalculatorAnalytics';
import type { SupportedLocale } from '@/lib/market-data';
import { marketDataService } from '@/lib/market-data/service';
import { formatCurrency, formatNumber, formatPercent } from '@/lib/compound-interest';
import {
  EMERGENCY_FUND_SCENARIO_USD_PERCENT,
  calculateEmergencyFundTimeline,
} from '@/lib/emergency-fund';
import { EMERGENCY_FUND_DEFAULTS, EMERGENCY_FUND_TARGET_MULTIPLIER_BOUNDS } from '@/lib/tools';
import { useTypedAmount, useTypedCount } from '@/lib/tools/useTypedFields';
import { UsdEquivalentBadge } from '@/components/UI';
import { LucideIcon, Info } from '@/components/UI/LucideIcon';
import styles from './EmergencyFundCalculator.module.css';

const AMOUNT_MAX = 1_000_000;

interface EmergencyFundCalculatorProps {
  /**
   * `contextual` is the calculator inside a lesson or the Practice app (docs #415): same inputs,
   * same math, but neutral words, two equal cards and the assumptions in plain sight.
   */
  presentation?: 'standard' | 'contextual';
}

export function EmergencyFundCalculator({
  presentation = 'standard',
}: EmergencyFundCalculatorProps = {}) {
  const intl = useTranslation();
  const { locale } = useLocale();
  const baseId = useId();

  const t = (key: string, values?: Record<string, string | number>) =>
    intl.formatMessage({ id: `tools-emergency-fund.${key}` }, values);
  const tShared = (key: string, values?: Record<string, string | number>) =>
    intl.formatMessage({ id: `tools-shared.${key}` }, values);

  const localeKey = (locale ?? 'en') as SupportedLocale;
  const expenses = useTypedAmount(
    EMERGENCY_FUND_DEFAULTS.monthlyExpenses[localeKey],
    AMOUNT_MAX,
    localeKey
  );
  const savings = useTypedAmount(
    EMERGENCY_FUND_DEFAULTS.monthlySavings[localeKey],
    AMOUNT_MAX,
    localeKey
  );
  const months = useTypedCount(
    EMERGENCY_FUND_DEFAULTS.targetMultiplier,
    EMERGENCY_FUND_TARGET_MULTIPLIER_BOUNDS
  );
  const hasInvalidAmount = expenses.isInvalid || savings.isInvalid;
  // Until then the results keep their place but are not shown: they are not for what the field says.
  const isWaiting = expenses.isOpen || savings.isOpen || months.isOpen;
  const form = useMemo(
    () => ({
      monthlyExpenses: expenses.value,
      monthlySavings: savings.value,
      targetMultiplier: months.value,
    }),
    [expenses.value, savings.value, months.value]
  );
  const snapshot = marketDataService.getSync();

  const result = useMemo(
    () => calculateEmergencyFundTimeline({ ...form, locale: localeKey }, snapshot),
    [form, localeKey, snapshot]
  );

  // A16/O-1: open + compute analytics, uniform with the CalculatorDefault tools.
  useCalculatorAnalytics('emergency-fund', localeKey, result ? JSON.stringify(form) : null);

  const target = form.monthlyExpenses * form.targetMultiplier;
  const bankApy = result?.bankApy ?? 0;
  const hedged = result?.hedged ?? false;

  const formatMonths = (m: number | null): string => {
    if (m === null) return t('output.unreachable');
    if (m < 12) return t('output.monthsLabel', { months: m });
    return t('output.yearsLabel', {
      years: formatNumber(m / 12, localeKey, {
        minimumFractionDigits: 1,
        maximumFractionDigits: 1,
      }),
    });
  };

  const showOver30Warning = result?.over30Years ?? false;

  const amountError = (isInvalid: boolean, id: string) =>
    isInvalid ? (
      <span id={`${id}-error`} className={styles.fieldError} role="alert">
        {tShared('inputs.amountInvalid')}
      </span>
    ) : null;

  const contextual = (key: string, values?: Record<string, string | number>) =>
    t(`contextual.${key}`, values);
  const percent = (value: number) => formatPercent(value * 100, localeKey);
  // One sentence for both cards: the model also gives up when inflation is not the reason.
  const contextualMonths = (m: number | null) =>
    m === null ? contextual('noResult') : formatMonths(m);
  // Said in the card it is true for: the other result can be much shorter.
  const contextualOver30 = (m: number | null) =>
    m !== null && m > 360 ? (
      <p className={styles.contextualNote}>{contextual('over30Years')}</p>
    ) : null;
  const contextualResult = (
    <div className={styles.contextual}>
      <p className={styles.targetLine}>
        {t('output.targetLabel', {
          amount: formatCurrency(target, localeKey, { maximumFractionDigits: 0 }),
        })}
      </p>
      {/* Only the results are announced, not the notes, on every change. */}
      <div className={styles.contextual} role="status">
        {target === 0 ? null : result ? (
          <>
            <div className={styles.resultsGrid}>
              <div className={styles.contextualCard}>
                <p className={styles.contextualLabel}>{contextual('returnLabel')}</p>
                <p className={styles.contextualValue}>{contextualMonths(result.diboasMonths)}</p>
                {contextualOver30(result.diboasMonths)}
                <p className={styles.contextualNote}>
                  {contextual(hedged ? 'returnRateUsd' : 'returnRate', {
                    rate: percent(EMERGENCY_FUND_SCENARIO_USD_PERCENT / 100),
                  })}
                </p>
              </div>
              <div className={styles.contextualCard}>
                <p className={styles.contextualLabel}>{contextual('bankLabel')}</p>
                <p className={styles.contextualValue}>{contextualMonths(result.bankMonths)}</p>
                {contextualOver30(result.bankMonths)}
                <p className={styles.contextualNote}>
                  {contextual('bankRate', { rate: percent(result.bankApy) })}
                </p>
              </div>
            </div>
            {result.savedMonths > 0 ? (
              <p className={styles.targetLine}>
                {contextual('difference')}: {formatMonths(result.savedMonths)}
              </p>
            ) : null}
          </>
        ) : (
          <p className={styles.targetLine}>{contextual('noResult')}</p>
        )}
      </div>
      {result && target > 0 ? (
        <>
          <p className={styles.contextualLabel}>{contextual('assumptionsTitle')}</p>
          <ul className={styles.contextualNotes}>
            <li>{contextual('inflationNote', { inflation: percent(result.inflation) })}</li>
            {hedged ? (
              <li>{contextual('currencyNote', { change: percent(result.depreciation) })}</li>
            ) : null}
            <li>{contextual('rateNote')}</li>
          </ul>
        </>
      ) : null}
      <p className={styles.contextualNote}>{contextual('disclaimer')}</p>
    </div>
  );

  const standardResult = (
    <>
      <p className={styles.targetLine}>
        {t('output.targetLabel', {
          amount: formatCurrency(target, localeKey, { maximumFractionDigits: 0 }),
        })}
      </p>

      {result ? (
        <div className={styles.resultsGrid}>
          <div className={styles.resultCardDiboas}>
            <p className={styles.resultLabel}>{t('output.withDiboas')}</p>
            <p className={styles.resultValue}>{formatMonths(result.diboasMonths)}</p>
            <p className={styles.resultRate}>
              {tShared('scenarios.conservative')}
              {hedged ? tShared('scenarios.usdSuffix') : ''}
              <span
                className={styles.tooltip}
                title={tShared('scenarios.conservativeTooltip')}
                aria-label={tShared('scenarios.conservativeTooltip')}
                role="note"
                tabIndex={0}
              >
                {' '}
                <LucideIcon icon={Info} size="xs" />
              </span>
            </p>
          </div>
          <div className={styles.resultCardBank}>
            <p className={styles.resultLabel}>{t('output.withBank')}</p>
            <p className={styles.resultValueMuted}>{formatMonths(result.bankMonths)}</p>
            <p className={styles.resultRate}>
              {/* Reg DD (TILA) terminology — the bank deposit rate is shown as
                  APY in en; non-US locales keep the "(rate%)" form (no APY
                  obligation, English acronym). Crosswalk §5.3. */}
              {tShared('scenarios.bankApyDisplay', {
                label: tShared('scenarios.bank'),
                rate: formatNumber(bankApy * 100, localeKey, {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                }),
              })}
            </p>
          </div>
          {result.savedMonths > 0 && (
            <div className={styles.savedHighlight}>
              <span className={styles.savedLabel}>{t('output.saved')}</span>
              <span className={styles.savedValue}>{formatMonths(result.savedMonths)}</span>
            </div>
          )}
        </div>
      ) : (
        <p className={styles.noResult}>{t('output.noResult')}</p>
      )}

      {showOver30Warning && (
        <p className={styles.warningCallout} role="status">
          {tShared('warnings.over30Years')}
        </p>
      )}
    </>
  );

  return (
    <div className={styles.calculator}>
      <div className={styles.inputsRow}>
        <div className={styles.field}>
          <label htmlFor={`${baseId}-expenses`} className={styles.label}>
            {t('inputs.monthlyExpensesLabel')}
          </label>
          <input {...expenses.inputProps(`${baseId}-expenses`)} className={styles.numberInput} />
          {amountError(expenses.isInvalid, `${baseId}-expenses`)}
          <span id={`${baseId}-expenses-help`} className={styles.help}>
            {t('inputs.monthlyExpensesHelp')}
          </span>
        </div>
        <div className={styles.field}>
          <label htmlFor={`${baseId}-savings`} className={styles.label}>
            {t('inputs.monthlySavingsLabel')}
          </label>
          <input {...savings.inputProps(`${baseId}-savings`)} className={styles.numberInput} />
          {amountError(savings.isInvalid, `${baseId}-savings`)}
          <span id={`${baseId}-savings-help`} className={styles.help}>
            {t('inputs.monthlySavingsHelp')}
            {savings.isOpen ? null : (
              <UsdEquivalentBadge
                amount={savings.value}
                locale={localeKey}
                className={styles.usdEquivalent}
              />
            )}
          </span>
        </div>
        <div className={styles.field}>
          <label htmlFor={`${baseId}-multiplier`} className={styles.label}>
            {t('inputs.targetMultiplierLabel')}
          </label>
          <input {...months.inputProps(`${baseId}-multiplier`)} className={styles.numberInput} />
          <span id={`${baseId}-multiplier-help`} className={styles.help}>
            {t('inputs.targetMultiplierHelp')}
          </span>
        </div>
      </div>

      {hasInvalidAmount ? null : (
        <div className={isWaiting ? styles.outputWaiting : styles.output}>
          {presentation === 'contextual' ? contextualResult : standardResult}
        </div>
      )}
    </div>
  );
}

export default EmergencyFundCalculator;
