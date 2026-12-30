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
/** The compressed document of the heaviest language, measured 2026-12-25, plus 10%. */
const HTML_BUDGET = 30_300;
/** All pictures of the first view on a phone: the opening photo, made smaller for it (docs #456). */
const IMAGE_BUDGET = 60_000;

const PICTURES = /\/_next\/image|\/assets\/.*\.(avif|webp|jpe?g|png)/;

const field = (page: Page) => page.getByRole('searchbox');
const results = (page: Page) => page.locator('section[aria-labelledby="results-title"]');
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
    await page.waitForTimeout(600); // written after a pause
    await page.reload();
    await expect(field(page)).toHaveValue('gold');
    await results(page).getByRole('link').first().click();
    await expect(page).toHaveURL(/\/en\/learn\/gold-history/);
    await page.goBack();
    await expect(page).toHaveURL(/\/en\/learn$/);
    await expect(field(page)).toHaveValue('gold');
    await expect(results(page)).toBeVisible();
    await page.goBack();
    await expect(page).toHaveURL(/\/en$/);
  });

  test('should survive the skip link, and Back after it', async ({ page }) => {
    await ready(page, '/en/learn');
    await field(page).fill('gold');
    await page.evaluate(() => document.querySelector<HTMLElement>('a[href^="#"]')!.click());
    await expect(page).toHaveURL(/\/en\/learn#/);
    await page.waitForTimeout(600);
    await expect(field(page)).toHaveValue('gold');
    await results(page).getByRole('link').first().click();
    await expect(page).toHaveURL(/gold-history/);
    for (let i = 0; i < 2; i += 1) {
      await page.goBack();
      await expect(page).toHaveURL(i ? /\/en\/learn$/ : /\/en\/learn#/);
      await expect(field(page)).toHaveValue('gold');
    }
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
    await page.getByRole('button', { name: read('pt-BR', 'learn-library').search.clear }).click();
    await expect(field(page)).toHaveValue('');
    await expect(results(page)).toHaveCount(0);
    await page.goto('/pt-BR/learn?q=dinheiro');
    const next = read('pt-BR', 'learn-library').pages.next;
    await page.getByRole('button', { name: next }).click();
    await expect(page).toHaveURL(/q=dinheiro&topic=&page=2$/);
    await page.close();
  });

  test('should keep a word typed before the scripts were ready', async ({ page }) => {
    let start = () => {};
    const held = new Promise<void>((go) => (start = go));
    await page.route(/\/_next\/static\/.*\.js/, async (route) => {
      await held;
      await route.continue();
    });
    await page.goto('/en/learn', { waitUntil: 'commit' });
    await field(page).fill('gold');
    await expect(results(page)).toHaveCount(0);
    start();
    await expect(results(page).getByRole('link').first()).toContainText('Gold: the story');
    await expect(field(page)).toHaveValue('gold');
  });

  test('should hold the field still while the reader types and clears', async ({ page }) => {
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: 700 });
      await ready(page, '/en/learn');
      const top = () => field(page).evaluate((el) => Math.round(el.getBoundingClientRect().top));
      await field(page).evaluate((el) =>
        window.scrollBy({ top: el.getBoundingClientRect().top - 300, behavior: 'instant' })
      );
      const before = await top();
      expect(Math.abs(before - 300)).toBeLessThan(2);
      await field(page).focus();
      for (const letter of 'gold') {
        await page.keyboard.type(letter);
        await expect(results(page)).toBeVisible();
        expect(Math.abs((await top()) - before), `${width} px, ${letter}`).toBeLessThan(2);
      }
      await page.getByRole('button', { name: 'Clear filters' }).click();
      await expect(results(page)).toHaveCount(0);
      await expect(field(page)).toBeFocused();
      await expect(field(page)).toBeInViewport({ ratio: 1 });
    }
  });

  test('should show the first answer when the field stands low on the screen', async ({ page }) => {
    for (const [width, height] of [
      [390, 700],
      [390, 420], // a phone with its keyboard open
      [1440, 900],
    ]) {
      await page.setViewportSize({ width, height });
      await page.goto('about:blank'); // or the search would still be there
      await ready(page, '/en/learn');
      await field(page).evaluate((el) =>
        window.scrollBy({
          top: el.getBoundingClientRect().bottom - window.innerHeight + 10,
          behavior: 'instant',
        })
      );
      await field(page).focus();
      await page.keyboard.type('gold');
      await expect(field(page)).toBeInViewport({ ratio: 1 });
      await expect(results(page).getByRole('heading', { level: 2 })).toBeInViewport({ ratio: 1 });
      const bar = await page
        .locator('.minimal-navigation-bar')
        .evaluate((el) => el.getBoundingClientRect().bottom);
      expect((await field(page).boundingBox())!.y).toBeGreaterThanOrEqual(bar);
      // Also for a reader who comes back to an answer and changes the question.
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
      await page.keyboard.type(' s');
      await expect(results(page).getByRole('heading', { level: 2 })).toBeInViewport({ ratio: 1 });
    }
  });

  test('should lead to the beginning of the next page', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 700 });
    await ready(page, '/en/learn');
    await field(page).fill('money');
    const heading = results(page).getByRole('heading', { level: 2 });
    const { pages } = read('en', 'learn-library');
    for (const name of [pages.next, pages.previous]) {
      await page.getByRole('button', { name }).click();
      await expect(heading).toBeFocused();
      await expect(heading).toBeInViewport({ ratio: 1 });
    }
  });

  test('should send no search anywhere, nor ever show it in the address', async ({ page }) => {
    const sent: string[] = [];
    page.on('request', (r) => sent.push(`${r.url()} ${r.postData() ?? ''}`));
    // Google Analytics listens like this and reports every new address, also when only the query differs.
    await page.addInitScript(() => {
      const seen: string[] = ((window as unknown as { seen: string[] }).seen = []);
      for (const name of ['pushState', 'replaceState'] as const) {
        const own = History.prototype[name];
        History.prototype[name] = function (...args) {
          own.apply(this, args);
          seen.push(location.href);
        };
      }
    });
    await ready(page, '/en/learn');
    await field(page).pressSequentially('hyperinflation', { delay: 20 });
    await page.waitForTimeout(1200);
    await field(page).press('Enter');
    const seen = await page.evaluate(() => (window as unknown as { seen: string[] }).seen);
    expect(seen.length).toBeGreaterThan(0);
    expect(sent.filter((r) => r.includes('hyperinflation'))).toEqual([]);
    expect(seen.filter((address) => address.includes('?'))).toEqual([]);
    // Sent before the scripts were ready, it is in the address for a moment only.
    await ready(page, '/en/learn?q=hyperinflation&topic=');
    await expect(page).toHaveURL(/\/en\/learn$/);
    await expect(field(page)).toHaveValue('hyperinflation');
    await results(page).getByRole('link').first().click();
    await expect(page).toHaveURL(/\/learn\/hyperinflation-history$/);
    await page.goBack();
    await expect(page).toHaveURL(/\/en\/learn$/);
    await expect(field(page)).toHaveValue('hyperinflation');
  });
});

