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
  test(`visual shell: ${locale}, narrow and desktop, compare and keyboard`, async ({
    page,
    browserName,
  }) => {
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
    const columnCount = () =>
      page
        .locator('.cmps22')
        .evaluate((e) => getComputedStyle(e).gridTemplateColumns.split(' ').length);
    // Use the actual renderer font preference where supported, not only a style mutation.
    const cdp = browserName === 'chromium' ? await page.context().newCDPSession(page) : null;
    const size = async (px: number) => {
      if (cdp) await cdp.send('Page.setFontSizes', { fontSizes: { standard: px, fixed: px } });
      else
        await page.evaluate((value) => {
          document.documentElement.style.fontSize = value + 'px';
        }, px);
    };
    for (const width of [320, 768, 1024, 1025, 1440, 1920]) {
      await page.setViewportSize({ width, height: 900 });
      await size(16);
      await expect.poll(columnCount).toBe(width > 1024 ? 3 : 1);
      for (const font of [32, 48]) {
        await size(font);
        await expect(page.locator('html')).toHaveClass(/big21/);
        await expect.poll(columnCount).toBe(1);
        expect(await noOverflow()).toBe(true);
      }
    }
    await size(16);
    if (cdp) await cdp.detach();
    else
      await page.evaluate(() => {
        document.documentElement.style.fontSize = '';
      });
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
    await page.evaluate(() => {
      document.documentElement.style.fontSize = '';
    });
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.locator('#nav22-challenges').click();
    expect(await contentWidth()).toBeGreaterThan(1100);
    await page.locator('#c6a button').first().click();
    // Reading/form flow is intentionally narrower than a real two-column page.
    expect(await contentWidth()).toBeLessThanOrEqual(840);
    expect(errors).toEqual([]);
  });
}

test('visual shell: two choices and a four-card goal-context comparison respect large text', async ({
  page,
  browserName,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/de');
  const cdp = browserName === 'chromium' ? await page.context().newCDPSession(page) : null;
  const size = async (px: number) => {
    if (cdp) await cdp.send('Page.setFontSizes', { fontSizes: { standard: px, fixed: px } });
    else
      await page.evaluate((value) => {
        document.documentElement.style.fontSize = value + 'px';
      }, px);
  };
  const cols = () =>
    page
      .locator('.cmps22')
      .evaluate((e) => getComputedStyle(e).gridTemplateColumns.split(' ').length);
  const check = async (n: number) => {
    await expect(page.locator('.cmps22 > .cmp22')).toHaveCount(n);
    for (const w of [320, 768, 1024, 1025, 1440, 1920]) {
      await page.setViewportSize({ width: w, height: 900 });
      await size(16);
      await expect.poll(cols).toBe(w === 320 ? 1 : 2);
      for (const px of [32, 48]) {
        await size(px);
        await expect(page.locator('html')).toHaveClass(/big21/);
        await expect.poll(cols).toBe(1);
        expect(
          await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)
        ).toBe(true);
      }
    }
    await size(16);
  };
  await page.locator('#nav22-catalog').click();
  await page.locator('[data-click="setList18(true)"]').click();
  await page.locator('.tick18 input').nth(5).check();
  await page.locator('.tick18 input').nth(6).check();
  await page.locator('#compare22').click();
  await check(2);
  await page.locator('#nav22-goals').click();
  await page.locator('#new22').click();
  await page.locator('#label').fill('Vergleichstest');
  await page.locator('#amount').fill('6000');
  await page.locator('#m').fill('500');
  await page.locator('#p').fill('1000');
  await page.locator('[data-click="submitGoal()"]').click();
  await page.locator('[data-click="go(\'catalog\')"]').click();
  await page.locator('[data-click="setList18(true)"]').click();
  for (const i of [5, 6, 8]) await page.locator('.tick18 input').nth(i).check();
  await page.locator('#compare22').click();
  // Three selected assets plus the current, existing keep-cash comparison.
  await check(4);
  if (cdp) await cdp.detach();
});
