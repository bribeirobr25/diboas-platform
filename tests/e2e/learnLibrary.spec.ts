/**
 * Gate LEARN-START-1: the Learn start page and its two areas (docs #412) on the production build: what only a browser can
 * show. The unit tests cover the list, the search and the components.
 */
import fs from 'node:fs';
import path from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { test, expect, type Page } from '@playwright/test';
import { settled } from './helpers/settled';

const LOCALES = ['en', 'pt-BR', 'es', 'de'] as const;
const PAGES = ['/learn', '/learn?q=e', '/learn/conversations', '/learn/stories'];
const read = (locale: string, ns: string) =>
  JSON.parse(
    fs.readFileSync(
      path.resolve(__dirname, `../../packages/i18n/translations/${locale}/${ns}.json`),
      'utf8'
    )
  );
/** The compressed document of the heaviest language and all pictures of the first view, measured 2026-12-25, plus 10%. */
const HTML_BUDGET = 30_300;
const IMAGE_BUDGET = 36_200;

const field = (page: Page) => page.getByRole('searchbox');
const results = (page: Page) => page.locator('section[aria-labelledby="results-title"]');
const show = (page: Page) => page.locator('section[aria-labelledby="featured-title"]');
/** Runs only when every script has: a field filled before that is what the tests of late scripts look at. */
const ready = async (page: Page, url: string) => {
  await page.goto(url, { waitUntil: 'networkidle' });
  await settled(page);
};

test.describe('the search', () => {
  test('should survive reload, a visit and Back, and leave no steps behind', async ({ page }) => {
    await ready(page, '/en');
    await ready(page, '/en/learn');
    await field(page).pressSequentially('gold', { delay: 30 });
    await expect(results(page).getByRole('link').first()).toContainText('Gold: the story');
    await expect(page).toHaveURL(/\/en\/learn\?q=gold$/);
    await page.reload();
    await expect(field(page)).toHaveValue('gold');
    await results(page).getByRole('link').first().click();
    await expect(page).toHaveURL(/\/en\/learn\/gold-history/);
    await page.goBack();
    await expect(page).toHaveURL(/\/en\/learn\?q=gold$/);
    await expect(field(page)).toHaveValue('gold');
    await expect(results(page)).toBeVisible();
    await page.goBack();
    await expect(page).toHaveURL(/\/en$/);
  });

  test('should come back right when a result is followed at once', async ({ page }) => {
    await ready(page, '/en/learn');
    await field(page).fill('gold');
    await results(page).getByRole('link').first().click();
    await expect(page).toHaveURL(/\/en\/learn\/gold-history/);
    await page.goBack();
    await expect(field(page)).toHaveValue('gold');
  });

  test('should lead with Enter and with its button to the results, clear of the header', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 700 });
    await ready(page, '/de/learn');
    for (const send of [
      () => field(page).press('Enter'),
      () => page.getByRole('search').getByRole('button').click(),
    ]) {
      await field(page).fill('Zinsen');
      await send();
      const heading = results(page).getByRole('heading', { level: 2 });
      await expect(heading).toBeFocused();
      await expect(heading).toBeInViewport({ ratio: 1 });
      const { top, bar } = await heading.evaluate((h) => ({
        top: h.getBoundingClientRect().top,
        bar: document.querySelector('.minimal-navigation-bar')!.getBoundingClientRect().bottom,
      }));
      expect(top).toBeGreaterThanOrEqual(bar);
    }
    expect(page.url()).toMatch(/\/de\/learn\?q=Zinsen$/);
    // Also when the reader had scrolled on, the field still in use: the heading must not stop behind the fixed bar.
    await field(page).focus();
    const heading = results(page).getByRole('heading', { level: 2 });
    await heading.evaluate((h) =>
      window.scrollBy({ top: h.getBoundingClientRect().bottom + 200, behavior: 'instant' })
    );
    await expect(heading).not.toBeInViewport();
    await page.keyboard.press('Enter');
    await expect(heading).toBeFocused();
    await expect(heading).toBeInViewport({ ratio: 1 });
    const { top, bar } = await heading.evaluate((h) => ({
      top: h.getBoundingClientRect().top,
      bar: document.querySelector('.minimal-navigation-bar')!.getBoundingClientRect().bottom,
    }));
    expect(top).toBeGreaterThanOrEqual(bar);
  });

  test('should answer from the server, without scripts', async ({ browser, baseURL }) => {
    const page = await browser.newPage({ javaScriptEnabled: false, baseURL });
    await page.goto('/pt-BR/learn');
    await field(page).fill('inflacao');
    await page.getByRole('search').getByRole('button').click();
    await expect(page).toHaveURL(/\/pt-BR\/learn\?q=inflacao&topic=$/);
    await expect(field(page)).toHaveValue('inflacao');
    await expect(
      results(page).locator('a[href$="/pt-BR/learn/germany-hyperinflation-1923"]')
    ).toBeVisible();
    await page.close();
  });

  test('should keep the topic and drop the words when the language changes', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await ready(page, '/en/learn?q=interest&topic=debt');
    await page
      .getByRole('button', { name: read('en', 'common').accessibility.toggleLanguage })
      .first() // the header's; the footer has one too
      .click();
    await page.getByRole('menuitem', { name: 'Deutsch' }).click();
    await expect(page).toHaveURL(/\/de\/learn\?topic=debt$/);
    await expect(field(page)).toHaveValue('');
    await expect(page.getByRole('combobox')).toHaveValue('debt');
    await expect(results(page)).toBeVisible();
  });

  test('should send no search anywhere', async ({ page }) => {
    const sent: string[] = [];
    page.on('request', (r) => sent.push(`${r.url()} ${r.postData() ?? ''}`));
    await ready(page, '/en/learn');
    await field(page).pressSequentially('hyperinflation', { delay: 20 });
    await page.waitForTimeout(1200);
    expect(sent.filter((r) => r.includes('hyperinflation'))).toEqual([]);
  });
});