test.describe('the opening photo (docs #456 LUX-01)', () => {
  test('should let the search begin on the first screen of a phone, the photo loaded first', async ({
    page,
  }) => {
    for (const locale of LOCALES) {
      await page.setViewportSize({ width: 390, height: 844 });
      await ready(page, `/${locale}/learn`);
      const box = await field(page).boundingBox();
      // At least the top 24 px of the field on the first screen.
      expect(box!.y, locale).toBeLessThan(844 - 24);
      const photo = page.locator('article > header img');
      await expect(photo).toHaveAttribute('alt', '');
      await expect(photo).toHaveAttribute('fetchpriority', 'high');
      await expect(photo).toHaveCSS('object-fit', 'cover');
      expect(
        await photo.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)
      ).toBe(true);
      await expect(page.locator('section[aria-labelledby="featured-title"]')).toHaveCount(0);
    }
  });

  for (const locale of LOCALES)
    test(`should keep the title and sentence where the shade is darkest on a wide screen in ${locale}`, async ({
      page,
    }) => {
      // learnLibraryContrast.test.ts holds white text readable up to this share of the photo's width.
      const TEXT_REACH = 0.72;
      // Below 1024 px one even shade lies under the whole photo (the mid shade, held by the contrast test).
      for (const width of [1024, 1280, 1440, 1920]) {
        await page.setViewportSize({ width, height: 900 });
        await ready(page, `/${locale}/learn`);
        const reach = await page.locator('article > header').evaluate((head) => {
          const { left, width: w } = head.getBoundingClientRect();
          let right = 0;
          for (const el of head.querySelectorAll('h1, p')) {
            const range = document.createRange();
            range.selectNodeContents(el);
            for (const r of range.getClientRects()) right = Math.max(right, r.right);
          }
          return (right - left) / w;
        });
        expect(reach, `${locale} at ${width} px`).toBeLessThanOrEqual(TEXT_REACH);
        // Below the breakpoint the shade is even, whatever the text's width.
        if (width === 1024) {
          await page.setViewportSize({ width: 1000, height: 900 });
          const shade = await page
            .locator('article > header')
            .evaluate((head) => getComputedStyle(head, '::after').backgroundImage);
          expect(shade, locale).toBe('none');
        }
      }
    });
});

