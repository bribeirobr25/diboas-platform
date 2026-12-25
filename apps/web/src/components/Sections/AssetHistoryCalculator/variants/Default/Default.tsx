'use client';

/**
 * Asset History Calculator — retrospective tool.
 *
 * Phase E original (2026-05-16): 8 assets × 2 start years × 2 modes = 32 combos.
 * Phase E v2 (TOOLS_IMPROVEMENT.md, 2026-05-23): expanded to 17 start years
 * (2010–2026) via monthly OHLC replay (`calculateAssetHistoryDcaReplay`).
 * Adds PT2 toggle "Returns basis: with dividends / price only" for the 4
 * TR-affected assets (SP500/QQQ/MSCI_WORLD/TLT). Preserves audit M6 calm-framing
 * confidence stratification (BTC 2010–2012 LOW, BTC 2013+ MEDIUM, others HIGH).
 *
 * Math: `calculateAssetHistoryDcaReplay()` / `calculateAssetHistoryLumpSum()`
 * from `lib/asset-history/`, which reads `marketDataService.getMonthlySeries()`.
 * No direct imports from data/*.json outside `lib/market-data/` (§6.10).
 */

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useTranslation } from '@diboas/i18n/client';
import { PRACTICE_APP_URL } from '@/config/practiceApp';
import { Select } from '@diboas/ui';
import { SegmentedControl } from '@/components/UI';
import { LucideIcon, Info } from '@/components/UI/LucideIcon';
import { useLocale } from '@/components/Providers';
import { useCalculatorAnalytics } from '@/hooks/useCalculatorAnalytics';
import {
  calculateAssetHistoryDcaReplay,
  calculateAssetHistoryLumpSum,
  assetHistoryStartYears,
  assetHistoryFirstPartialMonth,
  AssetHistoryDataError,
  type ReturnsBasis,
} from '@/lib/asset-history';
import { marketDataService } from '@/lib/market-data';
import { applicationEventBus, ApplicationEventType } from '@/lib/events/ApplicationEventBus';
import { errorReportingService } from '@/lib/errors/ErrorReportingService';
import { useResultShare } from '@/hooks/useResultShare';
import {
  ASSET_HISTORY_DEFAULTS,
  type AssetHistoryAssetKey,
  type AssetHistoryMode,
  type AssetHistoryStartYear,
} from '@/lib/tools';
import { formatPercent } from '@diboas/format';
import { formatCurrency } from '@/lib/compound-interest';
import { useControlledAmount } from '@/lib/tools/useTypedNumber';
import { ToolNumberField, ToolResults } from '@/components/Sections/ToolNumberField';
import { ResultMoment, type ResultMomentSupportingPoint } from '@/components/Sections/ResultMoment';
import type { DivergenceSeries } from '@/components/UI/DivergenceChart';
import type { SupportedLocale } from '@diboas/i18n/config';
import styles from '../../AssetHistoryCalculator.module.css';

const ASSET_OPTIONS: ReadonlyArray<AssetHistoryAssetKey> = [
  'BTC',
  'SP500',
  'QQQ',
  'MSCI_WORLD',
  'GOLD',
  'TLT',
  'IBOVESPA',
  'DAX',
];

// Phase E v2 (TOOLS_IMPROVEMENT.md): 17-year start-year picker (2010–2026).
// 2010 floors at July (data start) — labeled "2010 (from July)" in UI per Decision BF1.
const START_YEAR_OPTIONS: ReadonlyArray<AssetHistoryStartYear> = [
  2010, 2011, 2012, 2013, 2014, 2015, 2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025,
  2026,
];
const MODE_OPTIONS: ReadonlyArray<AssetHistoryMode> = ['lumpSum', 'monthlyDca'];

// Phase E v2 PT2: only these 4 assets have a meaningful TR / price-only divergence.
// BTC/GOLD have no dividends; IBOVESPA/DAX are native total-return by construction.
const TR_TOGGLE_ASSETS: ReadonlySet<AssetHistoryAssetKey> = new Set([
  'SP500',
  'QQQ',
  'MSCI_WORLD',
  'TLT',
]);

