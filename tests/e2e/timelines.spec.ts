/**
 * Gate TIMELINES-1: what the timelines (Bitcoin, gold, payments and crises) share, on the production
 * build. Going to another page and back keeps both reading places; a slow font does not pull a reader back; on a phone
 * the page stays where it is after a swipe or a tap on a neighbour, and two fingers enlarge the picture; a change of
 * language keeps the story.
 */
import { test, expect, type Page } from '@playwright/test';

const TIMELINES = [
  '/en/learn/bitcoin-history',
  '/en/learn/gold-history',
  '/en/learn/payment-history',
  '/en/learn/financial-crises',
];
const picture = (page: Page) => page.locator('.cinema-object.is-current');
const scrollY = (page: Page) => page.evaluate(() => Math.round(window.scrollY));
/** The page has settled: the timeline's own scroll waits for the fonts. */
const settled = async (page: Page) => {
  await expect(picture(page)).toHaveCount(1);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(300);
};

for (const path of TIMELINES) {
  test.describe(path, () => {
    test('should leave the other page where it was read, each time the reader goes back and forward', async ({
      page,
    }) => {
      await page.goto(path);
      await settled(page);
      await page.locator('footer a[href="/en/about"]').first().click();
      await expect(page).toHaveURL(/\/en\/about$/);
      await expect(page.locator('h1')).toBeVisible();
      await page.mouse.move(400, 400);
      await page.mouse.wheel(0, 500);
      await expect.poll(() => scrollY(page)).toBe(500);
      await page.waitForTimeout(300);
      for (let round = 1; round <= 3; round += 1) {
        await page.goBack();
        await settled(page);
        await page.goForward();
        await expect(page).toHaveURL(/\/en\/about$/);
        await expect(page.locator('h1')).toHaveCount(1);
        await page.waitForTimeout(500);
        expect(Math.abs((await scrollY(page)) - 500), `round ${round}`).toBeLessThanOrEqual(2);
      }
    });

    test('should stay at the story when the language changes', async ({ page }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto(path);
      await settled(page);
      await page.locator('.cinema-navigation button').last().click();
      await page.waitForTimeout(700);
      const story = (await picture(page).getAttribute('data-story'))!;
      await expect(page).toHaveURL(new RegExp(`#event-${story}$`));
      await page.getByRole('button', { name: 'Change language' }).first().click();
      await page.getByRole('menuitem', { name: 'Deutsch' }).click();
      await expect(page).toHaveURL(new RegExp(`${path.replace('/en/', '/de/')}#event-${story}$`));
      await expect(picture(page)).toHaveAttribute('data-story', story);
    });

    test('should not pull back a reader who scrolls before the letters have arrived', async ({
      page,
    }) => {
      await page.route(/\.woff2/, async (route) => {
        await new Promise((resolve) => setTimeout(resolve, 2500));
        await route.continue().catch(() => undefined);
      });
      await page.goto(`${path}#event-nothing`, { waitUntil: 'commit' });
      await expect(picture(page)).toHaveCount(1);
      await page.waitForFunction(() =>
        Object.keys(document.querySelector('.cinema-object') ?? {}).some((k) =>
          k.startsWith('__react')
        )
      );
      await page.waitForTimeout(300);
      expect(await page.evaluate(() => document.fonts.status)).toBe('loading');
      await page.mouse.move(400, 400);
      await page.mouse.wheel(0, 1400);
      await expect.poll(() => scrollY(page)).toBeGreaterThan(250);
      await page.waitForTimeout(200);
      const read = await scrollY(page);
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(400);
      expect(Math.abs((await scrollY(page)) - read)).toBeLessThanOrEqual(60);
    });

    test('should stay in place on a phone after a swipe and after a tap on a neighbour, and enlarge with two fingers', async ({
      browser,
    }) => {
      const context = await browser.newContext({
        viewport: { width: 390, height: 844 },
        hasTouch: true,
        isMobile: true,
      });
      const page = await context.newPage();
      await page.goto(path);
      await settled(page);
      await picture(page).evaluate((el) => {
        const r = el.getBoundingClientRect();
        window.scrollBy(0, r.top + r.height / 2 - 422);
      });
      const touch = await context.newCDPSession(page);
      const send = (type: string, points: { x: number; y: number }[]) =>
        touch.send('Input.dispatchTouchEvent', {
          type: type as 'touchStart',
          touchPoints: points.map((p, id) => ({ ...p, id })),
        });
      const place = async () => ({
        page: await scrollY(page),
        sideways: await page.evaluate(() => {
          let sum = window.scrollX;
          for (let el = document.querySelector('.cinema-object'); el; el = el.parentElement)
            sum += el.scrollLeft;
          return sum;
        }),
      });
      const before = await place();
      const first = await picture(page).getAttribute('aria-label');

      await send('touchStart', [{ x: 260, y: 422 }]);
      for (let x = 240; x >= 100; x -= 20) await send('touchMove', [{ x, y: 422 }]);
      await send('touchEnd', []);
      await page.waitForTimeout(700);
      const second = await picture(page).getAttribute('aria-label');
      expect(second).not.toBe(first);
      expect(await place()).toEqual(before);
      // Enter must open the story that is shown.
      await expect(picture(page)).toBeFocused();

      // Whatever strip of the next picture can be seen at the edge of the screen.
      const strip = await page.evaluate(() => {
        for (let y = 250; y < 700; y += 10)
          for (const x of [386, 380, 370, 360])
            if (document.elementFromPoint(x, y)?.closest('.cinema-object:not(.is-current)'))
              return { x, y };
        return null;
      });
      expect(strip).not.toBeNull();
      await page.touchscreen.tap(strip!.x, strip!.y);
      await page.waitForTimeout(700);
      expect(await picture(page).getAttribute('aria-label')).not.toBe(second);
      expect(await place()).toEqual(before);

      // An arrow without the focus: Safari does not give it to a tapped button.
      await page.evaluate(() => {
        (document.activeElement as HTMLElement).blur();
        document.querySelector<HTMLElement>('.cinema-navigation button:not(:disabled)')!.click();
      });
      await page.waitForTimeout(700);
      expect(await picture(page).getAttribute('aria-label')).toBe(second);
      expect(await place()).toEqual(before);

      const third = await picture(page).getAttribute('aria-label');
      const fingers = (d: number) => [
        { x: 195, y: 420 - 90 - d },
        { x: 195, y: 420 + 90 + d },
      ];
      await send('touchStart', fingers(0));
      for (let d = 10; d <= 120; d += 10) await send('touchMove', fingers(d));
      await send('touchEnd', []);
      await page.waitForTimeout(300);
      expect(await page.evaluate(() => window.visualViewport?.scale ?? 1)).toBeGreaterThan(1.2);
      expect(await picture(page).getAttribute('aria-label')).toBe(third);
      await context.close();
    });
  });
}