test('should show where the reader is, what is in focus, and more on a wider screen', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 900 });
  await ready(page, '/en/learn');
  const border = (el: Element) => {
    const { borderBottomWidth, outlineStyle, outlineWidth } = getComputedStyle(el);
    return { line: borderBottomWidth, outline: `${outlineStyle} ${outlineWidth}` };
  };
  const row = page.getByRole('navigation', { name: 'Learn sections' });
  const here = await row.getByRole('link', { name: 'Overview' }).evaluate(border);
  const other = await row.getByRole('link', { name: 'Stories' }).evaluate(border);
  expect(here.line).not.toBe(other.line);
  await expect(page.locator('#stories').getByText('12 stories')).toBeVisible();
  // The edge of the field: 3 to 1 against the ground (WCAG 1.4.11), which axe does not check.
  const edge = await field(page).evaluate((el) => {
    const light = (c: string) => {
      const [r, g, b] = c.match(/[\d.]+/g)!.map((v) => {
        const x = Number(v) / 255;
        return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    return 1.05 / (light(getComputedStyle(el).borderTopColor) + 0.05);
  });
  expect(edge).toBeGreaterThanOrEqual(3);
  await field(page).focus();
  expect((await field(page).evaluate(border)).outline).not.toMatch(/^none| 0px$/);
  const columns = () =>
    page.locator('#conversations, #stories, #tools').evaluateAll((all) => {
      const lefts = all.map((area) => Math.round(area.getBoundingClientRect().left));
      return new Set(lefts).size;
    });
  expect(await columns()).toBe(1);
  await page.setViewportSize({ width: 1440, height: 900 });
  expect(await columns()).toBe(3);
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
      const own = new RegExp(`/${locale}/learn/${area}$`);
      const data = [...html.matchAll(/<script type="application\/ld\+json"[^>]*>(.*?)<\/script>/gs)]
        .flatMap((m) => JSON.parse(m[1]))
        .flatMap((d) => d['@graph'] ?? d);
      const path = data.find((d) => d['@type'] === 'BreadcrumbList').itemListElement;
      expect(path.at(-1).item).toMatch(own);
      const list = data.find((d) => d['@type'] === 'ItemList');
      expect(list.name).toBe(title[area]);
      // Eleven conversations: the series of seven and the four extra ones (docs #465, #482).
      expect(list.itemListElement).toHaveLength(area === 'stories' ? 12 : 11);
      expect(await (await request.get('/sitemap.xml')).text()).toMatch(
        new RegExp(`<loc>[^<]*/${locale}/learn/${area}</loc>`)
      );
      expect(await (await request.get('/llms.txt')).text()).toContain(`/en/learn/${area})`);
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