const AMOUNT_MAX = 1_000_000;

interface FormState {
  asset: AssetHistoryAssetKey;
  startYear: AssetHistoryStartYear;
  mode: AssetHistoryMode;
  amount: number;
  returnsBasis: ReturnsBasis;
}

/**
 * Lookup table for the C22 close: maps the `result.startYm.slice(5, 7)` 2-digit
 * month string ("01"–"12") to the i18n key used by `tools-asset-history.startMonth.*`.
 * Hoisted to module scope per CLAUDE.md "Extract default non-primitive values"
 * rule + P9 Performance — recreating this 12-entry record per render burns
 * allocations the function component shouldn't pay (architecture audit V2,
 * 2026-05-26).
 */
const MONTH_KEY_BY_NUMBER: Readonly<Record<string, string>> = {
  '01': 'jan',
  '02': 'feb',
  '03': 'mar',
  '04': 'apr',
  '05': 'may',
  '06': 'jun',
  '07': 'jul',
  '08': 'aug',
  '09': 'sep',
  '10': 'oct',
  '11': 'nov',
  '12': 'dec',
};

export function AssetHistoryCalculatorDefault() {
  const intl = useTranslation();
  const { locale } = useLocale();
  const baseId = useId();
  const localeKey = (locale ?? 'en') as SupportedLocale;

  const t = (key: string, values?: Record<string, string | number>) =>
    intl.formatMessage({ id: `tools-asset-history.${key}` }, values);
  const tShared = (key: string, values?: Record<string, string | number>) =>
    intl.formatMessage({ id: `tools-shared.${key}` }, values);

  const initial = useMemo<FormState>(
    () => ({
      asset: ASSET_HISTORY_DEFAULTS.asset[localeKey],
      startYear: ASSET_HISTORY_DEFAULTS.startYear,
      mode: ASSET_HISTORY_DEFAULTS.mode,
      amount: ASSET_HISTORY_DEFAULTS.contribution[localeKey],
      returnsBasis: 'total_return',
    }),
    [localeKey]
  );
  const [form, setForm] = useState<FormState>(initial);
  const amount = useControlledAmount({
    value: form.amount,
    min: 0,
    max: AMOUNT_MAX,
    locale: localeKey,
    onValue: (value) => setForm((prev) => ({ ...prev, amount: value })),
  });

  // Phase E v2: monthlySeries lazy-loads via the async path. Trigger the load
  // on mount so subsequent sync getSync() inside the calculator has data.
  // C2-S G5 (5.855): the load re-runs when "Try again" bumps `reloadKey` (R-6), and its
  // continuation is guarded by `mounted` (R-2). It settles the same way whether `get()`
  // resolves or (only if its own failure path throws) rejects: the state below then reads
  // what the service holds.
  const [reloadKey, setReloadKey] = useState(0);
  const [seriesLoaded, setSeriesLoaded] = useState(false);
  useEffect(() => {
    let mounted = true;
    const settle = () => {
      if (mounted) setSeriesLoaded(true);
    };
    marketDataService.get().then(settle, settle);
    return () => {
      mounted = false;
    };
  }, [reloadKey]);

  // 5.855 state machinery: whether the visitor has retried (only then is the reload announced),
  // our own errors' reports, a re-render when the retry window passes, and where focus goes after
  // an action's button unmounts.
  const [retried, setRetried] = useState(false);
  // Our own errors are reported once per signature (the error plus the inputs that matter, not
  // the amount), so editing the amount neither re-reports one bug nor flickers its message.
  const [reportedSignature, setReportedSignature] = useState<string | null>(null);
  const reportedSignatureRef = useRef<string | null>(null);
  const [, setRetryTick] = useState(0);
  const pendingFocusRef = useRef<'result' | null>(null);
  const assetRef = useRef<HTMLSelectElement>(null);
  const startYearRef = useRef<HTMLSelectElement>(null);
  const resultRegionRef = useRef<HTMLDivElement>(null);

  // The user's display currency (BRL for pt-BR, EUR for es/de, USD for en).
  // Drives both the calculator's FX-path conversion AND the output formatting
  // below. Replaces the prior asset-driven `currencyLocale` heuristic, which
  // mislabeled cross-currency cases (e.g. pt-BR user viewing SP500 in USD).
  const displayCurrency: 'USD' | 'BRL' | 'EUR' = useMemo(() => {
    if (localeKey === 'pt-BR') return 'BRL';
    if (localeKey === 'es' || localeKey === 'de') return 'EUR';
    return 'USD';
  }, [localeKey]);

  // 5.819: only the years the selected asset's published series covers are offered;
  // a remembered year the new asset does not cover falls back to its first year.
  // Derived during render (no effect): recomputed when the asset or the series load changes.
  const startYearOptions = useMemo(() => {
    if (!seriesLoaded) return START_YEAR_OPTIONS;
    const years = assetHistoryStartYears(form.asset, START_YEAR_OPTIONS);
    return years.length > 0 ? years : START_YEAR_OPTIONS;
  }, [form.asset, seriesLoaded]);
  // 5.856: the first offered year names the month the asset's series starts in, when that
  // is not January (DAX from June 2010, MSCI World from February 2012). Derived during render.
  const firstPartial = useMemo(() => {
    const ym = seriesLoaded ? assetHistoryFirstPartialMonth(form.asset) : null;
    if (!ym) return { year: null as number | null, month: '' };
    const month = new Intl.DateTimeFormat(localeKey, { month: 'long', timeZone: 'UTC' }).format(
      new Date(`${ym}T00:00:00Z`)
    );
    return { year: parseInt(ym.slice(0, 4), 10), month };
  }, [form.asset, seriesLoaded, localeKey]);
  const startYear: AssetHistoryStartYear = startYearOptions.includes(form.startYear)
    ? form.startYear
    : startYearOptions[0];

  // C21 close (2026-05-25): the engine SHOULD only throw AssetHistoryDataError.
  // Any other throw (NaN/TypeError from unexpected data, missing monthlySeries
  // shape, non-positive finalBar.close) used to propagate out of the useMemo
  // into the render path and crash the component with no error boundary. Now:
  // catch widened to return null; useEffect below emits a structured event
  // when an unexpected error is captured. Keeps the useMemo pure
  // (react-hooks/purity) while still routing to applicationEventBus.
  const computed = useMemo<{
    result:
      | ReturnType<typeof calculateAssetHistoryDcaReplay>
      | ReturnType<typeof calculateAssetHistoryLumpSum>
      | null;
    dataError: AssetHistoryDataError | null;
    unexpectedError: Error | null;
  }>(() => {
    if (!seriesLoaded || form.amount <= 0)
      return { result: null, dataError: null, unexpectedError: null };
    try {
      const args = {
        asset: form.asset,
        startYear,
        amount: form.amount,
        returnsBasis: form.returnsBasis,
        displayCurrency,
      };
      const r =
        form.mode === 'lumpSum'
          ? calculateAssetHistoryLumpSum(args)
          : calculateAssetHistoryDcaReplay(args);
      return { result: r, dataError: null, unexpectedError: null };
    } catch (err) {
      if (err instanceof AssetHistoryDataError)
        return { result: null, dataError: err, unexpectedError: null };
      return {
        result: null,
        dataError: null,
        unexpectedError: err instanceof Error ? err : new Error(String(err)),
      };
    }
    // A retry recomputes through `seriesLoaded` (false while it reloads, true when it settles).
  }, [form, startYear, seriesLoaded, displayCurrency]);

  const result = computed.result;

  // A16/O-1: open + compute analytics, uniform with the CalculatorDefault tools.
  // (Separate from the existing CALCULATOR_UNEXPECTED_ERROR telemetry below.)
  // The payload carries the year actually computed (5.819), not a remembered one the asset lacks.
  useCalculatorAnalytics(
    'asset-history',
    localeKey,
    result && !amount.isWaiting ? JSON.stringify({ ...form, startYear }) : null
  );

  const errorSignature = computed.unexpectedError
    ? [
        computed.unexpectedError.name,
        computed.unexpectedError.message,
        form.asset,
        startYear,
        form.mode,
        form.returnsBasis,
        displayCurrency,
      ].join('|')
    : null;

  useEffect(() => {
    if (!computed.unexpectedError || errorSignature === reportedSignatureRef.current) return;
    reportedSignatureRef.current = errorSignature;
    // C21 close (TOOLS_41_DEFECTS_FIX_PLAN.md §1.2): emit BOTH (a) the
    // structured tool-specific event AND (b) Sentry capture via the
    // errorReportingService abstraction. Two channels: applicationEventBus
    // feeds in-app monitoring + future analytics dashboards; Sentry feeds
    // production observability + alerts. CALCULATOR_UNEXPECTED_ERROR is
    // distinct from APPLICATION_ERROR so the tools-suite slice is
    // separable in dashboards (per ApplicationEventType v1.2 split).
    const context = {
      asset: form.asset,
      startYear,
      mode: form.mode,
      returnsBasis: form.returnsBasis,
      displayCurrency,
    };
    applicationEventBus.emit(ApplicationEventType.CALCULATOR_UNEXPECTED_ERROR, {
      domain: 'tools',
      source: 'asset-history',
      timestamp: Date.now(),
      error: computed.unexpectedError,
      severity: 'high',
      context,
    });
    errorReportingService.captureException(computed.unexpectedError, {
      tags: { tool: 'asset-history', domain: 'tools' },
      extra: context,
      level: 'error',
    });
    // 5.855: the "we have been notified" text shows only once the report has gone out. This
    // runs after paint, so the text follows the capture by one render (the achievable order,
    // plan §6.5); a re-render after the capture is the point, hence the state set here, once per
    // signature (the ref).
    setReportedSignature(errorSignature);
  }, [
    errorSignature,
    computed.unexpectedError,
    form.asset,
    startYear,
    form.mode,
    form.returnsBasis,
    displayCurrency,
  ]);

  const handleAsset = (asset: AssetHistoryAssetKey) => setForm((prev) => ({ ...prev, asset }));
  const handleStartYear = (startYear: AssetHistoryStartYear) =>
    setForm((prev) => ({ ...prev, startYear }));
  const handleMode = (mode: AssetHistoryMode) => setForm((prev) => ({ ...prev, mode }));
  const handleReturnsBasis = (returnsBasis: ReturnsBasis) =>
    setForm((prev) => ({ ...prev, returnsBasis }));

  // ---- 5.855: the result's states (W-D plan §4's approved copy only) ----
  const dataError = computed.dataError;
  const retryAt = dataError?.reason === 'not-loaded' ? marketDataService.retryAvailableAt() : null;
  type ViewState =
    | { kind: 'result' | 'empty' | 'loading' | 'notLoaded' | 'retryPaused' | 'ownError' }
    | { kind: 'uncoveredYear'; firstYear: number }
    | { kind: 'noYear' }
    | { kind: 'none' };
  const view: ViewState =
    form.amount <= 0
      ? { kind: 'empty' }
      : !seriesLoaded
        ? { kind: 'loading' }
        : result
          ? { kind: 'result' }
          : computed.unexpectedError
            ? errorSignature === reportedSignature
              ? { kind: 'ownError' }
              : { kind: 'none' }
            : dataError?.reason === 'not-loaded'
              ? retryAt !== null // the plan's map: paused whenever the window is open (G5 audit)
                ? { kind: 'retryPaused' }
                : { kind: 'notLoaded' }
              : dataError?.reason === 'no-year' &&
                  dataError.firstYear !== null &&
                  // Only a year the picker offers: "Start in {firstYear}" must be able to move it.
                  startYearOptions.includes(dataError.firstYear as AssetHistoryStartYear)
                ? { kind: 'uncoveredYear', firstYear: dataError.firstYear }
                : dataError
                  ? { kind: 'noYear' }
                  : { kind: 'none' };

  // While the retry is paused, re-render when the window passes, so the button returns and the
  // live region announces it. The timer is cleared on every change (R-1, R-7).
  useEffect(() => {
    if (retryAt === null) return;
    const timer = setTimeout(
      () => setRetryTick((n) => n + 1),
      Math.max(0, retryAt - Date.now()) + 50
    );
    return () => clearTimeout(timer);
  }, [retryAt]);

  // Focus moves to the result area after an action's button unmounts ("Try again", "Start in
  // {firstYear}"): read after every render, so no state is set in an effect.
  useEffect(() => {
    if (pendingFocusRef.current !== 'result') return;
    pendingFocusRef.current = null;
    resultRegionRef.current?.focus();
  });

  const handleRetry = () => {
    setRetried(true);
    setSeriesLoaded(false);
    setReloadKey((k) => k + 1);
    pendingFocusRef.current = 'result';
  };
  const handleStartInFirstYear = (firstYear: number) => {
    setForm((prev) => ({ ...prev, startYear: firstYear as AssetHistoryStartYear }));
    pendingFocusRef.current = 'result';
  };

  // Currency locale: now driven by the user's display currency (which is in
  // turn driven by the user's locale). For en → 'en' (USD), pt-BR → 'pt-BR' (BRL),
  // es/de → 'de' (EUR). The cross-currency math happens inside the calculator
  // via `displayCurrency` and the historical FX path; the UI just formats the
  // pre-converted result in the user's currency.
  const currencyLocale: SupportedLocale = useMemo(() => {
    if (displayCurrency === 'BRL') return 'pt-BR';
    if (displayCurrency === 'EUR') return 'de';
    return 'en';
  }, [displayCurrency]);

  // Result-moment share (Phase 3). Hero = the terminal value; no `years` passed
  // so the yield-specific OG subline is suppressed (this is historical asset
  // performance, not a diBoaS projection). Hook is unconditional.
  const fmtMoney = (n: number) => formatCurrency(n, currencyLocale, { maximumFractionDigits: 0 });
  const terminalValueForShare = result?.terminalValue ?? 0;
  // Share-card tone: a loss in error red, a LOW-confidence result in neutral —
  // never a green "win". (LOW + DCA suppresses sharing entirely below; this
  // covers the rarer LOW + lump-sum case that still shares a single figure.)
  const shareTone: 'positive' | 'negative' | 'neutral' = !result
    ? 'positive'
    : result.confidence === 'LOW'
      ? 'neutral'
      : result.totalContributed > 0 && result.terminalValue < result.totalContributed
        ? 'negative'
        : 'positive';
  const resultShare = useResultShare({
    toolKey: 'asset-history',
    value: terminalValueForShare,
    currency: displayCurrency,
    locale: localeKey,
    tone: shareTone,
    shareText: t('resultMoment.shareText', { value: fmtMoney(terminalValueForShare) }),
    shareTitle: tShared('resultMoment.shareTitle'),
  });

  const showBasisToggle = TR_TOGGLE_ASSETS.has(form.asset);

  const isDcaResult = result && 'rangeLow' in result && result.rangeLow !== undefined;

  // C22 close (2026-05-25): derive the start-month label from the engine's
  // actual `result.startYm` instead of a hardcoded `startYear === 2010 ? 'jul'`
  // heuristic. Pre-fix, DAX-2010 showed "Jul" while the engine correctly used
  // June; SP500-2010 showed "Jul" while the data starts in July (correct by
  // luck, not design). `result.startYm` is the source of truth.
  const startMonthIso = result ? result.startYm.slice(5, 7) : '01';
  const startMonthKey = MONTH_KEY_BY_NUMBER[startMonthIso] ?? 'jan';

  return (
    <div className={styles.calculator}>
      <div className={styles.inputsRow}>
        <div className={styles.field}>
          <label htmlFor={`${baseId}-asset`} className={styles.label}>
            {t('inputs.assetLabel')}
            <span
              className={styles.tooltip}
              title={t(`inputs.assetDescriptions.${form.asset}`)}
              aria-label={t(`inputs.assetDescriptions.${form.asset}`)}
              role="note"
              tabIndex={0}
            >
              {' '}
              <LucideIcon icon={Info} size="xs" />
            </span>
          </label>
          <Select
            ref={assetRef}
            id={`${baseId}-asset`}
            value={form.asset}
            onChange={(e) => handleAsset(e.target.value as AssetHistoryAssetKey)}
          >
            {ASSET_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>
                {t(`inputs.assetOptions.${opt}`)}
              </option>
            ))}
          </Select>
        </div>
        <div className={styles.field}>
          <label htmlFor={`${baseId}-startYear`} className={styles.label}>
            {t('inputs.startYearLabel')}
          </label>
          <Select
            ref={startYearRef}
            id={`${baseId}-startYear`}
            value={startYear}
            onChange={(e) => handleStartYear(Number(e.target.value) as AssetHistoryStartYear)}
          >
            {startYearOptions.map((y) => (
              <option key={y} value={y}>
                {y === firstPartial.year
                  ? t('inputs.startYearFromLabel', { year: y, month: firstPartial.month })
                  : String(y)}
              </option>
            ))}
          </Select>
        </div>
        <div className={styles.field}>
          {/* UX-36 (F7-F11 review P1-a, 2026-07-10): 2 options — visible, not a dropdown */}
          <span id={`${baseId}-mode-label`} className={styles.label}>
            {t('inputs.modeLabel')}
          </span>
          <SegmentedControl
            ariaLabelledby={`${baseId}-mode-label`}
            value={form.mode}
            onChange={(m) => handleMode(m)}
            options={MODE_OPTIONS.map((m) => ({ value: m, label: t(`inputs.modeOptions.${m}`) }))}
          />
        </div>
        <ToolNumberField
          id={`${baseId}-amount`}
          label={t('inputs.contributionLabel', { mode: form.mode })}
          number={amount}
          classes={styles}
          describedBy={view.kind === 'empty' && !amount.isWaiting ? `${baseId}-empty` : undefined}
        />
        {showBasisToggle && (
          <div className={styles.field}>
            {/* UX-36 (F7-F11 review P1-a, 2026-07-10): binary choice — visible, not a dropdown */}
            <span id={`${baseId}-basis-label`} className={styles.label}>
              {t('inputs.returnsBasisLabel')}
            </span>
            <SegmentedControl
              ariaLabelledby={`${baseId}-basis-label`}
              value={form.returnsBasis}
              onChange={(b) => handleReturnsBasis(b)}
              options={[
                { value: 'total_return', label: t('inputs.returnsBasisOptions.totalReturn') },
                { value: 'price_only', label: t('inputs.returnsBasisOptions.priceOnly') },
              ]}
            />
          </div>
        )}
      </div>

      {/* 5.855: a polite, atomic live region, present (and empty) from the first render; it carries
          state messages only, never the result figure. */}
      <p className="sr-only" aria-live="polite" aria-atomic="true">
        {view.kind === 'empty'
          ? t('states.emptyAmount')
          : view.kind === 'loading'
            ? retried
              ? t('states.loading') // the first load stays silent: the region is empty at first render
              : ''
            : view.kind === 'notLoaded'
              ? t('states.notLoadedTitle')
              : view.kind === 'retryPaused'
                ? t('states.retryPaused')
                : view.kind === 'ownError'
                  ? t('states.ownErrorBody')
                  : view.kind === 'uncoveredYear'
                    ? t('states.uncoveredYearTitle')
                    : view.kind === 'noYear'
                      ? t('states.noYearBody', { asset: t(`inputs.assetOptions.${form.asset}`) })
                      : ''}
      </p>

      <div
        ref={resultRegionRef}
        tabIndex={-1}
        role="region"
        aria-label={t('resultMoment.eyebrow')}
        className={styles.resultRegion}
      >
        <ToolResults isWaiting={amount.isWaiting}>
          {view.kind === 'empty' ? (
            <p id={`${baseId}-empty`} className={styles.stateBody}>
              {t('states.emptyAmount')}
            </p>
          ) : view.kind === 'loading' ? (
            <p className={styles.stateBody}>{t('states.loading')}</p>
          ) : view.kind === 'notLoaded' || view.kind === 'retryPaused' ? (
            <div className={styles.stateCard} data-testid="asset-history-not-loaded">
              <p className={styles.stateHeadline}>{t('states.notLoadedTitle')}</p>
              <p className={styles.stateBody}>
                {t('states.notLoadedBody', {
                  asset: t(`inputs.assetOptions.${form.asset}`),
                  startYear,
                })}
              </p>
              {view.kind === 'retryPaused' ? (
                // announced by the persistent live region above, not a second one
                <p className={styles.stateBody}>{t('states.retryPaused')}</p>
              ) : (
                <button type="button" className={styles.stateAction} onClick={handleRetry}>
                  {t('states.notLoadedAction')}
                </button>
              )}
            </div>
          ) : view.kind === 'ownError' ? (
            <div className={styles.stateCard} data-testid="asset-history-own-error">
              <p className={styles.stateBody}>{t('states.ownErrorBody')}</p>
              <button
                type="button"
                className={styles.stateAction}
                onClick={() => startYearRef.current?.focus()}
              >
                {t('states.ownErrorAction')}
              </button>
            </div>
          ) : view.kind === 'uncoveredYear' ? (
            <div className={styles.stateCard} data-testid="asset-history-uncovered-year">
              <p className={styles.stateHeadline}>{t('states.uncoveredYearTitle')}</p>
              <p className={styles.stateBody}>
                {t('states.uncoveredYearBody', {
                  asset: t(`inputs.assetOptions.${form.asset}`),
                  firstYear: view.firstYear,
                })}
              </p>
              <button
                type="button"
                className={styles.stateAction}
                onClick={() => handleStartInFirstYear(view.firstYear)}
              >
                {t('states.uncoveredYearAction', { firstYear: view.firstYear })}
              </button>
            </div>
          ) : view.kind === 'noYear' ? (
            <div className={styles.stateCard} data-testid="asset-history-no-year">
              <p className={styles.stateBody}>
                {t('states.noYearBody', { asset: t(`inputs.assetOptions.${form.asset}`) })}
              </p>
              <button
                type="button"
                className={styles.stateAction}
                onClick={() => assetRef.current?.focus()}
              >
                {t('states.noYearAction')}
              </button>
            </div>
          ) : null}

          {result &&
            (() => {
              // Retrospective honesty: a loss is rendered in the error tone; a
              // LOW-confidence window is neutral and (for DCA) shows the RANGE as
              // the hero — never a single precise number — per audit M6 calm-framing.
              const contributed = result.totalContributed;
              const gainPct = contributed > 0 ? (result.terminalValue / contributed - 1) * 100 : 0;
              const gainStr = formatPercent(gainPct / 100, localeKey, {
                minimumFractionDigits: 1,
                maximumFractionDigits: 1,
                signDisplay: 'always',
              });
              const isLowConfidence = result.confidence === 'LOW';
              const isLowDca = isLowConfidence && isDcaResult;
              const tone: 'positive' | 'negative' | 'neutral' = isLowConfidence
                ? 'neutral'
                : gainPct >= 0
                  ? 'positive'
                  : 'negative';
              const assetName = t(`inputs.assetOptions.${form.asset}`);
              const startMonthLabel = t(`output.startMonth.${startMonthKey}`);
              const note = isLowConfidence
                ? t('output.uncertaintyLow')
                : result.confidence === 'MEDIUM'
                  ? t('output.uncertaintyMedium')
                  : t('resultMoment.pastPerformance');
              const disclaimer = `${tShared(`confidence.${result.confidence.toLowerCase()}`)}. ${note}`;
              // P19 B2: the result card opens the App (play money) instead of the home waitlist.
              const cta = {
                headline: tShared('resultMoment.appCtaHeadline'),
                body: tShared('resultMoment.appCtaBody'),
                label: intl.formatMessage({ id: 'common.navigation.openApp' }),
                href: PRACTICE_APP_URL,
              };
              const investedPoint: ResultMomentSupportingPoint = {
                id: 'invested',
                label: t('resultMoment.investedLabel'),
                value: fmtMoney(contributed),
                note:
                  form.mode === 'monthlyDca'
                    ? t('resultMoment.contributedMonths', { months: result.months })
                    : undefined,
                variant: 'muted',
              };

              // LOW + DCA: the outcome is a wide range, so it leads with the range
              // (no count-up point, no chart implying a single path, no shareable
              // single-number card). The range IS the headline.
              if (isLowDca) {
                return (
                  <ResultMoment
                    eyebrow={t('resultMoment.eyebrow')}
                    headlineValue={result.terminalValue}
                    headlineFormatter={fmtMoney}
                    headlineTone="neutral"
                    headlineOverride={`${fmtMoney(result.rangeLow!)} – ${fmtMoney(result.rangeHigh!)}`}
                    headlineCaption={`${assetName} · ${startMonthLabel} ${startYear}`}
                    supportingPoints={[investedPoint]}
                    disclaimer={disclaimer}
                    cta={cta}
                  />
                );
              }

              const series: DivergenceSeries[] = [
                {
                  id: 'invested',
                  label: tShared('resultMoment.chartInvested'),
                  values: [contributed, contributed],
                  variant: 'muted',
                },
                {
                  id: 'value',
                  label: tShared('resultMoment.chartValue'),
                  values: [contributed, result.terminalValue],
                  variant: 'primary',
                },
              ];
              const points: ResultMomentSupportingPoint[] = [investedPoint];
              if (isDcaResult) {
                points.push({
                  id: 'range',
                  label: t('resultMoment.rangeLabel'),
                  value: `${fmtMoney(result.rangeLow!)} – ${fmtMoney(result.rangeHigh!)}`,
                  variant: 'muted',
                });
              }

              return (
                <ResultMoment
                  eyebrow={t('resultMoment.eyebrow')}
                  headlineValue={result.terminalValue}
                  headlineFormatter={fmtMoney}
                  headlineTone={tone}
                  headlineCaption={t('resultMoment.heroCaption', {
                    asset: assetName,
                    startMonth: startMonthLabel,
                    startYear,
                    gain: gainStr,
                  })}
                  chart={{
                    series,
                    xCaptions: [`${startMonthLabel} ${startYear}`, t('resultMoment.chartToday')],
                    formatValue: fmtMoney,
                    ariaLabel: t('resultMoment.chartAria', {
                      asset: assetName,
                      startYear,
                    }),
                  }}
                  supportingPoints={points}
                  disclaimer={disclaimer}
                  cta={cta}
                  share={{
                    onShare: resultShare.share,
                    label: tShared('resultMoment.shareButton'),
                    copiedLabel: tShared('resultMoment.shareCopied'),
                    copied: resultShare.copied,
                  }}
                />
              );
            })()}
        </ToolResults>
      </div>
    </div>
  );
}

export default AssetHistoryCalculatorDefault;
