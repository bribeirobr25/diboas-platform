/**
 * The Money Tools part of the owner's UX review (docs #456, LUX-10 to LUX-12) on the production build: no "Money tools
 * by Adelaide" strip on any tools page, the content clear of the fixed header, and one row to the previous and next
 * calculator at the bottom of each calculator page.
 */
import { readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { test, expect } from '@playwright/test';
import { settled } from './helpers/settled';

const RESOURCE_DIR = resolve(
  __dirname,
  '../../apps/web/src/app/[locale]/(landing)/tools/resources'
);

// Every resource page, read from its folder, so a new one is covered without editing a list.
const RESOURCE_ROUTES = readdirSync(RESOURCE_DIR, { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => `/tools/resources/${d.name}`);

const LOCALES = ['en', 'pt-BR', 'es', 'de'] as const;
const ORDER = [
  'money-jobs',
  'payment-paths',
  'compound-interest',
  'retirement',
  'goal-savings',
  'asset-history',
  'inflation-impact',
  'currency-depreciation',
  'emergency-fund',
  'time-to-target',
  'card-fees',
  'idle-cash',
];
const STRIP =
  /money tools by adelaide|ferramentas da adelaide|herramientas de adelaide|geld-tools von adelaide/i;

test('has no strip on the index, any calculator or any resource page, and nothing under the header', async ({
  page,
}) => {
  expect(RESOURCE_ROUTES.length, 'resource pages found').toBeGreaterThanOrEqual(6);
  test.setTimeout(150_000); // 36 pages: two languages × the index, 12 calculators and every resource page
  const routes = ['/tools', ...ORDER.map((k) => `/tools/${k}`), ...RESOURCE_ROUTES];
  for (const locale of ['de', 'pt-BR'] as const)
    for (const route of routes) {
      await page.goto(`/${locale}${route}`);
      await settled(page);
      expect(await page.locator('body').innerText(), route).not.toMatch(STRIP);
      if (route === '/tools') continue; // full-bleed hero under the header, like Home
      const bottom = await page.evaluate(
        () => document.querySelector('.minimal-navigation-bar')!.getBoundingClientRect().bottom
      );
      const top = await page.locator('article h1').first().boundingBox();
      expect(top!.y, `${locale}${route}`).toBeGreaterThanOrEqual(bottom);
    }
});

for (const locale of LOCALES)
  test(`links each calculator to its neighbours in one row, in ${locale}`, async ({ page }) => {
    for (const key of ['money-jobs', 'asset-history', 'idle-cash']) {
      for (const width of [320, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        await page.goto(`/${locale}/tools/${key}`);
        await settled(page);
        const row = page.locator('article nav');
        await expect(row).toHaveCount(1);
        const links = row.getByRole('link');
        await expect(links).toHaveCount(2);
        const hrefs = await links.evaluateAll((as) =>
          as.map(
            (a) =>
              new URL((a as HTMLAnchorElement).href).pathname +
              new URL((a as HTMLAnchorElement).href).search +
              new URL((a as HTMLAnchorElement).href).hash
          )
        );
        const i = ORDER.indexOf(key);
        expect(hrefs[0]).toBe(
          i === 0
            ? `/${locale}/tools?view=calculators#calculators`
            : `/${locale}/tools/${ORDER[i - 1]}`
        );
        expect(hrefs[1]).toBe(
          i === ORDER.length - 1
            ? `/${locale}/tools?view=calculators#calculators`
            : `/${locale}/tools/${ORDER[i + 1]}`
        );
        const [a, b] = await links.evaluateAll((as) =>
          as.map((x) => x.getBoundingClientRect().top)
        );
        expect(Math.abs(a - b), `${key} at ${width}`).toBeLessThan(4);
        for (const box of await links.evaluateAll((as) => as.map((x) => x.getBoundingClientRect())))
          expect(box.height).toBeGreaterThanOrEqual(24);
        // No second way out at the bottom.
        await expect(page.locator('article a[href$="/tools"]')).toHaveCount(0);
      }
    }
  });

test('leads from the last calculator to the list itself, below the header, and never moves while typing', async ({
  page,
}) => {
  for (const width of [320, 390, 1440]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/en/tools/idle-cash');
    await settled(page);
    await page.locator('article nav').getByRole('link').last().click();
    await expect(page).toHaveURL(/\/en\/tools\?view=calculators#calculators$/);
    await settled(page);
    // The start of the calculators, the filter chips and the count included, lands below the header (Dot, docs #515).
    const [bottom, start, chips] = await page.evaluate(() => [
      document.querySelector('.minimal-navigation-bar')!.getBoundingClientRect().bottom,
      document.getElementById('calculators')!.getBoundingClientRect().top,
      document.querySelector('#calculators nav')!.getBoundingClientRect().top,
    ]);
    expect(start).toBeGreaterThanOrEqual(bottom - 1);
    expect(chips).toBeGreaterThanOrEqual(bottom - 1);
    expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
  }

  await page.goto('/en/tools/compound-interest');
  await settled(page);
  const field = page.locator('article input[inputmode]').first();
  await field.fill('2500');
  await page.waitForTimeout(400);
  await expect(page).toHaveURL(/\/en\/tools\/compound-interest$/);
});
