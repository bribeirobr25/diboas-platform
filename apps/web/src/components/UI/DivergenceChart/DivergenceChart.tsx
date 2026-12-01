'use client';

/**
 * DivergenceChart — the "data as hero" primitive.
 *
 * A bespoke inline SVG (NO chart library — Principle 9 / bundle budget) that
 * draws N series diverging from a shared start to different ends, with
 * tabular-mono end labels. Lines draw on scroll-in via `useInView`; under
 * prefers-reduced-motion they render fully drawn with no animation.
 *
 * Two drawings, one shown (C2-S G8, `5.907`; plan C2 §10.3, C2-S §6.8). The wide
 * drawing carries the end values, labels and captions in the SVG; below 400 px of
 * CHART width those shrank to unreadable sizes. So the chart renders a second,
 * narrow drawing (lines, dots and marker shapes only) plus a legend and captions
 * as HTML below it, and a container query on the wrapper shows one set. Both
 * drawings are server-rendered: no JavaScript decides the layout and nothing
 * moves after the first paint. Both SVGs are `aria-hidden`; an inner `role="img"`
 * element carries the chart's sentence.
 *
 * Draw-on length: the lines keep `vector-effect: non-scaling-stroke` (crisp
 * stroke at any width), which makes the browser apply the dash pattern in
 * SCREEN space while `pathLength={1}` measures in viewBox units. The dash is
 * `--dc-dash` = max(1, renderedWidth/VIEW_W) (+2%), kept current by a
 * ResizeObserver on the WRAPPER and inherited by both drawings (each is as wide as
 * the wrapper), so one dash always spans the whole line. The same observer sets
 * `--dc-unscale` (VIEW_W/renderedWidth), which keeps the narrow drawing's markers
 * a constant size in CSS pixels.
 *
 * Lines are told apart without colour on the narrow drawing: the primary series ends in a
 * circle, the muted ones in a square, a triangle, then a diamond (a fourth muted line; no
 * caller draws one today), repeated in the legend. The wide drawing keeps its round end dots
 * (decision E: wide charts unchanged); its lines are named in text beside them.
 *
 * Layout: the wrapper is a size container (`container-type: inline-size`), so it takes its
 * width from its parent, never from its content: it needs a definite width (a block, or a
 * stretching flex/grid item). In a shrink-to-fit parent it would collapse to 0.
 *
 * All values are caller-supplied (market-data-bound at the call site — never
 * hardcoded here). Teal (`--accent-action`) marks the "primary" series only.
 */

import { useEffect, useMemo } from 'react';
import { useInView } from '@/hooks/useInView';
import styles from './DivergenceChart.module.css';

export interface DivergenceSeries {
  id: string;
  label: string;
  /** Y-values across the shared x-axis (index 0 = the common start). */
  values: number[];
  /** `primary` renders in the teal action accent; `muted` in ink. */
  variant?: 'primary' | 'muted';
}

interface DivergenceChartProps {
  series: DivergenceSeries[];
  /** Start / end captions under the axis, e.g. ["Today", "1 year"]. */
  xCaptions?: [string, string];
  /** Format a value for the end labels (e.g. (n) => formatCurrency(n, locale)). */
  formatValue?: (value: number) => string;
  /** Required: a sentence describing the divergence for screen readers. */
  ariaLabel: string;
  /**
   * What the narrow legend shows. `labels` (default): the series names, as real text (the
   * values are already stated elsewhere, e.g. the result's hero figure). `values`: the
   * names AND end values (shown nowhere else as text); hidden from assistive technology,
   * because the chart sentence already states them.
   */
  legend?: 'labels' | 'values';
  className?: string;
}

type MarkerShape = 'circle' | 'square' | 'triangle' | 'diamond';
const MUTED_SHAPES: readonly MarkerShape[] = ['square', 'triangle', 'diamond'];

