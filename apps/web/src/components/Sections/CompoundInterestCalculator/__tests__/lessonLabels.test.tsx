/**
 * Talk 1's calculator names its bank line and rates as references (docs #393); the tool pages keep
 * the shared labels. They do not load the `learn` catalogue, so a lesson label there would show a
 * raw key to visitors.
 *
 * @vitest-environment happy-dom
 */
import { describe, expect, it, vi } from 'vitest';
import { render } from '@testing-library/react';

const { asked } = vi.hoisted(() => ({ asked: new Set<string>() }));
vi.mock('@diboas/i18n/client', () => ({
  useTranslation: () => ({
    locale: 'en',
    messages: {},
    formatMessage: ({ id }: { id: string }) => {
      asked.add(id);
      return id;
    },
  }),
}));
vi.mock('@/lib/analytics', () => ({ analyticsService: { track: vi.fn() } }));

import { CompoundInterestCalculator } from '..';

const PAIRS: [lesson: string, tool: string][] = [
  ['bank', 'learn-compound-interest.calculator.outputBank'],
  ['chartAriaLabel', 'learn-compound-interest.calculator.chartAriaLabel'],
  ['recurringSummary', 'learn-compound-interest.calculator.summaryHeader'],
  ['conservativeTooltip', 'tools-shared.scenarios.conservativeTooltip'],
  ['historicalTooltip', 'tools-shared.scenarios.historicalTooltip'],
  ['optimisticTooltip', 'tools-shared.scenarios.optimisticTooltip'],
];
const lessonKey = (key: string) => `learn.redesign.lessonCalculator.${key}`;

describe('calculator labels per engine', () => {
  it('should ask only for the lesson labels in the lesson, with its reference note', () => {
    asked.clear();
    const { container } = render(
      <CompoundInterestCalculator engine="lesson" enableAnalytics={false} />
    );
    for (const [lesson, tool] of PAIRS) {
      expect(asked, lesson).toContain(lessonKey(lesson));
      expect(asked, tool).not.toContain(tool);
    }
    expect(container.textContent).toContain(lessonKey('referenceNote'));
  });

  it('should ask for no Learn label on a tool page', () => {
    asked.clear();
    render(<CompoundInterestCalculator engine="tool" enableAnalytics={false} />);
    for (const [, tool] of PAIRS) expect(asked, tool).toContain(tool);
    expect([...asked].filter((id) => id.startsWith('learn.'))).toEqual([]);
  });
});
