/**
 * Gate STORY-JOURNEY-1: the Learn stories (docs #387) on the production build. The unit tests cover the texts; this
 * covers what only a browser can show: the way to a source and back, the pages the text opens, narrow screens in every
 * language, page weight and accessibility.
 */
import fs from 'node:fs';
import path from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { test, expect, type Page } from '@playwright/test';

const LOCALES = ['en', 'pt-BR', 'es', 'de'] as const;
const WIDTHS = [320, 375, 390, 768, 1024, 1363, 1440];
const read = (locale: string, ns: string) =>
  JSON.parse(
    fs.readFileSync(
      path.resolve(__dirname, `../../packages/i18n/translations/${locale}/${ns}.json`),
      'utf8'
    )
  );
const REFORMS = '/learn/monetary-reforms';
/** Compressed document with its payload: the heaviest language, measured 2026-12-24 on the production build, plus 10%. */
const HTML_BUDGET: Record<string, number> = { [REFORMS]: 33_300 };
const HEADER = 80;

const top = (page: Page, selector: string) =>
  page.locator(selector).evaluate((el) => el.getBoundingClientRect().top);

/** One page copy, held: arriving from another page briefly renders the body twice (register 5.1124). */
const settled = (page: Page) =>
  expect
    .poll(
      () =>
        page.evaluate(async () => {
          for (let i = 0; i < 6; i += 1) {
            if (document.querySelectorAll('article h1').length !== 1) return false;
            await new Promise((resolve) => setTimeout(resolve, 80));
          }
          return true;
        }),
      { timeout: 15_000 }
    )
    .toBe(true);

test.describe('When countries change their money', () => {
  test('should lead by keyboard from a number to its source and back to the same paragraph', async ({
    page,
  }) => {
    for (const [width, height] of [
      [375, 812],
      [1440, 900],
    ]) {
      await page.setViewportSize({ width, height });
      await page.goto(`/en${REFORMS}`);
      await settled(page);
      const number = page.getByRole('link', { name: 'Source 6', exact: true });
      await number.focus();
      await page.keyboard.press('Enter');
      const source = page.locator('#source-conversion');
      await expect(source).toBeInViewport({ ratio: 1 });
      await expect.poll(() => top(page, '#source-conversion')).toBeGreaterThanOrEqual(HEADER);
      await expect(source).toBeFocused();
      await source.getByRole('link', { name: 'Back to the text, source 6' }).click();
      await expect(number).toBeInViewport({ ratio: 1 });
      // The paragraph above the number is in view, not only the number.
      await expect
        .poll(() => top(page, 'p:has(> * > #cite-conversion-argentina-1)'))
        .toBeGreaterThan(HEADER);
    }
  });

  test('should open the two gold stories, the calculator and Learn', async ({ page }) => {
    const gold = read('en', 'gold-history').stories;
    for (const [name, id] of [
      ['the story of the ZiG', 'zimbabwe-zig'],
      ['A separate story', 'gold-window-1971'],
    ]) {
      await page.goto(`/en${REFORMS}`);
      await settled(page);
      await page.getByRole('link', { name }).click();
      await expect(page.locator('[role="dialog"][aria-modal="true"]')).toContainText(
        gold[id].title
      );
    }
    await page.goto(`/en${REFORMS}`);
    await settled(page);
    await page.getByRole('link', { name: 'inflation impact calculator' }).click();
    await expect(page).toHaveURL(/\/en\/tools\/inflation-impact$/);
    await page.goto(`/en${REFORMS}`);
    await settled(page);
    await page.getByRole('link', { name: 'Back to Learn' }).last().click();
    await expect(page).toHaveURL(/\/en\/learn$/);
  });

  test('should open the explanation by keyboard', async ({ page }) => {
    await page.goto(`/en${REFORMS}`);
    await settled(page);
    const text = page.getByText('devaluation changes its value relative to another currency');
    await expect(text).toBeHidden();
    await page.locator('summary').focus();
    await page.keyboard.press('Enter');
    await expect(text).toBeVisible();
  });
});

for (const locale of LOCALES) {
  test(`should serve ${REFORMS} in ${locale}: whole, light and accessible at every width`, async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => {
      // All tests share one address, so late in a full run the consent request can meet its per-address limit.
      if (/429/.test(m.text()) && m.location().url.endsWith('/api/consent')) return;
      if (m.type() === 'error') errors.push(m.text());
    });
    await page.setViewportSize({ width: 320, height: 700 });
    const res = await page.goto(`/${locale}${REFORMS}`, { waitUntil: 'networkidle' });
    await settled(page);
    expect(res?.status()).toBe(200);
    expect((await res!.request().sizes()).responseBodySize).toBeLessThanOrEqual(
      HTML_BUDGET[REFORMS]
    );
    // The stories' catalogue stays on the server, here and on Learn (`learn.stories.*` are the cards' own texts).
    const catalogue = /(?<!learn\.)\bstories\.(ui|monetary-reforms)\./;
    expect(await res!.text()).not.toMatch(catalogue);
    expect(await (await page.request.get(`/${locale}/learn`)).text()).not.toMatch(catalogue);
    await expect(page.locator('article a[href*="/tools/inflation-impact"]')).toHaveAttribute(
      'href',
      `/${locale}/tools/inflation-impact`
    );
    await expect(page.locator('html')).toHaveAttribute('lang', locale);
    const story = read(locale, 'stories')['monetary-reforms'];
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(story.title);
    await page.locator('summary').click();
    await page.evaluate(() => document.fonts.ready);
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 800 });
      // Measured on the words: the page clips sideways overflow, so its scroll width hides it.
      const cut = await page.locator('article :is(h1,h2,p,li,summary,a,span)').evaluateAll((els) =>
        els
          .filter((el) => {
            const range = document.createRange();
            range.selectNodeContents(el);
            const box = range.getBoundingClientRect();
            return box.right > window.innerWidth || box.left < 0;
          })
          .map((el) => el.textContent?.slice(0, 60))
      );
      expect(cut, `${width} px`).toEqual([]);
      const small = await page
        .locator('article a[id^="cite-"], article a[href^="#cite-"]')
        .evaluateAll((els) =>
          els
            .map((el) => el.getBoundingClientRect())
            .filter((box) => box.width < 24 || box.height < 24)
        );
      expect(small, `${width} px: targets of at least 24 px`).toEqual([]);
    }
    const axe = await new AxeBuilder({ page })
      .include('article')
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze();
    expect(axe.violations.map((v) => v.id)).toEqual([]);
    expect(errors).toEqual([]);
  });
}
