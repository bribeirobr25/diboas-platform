'use client';

/**
 * Time-to-Target Calculator (Tier-2 tool, 6D.2).
 *
 * Phase 2 §2.2 refactor (2026-05-25): composition logic extracted to
 * `lib/time-to-target/calculator.ts`. This component is now a thin renderer.
 * Closes C16 (useMemo deps), C17 (inlined math), and C15 (cap alignment).
 */

import { useId, useMemo, useState } from 'react';
import { useTranslation } from '@diboas/i18n/client';
import { Select } from '@diboas/ui';
import { useLocale } from '@/components/Providers';
import { useCalculatorAnalytics } from '@/hooks/useCalculatorAnalytics';
import { marketDataService, type SupportedLocale } from '@/lib/market-data';
import { formatCurrency, formatNumber, isOneTime, type Cadence } from '@/lib/compound-interest';
import {
  calculateTimeToTargetTimeline,
  TIME_TO_TARGET_SCENARIO_KEYS,
  type TimeToTargetScenarioKey,
} from '@/lib/time-to-target';
import { TIME_TO_TARGET_DEFAULTS } from '@/lib/tools';
import { useControlledAmount } from '@/lib/tools/useTypedNumber';
import { ToolNumberField, ToolResults } from '@/components/Sections/ToolNumberField';
import { UsdEquivalentBadge } from '@/components/UI';
import { LucideIcon, Info } from '@/components/UI/LucideIcon';
import styles from './TimeToTargetCalculator.module.css';

const CADENCE_OPTIONS: readonly Cadence[] = [
  'oneTime',
  'daily',
  'weekly',
  'monthly',
  'quarterly',
  'semiAnnual',
  'yearly',
];

const SCENARIO_KEYS = TIME_TO_TARGET_SCENARIO_KEYS;
type ScenarioKey = TimeToTargetScenarioKey;

const AMOUNT_MAX = 100_000_000;
const CONTRIBUTION_MAX = 1_000_000;

interface FormState {
  target: number;
  initialAmount: number;
  contribution: number;
  cadence: Cadence;
}

