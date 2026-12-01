/**
 * C2-S G8 (`5.907`; gate CHART-PHONE-1): the divergence chart shows exactly ONE drawing, chosen by
 * a container query on its wrapper: the narrow drawing (with its HTML legend) below 400 px of
 * CHART width, the wide drawing from 400 px. happy-dom applies no container queries, so this is
 * the rendered check. The home fee table's comparison chart is used: it is on every landing.
 */
import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 1280, height: 900 } });
test.setTimeout(60_000);

test('the divergence chart shows exactly one drawing either side of 400 px', async ({ page }) => {
  await page.goto('/en');
  await page.waitForLoadState('networkidle');
  // The comparison chart sits in the fee table's expanded slot.
  const toggle = page
    .locator('button[aria-expanded="false"]')
    .filter({ has: page.locator('[class*="expandToggleText"]') })
    .first();
  await toggle.scrollIntoViewIfNeeded();
  await toggle.click();
  const root = page.locator('[data-chart="divergence"]').first();
  await root.waitFor({ state: 'visible' });

  for (const [width, shown] of [
    [399, 'narrow'],
    [399.5, 'narrow'],
    [400, 'wide'],
    [401, 'wide'],
  ] as const) {
    const state = await root.evaluate((el, w) => {
      (el as HTMLElement).style.width = `${w}px`;
      const shownOf = (node: Element | null) => !!node && getComputedStyle(node).display !== 'none';
      const [wide, narrow] = [...el.querySelectorAll('[role="img"] > svg')];
      return {
        visible: [wide, narrow].filter((s) => shownOf(s ?? null)).length,
        wide: shownOf(wide ?? null),
        legend: shownOf(el.querySelector('ul')),
      };
    }, width);
    expect(state.visible, `${width}px: exactly one drawing`).toBe(1);
    expect(state.wide, `${width}px: the ${shown} drawing`).toBe(shown === 'wide');
    expect(state.legend, `${width}px: the legend only with the narrow drawing`).toBe(
      shown === 'narrow'
    );
  }
});
