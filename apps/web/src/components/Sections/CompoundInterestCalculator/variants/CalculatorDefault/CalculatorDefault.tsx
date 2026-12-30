'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from '@diboas/i18n/client';
import { analyticsService } from '@/lib/analytics';
import {
  calculateCompoundProjection,
  calculateCompoundProjectionHedged,
  calculateCompoundProjectionPathDependent,
  CALCULATOR_EVENTS,
  DEBOUNCE_MS,
  formatPercent,
  INPUT_BOUNDS,
  LESSON_DEFAULT_INPUT_BY_LOCALE,
  MAX_RETROSPECTIVE_YEARS,
  type CalculatorInput,
  type CalculatorOutput,
} from '@/lib/compound-interest';
import { isValidLocale, type SupportedLocale } from '@diboas/i18n/config';
import { useControlledAmount, useTypedNumber } from '@/lib/tools/useTypedNumber';
import { LOCALE_CURRENCY } from '@/lib/market-data/constants';
import { isHedgedCurrency, isHedgedDepreciation } from '@/lib/market-data/formulas/hedgePredicate';
import { CalculatorInputs } from './CalculatorInputs';
import { CalculatorOutputs } from './CalculatorOutputs';
import type { ToolKey } from '@/lib/tools';
import styles from './CalculatorDefault.module.css';

interface CalculatorDefaultProps {
  /** The tool page this calculator stands on; sent as `tool_key` with its analytics (L33 A2). */
  toolKey?: ToolKey;
  /** Optional override for the initial state — useful for Storybook. */
  initialInput?: CalculatorInput;
  enableAnalytics?: boolean;
  className?: string;
  /**
   * Which engine variant to use (Phase-7 Q7(a)).
   *   'lesson' (default) — non-hedged, for `/learn/compound-interest`.
   *   'tool' — currency-hedged for non-USD locales, for `/tools/*` pages.
   * The two engines are intentionally separate at the lib layer per R1 discipline.
   */
  engine?: 'lesson' | 'tool';
  /**
   * Phase D.3 (2026-05-16): opt-in retrospective DCA mode for /tools/goal-savings.
   * When `true`, surfaces a "Forward / Retrospective" mode toggle. Toggling on
   * activates `calculateCompoundProjectionPathDependent` (third named engine —
   * separate function per R1 discipline; NOT a `pathDependent: boolean` flag).
   * Default `false`: tool stays smoothed-hedge only.
   */
  enablePathDependent?: boolean;
  /**
   * C6 close (TOOLS_41_DEFECTS_FIX_PLAN.md §4.5, 2026-05-26): see factory prop.
   */
  recurringSliderMax?: number;
  /**
   * `contextual` is the calculator inside a talk or story (docs #415): same inputs, same math, but neutral words,
   * four equal lines and the assumptions in plain sight.
   */
  presentation?: 'standard' | 'contextual';
}