export function TimeToTargetCalculator() {
  const intl = useTranslation();
  const { locale } = useLocale();
  const baseId = useId();
  const localeKey = (locale ?? 'en') as SupportedLocale;

  const t = (key: string, values?: Record<string, string | number>) =>
    intl.formatMessage({ id: `tools-time-to-target.${key}` }, values);
  const tShared = (key: string) => intl.formatMessage({ id: `tools-shared.${key}` });
  const tCadence = (cadence: Cadence) =>
    intl.formatMessage({ id: `learn-compound-interest.calculator.cadenceOptions.${cadence}` });

  const initial = useMemo<FormState>(
    () => ({
      target: TIME_TO_TARGET_DEFAULTS.target[localeKey],
      initialAmount: TIME_TO_TARGET_DEFAULTS.initialAmount[localeKey],
      contribution: TIME_TO_TARGET_DEFAULTS.contribution[localeKey],
      cadence: TIME_TO_TARGET_DEFAULTS.cadence,
    }),
    [localeKey]
  );
  const [form, setForm] = useState<FormState>(initial);
  const target = useControlledAmount({
    value: form.target,
    min: 0,
    max: AMOUNT_MAX,
    locale: localeKey,
    onValue: (value) => setForm((prev) => ({ ...prev, target: value })),
  });
  const start = useControlledAmount({
    value: form.initialAmount,
    min: 0,
    max: AMOUNT_MAX,
    locale: localeKey,
    onValue: (value) => setForm((prev) => ({ ...prev, initialAmount: value })),
  });
  const contribution = useControlledAmount({
    value: form.contribution,
    min: 0,
    max: CONTRIBUTION_MAX,
    locale: localeKey,
    onValue: (value) => setForm((prev) => ({ ...prev, contribution: value })),
  });
  const isWaiting = target.isWaiting || start.isWaiting || contribution.isWaiting;

  const snapshot = marketDataService.getSync();
  const timeline = useMemo(
    () =>
      calculateTimeToTargetTimeline(
        {
          target: form.target,
          initialAmount: form.initialAmount,
          contribution: form.contribution,
          cadence: form.cadence,
          locale: localeKey,
        },
        snapshot
      ),
    [form, localeKey, snapshot]
  );

  const results: Record<ScenarioKey, number | null> = timeline.months;

  // A16/O-1: open + compute analytics, uniform with the CalculatorDefault tools.
  useCalculatorAnalytics('time-to-target', localeKey, isWaiting ? null : JSON.stringify(form));

  // C18 close (TOOLS_41_DEFECTS_FIX_PLAN.md §5.1, 2026-05-26): cadence
  // `oneTime` with `initialAmount = 0` makes every scenario unreachable.
  // The result is technically correct (zero money never reaches a positive
  // target) but the all-`null` cards offer no guidance — show an inline
  // helper telling the user to enter a starting amount.
  const showOneTimeGuidance = isOneTime(form.cadence) && form.initialAmount <= 0;

  const formatTime = (months: number | null) => {
    if (months === null) return t('output.cannotReach');
    if (months < 12) return t('output.monthsLabel', { months });
    return t('output.yearsLabel', {
      years: formatNumber(months / 12, localeKey, {
        minimumFractionDigits: 1,
        maximumFractionDigits: 1,
      }),
    });
  };

  const showOver30Warning = timeline.over30Years;

  return (
    <div className={styles.calculator}>
      <div className={styles.inputsRow}>
        <ToolNumberField
          id={`${baseId}-target`}
          label={t('inputs.targetLabel')}
          number={target}
          classes={styles}
        />
        <ToolNumberField
          id={`${baseId}-initial`}
          label={tShared('labels.initialDeposit')}
          number={start}
          classes={styles}
        />
        <ToolNumberField
          id={`${baseId}-contribution`}
          label={t('inputs.contributionLabel')}
          number={contribution}
          classes={styles}
        >
          <ToolResults isWaiting={contribution.isWaiting}>
            <UsdEquivalentBadge
              amount={form.contribution}
              locale={localeKey}
              className={styles.usdEquivalent}
            />
          </ToolResults>
        </ToolNumberField>
        <div className={styles.field}>
          <label htmlFor={`${baseId}-cadence`} className={styles.label}>
            {tShared('labels.cadence')}
          </label>
          <Select
            id={`${baseId}-cadence`}
            value={form.cadence}
            onChange={(e) => setForm((prev) => ({ ...prev, cadence: e.target.value as Cadence }))}
          >
            {CADENCE_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>
                {tCadence(opt)}
              </option>
            ))}
          </Select>
        </div>
      </div>

      <ToolResults isWaiting={isWaiting}>
        <p className={styles.targetLine}>
          {t('output.targetLine', {
            target: formatCurrency(form.target, localeKey, { maximumFractionDigits: 0 }),
          })}
        </p>

        {showOneTimeGuidance && (
          <p className={styles.guidanceCallout} role="status" aria-live="polite">
            {t('guidance.oneTimeNeedsInitial')}
          </p>
        )}

        <div className={styles.resultsGrid}>
          {SCENARIO_KEYS.map((key) => {
            const tooltip = key !== 'bank' ? tShared(`scenarios.${key}Tooltip`) : null;
            return (
              <div
                key={key}
                className={key === 'conservative' ? styles.resultCardHighlight : styles.resultCard}
              >
                <p className={styles.resultLabel}>
                  {tShared(`scenarios.${key}`)}
                  {key !== 'bank' && timeline.hedged ? tShared('scenarios.usdSuffix') : ''}
                  {tooltip && (
                    <span
                      className={styles.tooltip}
                      title={tooltip}
                      aria-label={tooltip}
                      role="note"
                      tabIndex={0}
                    >
                      {' '}
                      <LucideIcon icon={Info} size="xs" />
                    </span>
                  )}
                </p>
                <p
                  className={key === 'conservative' ? styles.resultValue : styles.resultValueMuted}
                >
                  {formatTime(results[key])}
                </p>
              </div>
            );
          })}
        </div>

        {showOver30Warning && (
          <p className={styles.warningCallout} role="status">
            {tShared('warnings.over30Years')}
          </p>
        )}
      </ToolResults>
    </div>
  );
}

export default TimeToTargetCalculator;
