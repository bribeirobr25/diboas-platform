/**
 * C2-S G8 (`5.907`; gates CHART-PHONE-1, CHART-DRAW-1): the divergence chart shows exactly ONE
 * drawing, chosen by a container query on its wrapper: the narrow drawing (with its HTML legend
 * and captions) below 400 px of CHART width, the wide drawing from 400 px. happy-dom applies
 * no container queries and no draw-on, so this is the rendered check:
 *   - exactly one drawing, and the narrow set only with the narrow drawing, at nine widths;
 *   - the wide lines draw fully once in view (the draw-on lives on the wrapper);
 *   - the narrow markers keep a constant pixel size and sit on their line ends.
 * The home fee table's chart (no captions) and a tool's (with captions) are both read.
 */
import { expect, test, type Locator, type Page } from '@playwright/test';

test.use({ viewport: { width: 1280, height: 900 } });
test.setTimeout(90_000);

async function openFeeTableChart(page: Page): Promise<Locator> {
  await page.goto('/en');
  await page.waitForLoadState('networkidle');
  const toggle = page
    .locator('button[aria-expanded="false"]')
    .filter({ has: page.locator('[class*="expandToggleText"]') })
    .first();
  await toggle.scrollIntoViewIfNeeded();
  await toggle.click();
  const root = page.locator('[data-chart="divergence"]').first();
  await root.waitFor({ state: 'visible' });
  return root;
}

/** Set the wrapper's width, wait two frames (the observer runs after layout), read the state. */
async function stateAt(root: Locator, width: number) {
  await root.evaluate((el, w) => {
    (el as HTMLElement).style.width = `${w}px`;
  }, width);
  await root.evaluate(
    () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(null))))
  );
  return root.evaluate((el) => {
    const shown = (n: Element | null | undefined) => !!n && getComputedStyle(n).display !== 'none';
    const [wide, narrow] = [...el.querySelectorAll('[role="img"] > svg')];
    return {
      visible: [wide, narrow].filter((s) => shown(s)).length,
      wide: shown(wide),
      legend: shown(el.querySelector('ul')),
      captions: el.querySelector('p') ? shown(el.querySelector('p')) : null,
    };
  });
}

const WIDTHS = [300, 399, 399.5, 400, 401, 500, 640, 641, 900] as const;

for (const [name, open] of [
  ['the home fee table', openFeeTableChart],
  [
    'a tool result (with captions)',
    async (page: Page) => {
      await page.goto('/en/tools/currency-depreciation');
      await page.waitForLoadState('networkidle');
      const root = page.locator('[data-chart="divergence"]').first();
      await root.scrollIntoViewIfNeeded();
      return root;
    },
  ],
] as const) {
  test(`${name}: exactly one drawing at every width, the narrow set only with the narrow drawing`, async ({
    page,
  }) => {
    const root = await open(page);
    for (const width of WIDTHS) {
      const narrow = width < 400;
      const s = await stateAt(root, width);
      expect(s.visible, `${width}px: exactly one drawing`).toBe(1);
      expect(s.wide, `${width}px: the ${narrow ? 'narrow' : 'wide'} drawing`).toBe(!narrow);
      expect(s.legend, `${width}px: the legend only with the narrow drawing`).toBe(narrow);
      if (s.captions !== null)
        expect(s.captions, `${width}px: captions only with the narrow drawing`).toBe(narrow);
    }
  });
}

test('the wide lines draw fully once in view, and their end dots appear', async ({ page }) => {
  const root = await openFeeTableChart(page);
  await stateAt(root, 900);
  await root.scrollIntoViewIfNeeded();
  await page.waitForTimeout(1500);
  const drawn = await root.evaluate((el) => {
    const wide = el.querySelector('[role="img"] > svg')!;
    return {
      offsets: [...wide.querySelectorAll('polyline')].map(
        (p) => getComputedStyle(p).strokeDashoffset
      ),
      dots: [...wide.querySelectorAll('g > circle')].map((c) => getComputedStyle(c).opacity),
    };
  });
  expect(drawn.offsets.length).toBeGreaterThan(0);
  for (const o of drawn.offsets) expect(o, 'a drawn line has no offset').toBe('0px');
  for (const d of drawn.dots) expect(d, 'an end dot is shown').toBe('1');
});

test('the narrow markers keep a constant pixel size and sit on their line ends', async ({
  page,
}) => {
  const root = await openFeeTableChart(page);
  await root.scrollIntoViewIfNeeded();
  for (const width of [300, 360]) {
    await stateAt(root, width);
    await page.waitForTimeout(1200); // the draw-on and the dots' fade
    const markers = await root.evaluate((el) => {
      const narrow = el.querySelectorAll('[role="img"] > svg')[1]!;
      return [...narrow.querySelectorAll(':scope > g[data-shape]')].map((g) => {
        const line = g.querySelector('polyline')!;
        const pts = line.getAttribute('points')!.trim().split(/\s+/);
        const [x, y] = pts[pts.length - 1]!.split(',').map(Number);
        const end = (narrow as SVGSVGElement).createSVGPoint();
        end.x = x!;
        end.y = y!;
        const screen = end.matrixTransform((narrow as SVGSVGElement).getScreenCTM()!);
        const r = g.querySelector('circle, rect, polygon')!.getBoundingClientRect();
        return {
          shape: g.getAttribute('data-shape'),
          size: Math.max(r.width, r.height),
          dx: Math.abs(r.left + r.width / 2 - screen.x),
          dy: Math.abs(r.top + r.height / 2 - screen.y),
        };
      });
    });
    expect(markers.length).toBeGreaterThan(0);
    for (const m of markers) {
      expect(m.size, `${width}px ${m.shape}: marker size`).toBeGreaterThanOrEqual(8);
      expect(m.size, `${width}px ${m.shape}: marker size`).toBeLessThanOrEqual(11);
      expect(m.dx, `${width}px ${m.shape}: on the line end (x)`).toBeLessThanOrEqual(2);
      // A triangle's box centre sits slightly below its point centre, by design.
      expect(m.dy, `${width}px ${m.shape}: on the line end (y)`).toBeLessThanOrEqual(
        m.shape === 'triangle' ? 3 : 2
      );
    }
  }
});
