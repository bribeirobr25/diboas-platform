'use client';

/**
 * Currency Depreciation Calculator (Tier-2 tool, 6D.3).
 *
 * **FX-16 adoption (2026-05-26, Bar D1+D8):** picker expanded from 3 (USD/BRL/EUR)
 * to 17 currencies (USD + 16 from `docs/tools/usd_fx_projection_model_consolidated.md`
 * §6). ARS/CLP/COP excluded per the FX model's §5 hyperinflation/multi-regime gate.
 *
 * Two modes:
 *   - Forward: compares 3 outcomes for a today-amount held in a non-USD
 *     currency: cash idle, local bank rate, digital dollar at Historical rate.
 *   - Retrospective: shows what an amount in local currency from Jan 2010 was
 *     worth in USD then vs now, using `historicalRateStart` / `historicalRateEnd`
 *     from Phase A. **BRL/EUR only** (D4 — `HistoricalAnchorsData.fxBuckets` is
 *     a closed two-key type; the 14 new currencies have no anchor data).
 *
 * All forward results are measured alike (`5.1185`, founder 2026-12-25): the value in US dollars, written in the local
 * currency at today's exchange rate (`compareInDollars`). Until then the bank and dollar results were future local
 * money, which a falling currency makes larger.
 *
 * Math: `calculateWithCurrencyHedge` and `calculateLumpSum` from market-data
 * formulas. **Forward depreciation rate (FX-16 D1 priority inversion, 2026-05-26):**
 * `resolveHorizonMatchedDepreciation` now consults the calibrated constant
 * `exchangeRates.rates[CURRENCY].annualDepreciation` FIRST and falls back to a
 * monthly-FX horizon-matched CAGR only when the constant is missing. The
 * pre-2026-05-26 policy was inverted ("live FX wins"); D1 corrected the misuse
 * — see `lib/market-data/formulas/horizonMatchedCagr.ts` for full rationale.
 * Retrospective USD-equivalent uses the locked anchor pair from Phase A.
 *
 * **Bank-rate gate (FX-16 D3):** `getBankRateForCurrency` returns `null` for
 * the 14 new currencies (no `LOCALE_CURRENCY` mapping). The bank card hides
 * on null — honest "no card" over fake fallback.
 *
 * For en (USD) where there's no foreign-currency depreciation to model, the
 * tool still works — forward depreciation defaults to 0; retrospective mode's
 * tab disables for USD too (only BRL/EUR have anchor data per D4).
 */

import { useMemo, useState } from 'react';
import { useTranslation } from '@diboas/i18n/client';
import { PRACTICE_APP_URL } from '@/config/practiceApp';
import { useLocale } from '@/components/Providers';
import { useCalculatorAnalytics } from '@/hooks/useCalculatorAnalytics';
import { useResultShare } from '@/hooks/useResultShare';
import { marketDataService, type SupportedLocale } from '@/lib/market-data';
import { formatCurrency, formatNumber } from '@/lib/compound-interest';
import { ResultMoment, type ResultMomentSupportingPoint } from '@/components/Sections/ResultMoment';
import type { DivergenceSeries } from '@/components/UI/DivergenceChart';
import {
  calculateCurrencyDepreciationRetrospective,
  compareInDollars,
  formatRetrospectiveChange,
  formatRetrospectiveNumber,
  CURRENCY_DEPRECIATION_SCENARIO_USD_PERCENT,
  type CurrencyDepreciationOption,
} from '@/lib/currency-depreciation';
import { CURRENCY_BUCKET } from '@/lib/currency-depreciation/buckets';
import { CurrencyFields, homeCurrency, useCurrencyFields } from './CurrencyFields';
import styles from './CurrencyDepreciationCalculator.module.css';

const HISTORICAL_RATE = CURRENCY_DEPRECIATION_SCENARIO_USD_PERCENT;

/**
 * Retrospective-mode is available only for currencies with a locked historical
 * anchor pair (FX-16 D4). Currently BRL + EUR. Expanding requires sourcing the
 * `historical*` field group + a `HistoricalAnchorsData.fxBuckets` schema change
 * — explicit downstream research work, not part of FX-16 adoption.
 */
