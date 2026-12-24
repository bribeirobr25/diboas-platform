/**
 * Gate GOLD-JOURNEY-1: the reading journeys of /learn/gold-history on the production build. Shared link, Back, moving
 * between stories, the archive, focus, narrow phones, and per language the page weight and accessibility with each
 * dialog open. The unit tests cover every story's texts; this covers what only a browser can show.
 */
import fs from 'node:fs';
import path from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { test, expect, type Page } from '@playwright/test';

const LOCALES = ['en', 'pt-BR', 'es', 'de'] as const;
const PATH = '/learn/gold-history';
const ROOT = path.resolve(__dirname, '../..');
const catalogue = (locale: string) =>
  JSON.parse(
    fs.readFileSync(
      path.join(ROOT, `packages/i18n/translations/${locale}/gold-history.json`),
      'utf8'
    )
  );
const en = catalogue('en');

/** Compressed document with its payload, measured 2026-12-24 on the production build, plus 10%. */
const HTML_BUDGET = 39_600;
const IMAGE_BUDGET = 34_100;

/** The page's own dialogs are modal; the cookie banner is a dialog too, but not a modal one. */
const MODAL = '[role="dialog"][aria-modal="true"]';
const story = (page: Page) => page.locator(MODAL);
const read = (page: Page) => page.locator('.cinema-object.is-current');
const title = (page: Page) => page.locator('#gold-current-title');

/** One page copy, held. Pages no longer arrive twice (5.1124, NO-SCRIPT-1); kept as the wait for a ready page. */
const settled = (page: Page) =>
  expect
    .poll(
      () =>
        page.evaluate(async () => {
          for (let i = 0; i < 6; i += 1) {
            if (document.querySelectorAll('#gold-current-title').length !== 1) return false;
            await new Promise((resolve) => setTimeout(resolve, 80));
          }
          return true;
        }),
      { timeout: 15_000 }
    )
    .toBe(true);

function collectErrors(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  return errors;
}

test.describe('Gold history journeys', () => {
  test('should open a shared story link and close it in place', async ({ page }) => {
    await page.goto(`/en${PATH}#story-bretton-woods`);
    await settled(page);
    await expect(story(page)).toContainText(en.stories['bretton-woods'].title);
    await expect(page).toHaveTitle(`${en.stories['bretton-woods'].title} | diBoaS`);
    await page.keyboard.press('Escape');
    await expect(story(page)).toHaveCount(0);
    await expect(page).toHaveURL(/#event-bretton-woods$/);
    await expect(title(page)).toHaveText(en.stories['bretton-woods'].title);
  });

  test('should close a story with Back without reloading, keep the newer story, and leave the page next', async ({
    page,
  }) => {
    await page.goto('/en/learn');
    await page.goto(`/en${PATH}`);
    await settled(page);
    await page.evaluate(() => ((window as unknown as { kept: number }).kept = 1));
    await read(page).click();
    await story(page).getByRole('button', { name: en.stories['lydia-gold-coin'].title }).click();
    await expect(page.locator('#gold-story-title')).toBeFocused();
    await page.goBack();
    await expect(story(page)).toHaveCount(0);
    await expect(title(page)).toHaveText(en.stories['lydia-gold-coin'].title);
    await expect(read(page)).toBeFocused();
    expect(await page.evaluate(() => (window as unknown as { kept?: number }).kept)).toBe(1);
    await page.goBack();
    await expect(page).toHaveURL(/\/en\/learn$/);
  });

  test('should lead from a story to the article and back into the open story', async ({ page }) => {
    for (const id of ['gold-window-1971', 'zimbabwe-zig']) {
      await page.goto(`/en${PATH}#story-${id}`);
      await settled(page);
      await story(page).getByRole('link', { name: 'When countries change their money' }).click();
      await expect(page).toHaveURL(/\/en\/learn\/monetary-reforms$/);
      await expect(page.locator('h1')).toHaveText('When countries change their money');
      await page.goBack();
      await expect(story(page)).toContainText(en.stories[id].title);
      await page.keyboard.press('Escape');
      await expect(story(page)).toHaveCount(0);
      await expect(title(page)).toHaveText(en.stories[id].title);
    }
  });

  test('should lead back to Learn', async ({ page }) => {
    await page.goto(`/en${PATH}`);
    await settled(page);
    const link = page.locator('#history').getByRole('link', { name: 'Back to Learn' });
    expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(24);
    await link.click();
    await expect(page).toHaveURL(/\/en\/learn$/);
  });

  test('should keep focus and scrolling inside an open story', async ({ page }) => {
    await page.goto(`/en${PATH}`);
    await settled(page);
    await read(page).focus();
    await page.keyboard.press('Enter');
    await expect(story(page).getByRole('button', { name: en.ui.close })).toBeFocused();
    for (let i = 0; i < 14; i += 1) {
      await page.keyboard.press('Tab');
      expect(
        await page.evaluate(() => {
          // Safari's Tab skips buttons and rests on the page itself; nowhere may it reach a control behind.
          const at = document.activeElement;
          return !at || at === document.body || !!at.closest('[aria-modal="true"]');
        }),
        `Tab ${i + 1}`
      ).toBe(true);
    }
    expect(await page.evaluate(() => getComputedStyle(document.body).overflow)).toBe('hidden');
    await page.mouse.click(5, 5);
    await expect(story(page)).toHaveCount(0);
    await expect(read(page)).toBeFocused();
    expect(await page.evaluate(() => getComputedStyle(document.body).overflow)).not.toBe('hidden');
  });

  for (const [width, height] of [
    [320, 640],
    [375, 812],
    [768, 1024],
    [1440, 900],
  ])
    test(`should let the reader scroll both dialogs to their end at ${width} px`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height });
      await page.goto(`/en${PATH}`);
      await settled(page);
      for (const opener of [read(page), page.getByRole('button', { name: en.ui.explore })]) {
        await opener.click();
        await expect(story(page)).toBeVisible();
        const box = (await story(page).boundingBox())!;
        expect(box.y + box.height).toBeLessThanOrEqual(height);
        await page.mouse.move(width / 2, height / 2);
        await page.mouse.wheel(0, 20_000);
        await expect(story(page).getByRole('button').last()).toBeInViewport({ ratio: 0.5 });
        await page.keyboard.press('Escape');
        await expect(story(page)).toHaveCount(0);
      }
    });

  test('should leave a phone reader where they were after a step and after closing a story', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto(`/en${PATH}`);
    await settled(page);
    const next = page.locator('.cinema-navigation button').last();
    await next.click();
    await expect(title(page)).toHaveText(en.stories['lydia-gold-coin'].title);
    await expect(next).toBeInViewport();
    await read(page).click();
    await page.keyboard.press('Escape');
    await expect(story(page)).toHaveCount(0);
    await page.waitForTimeout(400);
    await expect(read(page)).toBeFocused();
    await expect(read(page)).toBeInViewport({ ratio: 1 });
  });

  test('should return focus when a shared story is closed on the backdrop', async ({ page }) => {
    await page.goto(`/en${PATH}#story-bretton-woods`);
    await settled(page);
    await expect(story(page).getByRole('button', { name: en.ui.close })).toBeFocused();
    await page.mouse.click(5, 5);
    await expect(story(page)).toHaveCount(0);
    await expect(read(page)).toBeFocused();
  });

  test('should find a story in the archive and show it below the header', async ({ page }) => {
    await page.goto(`/en${PATH}`);
    await settled(page);
    await page.getByRole('button', { name: en.ui.explore }).click();
    const archive = page.locator(MODAL);
    await archive.getByRole('searchbox').fill('nothing like this');
    await expect(archive.getByText(en.ui.emptyHint)).toBeVisible();
    await archive.getByRole('searchbox').fill('Zimbabwe');
    await expect(archive.locator('[data-id]')).toHaveCount(1);
    await archive.locator('[data-id="zimbabwe-zig"]').click();
    await expect(archive).toHaveCount(0);
    await expect(title(page)).toHaveText(en.stories['zimbabwe-zig'].title);
    await expect(read(page)).toBeFocused();
    await expect
      .poll(() => title(page).evaluate((el) => el.getBoundingClientRect().top))
      .toBeGreaterThan(80);
    await expect(title(page)).toBeInViewport();
  });

  test('should say so when a picture cannot be loaded', async ({ page }) => {
    await page.route(/egypt-necklace/, (route) => route.abort());
    await page.goto(`/en${PATH}`);
    await expect(page.locator('#gold-current figure p')).toHaveText(
      en.stories['egypt-gold-jewellery'].imageAlt
    );
  });

  test('should jump to a period', async ({ page }) => {
    await page.goto(`/en${PATH}`);
    await settled(page);
    await page.getByRole('button', { name: en.periods.monetary }).click();
    await expect(title(page)).toHaveText(en.stories['uk-leaves-gold'].title);
    await expect(page).toHaveURL(/#event-uk-leaves-gold$/);
    await page.goBack();
    await expect(title(page)).toHaveText(en.stories['egypt-gold-jewellery'].title);
  });
});

