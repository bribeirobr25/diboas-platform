'use client';

import { useId } from 'react';
import { useTranslation } from '@diboas/i18n/client';
import { Select } from '@diboas/ui';
import type { TypedNumber } from '@/lib/tools/useTypedNumber';
import {
  INPUT_BOUNDS,
  formatCurrency,
  isOneTime,
  type Cadence,
  type CalculatorInput,
} from '@/lib/compound-interest';
import { UsdEquivalentBadge } from '@/components/UI';
import { LucideIcon, Info } from '@/components/UI/LucideIcon';
import styles from './CalculatorDefault.module.css';

interface CalculatorInputsProps {
  value: CalculatorInput;
  onChange: (next: CalculatorInput | ((prev: CalculatorInput) => CalculatorInput)) => void;
  /**
   * Optional override for the years slider's effective `max` attribute.
   * Goal-savings retrospective mode uses this to cap the slider at
   * `MAX_RETROSPECTIVE_YEARS = 16`. The state-setter clamp in
   * `CalculatorDefault.tsx` (`setInputClamped`) is the correctness guarantee;
   * this prop only narrows the visible affordance. Undefined → use
   * `INPUT_BOUNDS.years.max` (40).
   */
  maxYearsOverride?: number;
  /**
   * Optional override for the recurring-amount slider's `max` attribute.
   * C6 close (TOOLS_41_DEFECTS_FIX_PLAN.md §4.5, 2026-05-26): per-locale
   * ceiling so e.g. pt-BR retirement default R$2000 doesn't peg the slider
   * to its right edge. Numeric input still accepts up to INPUT_BOUNDS.amount.max.
   * Undefined → use module-level `RANGE_MAX_RECURRING` (250) fallback.
   */
  recurringSliderMax?: number;
  /** The caller shows the explanation of the years as text; no mouse needed. */
  hideYearsTooltip?: boolean;
  amount: TypedNumber;
  years: TypedNumber;
}

const CADENCE_OPTIONS: readonly Cadence[] = [
  'oneTime',
  'daily',
  'weekly',
  'monthly',
  'quarterly',
  'semiAnnual',
  'yearly',
];

/** A whole number: steps of 1 from the smallest amount, 0.01, made the slider give 1.01, 2.01, 3.01. */
const RANGE_MIN = 1;
const RANGE_MAX_RECURRING = 250;
const RANGE_MAX_ONETIME = 5000;

export function CalculatorInputs({
  value,
  onChange,
  maxYearsOverride,
  recurringSliderMax,
  hideYearsTooltip = false,
  amount,
  years,
}: CalculatorInputsProps) {
  const intl = useTranslation();
  const baseId = useId();

  const oneTime = isOneTime(value.cadence);
  const yearsMax = maxYearsOverride ?? INPUT_BOUNDS.years.max;

  const labelAmount = intl.formatMessage({
    id: oneTime
      ? 'learn-compound-interest.calculator.oneTimeAmountLabel'
      : 'learn-compound-interest.calculator.amountLabel',
  });
  const ariaAmount = intl.formatMessage({
    id: 'learn-compound-interest.calculator.amountAriaLabel',
  });
  const labelCadence = intl.formatMessage({
    id: 'learn-compound-interest.calculator.cadenceLabel',
  });
  const labelYears = intl.formatMessage({
    id: 'learn-compound-interest.calculator.yearsLabel',
  });
  const yearsTooltip = intl.formatMessage({
    id: 'learn-compound-interest.calculator.yearsTooltip',
  });

  const rangeMax = oneTime ? RANGE_MAX_ONETIME : (recurringSliderMax ?? RANGE_MAX_RECURRING);

  const setCadence = (c: Cadence) => onChange({ ...value, cadence: c });

  return (
    <div className={styles.inputs}>
      {/* Amount: numeric input + slider, both bound to value.amount.
          Label switches to "Initial deposit" when cadence is oneTime. */}
      <div className={styles.field}>
        <label htmlFor={`${baseId}-amount`} className={styles.label}>
          {labelAmount}
        </label>
        <div className={styles.amountRow}>
          <input
            id={`${baseId}-amount`}
            type="text"
            inputMode="decimal"
            autoComplete="off"
            {...amount.field}
            aria-label={ariaAmount}
            aria-invalid={amount.isInvalid || undefined}
            aria-describedby={amount.isInvalid ? `${baseId}-amount-error` : undefined}
            className={styles.numberInput}
          />
          <input
            id={`${baseId}-amount-range`}
            name={`${baseId}-amount-range`}
            type="range"
            min={RANGE_MIN}
            max={rangeMax}
            step={1}
            value={Math.min(value.amount, rangeMax)}
            onChange={(e) => amount.set(Number(e.target.value))}
            aria-label={ariaAmount}
            aria-valuetext={formatCurrency(value.amount, value.locale, {
              maximumFractionDigits: 0,
            })}
            className={styles.range}
          />
          {amount.isInvalid ? (
            <span id={`${baseId}-amount-error`} className={styles.fieldError} role="alert">
              {intl.formatMessage({ id: 'tools-shared.inputs.amountInvalid' })}
            </span>
          ) : null}
          {amount.isWaiting ? null : (
            <UsdEquivalentBadge
              amount={value.amount}
              locale={value.locale}
              className={styles.usdEquivalent}
            />
          )}
        </div>
      </div>

      {/* Cadence: styled Select primitive (Phase 1 PR-1B, 2026-05-18).
          7 options exceeds comfortable horizontal radio-group width on mobile. */}
      <div className={styles.field}>
        <label htmlFor={`${baseId}-cadence`} className={styles.label}>
          {labelCadence}
        </label>
        <Select
          id={`${baseId}-cadence`}
          name={`${baseId}-cadence`}
          value={value.cadence}
          onChange={(e) => setCadence(e.target.value as Cadence)}
        >
          {CADENCE_OPTIONS.map((opt) => (
            <option key={opt} value={opt}>
              {intl.formatMessage({
                id: `learn-compound-interest.calculator.cadenceOptions.${opt}`,
              })}
            </option>
          ))}
        </Select>
      </div>

      {/* Years: slider + tooltip */}
      <div className={styles.field}>
        <label htmlFor={`${baseId}-years`} className={styles.label}>
          {labelYears}
          {hideYearsTooltip ? null : (
            <span className={styles.tooltip} title={yearsTooltip}>
              <LucideIcon icon={Info} size="xs" />
            </span>
          )}
        </label>
        {/* UX-16 (F7-F11 review P2-a, 2026-07-10): typed entry beside the slider —
            same dual-bound pattern as the amount field above. */}
        <div className={styles.yearsRow}>
          <input
            id={`${baseId}-years`}
            type="text"
            inputMode="numeric"
            autoComplete="off"
            {...years.field}
            aria-label={labelYears}
            className={styles.numberInput}
          />
          <input
            id={`${baseId}-years-range`}
            name={`${baseId}-years-range`}
            type="range"
            min={INPUT_BOUNDS.years.min}
            max={yearsMax}
            step={1}
            value={Math.min(value.years, yearsMax)}
            onChange={(e) => years.set(Number(e.target.value))}
            aria-label={labelYears}
            aria-valuetext={`${value.years}`}
            className={styles.range}
          />
        </div>
      </div>
    </div>
  );
}
