/**
 * Gate BTC-JOURNEY-1 (plan P18, D-A14): the core browser journeys of /learn/bitcoin-history, run in CI on the
 * production build. Deep link, Back, the story dialog, the archive and its search, periods, reduced motion, the first
 * screen under diBoaS's fixed header (D-A6b), the page weight (D-A4d), and per language the page language, translated
 * archive and axe. The 57-scenario three-engine suite is btc-history's own and stays there (P18 plan change record).
 */
import fs from 'node:fs';
import path from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { test, expect, type Page } from '@playwright/test';

const LOCALES = ['en', 'pt-BR', 'es', 'de'] as const;
const PATH = '/learn/bitcoin-history';
const TRANSLATIONS = path.resolve(__dirname, '../../../packages/i18n/translations');
const ui = (locale: string) =>
  JSON.parse(fs.readFileSync(path.join(TRANSLATIONS, locale, 'btc-history-ui.json'), 'utf8'));
const timeline = JSON.parse(
  fs.readFileSync(
    path.resolve(__dirname, '../../../apps/web/src/lib/btc-history/data/timeline.json'),
    'utf8'
  )
);
const EVENTS = timeline.events as { id: string }[];
const FIRST = EVENTS[0].id;
const LATER = EVENTS[40].id;

/**
 * Measured 2026-12-15 on the production build (`next start`, gzip) plus 10% (D-A4d): the document with its RSC
 * payload per language, and the image bytes of the first screen.
 */
const HTML_BUDGET: Record<(typeof LOCALES)[number], number> = {
  en: 95_800,
  'pt-BR': 107_300,
  es: 110_400,
  de: 115_700,
};
const IMAGE_BUDGET = { desktop: 157_400, mobile: 109_100 };

const title = (page: Page) => page.locator('#history-title');