for (const locale of LOCALES) {
  test(`should serve /${locale}${PATH} in its language, light, narrow and accessible`, async ({
    page,
  }) => {
    const texts = catalogue(locale);
    const errors = collectErrors(page);
    let images = 0;
    page.on('requestfinished', async (r) => {
      if (r.resourceType() === 'image') images += (await r.sizes()).responseBodySize;
    });
    await page.setViewportSize({ width: 320, height: 700 });
    const res = await page.goto(`/${locale}${PATH}`, { waitUntil: 'networkidle' });
    await settled(page);
    expect(res?.status()).toBe(200);
    const bytes = (await res!.request().sizes()).responseBodySize;
    expect(bytes).toBeLessThanOrEqual(HTML_BUDGET);
    expect(images).toBeLessThanOrEqual(IMAGE_BUDGET);
    await expect(page.locator('html')).toHaveAttribute('lang', locale);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(texts.page.title);

    const check = async (where: string, scope: string) => {
      const wide = await page.evaluate(
        (s) =>
          [document.documentElement, ...document.querySelectorAll(`${s} div`)].filter(
            (e) =>
              e.scrollWidth > e.clientWidth + 1 &&
              e.getAttribute('role') !== 'tablist' &&
              getComputedStyle(e).display !== 'inline'
          ).length,
        scope
      );
      expect(wide, `${where}: nothing wider than the screen`).toBe(0);
      const axe = await new AxeBuilder({ page })
        .include(scope)
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .analyze();
      expect(axe.violations.map((v) => `${where}: ${v.id}`)).toEqual([]);
    };
    await check('page', '#history');
    await page.getByRole('button', { name: texts.ui.explore }).click();
    await check('archive', MODAL);
    await page.keyboard.press('Escape');
    await read(page).click();
    await check('story', MODAL);
    await page.keyboard.press('Escape');
    await expect(story(page)).toHaveCount(0);
    // The two ways off the page stay in the reader's language, without help from a redirect.
    await expect(page.locator(`#history a[href="/${locale}/learn"]`)).toHaveCount(1);
    await page.evaluate(() => (location.hash = '#story-zimbabwe-zig'));
    await expect(story(page).locator(`a[href="/${locale}/learn/monetary-reforms"]`)).toHaveCount(1);
    expect(errors).toEqual([]);
  });
}
