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

for (const locale of ['pt-BR', 'en', 'es', 'de']) {
  test(`Practice · ${locale} keeps top artwork visible and independent from disclosure/route state`, async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    const nav = (route: string) => page.locator('#nav22-' + route).click();
    const fit = async () => {
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        (page.viewportSize()?.width ?? 0) + 1
      );
      await expect(page.locator('#nav button')).toHaveCount(5);
    };
    const goalsArt = async () => {
      const art = page.locator('#app > .p-goal-art');
      await expect(art).toHaveCount(1);
      await expect(art).toBeVisible();
      await expect(art).toHaveAttribute('aria-hidden', 'true');
      await expect(art.locator('svg')).toHaveCount(3);
      await expect(art.locator('svg.lucide-shield')).toHaveCount(1);
      await expect(art.locator('svg.lucide-percent')).toHaveCount(1);
      await expect(art.locator('svg.lucide-flag')).toHaveCount(1);
      await expect(art).toHaveCSS(
        'height',
        (page.viewportSize()?.width ?? 0) <= 760 ? '84px' : '142px'
      );
      await expect(art.locator('a,button,input,select,[tabindex]')).toHaveCount(0);
      await expect(page.locator('#app #fade24Goals,#app #fade13')).toHaveCount(0);
      expect(
        await art.evaluate((node) => node.previousElementSibling?.classList.contains('goalsHead'))
      ).toBe(true);
      await fit();
    };
    const wealthArt = async (mobile: boolean) => {
      const art = page.locator('#app .outside18 > .land4');
      await expect(art).toHaveCount(1);
      await expect(art).toBeVisible();
      await expect(page.locator('#app .outside18 .land4')).toHaveCount(1);
      await expect(page.locator('#app .outside18 details .land4')).toHaveCount(0);
      await expect(art.locator('svg')).toHaveAttribute('aria-hidden', 'true');
      await expect(art.locator('a,button,input,select,[tabindex]')).toHaveCount(0);
      await expect(art).toHaveCSS('opacity', '1');
      await expect(art).toHaveCSS('filter', 'none');
      await expect(art).toHaveCSS(
        'height',
        (page.viewportSize()?.width ?? 0) <= 760 ? '84px' : '142px'
      );
      await expect(art.locator('svg')).toHaveAttribute('viewBox', '0 0 360 70');
      await expect(art.locator('svg path[d="M190 55V31L210 17L230 31V55"]')).toHaveCount(1);
      await expect
        .poll(() =>
          art.evaluate((node) => {
            const slot = node.getBoundingClientRect();
            const image = node.querySelector('svg')?.getBoundingClientRect();
            const focalParts = [
              'path[d="M190 55V31L210 17L230 31V55"]',
              'path[d="M185 32L210 13L235 32"]',
              'circle[cx="276"][cy="31"]',
            ];
            const visible = focalParts.every((selector) => {
              const part = node.querySelector(selector)?.getBoundingClientRect();
              return (
                !!part &&
                part.left >= slot.left - 1.5 &&
                part.right <= slot.right + 1.5 &&
                part.top >= slot.top - 1.5 &&
                part.bottom <= slot.bottom + 1.5
              );
            });
            return (
              visible &&
              !!image &&
              image.width >= slot.width - 1 &&
              image.height >= slot.height - 1 &&
              Math.abs(image.width / image.height - 360 / 70) < 0.02
            );
          })
        )
        .toBe(true);
      await expect(page.locator('#more22')).toHaveCount(mobile ? 1 : 0);
      await fit();
    };
    const artworkMode = () =>
      page.evaluate(() => ({
        large: document.documentElement.classList.contains('large21'),
        big: document.documentElement.classList.contains('big21'),
      }));
    const homeArtwork = async (accessible: boolean) => {
      const art = page.locator('.hero svg');
      await expect(art).toHaveCount(2);
      await expect(art.first()).toHaveAttribute('aria-hidden', 'true');
      await expect(art.nth(1)).toHaveAttribute('aria-hidden', 'true');
      await expect(art.first()).toBeVisible();
      await expect(art.first()).toHaveCSS('opacity', accessible ? '0.4' : '0.68');
      await expect(art.nth(1)).toHaveCSS('opacity', accessible ? '0.4' : '0.72');
      if (accessible) await expect(art.nth(1)).toBeHidden();
      else await expect(art.nth(1)).toBeVisible();
    };
    // Start with explicit ordinary desktop text, independent of the runner's font metrics.
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/' + locale);
    await ready(page);
    const originalFontSize = await page.evaluate(() => document.documentElement.style.fontSize);
    await page.evaluate(() => {
      document.documentElement.style.fontSize = '16px';
    });
    await expect.poll(artworkMode).toEqual({ large: false, big: false });
    await homeArtwork(false);
    // Reproduce measured-label overflow (large21 only) at a supported mobile width: the hosted
    // German/English fonts triggered this even at ordinary root text size.
    await page.setViewportSize({ width: 390, height: 844 });
    const wideLabels = await page.addStyleTag({ content: '#nav .l5{font-size:36px!important}' });
    await expect.poll(artworkMode).toEqual({ large: true, big: false });
    await homeArtwork(true);
    await wideLabels.evaluate((node) => (node as HTMLElement).remove());
    // Independently trigger the enlarged-text branch, then prove it restores normal artwork.
    await page.setViewportSize({ width: 320, height: 844 });
    await page.evaluate(() => {
      document.documentElement.style.fontSize = '48px';
    });
    await expect.poll(artworkMode).toEqual({ large: true, big: true });
    await homeArtwork(true);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.evaluate((value) => {
      document.documentElement.style.fontSize = value;
    }, originalFontSize);
    await expect.poll(artworkMode).toEqual({ large: false, big: false });
    await homeArtwork(false);
    // At real mobile size the app's measured-label class, not the runner/font, is authoritative.
    // Read the mode and computed styles together so a responsive reflow cannot race this check.
    await page.setViewportSize({ width: 390, height: 844 });
    await expect
      .poll(async () =>
        page.locator('.hero').evaluate((hero) => {
          const root = document.documentElement;
          const accessible = root.classList.contains('large21') || root.classList.contains('big21');
          const [background, foreground] = hero.querySelectorAll('svg');
          if (!background || !foreground) return false;
          const a = getComputedStyle(background);
          const b = getComputedStyle(foreground);
          return (
            a.opacity === (accessible ? '0.4' : '0.68') &&
            b.opacity === (accessible ? '0.4' : '0.72') &&
            a.display !== 'none' &&
            (b.display === 'none') === accessible
          );
        })
      )
      .toBe(true);
    await fit();
    await nav('goals');
    await goalsArt();
    for (const width of [320, 760, 761, 768, 1280, 1440, 390]) {
      await page.setViewportSize({ width, height: 844 });
      await goalsArt();
    }
    await page.locator('#new22').click();
    await page.locator('#label').fill('Synthetic artwork test');
    await page.locator('#amount').fill('6000');
    await page.locator('#m').fill('500');
    await page.locator('#p').fill('1000');
    await page.locator('[data-click="submitGoal()"]').click();
    await expect(page.locator('#app')).toHaveClass(/p-route-goal\b/);
    const detailArt = page.locator('#app .summary .art.neutral');
    await expect(detailArt).toHaveCount(1);
    await expect(detailArt).toBeHidden();
    await page.setViewportSize({ width: 1440, height: 900 });
    await expect(detailArt).toBeVisible();
    await expect(detailArt).toHaveCSS('height', '142px');
    await expect(detailArt.locator('svg.lucide-flag')).toHaveCount(1);
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(detailArt).toBeHidden();
    await nav('goals');
    await goalsArt();
    await expect(page.locator('.goal4 .rail i').first()).toHaveCSS(
      'background-image',
      'linear-gradient(90deg, rgb(8, 123, 94), rgb(20, 133, 82))'
    );
    await nav('home');
    await expect(page.locator('#app .p-goal-art')).toHaveCount(0);
    await expect(page.locator('.hero svg')).toHaveCount(2);
    await nav('wealth');
    await wealthArt(true);
    const disclosure = page.locator('#more22');
    await expect(disclosure).not.toHaveAttribute('open', '');
    await disclosure.locator('summary').focus();
    await page.setViewportSize({ width: 1440, height: 900 });
    await wealthArt(false);
    await expect(page.locator('.outside18 .filters button').first()).toBeFocused();
    await page.setViewportSize({ width: 320, height: 844 });
    await wealthArt(true);
    await expect(disclosure).not.toHaveAttribute('open', '');
    await expect(disclosure.locator('summary')).toBeFocused();
    await disclosure.locator('summary').click();
    await expect(disclosure).toHaveAttribute('open', '');
    await wealthArt(true);
    await page.setViewportSize({ width: 768, height: 844 });
    await wealthArt(false);
    await page.setViewportSize({ width: 761, height: 844 });
    await wealthArt(false);
    await page.setViewportSize({ width: 760, height: 844 });
    await wealthArt(true);
    await page.setViewportSize({ width: 390, height: 844 });
    await wealthArt(true);
    await expect(disclosure).toHaveAttribute('open', '');
    await disclosure.locator('summary').click();
    await expect(disclosure).not.toHaveAttribute('open', '');
    await page.locator('#total').fill('10000');
    await page.locator('#free').fill('4000');
    await page.locator('[data-click="commitBucket(0)"]').click();
    await wealthArt(true);
    await page.locator('[data-click="go(\'wealth\',{step:2})"]').click();
    await wealthArt(true);
    await page.locator('[data-click="go(\'wealth\',{step:3})"]').click();
    await wealthArt(true);
    await nav('home');
    await page.locator('.hero .text').click();
    await nav('wealth');
    await wealthArt(true);
    await nav('goals');
    await goalsArt();
    await nav('challenges');
    await expect(page.locator('#app .p-goal-art,#app .land4')).toHaveCount(0);
    await nav('catalog');
    await expect(page.locator('#app .p-goal-art,#app .land4')).toHaveCount(0);
    await fit();
    expect(errors).toEqual([]);
  });
}
