/**
 * Registers 5.643 / 5.748 (fourth audit, 2026-11-05) · the structured data each service page
 * SERVES, read from the production HTML: the Service description is the page's own catalogue
 * value in the page's locale, and no Service or app object carries `areaServed`, `Offer` or
 * `offers`, a return promise, or a start figure. A unit test cannot see a page that alters the
 * built object after the builder; this reads what a search engine reads.
 */
import fs from 'node:fs';
import path from 'node:path';
import { test, expect } from '@playwright/test';

const TRANSLATIONS = path.resolve(__dirname, '../../packages/i18n/translations');
const LOCALES = ['en', 'de', 'es', 'pt-BR'] as const;
const PAGES: ReadonlyArray<readonly [string, string]> = [
  ['', 'landing-b2c'],
  ['/about', 'landing-b2c'],
  ['/business', 'landing-b2b'],
  ['/protocols', 'protocols'],
];

function serviceDescription(locale: string, ns: string): string {
  const json = JSON.parse(fs.readFileSync(path.join(TRANSLATIONS, locale, `${ns}.json`), 'utf8'));
  return json.seo.jsonLd.serviceDescription;
}

for (const locale of LOCALES) {
  for (const [route, ns] of PAGES) {
    test(`should serve its own catalogue description and no offer when /${locale}${route} is crawled`, async ({
      page,
    }) => {
      await page.goto(`/${locale}${route}`);
      const objects = await page.evaluate(() =>
        [...document.querySelectorAll('script[type="application/ld+json"]')].flatMap((s) => {
          const parsed = JSON.parse(s.textContent ?? 'null');
          return Array.isArray(parsed) ? parsed : [parsed];
        })
      );
      const service = objects.find((o) => o?.['@type'] === 'Service');
      expect(service, 'a Service object is served').toBeTruthy();
      expect(service.description).toBe(serviceDescription(locale, ns));
      const served = JSON.stringify(objects.filter((o) => o?.['@type'] !== 'FAQPage'));
      expect(served).not.toMatch(/areaServed|"Offer"|OfferCatalog|"offers"/);
      expect(served).not.toMatch(/institutional|\$5\b|\b5 €|R\$10\b/i);
    });
  }
}

/**
 * P36 G6 + G8 (5.1077; FEES.md FE-1a, founder D6 of 2026-12-29), read from the production HTML:
 * /help's FAQPage JSON-LD ships no raw `{slot}`, and the Help answer and Home's fee paragraph show
 * the Sell floor beside the Sell rate, in every locale.
 */
const RATE_THEN_FLOOR = /0[.,]39\s?%[^.]{0,60}0[.,]25/;
for (const locale of LOCALES) {
  test(`should serve resolved fee slots with the floor beside the rate on /${locale}/help`, async ({
    page,
  }) => {
    await page.goto(`/${locale}/help`);
    const faq = await page.evaluate(() =>
      [...document.querySelectorAll('script[type="application/ld+json"]')]
        .flatMap((s) => {
          const parsed = JSON.parse(s.textContent ?? 'null');
          return Array.isArray(parsed) ? parsed : [parsed];
        })
        .find((o) => o?.['@type'] === 'FAQPage')
    );
    expect(faq, 'a FAQPage object is served').toBeTruthy();
    const answers: string[] = faq.mainEntity.map(
      (q: { acceptedAnswer: { text: string } }) => q.acceptedAnswer.text
    );
    expect(answers.filter((a) => /\{[A-Za-z][^}]*\}/.test(a))).toEqual([]);
    expect(answers.some((a) => RATE_THEN_FLOOR.test(a))).toBe(true);
    // The visible answer too (audit finding): open the question and read what a visitor reads.
    const catalogueFaq = JSON.parse(
      fs.readFileSync(path.join(TRANSLATIONS, locale, 'faq.json'), 'utf8')
    );
    await page.getByText(catalogueFaq.items.catch.question, { exact: true }).first().click();
    await expect(page.locator('main')).toContainText(/0[.,]25/);
    expect(await page.locator('main').innerText()).toMatch(RATE_THEN_FLOOR);
  });

  test(`should show the floor beside the rate in the fee paragraph on /${locale}`, async ({
    page,
  }) => {
    await page.goto(`/${locale}`);
    // Only the paragraphs that show the rate (a fee table, if it is ever shown, has its own rows).
    const withRate = await page.locator('main p', { hasText: /0[.,]39\s?%/ }).allInnerTexts();
    expect(withRate.length).toBeGreaterThan(0);
    for (const p of withRate) expect(p).toMatch(RATE_THEN_FLOOR);
  });
}