/** The marker each series ends in: the primary a circle, the muted ones in order. */
function markerShapes(series: ReadonlyArray<Pick<DivergenceSeries, 'variant'>>): MarkerShape[] {
  let muted = 0;
  return series.map((s) =>
    s.variant === 'primary' ? 'circle' : MUTED_SHAPES[muted++ % MUTED_SHAPES.length]!
  );
}

/**
 * Long end values take a smaller font on the wide drawing, chosen at render from the strings
 * (server-safe), ONE step for the whole chart (from its longest figure), so the primary
 * figure is never smaller than the others (G8 rendering audit). Measured on the widest chart
 * (798 px, G8 Part E): "R$ 108.833" (10 characters) ran 6 px past the card at 24 px and fits
 * at 20; a seven-figure "R$ 1.109.850" (12) still ran 6 px over at 20 and fits at 18; 13
 * characters need 16. Counted in characters, not UTF-16 units ("1.109.850 €").
 */
const FIGURE_STEPS: ReadonlyArray<readonly [minLength: number, step: 1 | 2 | 3]> = [
  [13, 3],
  [12, 2],
  [10, 1],
];
export function figureStep(text: string): 0 | 1 | 2 | 3 {
  const length = [...text].length;
  return FIGURE_STEPS.find(([min]) => length >= min)?.[1] ?? 0;
}

const FIGURE_CLASS = [
  '',
  styles.endValueLong,
  styles.endValueLonger,
  styles.endValueLongest,
] as const;

const VIEW_W = 640;
const VIEW_H = 320;
const PAD = { top: 28, right: 132, bottom: 34, left: 24 };
/** The narrow drawing: same viewBox width (the dash formula holds), lines to the edge. */
const NARROW_PAD = { top: 16, right: 22, bottom: 12, left: 16 };

type Pad = typeof PAD;

function geometry(series: DivergenceSeries[], pad: Pad) {
  const plotW = VIEW_W - pad.left - pad.right;
  const plotH = VIEW_H - pad.top - pad.bottom;
  const all = series.flatMap((s) => s.values);
  const min = Math.min(...all);
  const max = Math.max(...all);
  const span = max - min || 1;
  // small headroom so the top line isn't flush with the edge
  const yOf = (v: number) => pad.top + (1 - (v - min) / span) * plotH * 0.94 + plotH * 0.03;
  const xOf = (i: number, n: number) => pad.left + (n <= 1 ? 0 : (i / (n - 1)) * plotW);
  const lines = series.map((s) => {
    const n = s.values.length;
    const pts = s.values.map((v, i) => `${xOf(i, n).toFixed(1)},${yOf(v).toFixed(1)}`);
    const end = s.values[n - 1] ?? 0;
    return { ...s, points: pts.join(' '), endX: xOf(n - 1, n), endY: yOf(end), endValue: end };
  });
  const startV = series[0]?.values[0] ?? 0;
  return {
    lines,
    plotH,
    startPt: { x: pad.left, y: yOf(startV) },
    baselineY: pad.top + plotH + 2,
  };
}

/** A marker shape centred on (x, y); `r` is its half-size in drawing units. */
function Marker({
  shape,
  x,
  y,
  r,
  className,
}: {
  shape: MarkerShape;
  x: number;
  y: number;
  r: number;
  className: string;
}) {
  if (shape === 'circle') return <circle cx={x} cy={y} r={r} className={className} />;
  if (shape === 'square')
    return <rect x={x - r} y={y - r} width={2 * r} height={2 * r} className={className} />;
  if (shape === 'triangle')
    return (
      <polygon
        points={`${x},${y - r * 1.15} ${x + r * 1.15},${y + r * 0.85} ${x - r * 1.15},${y + r * 0.85}`}
        className={className}
      />
    );
  return (
    <polygon
      points={`${x},${y - r * 1.3} ${x + r * 1.3},${y} ${x},${y + r * 1.3} ${x - r * 1.3},${y}`}
      className={className}
    />
  );
}