test.describe('the featured stories', () => {
  test('should show one, keep the rest out of reach, and not move the page', async ({ page }) => {
    for (const width of [320, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await ready(page, '/de/learn');
      const heights = new Set<number>();
      const places = new Set<number>();
      const names = new Set<string>();
      for (let i = 0; i < 5; i += 1) {
        // What can be seen, focused and read aloud is one story.
        await expect(show(page).getByRole('heading', { level: 3 })).toHaveCount(1);
        await expect(show(page).locator('a[href*="/learn/"]:visible')).toHaveCount(1);
        names.add((await show(page).getByRole('heading', { level: 3 }).textContent())!);
        const { height, place } = await show(page)
          .getByRole('heading', { level: 3 })
          .evaluate((h) => {
            const box = h.closest('div')!.parentElement!.getBoundingClientRect();
            return {
              height: box.height,
              place: h.closest('div')!.getBoundingClientRect().top - box.top,
            };
          });
        heights.add(Math.round(height));
        places.add(Math.round(place));
        const arrow = show(page).getByRole('button', { name: 'Nächste Geschichte' });
        await arrow.click();
        await expect(arrow).toBeFocused();
      }
      expect(names.size).toBe(5);
      expect(heights.size, `${width} px`).toBe(1);
      // Every text starts at the same place: they lie on, not below, each other.
      expect([...places], `${width} px`).toEqual([0]);
    }
  });

  test('should reach only the shown story with the Tab key', async ({ page }) => {
    await ready(page, '/en/learn');
    await show(page).getByRole('button', { name: 'Next story' }).focus();
    await page.keyboard.press('Tab');
    await expect(page.locator(':focus')).toHaveAttribute('href', '/en/learn/gold-history');
    await page.keyboard.press('Tab');
    await expect(page.locator(':focus')).not.toHaveAttribute('href', /\/en\/learn\//);
  });

  test('should show each picture whole and say so when one cannot be loaded', async ({ page }) => {
    await page.route(/million-mark/, (route) => route.abort());
    await ready(page, '/en/learn');
    const next = show(page).getByRole('button', { name: 'Next story' });
    for (const [i, loads] of [true, false, true, false, false].entries()) {
      const img = show(page).locator('figure img');
      if (loads) {
        await expect
          .poll(() => img.evaluate((el: HTMLImageElement) => el.naturalWidth))
          .toBeGreaterThan(100);
        await expect(img).toHaveCSS('object-fit', 'contain');
      } else if (i === 4)
        await expect(show(page).locator('figure p')).toContainText('Black-and-white photograph');
      await next.click();
    }
  });
});

test('should lead from other sites to an area of the start page', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 700 });
  for (const id of ['conversations', 'stories', 'tools']) {
    await page.goto('about:blank');
    await page.goto(`/en/learn#${id}`);
    await settled(page);
    await expect(page.locator(`#${id} h2`)).toBeInViewport({ ratio: 1 });
    await expect
      .poll(() => page.locator(`#${id}`).evaluate((el) => el.getBoundingClientRect().top))
      .toBeGreaterThanOrEqual(60);
  }
});

