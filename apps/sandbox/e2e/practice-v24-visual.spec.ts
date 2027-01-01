import type { Page } from '@playwright/test';
import { expect, test } from './harness';

test.beforeAll(async ({ server }) => {
  await server.stop();
  await server.start({ PRACTICE_V20: '' });
});
test.afterAll(async ({ server }) => {
  await server.stop();
  await server.start();
});

const ready = (page: Page) =>
  page.waitForFunction(() => typeof gate194 === 'undefined' || gate194 !== 'opening', null, {
    timeout: 15_000,
  });

test('Practice · comparison currency stays intact and an exceptionally wide number is keyboard-scrollable', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/de?market=BR&currency=MXN');
  await ready(page);
  const heroNumber = page.locator('.hero .p-number');
  await expect(heroNumber).toBeVisible();
  const heroNormal = await heroNumber.evaluate((node) => ({
    text: node.textContent,
    overflow: getComputedStyle(node).overflow,
    tabIndex: (node as HTMLElement).tabIndex,
  }));
  expect(heroNormal.overflow).toBe('visible');
  expect(heroNormal.tabIndex).toBe(-1);
  await heroNumber.evaluate((node) => {
    node.textContent = '1.234.567.890.123.456,78';
  });
  await expect(heroNumber).toHaveAttribute('tabindex', '0');
  const heroOverflow = await heroNumber.evaluate((node) => ({
    height: node.clientHeight,
    scrollHeight: node.scrollHeight,
    width: node.clientWidth,
    scrollWidth: node.scrollWidth,
  }));
  expect(heroOverflow.scrollWidth).toBeGreaterThan(heroOverflow.width);
  expect(heroOverflow.scrollHeight).toBeLessThanOrEqual(heroOverflow.height + 1);
  await heroNumber.focus();
  await page.keyboard.press('ArrowRight');
  await expect.poll(() => heroNumber.evaluate((node) => node.scrollLeft)).toBeGreaterThan(0);
  await heroNumber.evaluate((node, value) => {
    node.textContent = value;
  }, heroNormal.text);
  await expect(heroNumber).not.toHaveAttribute('tabindex', '0');
  await expect
    .poll(() => heroNumber.evaluate((node) => getComputedStyle(node).overflow))
    .toBe('visible');
  // A font-size change without a Practice re-render must refresh the genuine scroll target.
  await page.setViewportSize({ width: 320, height: 844 });
  await page.evaluate(() => {
    document.documentElement.style.fontSize = '48px';
  });
  await expect(heroNumber).toHaveAttribute('tabindex', '0');
  await page.locator('.hero .text').focus();
  await page.keyboard.press('Tab');
  await expect(heroNumber).toBeFocused();
  for (let step = 0; step < 20; step++) await page.keyboard.press('ArrowRight');
  await expect
    .poll(() =>
      heroNumber.evaluate((node) => node.scrollWidth - node.clientWidth - node.scrollLeft)
    )
    .toBeLessThanOrEqual(1);
  for (let step = 0; step < 20; step++) await page.keyboard.press('ArrowLeft');
  await expect.poll(() => heroNumber.evaluate((node) => node.scrollLeft)).toBe(0);
  await page.evaluate(() => {
    document.documentElement.style.fontSize = '16px';
  });
  await expect(heroNumber).not.toHaveAttribute('tabindex', '0');
  await expect
    .poll(() => heroNumber.evaluate((node) => getComputedStyle(node).overflow))
    .toBe('visible');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('#nav22-catalog').click();
  await page.locator('[data-click="setList18(true)"]').click();
  for (const index of [5, 6, 8]) await page.locator('.tick18 input').nth(index).check();
  await page.locator('#compare22').click();
  const numbers = page.locator('.cmp22 .p-number');
  await expect(numbers).toHaveCount(3);
  const amounts = () =>
    numbers.evaluateAll((elements) =>
      elements.map((element) => {
        const node = element as HTMLElement;
        const range = document.createRange();
        range.selectNodeContents(node);
        return {
          amount: node.parentElement?.textContent,
          number: node.textContent,
          rows: new Set([...range.getClientRects()].map((rect) => Math.round(rect.y))).size,
          scroll: node.scrollWidth,
          width: node.clientWidth,
          tabIndex: node.tabIndex,
        };
      })
    );
  const normal = await amounts();
  for (const amount of normal) {
    expect(amount.amount).toContain('MXN');
    expect(amount.number).toMatch(/^[\d.,\s]+$/);
    expect(amount.rows).toBe(1);
    expect(amount.scroll).toBeLessThanOrEqual(amount.width + 1);
    expect(amount.tabIndex).toBe(-1);
  }
  // Synthetic browser-side text enlargement, not a change to Practice preferences or financial values.
  await page.setViewportSize({ width: 320, height: 844 });
  await page.evaluate(() => {
    document.documentElement.style.fontSize = '48px';
  });
  await expect
    .poll(() => page.evaluate(() => document.documentElement.classList.contains('large21')))
    .toBe(true);
  await expect
    .poll(async () => (await amounts()).every((a) => a.rows === 1 && a.scroll <= a.width + 1))
    .toBe(true);
  const enlarged = await amounts();
  expect(enlarged.map((a) => a.amount)).toEqual(normal.map((a) => a.amount));
  expect(enlarged.every((a) => a.tabIndex === -1)).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(321);
  await expect(page.locator('#nav button')).toHaveCount(5);

  // Hosted Linux Chrome and wide fallback fonts can be broader than the local system font.
  // Keep the same actual sample values intact and fully visible at the enlarged text setting.
  const wideFont = await page.addStyleTag({
    content:
      'body,nav,#nav button,dialog{font-family:Verdana,"DejaVu Sans","Bitstream Vera Sans",sans-serif!important;letter-spacing:.04em!important}',
  });
  await expect
    .poll(async () => (await amounts()).every((a) => a.rows === 1 && a.scroll <= a.width + 1))
    .toBe(true);
  const wideAmounts = await amounts();
  expect(wideAmounts.map((a) => a.amount)).toEqual(normal.map((a) => a.amount));
  expect(wideAmounts.every((a) => a.tabIndex === -1)).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(321);
  await wideFont.evaluate((node) => (node as HTMLElement).remove());

  // Stress only the rendered numeric token with a much wider synthetic string. Financial state is untouched.
  const first = numbers.first();
  await first.evaluate((node) => {
    node.textContent = '1.234.567.890,12';
  });
  await expect(first).toHaveAttribute('tabindex', '0');
  expect(await first.evaluate((node) => node.scrollWidth)).toBeGreaterThan(
    await first.evaluate((node) => node.clientWidth)
  );
  await page.locator('#app button').first().focus();
  let reached = false;
  for (let index = 0; index < 30; index++) {
    await page.keyboard.press('Tab');
    if (await first.evaluate((node) => node === document.activeElement)) {
      reached = true;
      break;
    }
  }
  expect(reached).toBe(true);
  await page.keyboard.press('ArrowRight');
  await expect.poll(() => first.evaluate((node) => node.scrollLeft)).toBeGreaterThan(0);

  // Restoring the visual fixture removes the extra keyboard target as soon as scrolling is unnecessary.
  await first.evaluate((node, value) => {
    node.textContent = value;
  }, normal[0].number ?? '');
  await expect(first).not.toHaveAttribute('tabindex', '0');
  expect(errors).toEqual([]);
});

declare const gate194: string | undefined;