export function DivergenceChart({
  series,
  xCaptions,
  formatValue = (n) => String(Math.round(n)),
  ariaLabel,
  legend = 'labels',
  className = '',
}: DivergenceChartProps) {
  const { ref, inView } = useInView<HTMLDivElement>({ threshold: 0.35 });

  // Keep the dash at least as long as the rendered line, and the narrow markers a constant
  // pixel size (see the file header). Written straight to the wrapper: no React state, no
  // re-render on resize; both drawings inherit the properties.
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    // The observer's own content box (fires once on observe): unlike
    // getBoundingClientRect it ignores ancestor CSS transforms, which do not
    // scale the dash either (a scaled ancestor would otherwise cut it short).
    const observer = new ResizeObserver((entries) => {
      const width = entries[0]?.contentRect.width ?? 0;
      if (width <= 0) return;
      // 2% over, so float rounding never leaves the line end uncovered.
      el.style.setProperty('--dc-dash', String(Math.max(1, width / VIEW_W) * 1.02));
      el.style.setProperty('--dc-unscale', String(VIEW_W / width));
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref]);

  const shapes = useMemo(() => markerShapes(series), [series]);

  const wide = useMemo(() => {
    const g = geometry(series, PAD);
    // Collision-avoidance for the end labels: when two series finish close
    // together (e.g. a bank line just above the diBoaS line) their value+label
    // texts would overlap. Spread the LABEL anchors apart by a minimum gap while
    // the dots stay on the real data points. Clamped to the plot so the lowest
    // label never falls off the canvas.
    const MIN_GAP = 34;
    const minLabelY = PAD.top + 8;
    const maxLabelY = PAD.top + g.plotH - 8;
    const order = g.lines.map((l, i) => ({ i, endY: l.endY })).sort((a, b) => a.endY - b.endY);
    const labelY: number[] = new Array(g.lines.length);
    let prev = -Infinity;
    for (const { i, endY } of order) {
      const y = Math.max(endY, prev + MIN_GAP);
      labelY[i] = y;
      prev = y;
    }
    // If spreading pushed the last label past the bottom, shift the whole stack up.
    const overflow = (labelY[order[order.length - 1]?.i ?? 0] ?? 0) - maxLabelY;
    const lines = g.lines.map((l, i) => ({
      ...l,
      labelY: Math.min(maxLabelY, Math.max(minLabelY, labelY[i]! - Math.max(0, overflow))),
    }));
    return { ...g, lines };
  }, [series]);

  const narrow = useMemo(() => geometry(series, NARROW_PAD), [series]);

  /** One size step for every end value: the longest figure's. */
  const endValueClass = useMemo(() => {
    const steps = series.map((s) => figureStep(formatValue(s.values[s.values.length - 1] ?? 0)));
    return [styles.endValue, FIGURE_CLASS[Math.max(0, ...steps)]].filter(Boolean).join(' ');
  }, [series, formatValue]);

  /** Legend rows in the lines' top-to-bottom end order (the highest end first). */
  const legendRows = useMemo(
    () =>
      wide.lines
        .map((l, i) => ({ ...l, shape: shapes[i]!, index: i }))
        .sort((a, b) => a.endY - b.endY || a.index - b.index),
    [wide, shapes]
  );

  return (
    <div
      ref={ref}
      data-chart="divergence"
      className={`${styles.root} ${inView ? styles.isDrawn : ''} ${className}`}
    >
      <div role="img" aria-label={ariaLabel} className={styles.figure}>
        <svg
          viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
          aria-hidden="true"
          focusable="false"
          preserveAspectRatio="xMidYMid meet"
          className={`${styles.chart} ${styles.wide}`}
        >
          {/* baseline hairline */}
          <line
            x1={PAD.left}
            y1={wide.baselineY}
            x2={VIEW_W - PAD.right}
            y2={wide.baselineY}
            className={styles.baseline}
          />

          {/* shared start dot */}
          <circle cx={wide.startPt.x} cy={wide.startPt.y} r={4} className={styles.startDot} />

          {wide.lines.map((l) => {
            const isPrimary = l.variant === 'primary';
            return (
              <g key={l.id} className={isPrimary ? styles.primary : styles.muted}>
                <polyline
                  points={l.points}
                  pathLength={1}
                  className={styles.line}
                  fill="none"
                  vectorEffect="non-scaling-stroke"
                />
                <circle cx={l.endX} cy={l.endY} r={isPrimary ? 5 : 3.5} className={styles.endDot} />
                {Math.abs(l.labelY - l.endY) > 6 ? (
                  <line
                    x1={l.endX}
                    y1={l.endY}
                    x2={l.endX + 8}
                    y2={l.labelY}
                    className={styles.labelLeader}
                  />
                ) : null}
                <text x={l.endX + 12} y={l.labelY - 7} className={endValueClass}>
                  {formatValue(l.endValue)}
                </text>
                <text x={l.endX + 12} y={l.labelY + 11} className={styles.endLabel}>
                  {l.label}
                </text>
              </g>
            );
          })}

          {xCaptions ? (
            <>
              <text x={PAD.left} y={VIEW_H - 8} className={styles.caption}>
                {xCaptions[0]}
              </text>
              <text
                x={VIEW_W - PAD.right}
                y={VIEW_H - 8}
                textAnchor="end"
                className={styles.caption}
              >
                {xCaptions[1]}
              </text>
            </>
          ) : null}
        </svg>

        {/* The narrow drawing: lines, dots and markers only; no text, no leader lines. */}
        <svg
          viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
          aria-hidden="true"
          focusable="false"
          preserveAspectRatio="xMidYMid meet"
          className={`${styles.chart} ${styles.narrow}`}
        >
          <circle
            cx={narrow.startPt.x}
            cy={narrow.startPt.y}
            r={4}
            className={`${styles.startDot} ${styles.marker}`}
          />
          {narrow.lines.map((l, i) => {
            const isPrimary = l.variant === 'primary';
            return (
              <g
                key={l.id}
                className={isPrimary ? styles.primary : styles.muted}
                data-shape={shapes[i]}
              >
                <polyline
                  points={l.points}
                  pathLength={1}
                  className={styles.line}
                  fill="none"
                  vectorEffect="non-scaling-stroke"
                />
                <Marker
                  shape={shapes[i]!}
                  x={l.endX}
                  y={l.endY}
                  r={isPrimary ? 5 : 4.5}
                  className={`${styles.endDot} ${styles.marker}`}
                />
              </g>
            );
          })}
        </svg>
      </div>

      <ul className={styles.legend} aria-hidden={legend === 'values' ? true : undefined}>
        {legendRows.map((l) => {
          const isPrimary = l.variant === 'primary';
          return (
            <li
              key={l.id}
              className={`${styles.legendItem} ${isPrimary ? styles.primary : styles.muted}`}
            >
              <svg
                viewBox="0 0 28 12"
                width="28"
                height="12"
                aria-hidden="true"
                focusable="false"
                className={styles.swatch}
                data-shape={l.shape}
              >
                <line x1="1" y1="6" x2="17" y2="6" className={styles.swatchLine} />
                <Marker
                  shape={l.shape}
                  x={22}
                  y={6}
                  r={isPrimary ? 4 : 3.5}
                  className={styles.swatchMarker}
                />
              </svg>
              <span className={styles.legendLabel}>{l.label}</span>
              {legend === 'values' ? (
                <span className={styles.legendValue}>{formatValue(l.endValue)}</span>
              ) : null}
            </li>
          );
        })}
      </ul>

      {xCaptions ? (
        <p className={styles.captions}>
          <span>{xCaptions[0]}</span>
          <span className="sr-only"> – </span>
          <span>{xCaptions[1]}</span>
        </p>
      ) : null}
    </div>
  );
}
