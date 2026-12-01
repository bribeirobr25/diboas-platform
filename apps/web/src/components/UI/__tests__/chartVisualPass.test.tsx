/**
 * Chart guards from the 2026-11-11 visual pass (production, desktop + phone)
 * and its five-reviewer audit (PR #897). Gate rows: CHART-DRAW-1, CHART-AXIS-1,
 * CHART-PHONE-1 in docs/tech/engineering-gates.md.
 *
 *   * DivergenceChart (currency, asset-history and idle-cash results, the fee
 *     comparison): on a desktop the drawn lines stopped ~20% short of their end
 *     dots. The lines use `vector-effect: non-scaling-stroke`, so the dash is
 *     applied in screen space while `pathLength={1}` measures in viewBox units.
 *     The chart now keeps the dash at max(1, rendered/viewBox) from a
 *     ResizeObserver's content box.
 *   * CompoundChart (retirement, compound interest, goal savings, Learn talk 1):
 *     the year axis skipped 15; full currency figures were clipped; compact
 *     labels on maxValue/4 ticks printed wrong and repeated values. Ticks are
 *     now even years and round 1-2-5 values.
 *   * Phone labels (~5.5px) are enlarged by a max-width: 640px block (CompoundChart, the
 *     history chart); DivergenceChart's by a 640 px CONTAINER query, and below 400 px of
 *     chart width it shows a narrow drawing with an HTML legend (C2-S G8, `5.907`).
 *
 * @vitest-environment happy-dom
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { act, cleanup, render } from '@testing-library/react';
import { DivergenceChart } from '../DivergenceChart';
import { figureStep } from '../DivergenceChart/DivergenceChart';
import { CompoundChart } from '../CompoundChart/CompoundChart';
import { compoundXTicks, compoundYTicks } from '@/lib/compound-interest/chartAxis';
import { formatCurrency, SCENARIO_RATES, type ScenarioSeries } from '@/lib/compound-interest';

afterEach(cleanup);

/** A component's stylesheet with its comments removed: a commented-out rule pins nothing. */
const css = (name: string) =>
  readFileSync(join(__dirname, `../${name}/${name}.module.css`), 'utf8').replace(
    /\/\*[\s\S]*?\*\//g,
    ''
  );
/** The body of an `@container dc (…)` block, found by its exact query. */
const containerBlock = (source: string, query: string) => {
  const at = source.indexOf(`@container dc (${query})`);
  expect(at, `the @container dc (${query}) block`).toBeGreaterThan(-1);
  return source.slice(at, source.indexOf('\n}\n', at));
};
const phoneBlock = (source: string) => {
  const at = source.indexOf('@media (max-width: 640px)');
  expect(at, 'the phone block').toBeGreaterThan(-1);
  return source.slice(at, source.indexOf('\n}\n', at));
};

