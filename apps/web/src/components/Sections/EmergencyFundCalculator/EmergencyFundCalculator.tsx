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

import { useId, useMemo, useState, type ChangeEvent } from 'react';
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
import {
  EMERGENCY_FUND_DEFAULTS,
  EMERGENCY_FUND_TARGET_MULTIPLIER_BOUNDS,
  clampInput,
  parseAmountInput,
} from '@/lib/tools';
import { UsdEquivalentBadge } from '@/components/UI';
import { LucideIcon, Info } from '@/components/UI/LucideIcon';
import styles from './EmergencyFundCalculator.module.css';

interface FormState {
  monthlyExpenses: number;
  monthlySavings: number;
  targetMultiplier: number;
}

const AMOUNT_MAX = 1_000_000;

/** The two amounts as typed; the numbers behind them live in `FormState`. */
type AmountField = 'monthlyExpenses' | 'monthlySavings';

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
  const initial = useMemo<FormState>(
    () => ({
      monthlyExpenses: EMERGENCY_FUND_DEFAULTS.monthlyExpenses[localeKey],
      monthlySavings: EMERGENCY_FUND_DEFAULTS.monthlySavings[localeKey],
      targetMultiplier: EMERGENCY_FUND_DEFAULTS.targetMultiplier,
    }),
    [localeKey]
  );

  const [form, setForm] = useState<FormState>(initial);
  const [typed, setTyped] = useState<Partial<Record<AmountField, string>>>({});
  const isUnclear = (field: AmountField) =>
    typed[field] !== undefined && parseAmountInput(typed[field], localeKey) === null;
  // "2.70" on the way to "2.700" is no mistake yet: a field is judged when it is left.
  const [judged, setJudged] = useState<Partial<Record<AmountField, boolean>>>({});
  const isInvalid = (field: AmountField) => isUnclear(field) && judged[field] === true;
  const hasInvalidAmount = isInvalid('monthlyExpenses') || isInvalid('monthlySavings');
  // The months as typed, only while they are not a number between the bounds ("" on the way to "3").
  const [openMonths, setOpenMonths] = useState<string | null>(null);
  // Until then the results keep their place but are not shown: they are not for what the field says.
  const isWaiting =
    isUnclear('monthlyExpenses') || isUnclear('monthlySavings') || openMonths !== null;
  const snapshot = marketDataService.getSync();

  const result = useMemo(
    () =>
      calculateEmergencyFundTimeline(
        {
          monthlyExpenses: form.monthlyExpenses,
          monthlySavings: form.monthlySavings,
          targetMultiplier: form.targetMultiplier,
          locale: localeKey,
        },
        snapshot
      ),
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

  const handleChange = (field: keyof FormState, value: number) =>
    setForm((prev) => {
      if (field === 'targetMultiplier') {
        // C14 close: real clamp matches UI <input min/max>, not the generic
        // 0-1M ceiling that silently accepted out-of-range typos.
        return {
          ...prev,
          targetMultiplier: clampInput(value, EMERGENCY_FUND_TARGET_MULTIPLIER_BOUNDS),
        };
      }
      return { ...prev, [field]: clamp(value, 0, AMOUNT_MAX) };
    });

  const handleAmount = (field: AmountField, text: string) => {
    const amount = parseAmountInput(text, localeKey);
    // Past the ceiling the field shows the ceiling: the result never uses a number nobody sees.
    const shown = amount !== null && amount > AMOUNT_MAX ? String(AMOUNT_MAX) : text;
    setTyped((prev) => ({ ...prev, [field]: shown }));
    if (amount === null) return;
    setJudged((prev) => ({ ...prev, [field]: false }));
    handleChange(field, amount);
  };

  const handleMonths = (text: string) => {
    const digits = text.replace(/\D/g, '').slice(0, 2);
    const inBounds =
      digits !== '' &&
      clampInput(Number(digits), EMERGENCY_FUND_TARGET_MULTIPLIER_BOUNDS) === Number(digits);
    setOpenMonths(inBounds ? null : digits);
    if (inBounds) handleChange('targetMultiplier', Number(digits));
  };

  /** Leaving the field: a number past a bound becomes the bound, an empty field its last number. */
  const settleMonths = () => {
    if (openMonths) handleChange('targetMultiplier', Number(openMonths));
    setOpenMonths(null);
  };

  const amountProps = (field: AmountField, id: string) => ({
    id,
    type: 'text',
    inputMode: 'decimal' as const,
    autoComplete: 'off',
    value: typed[field] ?? String(form[field]),
    onChange: (e: ChangeEvent<HTMLInputElement>) => handleAmount(field, e.target.value),
    onBlur: () => setJudged((prev) => ({ ...prev, [field]: true })),
    className: styles.numberInput,
    'aria-invalid': isInvalid(field) || undefined,
    'aria-describedby': isInvalid(field) ? `${id}-error` : `${id}-help`,
  });

  const amountError = (field: AmountField, id: string) =>
    isInvalid(field) ? (
      <span id={`${id}-error`} className={styles.fieldError} role="alert">
        {t('inputs.amountInvalid')}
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
          <input {...amountProps('monthlyExpenses', `${baseId}-expenses`)} />
          {amountError('monthlyExpenses', `${baseId}-expenses`)}
          <span id={`${baseId}-expenses-help`} className={styles.help}>
            {t('inputs.monthlyExpensesHelp')}
          </span>
        </div>
        <div className={styles.field}>
          <label htmlFor={`${baseId}-savings`} className={styles.label}>
            {t('inputs.monthlySavingsLabel')}
          </label>
          <input {...amountProps('monthlySavings', `${baseId}-savings`)} />
          {amountError('monthlySavings', `${baseId}-savings`)}
          <span id={`${baseId}-savings-help`} className={styles.help}>
            {t('inputs.monthlySavingsHelp')}
            {isUnclear('monthlySavings') ? null : (
              <UsdEquivalentBadge
                amount={form.monthlySavings}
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
          <input
            id={`${baseId}-multiplier`}
            type="text"
            inputMode="numeric"
            autoComplete="off"
            value={openMonths ?? String(form.targetMultiplier)}
            onChange={(e) => handleMonths(e.target.value)}
            onBlur={settleMonths}
            className={styles.numberInput}
          />
          <span className={styles.help}>{t('inputs.targetMultiplierHelp')}</span>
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

function clamp(n: number, min: number, max: number): number {
  if (!Number.isFinite(n)) return min;
  return Math.min(Math.max(n, min), max);
}

export default EmergencyFundCalculator;