test.describe('btc-history · core journeys (English)', () => {
  test('should open a shared story link and close it in place', async ({ page }) => {
    await page.goto(`/en${PATH}#story-${LATER}`);
    const dialog = page.locator('dialog.evidence-room[open]');
    await expect(dialog).toBeVisible();
    await expect(page).toHaveTitle(/\| diBoaS$/);
    // btc-history's rule: a link the page did not push adds no entry; it closes in place (Back leaves the page).
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(page).toHaveURL(new RegExp(`#event-${LATER}$`));
  });

  test('should close a story it opened with Back, without reloading or fetching', async ({
    page,
  }) => {
    await page.goto(`/en${PATH}`);
    await page.evaluate(() => ((window as unknown as { __kept: number }).__kept = 1));
    const rsc: string[] = [];
    page.on('request', (r) => {
      if (r.headers()['rsc'] || r.url().includes('_rsc=')) rsc.push(r.url());
    });
    await page.locator('.cinema-object.is-current').click();
    const dialog = page.locator('dialog.evidence-room[open]');
    await expect(dialog).toBeVisible();
    await page.goBack();
    await expect(dialog).toHaveCount(0);
    expect(await page.evaluate(() => (window as unknown as { __kept?: number }).__kept)).toBe(1);
    expect(new URL(page.url()).pathname).toBe(`/en${PATH}`);
    expect(rsc).toEqual([]);
  });

  test('should step through stories and open and close the current one', async ({ page }) => {
    await page.goto(`/en${PATH}`);
    const first = await title(page).textContent();
    await page.getByRole('button', { name: ui('en').carousel.next }).click();
    await expect(title(page)).not.toHaveText(first ?? '');
    await page.getByRole('button', { name: ui('en').carousel.previous }).click();
    await expect(title(page)).toHaveText(first ?? '');
    await page.locator('.cinema-object.is-current').click();
    await expect(page).toHaveURL(new RegExp(`#story-${FIRST}$`));
    await page.keyboard.press('Escape');
    await expect(page.locator('dialog.evidence-room[open]')).toHaveCount(0);
    await expect(page).not.toHaveURL(/#story-/);
  });

  test('should find a story in the archive and open it', async ({ page }) => {
    await page.goto(`/en${PATH}`);
    await page.locator('.cinema-toolbar button[aria-haspopup="dialog"]').first().click();
    const archive = page.locator('dialog.archive-dialog[open]');
    await expect(archive).toBeVisible();
    const rows = archive.locator('.archive-row');
    await expect(rows).toHaveCount(EVENTS.length);
    await archive.locator('.archive-filters input').fill('taproot');
    await expect(rows.first()).toBeVisible();
    expect(await rows.count()).toBeLessThan(10);
    const wanted = await rows.first().locator('.archive-row-title').textContent();
    await rows.first().click();
    await expect(archive).toHaveCount(0);
    await expect(title(page)).toHaveText(wanted ?? '');
  });

  test('should jump to a period', async ({ page }) => {
    await page.goto(`/en${PATH}`);
    const before = await title(page).textContent();
    await page.locator('.period-navigation button').last().click();
    await expect(title(page)).not.toHaveText(before ?? '');
  });

  test('should pause motion for readers who prefer reduced motion', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(`/en${PATH}`);
    await expect(page.locator('.site.timeline-only')).toHaveClass(/\bpaused\b/);
  });

  for (const [name, viewport, images] of [
    ['desktop', { width: 1440, height: 900 }, IMAGE_BUDGET.desktop],
    ['mobile', { width: 375, height: 812 }, IMAGE_BUDGET.mobile],
  ] as const) {
    test(`should show the page below the header within its image budget on ${name}`, async ({
      browser,
    }) => {
      const page = await browser.newPage({ viewport });
      let imageBytes = 0;
      page.on('requestfinished', async (r) => {
        if (r.resourceType() === 'image') imageBytes += (await r.sizes()).responseBodySize;
      });
      await page.goto(`/en${PATH}`, { waitUntil: 'networkidle' });
      const box = await page.evaluate(() => {
        const rect = (s: string) => document.querySelector(s)!.getBoundingClientRect();
        const header = [...document.querySelectorAll('header, nav')].find(
          (n) => getComputedStyle(n).position === 'fixed'
        );
        return {
          header: header ? header.getBoundingClientRect().bottom : 0,
          toolbar: rect('.cinema-toolbar').top,
          stage: rect('.cinema-stage').bottom,
          navigation: rect('.cinema-navigation').bottom,
          ruler: rect('.journey-ruler').bottom,
        };
      });
      expect(box.toolbar).toBeGreaterThanOrEqual(box.header);
      expect(box.stage).toBeLessThanOrEqual(viewport.height);
      // btc-history's own preview at the same width and the height left under the header (measured 2026-12-15):
      // everything on screen on desktop; on a phone the arrows and ruler follow the stage, as there (±8 px).
      if (name === 'desktop') expect(box.ruler).toBeLessThanOrEqual(viewport.height);
      else expect(Math.abs(box.ruler - box.header - 850.6)).toBeLessThanOrEqual(8);
      expect(imageBytes).toBeLessThanOrEqual(images);
      await page.close();
    });
  }
});

for (const locale of LOCALES) {
  test(`should serve /${locale}${PATH} in its language, light and accessible`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const res = await page.goto(`/${locale}${PATH}`);
    expect(res?.status()).toBe(200);
    expect(res?.headers()['content-encoding']).toBeTruthy();
    expect((await res!.request().sizes()).responseBodySize).toBeLessThanOrEqual(
      HTML_BUDGET[locale]
    );
    await expect(page.locator('html')).toHaveAttribute('lang', locale);
    await page.locator('.cinema-toolbar button[aria-haspopup="dialog"]').first().click();
    await expect(page.locator('#archive-title')).toHaveText(ui(locale).archive.title);
    await page.keyboard.press('Escape');
    const axe = await new AxeBuilder({ page })
      .include('.history-cinema')
      .withTags(['wcag2a', 'wcag2aa'])
      .analyze();
    expect(axe.violations.map((v) => `${v.id}: ${v.nodes.length}`)).toEqual([]);
    expect(errors).toEqual([]);
  });
}
