/**
 * Truthful metadata on the production build (plan L28, docs #501 / #491): the Money Tools structured data names the
 * cards a view shows, the hub and a calculator offer English as x-default, and the sitemap dates no page.
 */
import { test, expect } from '@playwright/test';
import { settled } from './helpers/settled';

const LOCALES = ['en', 'pt-BR', 'es', 'de'] as const;

for (const locale of LOCALES)
  test(`names in the Money Tools structured data exactly the cards each view shows (${locale})`, async ({
    page,
  }) => {
    for (const query of ['', '?view=calculators', '?view=resources', '?for=business']) {
      await page.goto(`/${locale}/tools${query}`);
      await settled(page);
      const listed = await page.evaluate(() =>
        [...document.querySelectorAll('script[type="application/ld+json"]')]
          .flatMap((s) => [JSON.parse(s.textContent ?? 'null')].flat())
          .flatMap((d) => d?.['@graph'] ?? [d])
          .filter((d) => d?.['@type'] === 'ItemList')
          .flatMap((d) => d.itemListElement.map((i: { url: string }) => new URL(i.url).pathname))
      );
      const shown = await page
        .locator('[data-section-id="tool_cards"] a[href*="/tools/"]')
        .evaluateAll((as) => as.map((a) => new URL((a as HTMLAnchorElement).href).pathname));
      // Two empty lists would agree: every view but the free resources shows cards.
      expect(shown.length > 0, query || 'overview').toBe(query !== '?view=resources');
      expect(listed, query || 'overview').toEqual(shown);
    }
  });

test('offers English as x-default on the hub and a calculator', async ({ page }) => {
  for (const path of ['/tools', '/tools/money-jobs']) {
    await page.goto(`/de${path}`);
    const xDefault = await page
      .locator('link[rel="alternate"][hreflang="x-default"]')
      .getAttribute('href');
    expect(new URL(xDefault!).pathname).toBe(`/en${path}`);
  }
});

test('dates no page in the sitemap', async ({ request }) => {
  const xml = await (await request.get('/sitemap.xml')).text();
  expect((xml.match(/<url>/g) ?? []).length).toBeGreaterThan(100);
  expect(xml).not.toContain('<lastmod>');
});
