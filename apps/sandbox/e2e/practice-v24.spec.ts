import { expect, test } from './harness';

// The visual shell does not change the five navigation destinations or the Practice program.
test.beforeAll(async ({ server }) => {
  await server.stop();
  await server.start({ PRACTICE_V20: '' });
});
test.afterAll(async ({ server }) => {
  await server.stop();
  await server.start();
});

for (const locale of ['pt-BR', 'en', 'es', 'de']) {
  test(`visual shell: ${locale}, narrow and desktop, compare and keyboard`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`/${locale}`);
    await expect(page.locator('html')).toHaveAttribute('lang', locale);
    await expect(page.locator('#nav button')).toHaveCount(5);
    await expect(page.locator('#nav')).toHaveCSS('position', 'fixed');
    const contentWidth = () =>
      page.locator('#app').evaluate((e) => e.getBoundingClientRect().width);
    const noOverflow = () =>
      page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
    expect(await noOverflow()).toBe(true);
    await page.setViewportSize({ width: 1440, height: 900 });
    expect(await contentWidth()).toBeGreaterThan(1100);
    expect(await noOverflow()).toBe(true);
    await page.locator('#nav22-catalog').click();
    await page.locator('[data-click="setList18(true)"]').click();
    await expect(page.locator('#compare22')).toBeDisabled();
    await page.locator('.tick18 input').nth(5).check();
    await page.locator('.tick18 input').nth(6).check();
    await page.locator('.tick18 input').nth(8).check();
    await page.locator('#compare22').click();
    await expect(page.locator('.cmps22 > .cmp22')).toHaveCount(3);
    const layout = () => page.locator('.cmps22').evaluate((e) => getComputedStyle(e).display);
    expect(await layout()).toBe('grid');
    const cards = await page
      .locator('.cmps22 > .cmp22')
      .evaluateAll((es) => es.map((e) => e.getBoundingClientRect().top));
    expect(Math.max(...cards) - Math.min(...cards)).toBeLessThan(2);
    await page.setViewportSize({ width: 390, height: 844 });
    expect(await layout()).not.toBe('grid');
    expect(await noOverflow()).toBe(true);
    await page.locator('.cmp22 button').first().focus();
    await expect(page.locator('.cmp22 button').first()).toBeFocused();
    await page.setViewportSize({ width: 320, height: 616 });
    expect(await noOverflow()).toBe(true);
    await page.evaluate(() => {
      document.documentElement.style.fontSize = '32px';
    });
    expect(await noOverflow()).toBe(true);
    await expect(page.locator('#nav button')).toHaveCount(5);
    expect(errors).toEqual([]);
  });
}
