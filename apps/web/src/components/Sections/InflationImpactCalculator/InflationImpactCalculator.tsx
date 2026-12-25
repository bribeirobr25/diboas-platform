'use client';

/**
 * Inflation Impact Calculator (Tier-2 tool, 6D.1).
 *
 * Two modes:
 *   - Forward: shows future-value purchasing power of a today-amount given the
 *     locale's 5-year average inflation rate, plus an invested comparison.
 *   - Retrospective (Phase D.1, 2026-05-16): shows what an amount from
 *     January 2010 is worth today, using `cumulativeSince2010` from
 *     `marketDataService.getSync().inflationRates.rates[locale]` (Phase A).
 *
 * `presentation="contextual"` is the calculator inside a lesson or the Practice app (docs #415): only
 * what rising prices do to an amount, without the comparison with investing and without "Since 2010".
 *
 * Math: `purchasingPower(amount, years, inflationRate)` from
 * lib/market-data/formulas/core.ts. Inflation rate per locale flows from
 * `marketDataService.getSync().inflationRates.rates[locale]`.
 */

import { useId, useMemo, useState } from 'react';
import { useTranslation } from '@diboas/i18n/client';
import { SegmentedControl } from '@/components/UI';
import { LucideIcon, Info } from '@/components/UI/LucideIcon';
import { useLocale } from '@/components/Providers';
import { useCalculatorAnalytics } from '@/hooks/useCalculatorAnalytics';
import { LOCALE_CURRENCY, marketDataService, type SupportedLocale } from '@/lib/market-data';
import { selectInflationRate } from '@/lib/market-data/formulas';
import { formatCurrency, formatNumber } from '@/lib/compound-interest';
import {
  calculateInflationImpactForward,
  calculateInflationImpactRetrospective,
  INFLATION_IMPACT_SCENARIO_USD_PERCENT,
} from '@/lib/inflation-impact';
import { INFLATION_IMPACT_DEFAULTS, INFLATION_IMPACT_YEARS_BOUNDS } from '@/lib/tools';
import { useTypedAmount, useTypedCount } from '@/lib/tools/useTypedFields';
import { ContextualResult } from './ContextualResult';
import styles from './InflationImpactCalculator.module.css';

type Mode = 'forward' | 'retrospective';

const AMOUNT_MAX = 1_000_000;
// Beside a person's own plan: a home in reais is more than a million, and a goal there is a few years away.
const CONTEXTUAL_AMOUNT_MAX = 100_000_000;
const CONTEXTUAL_YEARS = 5;
const COUNTRY_OPTIONS: ReadonlyArray<SupportedLocale> = ['en', 'pt-BR', 'es', 'de'];

interface InflationImpactCalculatorProps {
  presentation?: 'standard' | 'contextual';
  /** The country chosen at first; without it, the one of the page's language. */
  initialCountry?: SupportedLocale;
  /** The years at first; without them, 10 on the tool page and 5 in the contextual form. */
  initialYears?: number;
}