describe('DivergenceChart draw length', () => {
  const originalObserver = globalThis.ResizeObserver;
  afterEach(() => {
    globalThis.ResizeObserver = originalObserver;
  });

  function stubObserver() {
    const state: { fire?: (width: number) => void; disconnected: boolean } = {
      disconnected: false,
    };
    globalThis.ResizeObserver = class {
      constructor(cb: (entries: Array<{ contentRect: { width: number } }>) => void) {
        state.fire = (width) => cb([{ contentRect: { width } }]);
      }
      observe() {}
      disconnect() {
        state.disconnected = true;
      }
      unobserve() {}
    } as unknown as typeof ResizeObserver;
    return state;
  }

  it('should set the dash to the rendered width over the viewBox width when the chart is wider than the viewBox', () => {
    const observer = stubObserver();
    const { container } = render(
      <DivergenceChart
        ariaLabel="chart"
        series={[{ id: 'a', label: 'A', values: [1, 2], variant: 'primary' }]}
      />
    );
    // C2-S G8: the dash lives on the WRAPPER, and both drawings inherit it.
    const root = container.querySelector<HTMLElement>('[data-chart="divergence"]')!;
    const dash = () => Number(root.style.getPropertyValue('--dc-dash'));
    const unscale = () => Number(root.style.getPropertyValue('--dc-unscale'));
    observer.fire!(798);
    expect(dash()).toBeCloseTo((798 / 640) * 1.02, 5);
    expect(unscale()).toBeCloseTo(640 / 798, 5);
    observer.fire!(293); // a phone: the dash never drops below one line length
    expect(dash()).toBeCloseTo(1.02, 5);
    expect(unscale()).toBeCloseTo(640 / 293, 5);
    for (const svg of container.querySelectorAll<SVGElement>('svg[viewBox="0 0 640 320"]'))
      expect(svg.style.getPropertyValue('--dc-dash'), 'set on the wrapper only').toBe('');
  });

  it('should keep the last dash when the observer reports a zero width', () => {
    const observer = stubObserver();
    const { container } = render(
      <DivergenceChart ariaLabel="chart" series={[{ id: 'a', label: 'A', values: [1, 2] }]} />
    );
    const root = container.querySelector<HTMLElement>('[data-chart="divergence"]')!;
    observer.fire!(900);
    const before = root.style.getPropertyValue('--dc-dash');
    observer.fire!(0);
    expect(root.style.getPropertyValue('--dc-dash')).toBe(before);
    expect(before).not.toBe('');
  });

  it('should disconnect the observer when the chart unmounts', () => {
    const observer = stubObserver();
    const { unmount } = render(
      <DivergenceChart ariaLabel="chart" series={[{ id: 'a', label: 'A', values: [1, 2] }]} />
    );
    expect(observer.disconnected).toBe(false);
    unmount();
    expect(observer.disconnected).toBe(true);
  });

  it('should render, with a fallback dash that covers the line, when ResizeObserver is missing', () => {
    // @ts-expect-error — simulating a browser that lacks the API
    globalThis.ResizeObserver = undefined;
    expect(() =>
      render(
        <DivergenceChart ariaLabel="chart" series={[{ id: 'a', label: 'A', values: [1, 2] }]} />
      )
    ).not.toThrow();
    const source = css('DivergenceChart');
    expect(source).toMatch(/stroke-dasharray:\s*var\(--dc-dash,\s*4\)/);
    expect(source).toMatch(/stroke-dashoffset:\s*var\(--dc-dash,\s*4\)/);
  });

  it('should draw the whole line and cancel the transition when the user prefers reduced motion', () => {
    const source = css('DivergenceChart');
    const reduced = source.slice(source.indexOf('prefers-reduced-motion'));
    // Both selectors: `.isDrawn .line` (0,2,0) would otherwise keep its transition.
    expect(reduced).toMatch(
      /\.line,\s*\.isDrawn \.line\s*\{[^}]*stroke-dasharray:\s*none[^}]*transition:\s*none/
    );
    const undrawn = source.match(/\n\.line\s*\{[^}]*\}/)![0];
    expect(undrawn).not.toMatch(/transition/);
    expect(source).toMatch(/\.isDrawn \.line\s*\{[^}]*transition:\s*stroke-dashoffset/);
  });

  it('should enlarge the wide labels in two gentle steps under 640 px of CHART width, each name moved down', () => {
    const source = css('DivergenceChart');
    const step1 = containerBlock(source, 'width <= 640px');
    expect(step1).toMatch(/\.endLabel,\s*\.caption\s*\{[^}]*font-size:\s*var\(--font-size-md\)/);
    expect(step1).toMatch(/letter-spacing:\s*0;/);
    expect(step1).toMatch(/\.endLabel\s*\{\s*transform:\s*translateY\(3px\);/);
    const step2 = containerBlock(source, 'width < 520px');
    expect(step2).toMatch(/\.endLabel,\s*\.caption\s*\{[^}]*font-size:\s*var\(--font-size-lg\)/);
    expect(step2).toMatch(/\.endLabel\s*\{\s*transform:\s*translateY\(5px\);/);
    for (const block of [step1, step2]) expect(block).not.toMatch(/display/);
    // A container query, not the viewport: the chart's own width decides (plan C2 §10.3).
    expect(source).not.toMatch(/@media \(max-width: 640px\)/);
  });
});

/**
 * C2-S G8 (`5.907`; plan C2 §10.3, C2-S §6.8): two drawings, one shown. happy-dom applies no
 * container queries, so the CSS is pinned from source and the rendered switch is checked
 * by the Playwright spec `tests/e2e/divergenceChartContainer.spec.ts` (399 vs 401 px).
 */
