import type { SeriesKey } from '@/lib/compound-interest';
import type { ChartLineStyle } from '@/components/UI/CompoundChart';

/**
 * Talk 1's four lines (docs #413): told apart by pattern, not only by colour; each colour has at
 * least 3:1 on white (WCAG 1.4.11). The chart and its legend both read this table. The darkness of
 * a line says nothing about its rate, and the three examples are equally wide: none stands out. The bank's dots are wider than the solid line of
 * example A, so both can be seen where they lie on each other (Portuguese: 1% apart).
 */
export const LESSON_LINES: Readonly<Record<SeriesKey, ChartLineStyle>> = {
  bank: { stroke: 'var(--color-slate-500)', dash: '3 7', width: 6 },
  conservative: { stroke: 'var(--color-teal-700)', width: 3 },
  historical: { stroke: 'var(--color-teal-600)', dash: '12 8', width: 3 },
  optimistic: { stroke: 'var(--color-teal-800)', dash: '20 6 4 6', width: 3 },
};