for (const locale of LOCALES) {
  test(`should cut nothing off, skip no heading and pass axe in ${locale}`, async ({ page }) => {
    test.setTimeout(120_000);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    for (const at of PAGES)
      for (const width of [320, 390, 768, 1024, 1440]) {
        const where = `${at} at ${width}`;
        await page.setViewportSize({ width, height: 900 });
        await page.goto(`/${locale}${at}`, { waitUntil: 'load' });
        await settled(page);
        const { cut, levels, small } = await page.evaluate(() => {
          const own = [...document.querySelectorAll<HTMLElement>('main *')].filter(
            (el) =>
              !el.closest('footer, .sr-only') && el.checkVisibility({ visibilityProperty: true })
          );
          const range = document.createRange();
          return {
            cut: own
              .filter((el) => el.matches('h1,h2,h3,p,a,button,label,span,select'))
              .filter((el) => {
                range.selectNodeContents(el);
                return range.getBoundingClientRect().right > window.innerWidth;
              })
              .map((el) => el.textContent?.slice(0, 40)),
            levels: own.filter((el) => /^H\d$/.test(el.tagName)).map((el) => +el.tagName[1]),
            // Links and buttons a finger must hit.
            small: own
              .filter((el) => el.matches('a, button, input, select') && !el.closest('figcaption'))
              .filter((el) => el.getBoundingClientRect().height < 44)
              .map((el) => el.textContent),
          };
        });
        expect(cut, where).toEqual([]);
        expect(small, where).toEqual([]);
        expect(
          levels.filter((l) => l === 1),
          where
        ).toHaveLength(1);
        levels.forEach((l, i) => i && expect(l - levels[i - 1], where).toBeLessThanOrEqual(1));
        if (width === 390 || width === 1440) {
          const axe = await new AxeBuilder({ page })
            .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'best-practice'])
            .analyze();
          expect(axe.violations.map((v) => `${where}: ${v.id}`)).toEqual([]);
        }
      }
    expect(errors).toEqual([]);
  });

  test(`should be found by its own title and picture in ${locale}`, async ({ request }) => {
    const { seo, title } = read(locale, 'learn-library');
    for (const area of ['conversations', 'stories'] as const) {
      const html = await (await request.get(`/${locale}/learn/${area}`)).text();
      expect(html).toContain(`<title>${seo[area].title} | diBoaS</title>`);
      expect(html.match(/property="og:title" content="([^"]*)"/)?.[1]).toBe(title[area]);
      expect(html).toContain(`/api/og/learn-${area}?locale=${locale}`);
      expect(html.match(/rel="canonical" href="([^"]*)"/)?.[1]).toMatch(
        new RegExp(`/${locale}/learn/${area}$`)
      );
    }
    // A search is no page of its own.
    const html = await (await request.get(`/${locale}/learn?q=gold&topic=debt`)).text();
    expect(html.match(/rel="canonical" href="([^"]*)"/)?.[1]).toMatch(
      new RegExp(`/${locale}/learn$`)
    );
  });
}

test('should stay light', async ({ page }) => {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Network.enable');
  const kinds = new Map<string, string>();
  const sizes: Record<string, number> = {};
  cdp.on('Network.responseReceived', (e) => kinds.set(e.requestId, e.type));
  cdp.on('Network.loadingFinished', (e) => {
    const kind = kinds.get(e.requestId) ?? '';
    sizes[kind] = (sizes[kind] ?? 0) + e.encodedDataLength;
  });
  await page.setViewportSize({ width: 390, height: 844 });
  let html = 0;
  for (const locale of LOCALES) {
    for (const key of Object.keys(sizes)) delete sizes[key];
    await page.goto(`/${locale}/learn`, { waitUntil: 'networkidle' });
    html = Math.max(html, sizes.Document);
    if (locale === 'en') expect(sizes.Image ?? 0).toBeLessThanOrEqual(IMAGE_BUDGET);
  }
  expect(html).toBeLessThanOrEqual(HTML_BUDGET);
});
