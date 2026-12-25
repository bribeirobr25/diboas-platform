'use client';

import { useTranslation } from '@diboas/i18n/client';
import {
  formatCurrency,
  isOneTime,
  type CalculatorOutput,
  type SeriesKey,
} from '@/lib/compound-interest';
import { LOCALE_CURRENCY } from '@/lib/market-data/constants';
import { CompoundChart } from '@/components/UI/CompoundChart';
import { LucideIcon, Info } from '@/components/UI/LucideIcon';
import { LESSON_LINES } from './lessonLines';
import styles from './CalculatorDefault.module.css';
import { isHedgedCurrency } from '@/lib/market-data/formulas/hedgePredicate';

interface CalculatorOutputsProps {
  output: CalculatorOutput;
  reducedMotion?: boolean;
  /**
   * 'tool' + a non-USD locale marks each scenario rate " in USD": the tool engine grows the
   * figure in local currency (the rate plus the currency's usual move against the dollar), so
   * the label must say its rate is a dollar rate. The lesson engine is unhedged: no marker.
   */
  engine?: 'lesson' | 'tool';
  presentation?: 'standard' | 'contextual';
}

export function CalculatorOutputs({
  output,
  reducedMotion,
  engine = 'lesson',
  presentation = 'standard',
}: CalculatorOutputsProps) {
  const intl = useTranslation();
  const { series, highlightedScenario, monthlyEquivalent, inputEcho } = output;

  // Talk 1 names the bank line and the three rates as references (docs #393). The tool pages keep
  // their shared labels, and never load the `learn` catalogue these keys live in.
  const isLesson = engine === 'lesson';
  const isContextual = presentation === 'contextual';
  // Four lines told apart by pattern, none of them stronger than another.
  const equalLines = isLesson || isContextual;
  const contextual = (key: string) => `tools-shared.contextual.compound.${key}`;

  const chartAriaLabel = intl.formatMessage({
    id: isContextual
      ? contextual('chartAriaLabel')
      : isLesson
        ? 'learn.redesign.lessonCalculator.chartAriaLabel'
        : 'learn-compound-interest.calculator.chartAriaLabel',
  });

  const oneTime = isOneTime(inputEcho.cadence);
  const summary = intl.formatMessage(
    {
      id: isContextual
        ? contextual(oneTime ? 'oneTimeSummary' : 'recurringSummary')
        : oneTime
          ? 'learn-compound-interest.calculator.oneTimeSummaryHeader'
          : isLesson
            ? 'learn.redesign.lessonCalculator.recurringSummary'
            : 'learn-compound-interest.calculator.summaryHeader',
    },
    {
      years: inputEcho.years,
      amount: formatCurrency(oneTime ? inputEcho.amount : monthlyEquivalent, inputEcho.locale, {
        maximumFractionDigits: 0,
      }),
    }
  );

  // The rate is a US-dollar rate; the figure beside it is in local currency (register 5.812:
  // the old " em dólar digital" suffix became " em USD", a currency marker, not a product).
  const usdSuffix =
    engine === 'tool' && isHedgedCurrency(LOCALE_CURRENCY[inputEcho.locale])
      ? intl.formatMessage({ id: 'tools-shared.scenarios.usdSuffix' })
      : '';
  // The lesson calls the three rates examples A, B and C (docs #413); the tools keep their names.
  const scenarioLabels: Readonly<Record<SeriesKey, string>> = {
    bank: intl.formatMessage({
      id: isContextual
        ? contextual('bank')
        : isLesson
          ? 'learn.redesign.lessonCalculator.bank'
          : 'learn-compound-interest.calculator.outputBank',
    }),
    conservative:
      intl.formatMessage({
        id: isContextual
          ? contextual('conservative')
          : isLesson
            ? 'learn.redesign.lessonCalculator.outputConservative'
            : 'learn-compound-interest.calculator.outputConservative',
      }) + usdSuffix,
    historical:
      intl.formatMessage({
        id: isContextual
          ? contextual('historical')
          : isLesson
            ? 'learn.redesign.lessonCalculator.outputHistorical'
            : 'learn-compound-interest.calculator.outputHistorical',
      }) + usdSuffix,
    optimistic:
      intl.formatMessage({
        id: isContextual
          ? contextual('optimistic')
          : isLesson
            ? 'learn.redesign.lessonCalculator.outputOptimistic'
            : 'learn-compound-interest.calculator.outputOptimistic',
      }) + usdSuffix,
  };

  // Phase I.4 (2026-05-23): scenario rate tooltips. Bank scenario has no
  // tooltip (rate is the user's actual locale-specific bank rate, not a
  // diBoaS scenario envelope). Tooltips render only on the visible legend
  // (chart's internal table consumes scenarioLabels as plain strings).
  // Inside a talk one sentence below says it for all, readable without a mouse.
  const scenarioTooltips: Partial<Record<SeriesKey, string>> = isContextual
    ? {}
    : {
        conservative: intl.formatMessage({
          id: isLesson
            ? 'learn.redesign.lessonCalculator.conservativeTooltip'
            : 'tools-shared.scenarios.conservativeTooltip',
        }),
        historical: intl.formatMessage({
          id: isLesson
            ? 'learn.redesign.lessonCalculator.historicalTooltip'
            : 'tools-shared.scenarios.historicalTooltip',
        }),
        optimistic: intl.formatMessage({
          id: isLesson
            ? 'learn.redesign.lessonCalculator.optimisticTooltip'
            : 'tools-shared.scenarios.optimisticTooltip',
        }),
      };

  return (
    <div className={styles.outputs}>
      <p className={styles.summary} role="status" aria-live="polite">
        {summary}
      </p>

      <CompoundChart
        series={series}
        highlightedScenario={highlightedScenario}
        locale={inputEcho.locale}
        reducedMotion={reducedMotion}
        ariaLabel={chartAriaLabel}
        scenarioLabels={scenarioLabels}
        lineStyles={equalLines ? LESSON_LINES : undefined}
        tableLabels={{
          scenario: intl.formatMessage({
            id: 'learn-compound-interest.calculator.tableHeaderScenario',
          }),
          rate: intl.formatMessage({ id: 'learn-compound-interest.calculator.tableHeaderRate' }),
          total: intl.formatMessage(
            { id: 'learn-compound-interest.calculator.tableHeaderTotal' },
            { years: inputEcho.years }
          ),
        }}
      />

      {/* Visible legend table — keeps users without JS-aware screen reader context */}
      <ul className={styles.legend}>
        {series.map((s) => {
          const tip = scenarioTooltips[s.scenario];
          return (
            <li key={s.scenario} className={styles.legendItem} data-scenario={s.scenario}>
              {equalLines ? (
                <svg className={styles.legendLine} viewBox="0 0 32 8" aria-hidden="true">
                  <line
                    x1="0"
                    x2="32"
                    y1="4"
                    y2="4"
                    stroke={LESSON_LINES[s.scenario].stroke}
                    strokeWidth={LESSON_LINES[s.scenario].width ?? 3}
                    style={{ strokeDasharray: LESSON_LINES[s.scenario].dash ?? 'none' }}
                  />
                </svg>
              ) : (
                <span
                  className={styles.legendSwatch}
                  data-scenario={s.scenario}
                  aria-hidden="true"
                />
              )}
              <span className={styles.legendLabel}>
                {scenarioLabels[s.scenario]}
                {tip && (
                  <span
                    className={styles.tooltip}
                    title={tip}
                    aria-label={tip}
                    role="note"
                    tabIndex={0}
                  >
                    {' '}
                    <LucideIcon icon={Info} size="xs" />
                  </span>
                )}
              </span>
              <span className={styles.legendValue}>
                {formatCurrency(s.finalValue, inputEcho.locale)}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
