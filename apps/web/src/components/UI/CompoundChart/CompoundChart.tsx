'use client';

import { useId, useMemo } from 'react';
import {
  formatCurrency,
  formatPercent,
  SCENARIO_RATES,
  type ScenarioSeries,
  type SeriesKey,
} from '@/lib/compound-interest';
import { compoundXTicks, compoundYTicks } from '@/lib/compound-interest/chartAxis';
import type { SupportedLocale } from '@diboas/i18n/config';
import styles from './CompoundChart.module.css';

/** How one line is drawn. `dash` is in viewBox units; none = a solid line. */
export interface ChartLineStyle {
  stroke: string;
  dash?: string;
  /** In viewBox units; the chart's own width without it. */
  width?: number;
}

interface CompoundChartProps {
  series: ScenarioSeries[];
  highlightedScenario: SeriesKey;
  locale: SupportedLocale;
  reducedMotion?: boolean;
  ariaLabel: string;
  /** Visually-hidden table caption for screen readers. */
  tableLabels: {
    scenario: string;
    rate: string;
    total: string;
  };
  scenarioLabels: Readonly<Record<SeriesKey, string>>;
  /**
   * Own colours and patterns per line, for a chart that must be readable without colour (Talk 1,
   * docs #413). The lines then stand at once: the draw-on movement animates the same dash property.
   */
  lineStyles?: Readonly<Record<SeriesKey, ChartLineStyle>>;
  className?: string;
}

const VIEWBOX_WIDTH = 720;
const VIEWBOX_HEIGHT = 320;
// left = 88: room for the widest round-tick label in four locales ("R$ 500 mil",
// "500.000 €"); a full figure such as "R$ 1.159.589" did not fit the old 64.
const PADDING = { top: 24, right: 24, bottom: 40, left: 88 };
const CHART_WIDTH = VIEWBOX_WIDTH - PADDING.left - PADDING.right;
const CHART_HEIGHT = VIEWBOX_HEIGHT - PADDING.top - PADDING.bottom;

/**
 * Stroke palette per design-tokens.css (CTO-approved Option β, 2026-05-07).
 * Bank in slate to separate from diBoaS-friendly scenarios; teal gradient
 * for the three growth scenarios — darker = more growth.
 */
const STROKE_TOKEN: Readonly<Record<SeriesKey, string>> = {
  bank: 'var(--color-slate-500)',
  conservative: 'var(--color-teal-300)',
  historical: 'var(--color-teal-500)',
  optimistic: 'var(--color-teal-700)',
};

const STROKE_WIDTH_DEFAULT = 2;
const STROKE_WIDTH_HIGHLIGHTED = 3;