export function CalculatorDefault({
  toolKey,
  initialInput,
  enableAnalytics = true,
  className,
  engine = 'lesson',
  enablePathDependent = false,
  recurringSliderMax,
  presentation = 'standard',
}: CalculatorDefaultProps) {
  const intl = useTranslation();
  const locale: SupportedLocale = isValidLocale(intl.locale) ? intl.locale : 'en';

  const [input, setInput] = useState<CalculatorInput>(
    () => initialInput ?? { ...LESSON_DEFAULT_INPUT_BY_LOCALE[locale], locale }
  );
  const [retrospective, setRetrospective] = useState(false);

  // C7 fix (2026-05-25): clamp `years` to MAX_RETROSPECTIVE_YEARS at the
  // state-setter level whenever retrospective mode is active. This is the
  // single chokepoint every mutation path passes through — the slider, future
  // preset buttons, programmatic test updates. The slider's `max` attribute
  // (via `maxYearsOverride` prop below) is the visible affordance; this
  // setter is the correctness guarantee. Per CTO-board v1.1 M1.
  const setInputClamped = useCallback(
    (next: CalculatorInput | ((prev: CalculatorInput) => CalculatorInput)) => {
      setInput((prev) => {
        const candidate = typeof next === 'function' ? next(prev) : next;
        if (retrospective && candidate.years > MAX_RETROSPECTIVE_YEARS) {
          return { ...candidate, years: MAX_RETROSPECTIVE_YEARS };
        }
        return candidate;
      });
    },
    [retrospective]
  );

  // Event handler — toggling ON clamps years to the bucket coverage cap
  // (path-dependent engine throws if years > 16). Belt-and-braces with the
  // state-setter clamp above; this handles the case where retrospective flips
  // on with years already > 16.
  const handleSetRetrospective = (value: boolean) => {
    setRetrospective(value);
    if (value && input.years > MAX_RETROSPECTIVE_YEARS) {
      setInput((prev) => ({ ...prev, years: MAX_RETROSPECTIVE_YEARS }));
    }
  };

  // Live, synchronous compute for the chart. useMemo keeps this O(1) on each
  // render; the underlying formula is fast enough that debouncing the COMPUTE
  // would add latency without saving CPU.
  const liveOutput: CalculatorOutput = useMemo(() => {
    if (engine === 'tool' && enablePathDependent && retrospective) {
      return calculateCompoundProjectionPathDependent(input);
    }
    if (engine === 'tool') {
      return calculateCompoundProjectionHedged(input);
    }
    return calculateCompoundProjection(input);
  }, [input, engine, enablePathDependent, retrospective]);

  // Debounced *display* state — what the UI actually shows. Smooths out
  // slider drag without holding back the chart's underlying data.
  const [displayedOutput, setDisplayedOutput] = useState<CalculatorOutput>(liveOutput);

  // Debounced analytics — fires only after user has stopped interacting
  const analyticsTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastReportedRef = useRef<string>('');
  useEffect(() => {
    if (!enableAnalytics) return;
    if (analyticsTimer.current) clearTimeout(analyticsTimer.current);
    analyticsTimer.current = setTimeout(() => {
      const fingerprint = `${input.amount}:${input.cadence}:${input.years}:${input.locale}`;
      if (fingerprint === lastReportedRef.current) return;
      lastReportedRef.current = fingerprint;
      // Only which tool, the language and when: never what the person typed (L33 A2, docs #560 and #568).
      // The fingerprint above stays local; it only stops an unchanged result from being sent twice.
      analyticsService.track({
        name: CALCULATOR_EVENTS.COMPUTATION_COMPLETED,
        parameters: calculatorEventParameters(toolKey, input.locale),
      });
    }, DEBOUNCE_MS.analytics);
    return () => {
      if (analyticsTimer.current) clearTimeout(analyticsTimer.current);
    };
  }, [enableAnalytics, input, toolKey]);

  // Fire OPENED once on mount
  const openedFiredRef = useRef(false);
  useEffect(() => {
    if (!enableAnalytics || openedFiredRef.current) return;
    openedFiredRef.current = true;
    analyticsService.track({
      name: CALCULATOR_EVENTS.OPENED,
      parameters: calculatorEventParameters(toolKey, input.locale),
    });
  }, [enableAnalytics, input.locale, toolKey]);

  const amount = useControlledAmount({
    value: input.amount,
    ...INPUT_BOUNDS.amount,
    locale,
    onValue: (value) => setInputClamped((prev) => ({ ...prev, amount: value })),
  });
  const years = useTypedNumber({
    value: input.years,
    min: INPUT_BOUNDS.years.min,
    max: retrospective ? MAX_RETROSPECTIVE_YEARS : INPUT_BOUNDS.years.max,
    read: (text) => (/^\d{1,3}$/.test(text.trim()) ? Number(text) : null),
    format: String,
    onValue: (value) => setInputClamped((prev) => ({ ...prev, years: value })),
    onLeave: 'restore',
  });
  const isWaiting = amount.isWaiting || years.isWaiting;

  // Debounced display update. After a half-typed number the results come back with the new figures, never the old ones.
  const [isStale, setIsStale] = useState(false);
  if (isWaiting && !isStale) setIsStale(true);
  useEffect(() => {
    if (isWaiting) return undefined;
    const t = setTimeout(() => {
      setDisplayedOutput(liveOutput);
      setIsStale(false);
    }, DEBOUNCE_MS.display);
    return () => clearTimeout(t);
  }, [liveOutput, isWaiting]);

  const isContextual = presentation === 'contextual';
  // Inside a talk or story the explanation of the years is text: a mark that needs a mouse helps nobody on a phone.
  const yearsInText = isContextual || engine === 'lesson';
  const yearsNote = intl.formatMessage({ id: 'learn-compound-interest.calculator.yearsTooltip' });
  const contextual = (key: string, values?: Record<string, string>) =>
    intl.formatMessage({ id: `tools-shared.contextual.compound.${key}` }, values);
  const disclaimer = intl.formatMessage({
    id: isContextual
      ? 'tools-shared.contextual.compound.disclaimer'
      : engine === 'lesson'
        ? 'learn.redesign.lessonCalculator.disclaimer'
        : 'common.disclaimers.educationalProjection',
  });
  const lastUpdatedLabel = intl.formatMessage({
    id: isContextual
      ? 'tools-shared.contextual.compound.lastUpdated'
      : engine === 'lesson'
        ? 'learn.redesign.lessonCalculator.lastUpdatedLabel'
        : 'learn-compound-interest.lesson.lastUpdated.label',
  });
  const lastUpdatedDate = intl.formatMessage({
    id: 'learn-compound-interest.lesson.lastUpdated.date',
  });
  const calibrationNote =
    engine === 'lesson'
      ? intl.formatMessage({ id: 'learn-compound-interest.calculator.calibrationNote' })
      : '';

  // Asked for only where the switch is shown: the panels send no texts for it.
  const mode = (key: string) =>
    intl.formatMessage(
      { id: `tools-shared.calculatorMode.${key}` },
      { years: MAX_RETROSPECTIVE_YEARS }
    );

  return (
    <div className={`${styles.calculator} ${className ?? ''}`}>
      {enablePathDependent && (
        <>
          <div className={styles.modeToggle} role="tablist" aria-label={mode('ariaLabel')}>
            <button
              type="button"
              role="tab"
              aria-selected={!retrospective}
              className={`${styles.modeButton} ${!retrospective ? styles.modeButtonActive : ''}`}
              onClick={() => handleSetRetrospective(false)}
            >
              {mode('forward')}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={retrospective}
              className={`${styles.modeButton} ${retrospective ? styles.modeButtonActive : ''}`}
              onClick={() => handleSetRetrospective(true)}
            >
              {mode('retrospective')}
            </button>
          </div>
          {retrospective && <p className={styles.modeHint}>{mode('retrospectiveHint')}</p>}
        </>
      )}
      <CalculatorInputs
        value={input}
        onChange={setInputClamped}
        maxYearsOverride={retrospective ? MAX_RETROSPECTIVE_YEARS : undefined}
        recurringSliderMax={recurringSliderMax}
        hideYearsTooltip={yearsInText}
        amount={amount}
        years={years}
      />
      <div className={isWaiting || isStale ? styles.waiting : undefined}>
        <CalculatorOutputs output={displayedOutput} engine={engine} presentation={presentation} />
      </div>
      {isContextual ? (
        <div className={styles.calibrationNote}>
          <p className={styles.assumptionsTitle}>{contextual('assumptionsTitle')}</p>
          <ul className={styles.assumptions}>
            <li>{contextual('rateNote')}</li>
            <li>{contextual('bankNote')}</li>
            {displayedOutput.depreciation !== undefined &&
            isHedgedDepreciation(displayedOutput.depreciation) ? (
              <li>
                {contextual('currencyNote', {
                  change: formatPercent(displayedOutput.depreciation * 100, input.locale),
                })}
              </li>
            ) : null}
            <li>{contextual('costNote')}</li>
            <li>{yearsNote}</li>
          </ul>
        </div>
      ) : null}
      {engine === 'lesson' ? (
        <>
          <p className={styles.calibrationNote}>{yearsNote}</p>
          <p className={styles.calibrationNote}>
            {intl.formatMessage({ id: 'learn.redesign.lessonCalculator.referenceNote' })}
          </p>
          {isHedgedCurrency(LOCALE_CURRENCY[input.locale]) ? (
            <p className={styles.calibrationNote}>
              {intl.formatMessage({ id: 'tools-shared.contextual.lessonDiffers' })}
            </p>
          ) : null}
        </>
      ) : null}
      {calibrationNote && <p className={styles.calibrationNote}>{calibrationNote}</p>}
      <p className={styles.disclaimer}>
        {disclaimer}{' '}
        <span className={styles.lastUpdated}>
          {lastUpdatedLabel} {lastUpdatedDate}
        </span>
      </p>
    </div>
  );
}

/** The parameters of this calculator's analytics events: the tool (on a tool page), the language and the time. */
export function calculatorEventParameters(toolKey: ToolKey | undefined, locale: string) {
  return { ...(toolKey ? { tool_key: toolKey } : {}), locale, timestamp: Date.now() };
}
