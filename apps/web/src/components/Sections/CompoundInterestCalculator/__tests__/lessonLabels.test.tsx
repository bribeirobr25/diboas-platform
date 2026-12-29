/**
 * Talk 1's calculator names its bank line and rates as references (docs #393); the tool pages keep
 * the shared labels. They do not load the `learn` catalogue, so a lesson label there would show a
 * raw key to visitors.
 *
 * @vitest-environment happy-dom
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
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
  ['outputConservative', 'learn-compound-interest.calculator.outputConservative'],
  ['outputHistorical', 'learn-compound-interest.calculator.outputHistorical'],
  ['outputOptimistic', 'learn-compound-interest.calculator.outputOptimistic'],
  ['lastUpdatedLabel', 'learn-compound-interest.lesson.lastUpdated.label'],
  ['disclaimer', 'common.disclaimers.educationalProjection'],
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
    for (const shown of ['referenceNote', 'disclaimer'])
      expect(container.textContent).toContain(lessonKey(shown));
  });

  it('should ask for no Learn label on a tool page', () => {
    asked.clear();
    const { container } = render(
      <CompoundInterestCalculator engine="tool" enableAnalytics={false} />
    );
    for (const [, tool] of PAIRS) expect(asked, tool).toContain(tool);
    expect(container.textContent).toContain('common.disclaimers.educationalProjection');
    expect([...asked].filter((id) => id.startsWith('learn.'))).toEqual([]);
  });
});

/** The four lines of every compound chart (docs #413, 5.1175): apart without colour, and each one visible on white. */
describe('calculator lines per engine', () => {
  const lines = (root: Element) =>
    [...root.querySelectorAll<SVGPathElement>('path[data-scenario]')].map((p) => ({
      scenario: p.getAttribute('data-scenario') as string,
      stroke: p.getAttribute('stroke') as string,
      dash: p.style.strokeDasharray,
    }));

  // What the 32-unit sample shows of each pattern. Two unequal dashes for B would look like C.
  const LEGEND_MARKS: Record<string, number[]> = {
    bank: [3, 3, 3, 2],
    conservative: [32],
    historical: [12, 12],
    optimistic: [20, 4],
  };
  const marks = (dash: string) => {
    if (dash === 'none') return [32];
    const steps = dash.split(/[ ,]+/).map(parseFloat);
    const seen: number[] = [];
    for (let x = 0, i = 0; x < 32; x += steps[i % steps.length], i += 1)
      if (i % 2 === 0) seen.push(Math.min(steps[i % steps.length], 32 - x));
    return seen;
  };

  it('should give each lesson line its own pattern, the same one in the legend', () => {
    const { container } = render(
      <CompoundInterestCalculator engine="lesson" enableAnalytics={false} />
    );
    const drawn = lines(container);
    expect(drawn.map((l) => l.scenario).sort()).toEqual([
      'bank',
      'conservative',
      'historical',
      'optimistic',
    ]);
    // Also under `none`: an empty inline style would leave the pattern to the stylesheet.
    for (const l of drawn) expect(l.dash, l.scenario).not.toBe('');
    expect(new Set(drawn.map((l) => l.dash)).size).toBe(4);
    for (const l of drawn) {
      const sample = container.querySelector<SVGLineElement>(
        `li[data-scenario="${l.scenario}"] svg line`
      );
      expect(sample?.getAttribute('stroke'), l.scenario).toBe(l.stroke);
      expect(sample?.getAttribute('stroke-width'), l.scenario).toBe(
        l.scenario === 'bank' ? '6' : '3'
      );
      expect(sample?.style.strokeDasharray, l.scenario).toBe(l.dash);
      expect(marks(l.dash), `${l.scenario} in the legend`).toEqual(LEGEND_MARKS[l.scenario]);
    }
  });

  it('should give each lesson line at least 3:1 on white', () => {
    const css = readFileSync(join(process.cwd(), 'src/styles/design-tokens.css'), 'utf8');
    const luminance = (hex: string) =>
      [1, 3, 5]
        .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
        .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
        .reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
    const { container } = render(
      <CompoundInterestCalculator engine="lesson" enableAnalytics={false} />
    );
    for (const { scenario, stroke } of lines(container)) {
      const token = stroke.match(/^var\((--color-[\w-]+)\)$/)?.[1];
      const hex = css.match(new RegExp(`^\\s*${token}: (#[0-9a-f]{6});`, 'm'))?.[1];
      expect(hex, `${scenario}: ${stroke}`).toBeDefined();
      expect(1.05 / (luminance(hex as string) + 0.05), scenario).toBeGreaterThanOrEqual(3);
    }
  });

  /** Founder ruling P2-c: a tool page shows its default scenario stronger; a talk or a story shows none stronger. */
  it.each([
    ['a talk', { engine: 'lesson' }, '3'],
    ['a story', { engine: 'tool', presentation: 'contextual' }, '3'],
    ['a tool page', { engine: 'tool' }, '4.5'],
  ] as const)('should draw the same four lines in %s', (_, props, conservative) => {
    const { container } = render(<CompoundInterestCalculator {...props} enableAnalytics={false} />);
    const drawn = [...container.querySelectorAll('path[data-scenario]')];
    const samples = [...container.querySelectorAll('li[data-scenario] svg line')];
    const look = (line: Element) => [
      line.getAttribute('stroke'),
      (line as SVGElement).style.strokeDasharray,
      line.getAttribute('stroke-width'),
    ];
    expect(drawn.map(look)).toEqual([
      ['var(--color-slate-500)', '3 7', '6'],
      ['var(--color-teal-700)', 'none', conservative],
      ['var(--color-teal-600)', '12 8', '3'],
      ['var(--color-teal-800)', '20 6 4 6', '3'],
    ]);
    expect(samples.map(look)).toEqual(drawn.map(look));
  });
});
