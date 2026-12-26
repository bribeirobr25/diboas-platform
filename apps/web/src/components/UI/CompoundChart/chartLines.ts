import type { SeriesKey } from '@/lib/compound-interest';

/** How one line is drawn, in viewBox units. No `dash` = a solid line. */
export interface ChartLineStyle {
  stroke: string;
  dash?: string;
  width: number;
}

/**
 * The four lines of every compound chart, in talks, stories and tools (docs #413, register 5.1175): told apart by
 * pattern, not only by colour; each colour has at least 3:1 on white (WCAG 1.4.11). The darkness of a line says nothing
 * about its rate. The bank's dots are wider than the others, so both can be seen where they lie on each other
 * (Portuguese: 1% apart).
 */
const LINES: Readonly<Record<SeriesKey, ChartLineStyle>> = {
  bank: { stroke: 'var(--color-slate-500)', dash: '3 7', width: 6 },
  conservative: { stroke: 'var(--color-teal-700)', width: 3 },
  historical: { stroke: 'var(--color-teal-600)', dash: '12 8', width: 3 },
  optimistic: { stroke: 'var(--color-teal-800)', dash: '20 6 4 6', width: 3 },
};

/** Half as wide again as the others, and still narrower than the bank's dots. */
const EMPHASIZED_WIDTH = 4.5;

/**
 * The chart and its legend both ask here. A tool page emphasizes its default scenario (founder ruling P2-c, 2026-07-10);
 * talks and stories name none, so that no example stands out.
 */
export const chartLine = (scenario: SeriesKey, emphasized?: SeriesKey): ChartLineStyle =>
  scenario === emphasized ? { ...LINES[scenario], width: EMPHASIZED_WIDTH } : LINES[scenario];
