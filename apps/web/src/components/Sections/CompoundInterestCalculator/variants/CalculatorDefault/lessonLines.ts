import type { SeriesKey } from '@/lib/compound-interest';
import type { ChartLineStyle } from '@/components/UI/CompoundChart';

/**
 * Talk 1's four lines (docs #413): told apart by pattern, not only by colour; each colour has at
 * least 3:1 on white (WCAG 1.4.11). The chart and its legend both read this table. The darkness of
 * a line says nothing about its rate. Where two results are nearly equal (Portuguese: bank and A,
 * 1% apart) the lines still lie on each other, and the figures below the chart tell them apart.
 */
export const LESSON_LINES: Readonly<Record<SeriesKey, ChartLineStyle>> = {
  bank: { stroke: 'var(--color-slate-500)', dash: '3 7' },
  conservative: { stroke: 'var(--color-teal-700)' },
  historical: { stroke: 'var(--color-teal-600)', dash: '16 8' },
  optimistic: { stroke: 'var(--color-teal-800)', dash: '20 6 4 6' },
};
