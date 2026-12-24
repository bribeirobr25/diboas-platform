/**
 * NO-SCRIPT-1 · The server sends the whole page, once (register 5.1169, 5.1124).
 *
 * A loading screen above the pages made Next.js send a spinner first and the text hidden behind it, for a script to swap:
 * without scripts nobody could read a page, some pages held their body twice for a moment, and an unknown address
 * answered 200. The pages are read from the sitemap, so a new one is covered without a line here.
 */
import { expect, test, type Page } from '@playwright/test';

const LOCALES = ['en', 'pt-BR', 'es', 'de'] as const;

const sitemapPaths = async (page: Page, locale: string) => {
  const xml = await (await page.request.get('/sitemap.xml')).text();
  const paths = [...xml.matchAll(/<loc>https:\/\/diboas\.com([^<]*)<\/loc>/g)].map(([, p]) => p);
  return [...new Set(paths)].filter((p) => p === `/${locale}` || p.startsWith(`/${locale}/`));
};

test.describe('without scripts', () => {
  test.use({ javaScriptEnabled: false });

  for (const locale of LOCALES) {
    test(`should show the text of every page in ${locale}`, async ({ page }) => {
      test.setTimeout(120_000);
      const paths = await sitemapPaths(page, locale);
      expect(paths.length).toBeGreaterThan(25);
      const main = page.locator('#main-content');
      for (const path of paths) {
        const response = await page.goto(path, { waitUntil: 'domcontentloaded' });
        expect(response?.status(), path).toBe(200);
        await expect(main.locator('h1'), path).toHaveCount(1);
        await expect(main.locator('h1'), path).toBeVisible();
        expect((await main.innerText()).length, path).toBeGreaterThan(200);
        // Sections that fade in while scrolling are simply there.
        await expect
          .poll(
            () =>
              page.evaluate(() =>
                [...document.querySelectorAll('.scroll-reveal-base, .scroll-reveal-stagger > *')]
                  .filter((el) => getComputedStyle(el).opacity !== '1')
                  .map((el) => (el.textContent ?? '').slice(0, 60))
              ),
            path
          )
          .toEqual([]);
      }
    });

    test(`should lead a shared link to the home page in ${locale}`, async ({ page }) => {
      await page.goto(`/${locale}/share?type=waitlist&position=247`, { waitUntil: 'commit' });
      await expect(page).toHaveURL(new RegExp(`/${locale}$`));
    });
  }
});

test('should send each page once, with nothing hidden for a script to swap in', async ({
  page,
}) => {
  test.setTimeout(120_000);
  for (const path of await sitemapPaths(page, 'en')) {
    const html = await (await page.request.get(path)).text();
    expect(html.match(/<h1[ >]/g) ?? [], path).toHaveLength(1);
    // React's own mark for a part that arrives hidden, to be put in place by a script.
    expect(html, path).not.toMatch(/<div hidden[^>]* id="S:/);
  }
});

test('should answer a shared link with its own card, not with a redirect', async ({ request }) => {
  for (const [query, title, image] of [
    ['?type=waitlist&position=247', '#247', 'type=waitlist&amp;position=247'],
    ['', 'diBoaS', '/api/og/default'],
  ]) {
    const response = await request.get(`/de/share${query}`, { maxRedirects: 0 });
    expect(response.status(), query).toBe(200);
    const html = await response.text();
    expect(html.match(/property="og:title" content="([^"]*)"/)?.[1]).toContain(title);
    expect(html.match(/property="og:image" content="([^"]*)"/)?.[1]).toContain(image);
    expect(html).toContain('href="/de">Zur Startseite</a>');
  }
});

test('should answer an unknown address with 404 and say so', async ({ page }) => {
  for (const path of ['/en/learn/not-a-talk', '/en/market/not-a-view', '/en/tools/not-a-tool']) {
    const response = await page.goto(path);
    expect(response?.status(), path).toBe(404);
    await expect(page.getByRole('heading', { name: 'Page Not Found' }), path).toBeVisible();
    await expect(page.getByText('Something went wrong'), path).toHaveCount(0);
  }
});