export function CompoundChart({
  series,
  highlightedScenario,
  locale,
  reducedMotion = false,
  ariaLabel,
  tableLabels,
  scenarioLabels,
  lineStyles,
  className,
}: CompoundChartProps) {
  const tableId = useId();

  const { maxValue, years } = useMemo(() => {
    const max = Math.max(...series.flatMap((s) => s.yearlyValues));
    const yrs = (series[0]?.yearlyValues.length ?? 1) - 1;
    return { maxValue: max === 0 ? 1 : max, years: yrs };
  }, [series]);

  const xTicks = useMemo(() => compoundXTicks(years), [years]);

  // Round 1-2-5 ticks; the axis top is the first tick at or above the maximum.
  const { ticks: yTicks, top: yTop } = useMemo(() => compoundYTicks(maxValue), [maxValue]);

  const xScale = (year: number) => PADDING.left + (year / years) * CHART_WIDTH;
  const yScale = (value: number) => PADDING.top + CHART_HEIGHT - (value / yTop) * CHART_HEIGHT;

  const buildPath = (s: ScenarioSeries) =>
    s.yearlyValues
      .map((v, i) => `${i === 0 ? 'M' : 'L'} ${xScale(i).toFixed(2)} ${yScale(v).toFixed(2)}`)
      .join(' ');

  return (
    <figure className={`${styles.figure} ${className ?? ''}`}>
      <svg
        role="img"
        aria-labelledby={`${tableId}-title`}
        aria-describedby={tableId}
        viewBox={`0 0 ${VIEWBOX_WIDTH} ${VIEWBOX_HEIGHT}`}
        preserveAspectRatio="xMidYMid meet"
        className={styles.svg}
      >
        <title id={`${tableId}-title`}>{ariaLabel}</title>

        {/* Grid lines */}
        {yTicks.map((v) => (
          <line
            key={`grid-y-${v}`}
            x1={PADDING.left}
            x2={PADDING.left + CHART_WIDTH}
            y1={yScale(v)}
            y2={yScale(v)}
            className={styles.gridLine}
          />
        ))}

        {/* Y-axis labels */}
        {yTicks.map((v) => (
          <text
            key={`y-label-${v}`}
            x={PADDING.left - 8}
            y={yScale(v) + 4}
            textAnchor="end"
            className={`${styles.axisLabel} ${styles.yLabel} ${v === 0 ? styles.yLabelZero : ''}`}
          >
            {/* Compact ("$1.5K", "$2M", "1,4 Mio. €"). Every tick is a multiple
                of a 1-2-5 step, so one fraction digit states it exactly; the
                full figures stay in the legend and the table. */}
            {formatCurrency(v, locale, {
              notation: 'compact',
              minimumFractionDigits: 0,
              maximumFractionDigits: 1,
            })}
          </text>
        ))}

        {/* X-axis labels */}
        {xTicks.map((y) => (
          <text
            key={`x-label-${y}`}
            x={xScale(y)}
            y={PADDING.top + CHART_HEIGHT + 20}
            textAnchor="middle"
            className={styles.axisLabel}
          >
            {y}
          </text>
        ))}

        {/* Polylines (scenarios) */}
        {series.map((s) => {
          const isHighlighted = s.scenario === highlightedScenario;
          const line = lineStyles?.[s.scenario];
          return (
            <path
              key={s.scenario}
              d={buildPath(s)}
              fill="none"
              stroke={line?.stroke ?? STROKE_TOKEN[s.scenario]}
              strokeWidth={
                line?.width ?? (isHighlighted ? STROKE_WIDTH_HIGHLIGHTED : STROKE_WIDTH_DEFAULT)
              }
              strokeLinecap={line ? 'butt' : 'round'}
              strokeLinejoin="round"
              className={
                line
                  ? styles.pathPatterned
                  : reducedMotion
                    ? styles.pathStatic
                    : styles.pathAnimated
              }
              // Inline, so no class can reset the pattern (`.pathStatic` sets `none`).
              style={line ? { strokeDasharray: line.dash ?? 'none' } : undefined}
              data-scenario={s.scenario}
              data-highlighted={isHighlighted ? 'true' : 'false'}
            />
          );
        })}
      </svg>

      {/* Visually-hidden data table fallback for screen readers.
          The sr-only class sits on a wrapper div, NOT the <table>: width:1px is
          only a minimum for table layout, so a clipped table still stretched the
          page's scroll area to ~640px at 375vw (horizontal-overflow bug found in
          the 2026-07-10 mobile audit). A div clips correctly and the inner table
          keeps its semantics for assistive tech. */}
      <div className={styles.srOnlyTable}>
        <table id={tableId}>
          <caption>{ariaLabel}</caption>
          <thead>
            <tr>
              <th scope="col">{tableLabels.scenario}</th>
              <th scope="col">{tableLabels.rate}</th>
              <th scope="col">{tableLabels.total}</th>
            </tr>
          </thead>
          <tbody>
            {series.map((s) => (
              <tr key={s.scenario}>
                <th scope="row">{scenarioLabels[s.scenario]}</th>
                {/* 5.920: the rate the row's label names — the bank's own rate, or the scenario's
                    stated dollar rate (7, 10, 14), never the hedged local rate the engine computes
                    with, which no visible figure shows. The tools' percent format. */}
                <td>
                  {formatPercent(
                    s.scenario === 'bank' ? s.rate : SCENARIO_RATES[s.scenario],
                    locale
                  )}
                </td>
                <td>{formatCurrency(s.finalValue, locale)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </figure>
  );
}