const RETROSPECTIVE_AVAILABLE: ReadonlySet<CurrencyDepreciationOption> = new Set(['BRL', 'EUR']);

type Mode = 'forward' | 'retrospective';

export function CurrencyDepreciationCalculator() {
  const intl = useTranslation();
  const { locale } = useLocale();
  const localeKey = (locale ?? 'en') as SupportedLocale;

  const t = (key: string, values?: Record<string, string | number>) =>
    intl.formatMessage({ id: `tools-currency-depreciation.${key}` }, values);
  const tShared = (key: string, values?: Record<string, string | number>) =>
    intl.formatMessage({ id: `tools-shared.${key}` }, values);

  const fields = useCurrencyFields(localeKey, homeCurrency(localeKey));
  const { input: form, currency, amount, years } = fields;
  const [mode, setMode] = useState<Mode>('forward');
  const bucket = CURRENCY_BUCKET[currency];
  const isPeg = bucket === 'peg';
  // FX-16 D4 (2026-05-26): retrospective stays BRL/EUR-only. If the user is in
  // retrospective mode and switches to a currency without anchor data, derive
  // the effective mode as 'forward' so the panel renders correctly — state
  // isn't mutated during render. The retrospective tab is also disabled, so
  // the user can re-enter retrospective by first switching to BRL/EUR.
  const retrospectiveSupported = RETROSPECTIVE_AVAILABLE.has(currency);
  const effectiveMode: Mode =
    mode === 'retrospective' && !retrospectiveSupported ? 'forward' : mode;
  // C32 close (TOOLS_41_DEFECTS_FIX_PLAN.md §5.7, 2026-05-26): named constant
  // for the USD formatting locale instead of hardcoded literal `'en'`. The
  // retrospective cards' USD-equivalent values ARE always USD-denominated
  // (the math converts to dollars), so they should always format under en-US
  // conventions — not the page locale. Forward cards keep `localeKey`. Making
  // this explicit prevents a future "fix" from applying the wrong locale to
  // either branch. (Market lane MP-1a keeps C32: only the rate notes and the
  // loss card below follow the reader's locale, the `5.820` carve-out.)
  const usdLocale: SupportedLocale = 'en';

  const snapshot = marketDataService.getSync();

  const forwardResult = useMemo(
    () =>
      effectiveMode === 'forward'
        ? compareInDollars(
            { amount: form.amount, years: form.years, currency: form.currency },
            snapshot
          )
        : null,
    [effectiveMode, form, snapshot]
  );

  const retrospectiveResult = useMemo(
    () =>
      effectiveMode === 'retrospective'
        ? calculateCurrencyDepreciationRetrospective(
            { amount: form.amount, currency: form.currency },
            snapshot
          )
        : null,
    [effectiveMode, form.amount, form.currency, snapshot]
  );

  // Vintage labels derived from the locked anchor window (Data Vintage P-4/P-6):
  // the "Then/Now (<month year>)" labels, the "<n> years" span, and the
  // methodology footnote must all equal the series' anchor pair — never a
  // hand-typed date in the i18n string. Derived from the snapshot (not the
  // result) so the footnote renders even when the amount input is invalid.
  const retrospectiveVintage = useMemo(() => {
    const rate = snapshot.exchangeRates.rates[form.currency];
    if (!rate?.historicalAnchorStart || !rate?.historicalAnchorEnd) return null;
    const start = new Date(rate.historicalAnchorStart);
    const end = new Date(rate.historicalAnchorEnd);
    const fmt = new Intl.DateTimeFormat(localeKey, {
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    });
    return {
      startMonth: fmt.format(start),
      asOfMonth: fmt.format(end),
      years: Math.round((end.getTime() - start.getTime()) / (365.25 * 24 * 60 * 60 * 1000)),
    };
  }, [snapshot, form.currency, localeKey]);

  // A16/O-1: open + compute analytics, uniform with the CalculatorDefault tools.
  useCalculatorAnalytics(
    'currency-depreciation',
    localeKey,
    forwardResult || retrospectiveResult ? `${effectiveMode}:${JSON.stringify(form)}` : null
  );

  // Derived values for display
  // FX-16 D3 (2026-05-26): `bankRatePercent` is `number | null`. Null means no
  // local bank-rate proxy exists (the 14 new currencies); the bank card hides.
  const bankRate = forwardResult?.bankRatePercent ?? null;
  const depreciation = forwardResult?.depreciation ?? 0;

  // Result-moment share (Phase 3). The hero figure is the diBoaS digital-dollar
  // outcome — shared as a branded OG card in the holder's locale currency, no
  // PII. Hook is called unconditionally (rules-of-hooks); the share control is
  // only surfaced inside the forward-result block below.
  const dollarValue = forwardResult?.dollar ?? 0;
  // Format in the SELECTED (picker) currency — the figures are denominated in
  // `form.currency` (the amount is entered in it), not the locale currency. The
  // `opts.currency` override keeps the locale's number conventions while showing
  // the right symbol/code, so the on-page figures, the chart, and the share card
  // all agree even when the user compares a non-locale currency.
  const fmtMoney = (n: number) =>
    formatCurrency(n, localeKey, { currency, maximumFractionDigits: 0 });
  const resultShare = useResultShare({
    toolKey: 'currency-depreciation',
    value: dollarValue,
    currency,
    years: form.years,
    locale: localeKey,
    shareText: t('resultMoment.shareText', {
      value: fmtMoney(dollarValue),
      currency,
      years: form.years,
    }),
    shareTitle: tShared('resultMoment.shareTitle'),
  });

  const oneDecimal = (value: number) =>
    formatNumber(value, localeKey, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const isUsd = currency === 'USD';
  const showYearsInput = effectiveMode === 'forward';
  // Until then the results keep their place but are not shown: they are not for what the field says.
  const isWaiting = amount.isOpen || (showYearsInput && years.isOpen);
  // FX-16 D6 (2026-05-26): single neutral copy that reads naturally for all 3
  // FX directions (positive-FX/erosion, negative-FX/strengthening, peg/no-drift).
  // The bucket informs the dep-source note framing; the cash card uses one key.
  // Pegs don't need the depreciation-source explainer (FX = 0 by policy is
  // simpler to state than the difference between an assumed change and an anchor pair).
  const showDepSourceNote = !isUsd && !isPeg;

  return (
    <div className={styles.calculator}>
      <div className={styles.modeToggle} role="tablist" aria-label={t('mode.ariaLabel')}>
        <button
          type="button"
          role="tab"
          aria-selected={effectiveMode === 'forward'}
          className={`${styles.modeButton} ${effectiveMode === 'forward' ? styles.modeButtonActive : ''}`}
          onClick={() => setMode('forward')}
        >
          {t('mode.forward')}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={effectiveMode === 'retrospective'}
          aria-disabled={!retrospectiveSupported}
          disabled={!retrospectiveSupported}
          title={!retrospectiveSupported ? t('mode.retrospectiveDisabledTooltip') : undefined}
          className={`${styles.modeButton} ${effectiveMode === 'retrospective' ? styles.modeButtonActive : ''}`}
          onClick={() => retrospectiveSupported && setMode('retrospective')}
        >
          {t('mode.retrospective')}
        </button>
      </div>

      {/* C30 close (TOOLS_41_DEFECTS_FIX_PLAN.md §6, 2026-05-26): for USD users
          the tool collapses (no foreign-currency depreciation to model).
          Instead of a thin "this tool is for non-USD" note, render a stability
          framing card that contextualizes why USD users are already on the
          strong side AND prompts them to switch the selector to BRL/EUR if
          they want to see the comparison. */}
      {isUsd && (
        <div className={styles.usdStabilityCard} role="note">
          <p className={styles.usdStabilityTitle}>{t('output.usdStabilityFramingTitle')}</p>
          <p className={styles.usdStabilityBody}>{t('output.usdStabilityFramingBody')}</p>
        </div>
      )}

      {/* C28 close (TOOLS_41_DEFECTS_FIX_PLAN.md §5.5, 2026-05-26): forward
          mode uses one calibrated yearly change per currency; retrospective
          uses the locked 2010→2026 anchor pair. The two numbers can disagree
          for the same currency — this note tells the user the math reason
          rather than letting them silently see different stories. */}
      {showDepSourceNote && effectiveMode === 'forward' && (
        <p className={styles.depSourceNote}>{t('output.depSourceForward')}</p>
      )}
      {showDepSourceNote && effectiveMode === 'retrospective' && retrospectiveVintage && (
        <p className={styles.depSourceNote}>
          {t('output.depSourceRetrospective', {
            currency,
            startMonth: retrospectiveVintage.startMonth,
            asOfMonth: retrospectiveVintage.asOfMonth,
          })}
        </p>
      )}
      {/* FX-16 D6/peg variant: explicit note for pegged currencies (HKD/AED) */}
      {!isUsd && isPeg && effectiveMode === 'forward' && (
        <p className={styles.depSourceNote}>{t('output.depSourcePeg', { currency })}</p>
      )}

      <CurrencyFields
        fields={fields}
        amountLabel={t(
          effectiveMode === 'forward' ? 'inputs.amountLabel' : 'inputs.amountLabel2010',
          { currency }
        )}
        showYears={showYearsInput}
        yearsHelp={
          isUsd
            ? undefined
            : t('inputs.depreciationHelp', { rate: oneDecimal(depreciation * 100), currency })
        }
      />

      {amount.isInvalid ? null : (
        <div className={isWaiting ? styles.outputWaiting : styles.output}>
          {effectiveMode === 'forward' && forwardResult && !isUsd ? (
            <p className={styles.depSourceNote}>{t('contextual.measure', { currency })}</p>
          ) : null}
          {effectiveMode === 'forward' &&
            forwardResult &&
            (() => {
              // Phase 3 result-moment: the forward outcome rendered as a cinematic,
              // shareable artifact. The hero is the diBoaS digital-dollar value; the
              // divergence chart carries the cash/bank/diBoaS comparison (the visual
              // proof), and the cash/bank detail rows keep the honest rate basis.
              // FX-16 D3 honesty preserved: cash hides for USD, the bank line/row
              // hides entirely when no local bank-rate proxy exists.
              const series: DivergenceSeries[] = [];
              const points: ResultMomentSupportingPoint[] = [];
              if (!isUsd) {
                series.push({
                  id: 'cash',
                  label: tShared('resultMoment.chartCash'),
                  values: [form.amount, forwardResult.cash],
                  variant: 'muted',
                });
                points.push({
                  id: 'cash',
                  label: t('output.cashLabel'),
                  value: fmtMoney(forwardResult.cash),
                  note: t('output.cashEvolution', {
                    rate: oneDecimal(depreciation * 100),
                    currency,
                  }),
                  variant: 'muted',
                });
              }
              if (bankRate !== null && forwardResult.bank !== null) {
                series.push({
                  id: 'bank',
                  label: tShared('resultMoment.chartBank'),
                  values: [form.amount, forwardResult.bank],
                  variant: 'muted',
                });
                points.push({
                  id: 'bank',
                  label: t('output.bankLabel'),
                  value: fmtMoney(forwardResult.bank),
                  note: t('output.bankRateNote', {
                    rate: formatNumber(bankRate, localeKey, {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    }),
                  }),
                  variant: 'muted',
                });
              }
              series.push({
                id: 'diboas',
                label: tShared('resultMoment.chartDiboas'),
                values: [form.amount, forwardResult.dollar],
                variant: 'primary',
              });

              return (
                <ResultMoment
                  // USD has no depreciation and no cash line — reframe the moment as
                  // the idle-money/yield story (the US wedge) so it complements the
                  // "USD is stable" framing card instead of contradicting it.
                  eyebrow={isUsd ? t('resultMoment.eyebrowUsd') : t('resultMoment.eyebrow')}
                  headlineValue={forwardResult.dollar}
                  headlineFormatter={fmtMoney}
                  headlineCaption={t('output.diboasLabel')}
                  chart={{
                    series,
                    xCaptions: [
                      tShared('resultMoment.chartStart'),
                      tShared('resultMoment.chartEnd', { years: form.years }),
                    ],
                    formatValue: fmtMoney,
                    ariaLabel: isUsd
                      ? t('resultMoment.chartAriaUsd', { years: form.years })
                      : t('resultMoment.chartAria', { currency, years: form.years }),
                  }}
                  supportingPoints={points}
                  disclaimer={t('output.diboasNote', { rate: HISTORICAL_RATE.toString() })}
                  cta={{
                    // P19 B2: the result card opens the App (play money) instead of the home waitlist.
                    headline: tShared('resultMoment.appCtaHeadline'),
                    body: tShared('resultMoment.appCtaBody'),
                    label: intl.formatMessage({ id: 'common.navigation.openApp' }),
                    href: PRACTICE_APP_URL,
                  }}
                  share={{
                    onShare: resultShare.share,
                    label: tShared('resultMoment.shareButton'),
                    copiedLabel: tShared('resultMoment.shareCopied'),
                    copied: resultShare.copied,
                  }}
                />
              );
            })()}

          {effectiveMode === 'retrospective' && retrospectiveResult && retrospectiveVintage && (
            <div className={styles.resultsGrid}>
              <div className={styles.resultCardCash}>
                <p className={styles.resultLabel}>
                  {t('output.retrospectiveThenLabel', {
                    startMonth: retrospectiveVintage.startMonth,
                  })}
                </p>
                <p className={styles.resultValueMuted}>
                  {formatCurrency(retrospectiveResult.usdValueThen, usdLocale, {
                    maximumFractionDigits: 0,
                  })}
                </p>
                <p className={styles.resultRate}>
                  {t('output.retrospectiveThenNote', {
                    currency,
                    rate: formatRetrospectiveNumber(retrospectiveResult.rateStart, localeKey),
                  })}
                </p>
              </div>
              <div className={styles.resultCardBank}>
                <p className={styles.resultLabel}>
                  {t('output.retrospectiveNowLabel', { asOfMonth: retrospectiveVintage.asOfMonth })}
                </p>
                <p className={styles.resultValueMuted}>
                  {formatCurrency(retrospectiveResult.usdValueNow, usdLocale, {
                    maximumFractionDigits: 0,
                  })}
                </p>
                <p className={styles.resultRate}>
                  {t('output.retrospectiveNowNote', {
                    currency,
                    rate: formatRetrospectiveNumber(retrospectiveResult.rateEnd, localeKey),
                  })}
                </p>
              </div>
              <div className={styles.resultCardDiboas}>
                <p className={styles.resultLabel}>{t('output.retrospectiveLossLabel')}</p>
                <p className={styles.resultValue}>
                  {formatRetrospectiveChange(retrospectiveResult.percentLossInUsdTerms, localeKey)}
                </p>
                <p className={styles.resultRate}>
                  {t('output.retrospectiveLossNote', {
                    currency,
                    cagr: formatRetrospectiveNumber(
                      retrospectiveResult.historicalCagr * 100,
                      localeKey
                    ),
                    years: retrospectiveVintage.years,
                  })}
                </p>
                {/* FX-16 Phase 2 step 4 baseline (2026-05-26): confidence map
                rewritten — ARS/CLP/COP branches deleted (per FX model §5
                hyperinflation exclusion); MXN activated at MEDIUM (currency-pain
                bucket, moderate-volatility). HIGH/MEDIUM split for the full
                16-currency set is deferred to a follow-up sub-PR per M5; that
                sub-PR must cite specific cells from the model §7 divergence
                matrix per assignment (no vibes-based assignments). Today,
                retrospective is only reachable for BRL/EUR (D4), so the
                MEDIUM/HIGH branches are the only paths actually exercised. */}
                {(() => {
                  const confidence: 'HIGH' | 'MEDIUM' | 'LOW' = ['BRL', 'MXN'].includes(currency)
                    ? 'MEDIUM'
                    : 'HIGH';
                  return (
                    <>
                      <span
                        className={`${styles.confidenceBadge} ${
                          confidence === 'HIGH'
                            ? styles.confidenceHigh
                            : confidence === 'MEDIUM'
                              ? styles.confidenceMedium
                              : styles.confidenceLow
                        }`}
                      >
                        {tShared(`confidence.${confidence.toLowerCase()}`)}
                      </span>
                      {confidence === 'MEDIUM' && (
                        <p className={styles.uncertaintyNote}>{t('output.uncertaintyMedium')}</p>
                      )}
                    </>
                  );
                })()}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default CurrencyDepreciationCalculator;