describe('DivergenceChart — two drawings, one shown', () => {
  const three = [
    { id: 'cash', label: 'Cash', values: [100, 90], variant: 'muted' as const },
    { id: 'diboas', label: 'diBoaS', values: [100, 140], variant: 'primary' as const },
    { id: 'bank', label: 'Bank', values: [100, 101], variant: 'muted' as const },
  ];
  const renderChart = (props: Partial<Parameters<typeof DivergenceChart>[0]> = {}) =>
    render(
      <DivergenceChart
        ariaLabel="Cash ends at 90, diBoaS at 140, bank at 101."
        series={three}
        formatValue={(n) => `€${n}`}
        {...props}
      />
    ).container;

  it('should pin the exact container, the 400 px query and the hidden sets in the source', () => {
    const source = css('DivergenceChart');
    expect(source).toMatch(
      /\.root\s*\{[^}]*container-type:\s*inline-size;[^}]*container-name:\s*dc;/
    );
    expect(source).toMatch(/\.root\s*\{[^}]*padding:\s*0;[^}]*border:\s*0;/);
    expect(source).toMatch(/\.narrow,\s*\.legend,\s*\.captions\s*\{\s*display:\s*none;\s*\}/);
    const block = containerBlock(source, 'width < 400px');
    expect(block).toMatch(/\.wide\s*\{\s*display:\s*none;\s*\}/);
    expect(block).toMatch(/\.narrow\s*\{\s*display:\s*block;\s*\}/);
    expect(block).toMatch(/\.legend,\s*\.captions\s*\{\s*display:\s*flex;\s*\}/);
    expect(source).toMatch(
      /\.marker\s*\{[^}]*transform:\s*scale\(var\(--dc-unscale,\s*var\(--dc-unscale-guess,\s*[\d.]+\)\)\);[^}]*transform-box:\s*fill-box;[^}]*transform-origin:\s*center;/
    );
    // Outside the 400 px block, nothing gives the narrow set a display (a stray `display:
    // flex` would show the legend or captions on a wide chart, G8 tests audit).
    const outside = source.replace(/@container dc \(width < 400px\)\s*\{[\s\S]*?\n\}\n/, '');
    for (const m of outside.matchAll(/([^{}]*)\{([^{}]*)\}/g)) {
      const [selector, body] = [m[1]!, m[2]!];
      if (/\.(narrow|legend|captions)\b/.test(selector) && /display\s*:/.test(body))
        expect(body.trim(), selector.trim()).toMatch(/^display:\s*none;$/);
    }
  });

  it('should render both drawings hidden from assistive technology inside one role="img" with the sentence', () => {
    const c = renderChart();
    const img = c.querySelector('[role="img"]')!;
    expect(img.getAttribute('aria-label')).toBe('Cash ends at 90, diBoaS at 140, bank at 101.');
    const svgs = img.querySelectorAll(':scope > svg');
    expect(svgs).toHaveLength(2);
    expect(svgs[0]!.getAttribute('class')).toMatch(/_wide_/);
    expect(svgs[1]!.getAttribute('class')).toMatch(/_narrow_/);
    for (const svg of svgs) expect(svg.getAttribute('aria-hidden')).toBe('true');
    expect(c.querySelectorAll('[role="img"]')).toHaveLength(1);
  });

  it('should draw no text and no leader line on the narrow drawing, and keep the labels on the wide one', () => {
    const c = renderChart({ xCaptions: ['Today', '1 year'] });
    const [wide, narrow] = c.querySelectorAll('[role="img"] > svg');
    expect(narrow!.querySelectorAll('text, line')).toHaveLength(0);
    expect([...wide!.querySelectorAll('text')].map((t) => t.textContent)).toEqual(
      expect.arrayContaining(['€90', 'Cash', '€140', 'diBoaS', '€101', 'Bank', 'Today', '1 year'])
    );
  });

  it('should end the narrow lines in a circle, a square, then a triangle, repeated in the legend; the wide drawing keeps its round dots', () => {
    const c = renderChart();
    const [wide, narrow] = c.querySelectorAll('[role="img"] > svg');
    const groups = [...narrow!.querySelectorAll(':scope > g[data-shape]')];
    expect(groups.map((g) => g.getAttribute('data-shape'))).toEqual([
      'square',
      'circle',
      'triangle',
    ]);
    expect(groups[1]!.querySelector('circle')).not.toBeNull();
    expect(groups[0]!.querySelector('rect')).not.toBeNull();
    expect(groups[2]!.querySelector('polygon')).not.toBeNull();
    // Every narrow end marker scales to a constant pixel size.
    for (const g of groups)
      expect(g.querySelector('circle, rect, polygon')!.getAttribute('class')).toMatch(/_marker_/);
    // Decision E: the wide drawing is unchanged — round end dots, r 5 (primary) and 3.5.
    const wideDots = [...wide!.querySelectorAll(':scope > g > circle')].map((d) =>
      d.getAttribute('r')
    );
    expect(wideDots).toEqual(['3.5', '5', '3.5']);
    expect(wide!.querySelectorAll('rect, polygon, [data-shape]')).toHaveLength(0);
    const legend = [...c.querySelectorAll('ul li')].map((li) => [
      li.textContent,
      li.querySelector('svg')!.getAttribute('data-shape'),
    ]);
    expect(legend).toEqual([
      ['diBoaS', 'circle'],
      ['Bank', 'triangle'],
      ['Cash', 'square'],
    ]);
  });

  it('should give a fourth muted line a diamond, a fifth a square again, and a series with no variant a muted shape', () => {
    const c = renderChart({
      series: [
        { id: 'a', label: 'A', values: [1, 5], variant: 'muted' },
        { id: 'b', label: 'B', values: [1, 4] },
        { id: 'p', label: 'P', values: [1, 9], variant: 'primary' },
        { id: 'c', label: 'C', values: [1, 3], variant: 'muted' },
        { id: 'd', label: 'D', values: [1, 2], variant: 'muted' },
      ],
    });
    const narrow = c.querySelectorAll('[role="img"] > svg')[1]!;
    expect(
      [...narrow.querySelectorAll(':scope > g[data-shape]')].map((g) =>
        g.getAttribute('data-shape')
      )
    ).toEqual(['square', 'triangle', 'circle', 'diamond', 'square']);
  });

  it('should keep series order between equal end values, in the legend as in the drawing', () => {
    const c = renderChart({
      series: [
        { id: 'x', label: 'X', values: [1, 3], variant: 'muted' },
        { id: 'y', label: 'Y', values: [1, 3], variant: 'primary' },
      ],
    });
    expect([...c.querySelectorAll('ul li')].map((li) => li.textContent)).toEqual(['X', 'Y']);
  });

  it("should list the legend in the lines' top-to-bottom end order (the highest end first)", () => {
    const c = renderChart();
    expect([...c.querySelectorAll('ul li')].map((li) => li.textContent)).toEqual([
      'diBoaS',
      'Bank',
      'Cash',
    ]);
  });

  it('should show labels only, as real text, by default; values hidden from assistive technology on request', () => {
    const labels = renderChart();
    const ul = labels.querySelector('ul')!;
    expect(ul.getAttribute('aria-hidden')).toBeNull();
    expect(ul.textContent).not.toMatch(/€/);
    cleanup();
    const values = renderChart({ legend: 'values' });
    const vul = values.querySelector('ul')!;
    expect(vul.getAttribute('aria-hidden')).toBe('true');
    expect([...vul.querySelectorAll('li')].map((li) => li.textContent)).toEqual([
      'diBoaS€140',
      'Bank€101',
      'Cash€90',
    ]);
  });

  it('should render the captions below only when the chart has them', () => {
    expect(renderChart().querySelector('p')).toBeNull();
    cleanup();
    const p = renderChart({ xCaptions: ['Today', '1 year'] }).querySelector('p')!;
    expect([...p.querySelectorAll('span')].map((s) => s.textContent)).toEqual([
      'Today',
      ' – ',
      '1 year',
    ]);
    // The separator is read and copied, not seen ("Today – 1 year", never "Today1 year").
    expect(p.querySelectorAll('span')[1]!.getAttribute('class')).toBe('sr-only');
  });

  it("should share each line's stroke width and opacity with its legend swatch", () => {
    const source = css('DivergenceChart');
    expect(source).toMatch(
      /\.line,\s*\.swatchLine\s*\{\s*stroke-width:\s*var\(--dc-stroke-width\);\s*opacity:\s*var\(--dc-line-opacity\);/
    );
    expect(source).toMatch(/\.primary\s*\{\s*--dc-stroke-width:\s*3;\s*--dc-line-opacity:\s*1;/);
    expect(source).toMatch(/\.muted\s*\{\s*--dc-stroke-width:\s*2;\s*--dc-line-opacity:\s*0\.7;/);
    // No rule sets a width or opacity of its own on a line or a swatch (the forced-colours
    // block, which makes every line opaque in high contrast, is the one exception).
    const normal = source.replace(/@media \(forced-colors: active\)\s*\{[\s\S]*?\n\}\n?/, '');
    expect(normal).not.toBe(source);
    for (const m of normal.matchAll(/([^{}]*)\{([^{}]*)\}/g))
      if (/\.(line|swatchLine)\b/.test(m[1]!) && !/^\s*\.line,\s*\.swatchLine\s*$/.test(m[1]!))
        expect(m[2], m[1]!.trim()).not.toMatch(/stroke-width|(^|;)\s*opacity/);
  });

  it('should stay visible in forced colours and in one piece when printed (G8 accessibility and rendering audits)', () => {
    const source = css('DivergenceChart');
    const forced = source.slice(source.indexOf('@media (forced-colors: active)'));
    expect(forced).toMatch(
      /\.line,\s*\.swatchLine,\s*\.baseline,\s*\.labelLeader\s*\{\s*stroke:\s*CanvasText;\s*opacity:\s*1;/
    );
    expect(forced).toMatch(
      /\.primary \.line,\s*\.primary \.swatchLine\s*\{\s*stroke:\s*Highlight;/
    );
    expect(forced).toMatch(/\.endValue,\s*\.endLabel,\s*\.caption\s*\{\s*fill:\s*CanvasText;/);
    expect(source).toMatch(/\.root\s*\{[^}]*break-inside:\s*avoid;/);
  });

  it("should step every end figure down together, by the chart's longest figure, on the wide drawing", () => {
    // Part E (798 px): 10 characters ran over at 24 px, 12 at 20 px; 13 need 16 px. One step per
    // chart: the primary figure is never the smallest (G8 rendering audit).
    const figures: Record<number, string> = {
      90: 'R$ 69.572',
      101: 'R$ 65.000',
      140: 'R$ 1.109.850',
    };
    const c = renderChart({ formatValue: (n) => figures[n] ?? String(n) });
    const classes = [...c.querySelectorAll('[role="img"] > svg:first-child text')]
      .filter((t) => t.textContent?.startsWith('R$'))
      .map((t) => t.getAttribute('class'));
    expect(classes).toHaveLength(3);
    expect(new Set(classes).size).toBe(1);
    expect(classes[0]).toMatch(/endValueLonger_/);
    cleanup();
    const short = renderChart({ formatValue: (n) => `€${n}` });
    for (const t of short.querySelectorAll('[role="img"] > svg:first-child text'))
      expect(t.getAttribute('class')).not.toMatch(/endValueLong/);
    expect(figureStep('R$ 69.572')).toBe(0);
    expect(figureStep('R$ 108.833')).toBe(1);
    expect(figureStep('R$ 1.109.85')).toBe(1); // 11 characters
    expect(figureStep('1.109.850 €')).toBe(1); // de/es: 11 characters
    expect(figureStep('R$ 1.109.850')).toBe(2);
    expect(figureStep('R$ 12.345.678')).toBe(3);
    expect(figureStep('₹ 1,23,45,678')).toBe(3);
    const source = css('DivergenceChart');
    expect(source).toMatch(/\.endValueLong\s*\{\s*font-size:\s*var\(--font-size-xl\);/);
    expect(source).toMatch(/\.endValueLonger\s*\{\s*font-size:\s*var\(--font-size-lg\);/);
    expect(source).toMatch(/\.endValueLongest\s*\{\s*font-size:\s*var\(--font-size-md\);/);
  });

  it('should observe the WRAPPER for both the draw-on and the size, and mark the wrapper drawn', async () => {
    const seen: { io?: Element; ro?: Element; fire?: () => void } = {};
    const [IO, RO] = [globalThis.IntersectionObserver, globalThis.ResizeObserver];
    globalThis.IntersectionObserver = class {
      constructor(private cb: IntersectionObserverCallback) {}
      observe(el: Element) {
        seen.io = el;
        seen.fire = () =>
          this.cb(
            [{ isIntersecting: true, target: el } as IntersectionObserverEntry],
            this as never
          );
      }
      disconnect() {}
      unobserve() {}
      takeRecords() {
        return [];
      }
    } as unknown as typeof IntersectionObserver;
    globalThis.ResizeObserver = class {
      observe(el: Element) {
        seen.ro = el;
      }
      disconnect() {}
      unobserve() {}
    } as unknown as typeof ResizeObserver;
    try {
      const c = renderChart();
      const root = c.querySelector('[data-chart="divergence"]')!;
      expect(seen.io, 'the draw-on observer watches the wrapper').toBe(root);
      expect(seen.ro, 'the size observer watches the wrapper').toBe(root);
      expect(root.getAttribute('class')).not.toMatch(/isDrawn/);
      await act(async () => seen.fire!());
      expect(root.getAttribute('class')).toMatch(/_isDrawn_/);
      for (const svg of root.querySelectorAll('svg'))
        expect(svg.getAttribute('class') ?? '').not.toMatch(/isDrawn/);
      expect(css('DivergenceChart')).toMatch(/\.isDrawn \.line\s*\{/);
    } finally {
      globalThis.IntersectionObserver = IO;
      globalThis.ResizeObserver = RO;
    }
  });
});

describe('compoundXTicks', () => {
  it.each([
    [25, [0, 5, 10, 15, 20, 25]],
    [30, [0, 5, 10, 15, 20, 25, 30]],
    [40, [0, 10, 20, 30, 40]],
    [12, [0, 2, 4, 6, 8, 10, 12]],
    [7, [0, 2, 4, 6, 7]],
    [3, [0, 1, 2, 3]],
    [1, [0, 1]],
    [0, [0]],
  ])('should space the ticks evenly and end on the horizon when years = %i', (years, ticks) => {
    expect(compoundXTicks(years)).toEqual(ticks);
  });

  it('should drop a step tick when it sits closer to the horizon than half a step', () => {
    // 21 years, step 5: 20 sits one year from 21 and would collide with it.
    expect(compoundXTicks(21)).toEqual([0, 5, 10, 15, 21]);
  });
});

describe('compoundYTicks', () => {
  const maxima = Array.from({ length: 400 }, (_, i) => 10 ** (i / 40)); // 1 .. 1e10

  it('should cover the maximum with a round 1-2-5 step in at most four steps when given any maximum', () => {
    for (const max of maxima) {
      const { ticks, top } = compoundYTicks(max);
      const step = ticks[1]!;
      const mantissa = step / 10 ** Math.floor(Math.log10(step) + 1e-9);
      expect([1, 2, 5]).toContain(Number(mantissa.toFixed(6)));
      expect(top).toBeGreaterThanOrEqual(max - 1e-6);
      expect(ticks.length - 1).toBeLessThanOrEqual(4);
      expect(top - step).toBeLessThan(max);
    }
  });

  it.each(['en', 'pt-BR', 'es', 'de'] as const)(
    'should give every grid line a distinct, exact compact label when locale = %s',
    (locale) => {
      for (const max of maxima) {
        const labels = compoundYTicks(max).ticks.map((v) => {
          const compact = formatCurrency(v, locale, {
            notation: 'compact',
            minimumFractionDigits: 0,
            maximumFractionDigits: 1,
          });
          const precise = formatCurrency(v, locale, {
            notation: 'compact',
            minimumFractionDigits: 0,
            maximumFractionDigits: 4,
          });
          // One fraction digit loses nothing: the label is the tick's value.
          expect(compact, `${locale} ${max}`).toBe(precise);
          return compact;
        });
        expect(new Set(labels).size, `${locale} ${max}: ${labels.join(' | ')}`).toBe(labels.length);
      }
    }
  );

  it('should return a usable axis when the maximum is zero or not a number', () => {
    expect(compoundYTicks(0)).toEqual({ ticks: [0, 1], top: 1 });
    expect(compoundYTicks(Number.NaN)).toEqual({ ticks: [0, 1], top: 1 });
  });
});

describe('CompoundChart value labels', () => {
  const series = (max: number): ScenarioSeries[] =>
    (['bank', 'conservative', 'historical', 'optimistic'] as const).map((scenario, i) => ({
      scenario,
      rate: i,
      yearlyValues: Array.from({ length: 26 }, (_, y) => (max * y * (i + 1)) / 100),
      finalValue: max * (i + 1) * 0.25,
    }));
  const renderChart = (max: number, locale: 'en' | 'pt-BR' | 'es' | 'de') =>
    render(
      <CompoundChart
        series={series(max)}
        highlightedScenario="historical"
        locale={locale}
        ariaLabel="chart"
        tableLabels={{ scenario: 's', rate: 'r', total: 't' }}
        scenarioLabels={{ bank: 'b', conservative: 'c', historical: 'h', optimistic: 'o' }}
      />
    );
  // 5.920: the screen-reader table read the hedged local rate raw ("7.58850000000002%"), a rate no
  // visible figure shows. It reads the rate the row's label names: the bank's own, or the stated
  // dollar scenario rate, whatever rate the engine computed the line with.
  it('should read the bank rate and each stated scenario rate in the screen-reader table', () => {
    const hedged = series(40000).map((s, i) => ({
      ...s,
      rate: [6.83, 7.58850000000002, 10.52, 12][i] ?? s.rate,
    }));
    const { container } = render(
      <CompoundChart
        series={hedged}
        highlightedScenario="historical"
        locale="pt-BR"
        ariaLabel="chart"
        tableLabels={{ scenario: 's', rate: 'r', total: 't' }}
        scenarioLabels={{ bank: 'b', conservative: 'c', historical: 'h', optimistic: 'o' }}
      />
    );
    const rates = [...container.querySelectorAll('tbody tr')].map(
      (row) => row.querySelectorAll('td')[0]?.textContent
    );
    expect(rates).toEqual([
      '6,83%',
      `${SCENARIO_RATES.conservative}%`,
      `${SCENARIO_RATES.historical}%`,
      `${SCENARIO_RATES.optimistic}%`,
    ]);
  });

  const yLabels = (container: HTMLElement) =>
    [...container.querySelectorAll('svg text')]
      .filter((t) => /yLabel/.test(t.getAttribute('class') ?? ''))
      .map((t) => (t.textContent ?? '').replace(/\s/g, ' '));

  it.each([
    ['en', 1_159_589, ['$0', '$500K', '$1M', '$1.5M']],
    ['en', 2_400, ['$0', '$1K', '$2K', '$3K']],
    ['pt-BR', 1_159_589, ['R$ 0', 'R$ 500 mil', 'R$ 1 mi', 'R$ 1,5 mi']],
    ['de', 1_159_589, ['0 €', '500.000 €', '1 Mio. €', '1,5 Mio. €']],
  ] as const)(
    'should label the value axis on round compact values when locale = %s and the maximum is %i',
    (locale, max, expected) => {
      const { container } = renderChart(max, locale);
      expect(yLabels(container)).toEqual(expected);
    }
  );

  it('should keep the full figure in the table when the axis is compact', () => {
    const { container } = renderChart(1_159_589, 'en');
    expect(container.querySelector('table')!.textContent).toMatch(/1,159,589/);
  });

  it('should move the value labels inside the plot, with a halo, when the viewport is a phone', () => {
    const block = phoneBlock(css('CompoundChart'));
    expect(block).toMatch(/\.axisLabel\s*\{[^}]*font-size:\s*var\(--font-size-2xl\)/);
    expect(block).toMatch(/\.yLabel\s*\{[^}]*text-anchor:\s*start/);
    expect(block).toMatch(
      /\.yLabel\s*\{[^}]*paint-order:\s*stroke[^}]*stroke:\s*var\(--color-white\)/
    );
    expect(block).toMatch(/\.yLabelZero\s*\{[^}]*display:\s*none/);
  });
});