export function InflationImpactCalculator({
  presentation = 'standard',
  initialCountry,
  initialYears,
}: InflationImpactCalculatorProps = {}) {
  const intl = useTranslation();
  const { locale } = useLocale();
  const baseId = useId();
  const isContextual = presentation === 'contextual';
  const localeKey = (locale ?? 'en') as SupportedLocale;

  const t = (key: string, values?: Record<string, string | number>) =>
    intl.formatMessage({ id: `tools-inflation-impact.${key}` }, values);
  const tShared = (key: string) => intl.formatMessage({ id: `tools-shared.${key}` });

  const amount = useTypedAmount(
    INFLATION_IMPACT_DEFAULTS.amount[initialCountry ?? localeKey],
    isContextual ? CONTEXTUAL_AMOUNT_MAX : AMOUNT_MAX,
    localeKey
  );
  const years = useTypedCount(
    initialYears ?? (isContextual ? CONTEXTUAL_YEARS : INFLATION_IMPACT_DEFAULTS.years),
    INFLATION_IMPACT_YEARS_BOUNDS
  );
  const [country, setCountry] = useState<SupportedLocale>(initialCountry ?? localeKey);
  const form = useMemo(
    () => ({ amount: amount.value, years: years.value, country }),
    [amount.value, years.value, country]
  );
  const [mode, setMode] = useState<Mode>('forward');

  const snapshot = marketDataService.getSync();

  const forwardResult = useMemo(
    () => (mode === 'forward' ? calculateInflationImpactForward(form, snapshot) : null),
    [mode, form, snapshot]
  );
  // Not read from the result: the rate is the same for an amount of nothing.
  const inflationRate =
    mode === 'forward'
      ? selectInflationRate(country, years.value * 12, snapshot.inflationRates)
      : 0;

  const retrospectiveResult = useMemo(
    () =>
      mode === 'retrospective'
        ? calculateInflationImpactRetrospective(
            { amount: form.amount, country: form.country },
            snapshot
          )
        : null,
    [mode, form.amount, form.country, snapshot]
  );

  // A16/O-1: open + compute analytics, uniform with the CalculatorDefault tools.
  useCalculatorAnalytics(
    'inflation-impact',
    localeKey,
    forwardResult || retrospectiveResult ? `${mode}:${JSON.stringify(form)}` : null,
    // Inside a lesson or a plan nobody counts what a reader tries.
    !isContextual
  );

  // The chosen country's money, written the way the page's language writes numbers.
  const money = (value: number) =>
    formatCurrency(value, localeKey, { currency: LOCALE_CURRENCY[country] });
  // A small or uneven amount keeps its cents: "It costs $0 today" would be untrue for 0.40.
  const hasCents = amount.value < 100 || !Number.isInteger(amount.value);
  const moneyWithCents = (value: number) =>
    formatCurrency(value, localeKey, {
      currency: LOCALE_CURRENCY[country],
      minimumFractionDigits: hasCents ? 2 : 0,
      maximumFractionDigits: hasCents ? 2 : 0,
    });
  const showYearsInput = mode === 'forward';
  // Until then the results keep their place but are not shown: they are not for what the field says.
  const isWaiting = amount.isOpen || (showYearsInput && years.isOpen);
  const amountId = `${baseId}-amount`;
  const yearsId = `${baseId}-years`;

  // Built only where it is shown: the Practice file does not carry its texts.
  const standardResult = isContextual ? null : (
    <>
      {mode === 'forward' && forwardResult && (
        <div className={styles.resultsGrid}>
          <div className={styles.resultCardCash}>
            <p className={styles.resultLabel}>{t('output.ifYouKeepCash')}</p>
            <p className={styles.resultValueMuted}>{money(forwardResult.cashValueReal)}</p>
            <p className={styles.resultRate}>
              {t('output.lostToInflation', {
                amount: money(forwardResult.lostToInflation),
              })}
            </p>
          </div>
          <div className={styles.resultCardInvested}>
            <p className={styles.resultLabel}>{t('output.ifYouInvest')}</p>
            <p className={styles.resultValue}>{money(forwardResult.investedReal)}</p>
            <p className={styles.resultRate}>
              {t('output.investedNote', { rate: INFLATION_IMPACT_SCENARIO_USD_PERCENT.toString() })}
            </p>
          </div>
        </div>
      )}

      {mode === 'retrospective' &&
        retrospectiveResult &&
        (() => {
          // Phase I.1 (2026-05-23): confidence stratification on retrospective.
          // HIGH = stable inflation regime; MEDIUM = pt-BR (variable IPCA over
          // window). LOW reserved for future ARS / hyperinflation locale —
          // `uncertaintyLow` translation key exists in all 4 locales; wire up
          // when ARS is added to SupportedLocale.
          const confidence: 'HIGH' | 'MEDIUM' = form.country === 'pt-BR' ? 'MEDIUM' : 'HIGH';
          return (
            <div className={styles.retrospectiveCard}>
              <p className={styles.resultLabel}>{t('output.retrospectiveLabel')}</p>
              <p className={styles.resultValueMuted}>
                {money(retrospectiveResult.todayPurchasingPower)}
              </p>
              <p className={styles.resultRate}>
                {t('output.retrospectiveDetail', {
                  percent: retrospectiveResult.percentLoss.toFixed(0),
                  lost: money(retrospectiveResult.lostToInflation),
                  cumulative: (retrospectiveResult.cumulative * 100).toFixed(0),
                })}
              </p>
              <span
                className={`${styles.confidenceBadge} ${
                  confidence === 'HIGH' ? styles.confidenceHigh : styles.confidenceMedium
                }`}
              >
                {tShared(`confidence.${confidence.toLowerCase()}`)}
              </span>
              {confidence === 'MEDIUM' && (
                <p className={styles.uncertaintyNote}>{t('output.uncertaintyMedium')}</p>
              )}
            </div>
          );
        })()}
    </>
  );

  return (
    <div className={styles.calculator}>
      {isContextual ? null : (
        <div className={styles.modeToggle} role="tablist" aria-label={t('mode.ariaLabel')}>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'forward'}
            className={`${styles.modeButton} ${mode === 'forward' ? styles.modeButtonActive : ''}`}
            onClick={() => setMode('forward')}
          >
            {t('mode.forward')}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'retrospective'}
            className={`${styles.modeButton} ${mode === 'retrospective' ? styles.modeButtonActive : ''}`}
            onClick={() => setMode('retrospective')}
          >
            {t('mode.retrospective')}
          </button>
        </div>
      )}

      <div className={isContextual ? styles.contextualInputs : styles.inputsRow}>
        <div className={styles.field}>
          <label htmlFor={amountId} className={styles.label}>
            {mode === 'forward' ? t('inputs.amountLabel') : t('inputs.amountLabel2010')}
          </label>
          <input {...amount.inputProps(amountId)} className={styles.numberInput} />
          {amount.isInvalid ? (
            <span id={`${amountId}-error`} className={styles.fieldError} role="alert">
              {tShared('inputs.amountInvalid')}
            </span>
          ) : null}
          <span id={`${amountId}-help`} className={styles.help}>
            {isContextual
              ? t('contextual.amountHelp')
              : mode === 'forward'
                ? t('inputs.amountHelp')
                : t('inputs.amountHelp2010')}
          </span>
        </div>
        {showYearsInput && (
          <div className={styles.field}>
            <label htmlFor={yearsId} className={styles.label}>
              {t('inputs.yearsLabel')}
            </label>
            <input {...years.inputProps(yearsId)} className={styles.numberInput} />
            <span id={`${yearsId}-help`} className={styles.help}>
              {isContextual ? (
                t('contextual.yearsHelp', {
                  min: INFLATION_IMPACT_YEARS_BOUNDS.min,
                  max: INFLATION_IMPACT_YEARS_BOUNDS.max,
                })
              ) : (
                <>
                  {t('inputs.yearsHelp', {
                    rate: formatNumber(inflationRate * 100, localeKey, {
                      minimumFractionDigits: 1,
                      maximumFractionDigits: 1,
                    }),
                  })}{' '}
                  {/* C24 close (TOOLS_41_DEFECTS_FIX_PLAN.md §5.3, 2026-05-26):
                      surface the invisible 24-month boundary where the rate
                      switches from current YoY to 5-year average. The contextual
                      notes say it in plain text. */}
                  <span
                    className={styles.tooltip}
                    title={t('inputs.yearsTooltip')}
                    aria-label={t('inputs.yearsTooltip')}
                    role="note"
                    tabIndex={0}
                  >
                    <LucideIcon icon={Info} size="xs" />
                  </span>
                </>
              )}
            </span>
          </div>
        )}
        <div className={styles.field}>
          {/* UX-36 (F7-F11 review P1-a, 2026-07-10): 4 options — visible, not a dropdown */}
          <span id={`${baseId}-country-label`} className={styles.label}>
            {t('inputs.countryLabel')}
          </span>
          <SegmentedControl
            ariaLabelledby={`${baseId}-country-label`}
            value={country}
            onChange={setCountry}
            options={COUNTRY_OPTIONS.map((opt) => ({
              value: opt,
              label: t(`inputs.countryOptions.${opt}`),
            }))}
          />
          <span className={styles.help}>{t('inputs.countryHelp')}</span>
        </div>
      </div>

      {amount.isInvalid ? null : (
        <div className={isWaiting ? styles.outputWaiting : styles.output}>
          {isContextual ? (
            <ContextualResult
              amount={amount.value}
              years={years.value}
              result={forwardResult}
              locale={localeKey}
              country={country}
              money={moneyWithCents}
            />
          ) : (
            standardResult
          )}
        </div>
      )}
    </div>
  );
}

export default InflationImpactCalculator;