test('should lead back to the same line of an open Gold story', async ({ page }) => {
  await page.goto(TIMELINES[1]);
  await settled(page);
  for (let i = 0; i < 30; i += 1) {
    if (page.url().endsWith('#event-gold-window-1971')) break;
    await page.locator('.cinema-navigation button').last().click();
    await page.waitForTimeout(300);
  }
  await picture(page).click();
  const story = page.locator('[role="dialog"][aria-modal="true"]');
  const link = story.getByRole('link', { name: 'When countries change their money' });
  await link.scrollIntoViewIfNeeded();
  const place = () => link.evaluate((el) => Math.round(el.getBoundingClientRect().top));
  const before = await place();
  await link.click();
  await expect(page).toHaveURL(/\/en\/learn\/monetary-reforms$/);
  for (let round = 1; round <= 2; round += 1) {
    await page.goBack();
    await expect(story).toBeVisible();
    await page.waitForTimeout(400);
    expect(Math.abs((await place()) - before), `round ${round}`).toBeLessThanOrEqual(2);
    if (round > 1) break;
    await page.goForward();
    await expect(page).toHaveURL(/\/en\/learn\/monetary-reforms$/);
  }
  // A story opened anew begins at its beginning.
  await page.keyboard.press('Escape');
  await expect(story).toHaveCount(0);
  await picture(page).click();
  await expect(story.getByRole('heading', { level: 2 }).first()).toBeInViewport();
});

test('should open a story at its beginning when a link leads to it again, and Back at the line left', async ({
  page,
}) => {
  await page.goto('/en/learn/monetary-reforms');
  const toGold = page.locator('a[href$="/learn/gold-history#story-gold-window-1971"]').first();
  const story = page.locator('[role="dialog"][aria-modal="true"]');
  const link = story.getByRole('link', { name: 'When countries change their money' });
  const top = () => link.evaluate((el) => Math.round(el.getBoundingClientRect().top));
  await toGold.click();
  await expect(story).toBeVisible();
  await link.scrollIntoViewIfNeeded();
  const line = await top();
  await link.click();
  await expect(page).toHaveURL(/\/en\/learn\/monetary-reforms$/);
  await page.goBack();
  await expect(story).toBeVisible();
  await expect.poll(async () => Math.abs((await top()) - line)).toBeLessThanOrEqual(2);
  await page.goForward();
  await expect(page).toHaveURL(/\/en\/learn\/monetary-reforms$/);
  await toGold.click();
  await expect(story.getByRole('heading', { level: 2 }).first()).toBeInViewport();
  await expect(link).not.toBeInViewport();
});

test('should show the whole search hint of the Gold archive on the narrowest phone', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 700 });
  for (const locale of ['en', 'pt-BR', 'es', 'de']) {
    await page.goto(`/${locale}/learn/gold-history`);
    await settled(page);
    await page.locator('main button[aria-haspopup="dialog"]:not(.cinema-object)').last().click();
    const [needed, room] = await page.getByRole('searchbox').evaluate((el: HTMLInputElement) => {
      const style = getComputedStyle(el);
      const pen = document.createElement('canvas').getContext('2d')!;
      pen.font = style.font;
      const inner = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
      return [pen.measureText(el.placeholder).width, el.clientWidth - inner];
    });
    expect(needed, locale).toBeGreaterThan(50);
    expect(needed, locale).toBeLessThanOrEqual(room);
  }
});
