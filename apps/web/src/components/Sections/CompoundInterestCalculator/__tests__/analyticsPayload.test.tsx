/**
 * The three calculators on this component (Compound Interest, Retirement, Goal Savings) send only which tool, the
 * language and the time with their analytics: never what the person typed (L33 A2, docs #560 and #568). The other
 * eight tools (Money Jobs included) already send exactly this through `useCalculatorAnalytics`.
 *
 * @vitest-environment happy-dom
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render } from '@testing-library/react';

vi.mock('@diboas/i18n/client', () => ({
  useTranslation: () => ({
    locale: 'en',
    messages: {},
    formatMessage: ({ id }: { id: string }) => id,
  }),
}));
const { track } = vi.hoisted(() => ({ track: vi.fn() }));
vi.mock('@/lib/analytics', () => ({ analyticsService: { track } }));

import { CompoundInterestCalculator } from '..';
import { compoundToolSettings } from '@/lib/tools/panels';
import { CALCULATOR_EVENTS } from '@/lib/compound-interest';

const TOOLS = ['compound-interest', 'retirement', 'goal-savings'] as const;
const ALLOWED = ['locale', 'timestamp', 'tool_key'];
// A value no default, bound or rounding could produce by chance, so finding it anywhere means it leaked.
const SENTINEL = 123_456;

beforeEach(() => {
  vi.useFakeTimers();
  track.mockClear();
});
afterEach(() => vi.useRealTimers());

describe('calculator analytics payload (L33 A2)', () => {
  for (const tool of TOOLS)
    it(`should send only tool_key, locale and timestamp for ${tool}, never the typed values`, () => {
      const settings = compoundToolSettings(tool, 'en');
      render(
        <CompoundInterestCalculator
          {...settings}
          initialInput={{ ...settings.initialInput, amount: SENTINEL, years: 37 }}
          enableAnalytics
        />
      );
      act(() => {
        vi.advanceTimersByTime(10_000);
      });
      const names = track.mock.calls.map(([e]) => e.name);
      expect(names).toContain(CALCULATOR_EVENTS.OPENED);
      expect(names).toContain(CALCULATOR_EVENTS.COMPUTATION_COMPLETED);
      for (const [event] of track.mock.calls) {
        expect(Object.keys(event.parameters).sort(), event.name).toEqual(ALLOWED);
        expect(event.parameters.tool_key).toBe(tool);
        expect(JSON.stringify(event.parameters)).not.toContain(String(SENTINEL));
      }
    });

  it('should send nothing when analytics is off (the panels inside talks)', () => {
    render(
      <CompoundInterestCalculator
        {...compoundToolSettings('retirement', 'en')}
        enableAnalytics={false}
      />
    );
    act(() => {
      vi.advanceTimersByTime(10_000);
    });
    expect(track).not.toHaveBeenCalled();
  });

  it('should name its tool on each of the three tool pages', () => {
    const page = (tool: string) =>
      readFileSync(
        join(__dirname, `../../../../app/[locale]/(landing)/tools/${tool}/page.tsx`),
        'utf8'
      );
    for (const tool of TOOLS)
      expect(
        page(tool).includes(`compoundToolSettings('${tool}'`) ||
          page(tool).includes(`toolKey="${tool}"`),
        tool
      ).toBe(true);
  });
});
