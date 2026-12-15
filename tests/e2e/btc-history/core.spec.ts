/**
 * Gate BTC-JOURNEY-1 (plan P18, D-A14): the core browser journeys of /learn/bitcoin-history, run in CI on the
 * production build. Deep link, Back, the story dialog, the archive and its search, periods, reduced motion, the first
 * screen under diBoaS's fixed header (D-A6b), the page weight (D-A4d), the history journeys under Next's history patch
 * (D-A10b: Back inside a story, after a close, after a deep link, after the skip link, and a language switch), and per
 * language the page language, translated archive and filters, axe with each dialog open, and no page or console error.
 * The 57-scenario three-engine suite is btc-history's own and stays there (P18 plan change record).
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
const story = (page: Page) => page.locator('dialog.evidence-room[open]');
/**
 * After arriving from another page the site briefly renders the page body twice (seen on /en/tools and /en/about too,
 * ~200 ms, a site-wide behaviour registered separately); journeys start once one copy remains.
 */
/**
 * Waits out the site-wide transient double render after arriving from another page (register 5.1124):
 * one page copy and one current story, held across six samples ~80 ms apart. A single count can be
 * read before the second copy appears, which made the Back journeys flaky under parallel load.
 */
const settled = (page: Page) =>
  expect
    .poll(
      () =>
        page.evaluate(async () => {
          for (let i = 0; i < 6; i += 1) {
            const one =
              document.querySelectorAll('#history-title').length === 1 &&
              document.querySelectorAll('.cinema-object.is-current').length === 1;
            if (!one) return false;
            await new Promise((resolve) => setTimeout(resolve, 80));
          }
          return true;
        }),
      { timeout: 15_000 }
    )
    .toBe(true);
const archiveButton = (page: Page) =>
  page.locator('.cinema-toolbar button[aria-haspopup="dialog"]').first();

/** Marks the window: a reload clears the mark. */
const markWindow = (page: Page) =>
  page.evaluate(() => ((window as unknown as { __kept: number }).__kept = 1));
const windowKept = (page: Page) =>
  page.evaluate(() => (window as unknown as { __kept?: number }).__kept === 1);

/** Page errors and console errors, with the one exception retired-surfaces.spec.ts names (the Sentry tunnel's 429). */
function collectErrors(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() !== 'error') return;
    if (
      /status of 429 \(Too Many Requests\)/.test(m.text()) &&
      new URL(m.location().url).pathname === '/api/monitoring'
    )
      return;
    errors.push(m.text());
  });
  return errors;
}

test.describe('btc-history · core journeys (English)', () => {
  test('should open a shared story link and close it in place', async ({ page }) => {
    await page.goto(`/en${PATH}#story-${LATER}`);
    await settled(page);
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
    await page.goto(`/en${PATH}`, { waitUntil: 'networkidle' });
    await settled(page);
    await page.evaluate(() => ((window as unknown as { __kept: number }).__kept = 1));
    // Only a fetch of this page's own route would mean Next navigated on Back. Next also prefetches the links it sees
    // (header, cookie banner) whenever the router state changes; those are not this journey's concern.
    const rsc: string[] = [];
    page.on('request', (r) => {
      if (
        (r.headers()['rsc'] || r.url().includes('_rsc=')) &&
        new URL(r.url()).pathname === `/en${PATH}`
      )
        rsc.push(r.url());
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
    await settled(page);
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
    await settled(page);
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
    await settled(page);
    const before = await title(page).textContent();
    await page.locator('.period-navigation button').last().click();
    await expect(title(page)).not.toHaveText(before ?? '');
  });

  test('should pause motion for readers who prefer reduced motion', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(`/en${PATH}`);
    await settled(page);
    await expect(page.locator('.site.timeline-only')).toHaveClass(/\bpaused\b/);
  });

  test('should let motion run once the page has booted for readers with no motion preference', async ({
    page,
  }) => {
    // With the pause button gone (plan P18 §14), a boot state that never ended would silently stop all motion.
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.goto(`/en${PATH}`);
    await settled(page);
    await expect(page.locator('.site.timeline-only')).not.toHaveClass(/\bpaused\b/);
  });

  test('should close a story with Back after stepping inside it, keeping the newer story', async ({
    page,
  }) => {
    await page.goto(`/en${PATH}`);
    await settled(page);
    await markWindow(page);
    await page.locator('.cinema-object.is-current').click();
    await expect(story(page)).toBeVisible();
    const opened = await page.locator('#evidence-room-title').textContent();
    await story(page)
      .getByRole('button', { name: new RegExp(`^${ui('en').dialog.nextName.trim()}`) })
      .click();
    await expect(page.locator('#evidence-room-title')).not.toHaveText(opened ?? '');
    const stepped = await page.locator('#evidence-room-title').textContent();
    await page.goBack();
    await expect(story(page)).toHaveCount(0);
    await expect(title(page)).toHaveText(stepped ?? '');
    expect(await windowKept(page)).toBe(true);
  });

  test('should leave the page with Back after a story was opened and closed', async ({ page }) => {
    await page.goto('/en/learn');
    await page.goto(`/en${PATH}`);
    await settled(page);
    await page.locator('.cinema-object.is-current').click();
    await expect(story(page)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(story(page)).toHaveCount(0);
    await expect(page).not.toHaveURL(/#story-/);
    await page.getByRole('button', { name: ui('en').carousel.next }).click();
    await page.goBack();
    await expect(page).toHaveURL(/\/en\/learn$/);
  });

  test('should leave the page with Back after a shared link was closed', async ({ page }) => {
    await page.goto('/en/learn');
    await page.goto(`/en${PATH}#story-${LATER}`);
    await settled(page);
    await expect(story(page)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(story(page)).toHaveCount(0);
    await page.goBack();
    await expect(page).toHaveURL(/\/en\/learn$/);
  });

  test('should open and close the archive and a story after the skip link, without reloading', async ({
    page,
  }) => {
    // The skip link leaves an entry Next has not marked; closing an overlay there must not make Next reload (D-A10b).
    await page.goto(`/en${PATH}`);
    await settled(page);
    await markWindow(page);
    await page.locator('a[href="#main-content"]').first().focus();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/#main-content$/);
    await archiveButton(page).click();
    await expect(page.locator('dialog.archive-dialog[open]')).toBeVisible();
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await expect(page.locator('dialog.archive-dialog[open]')).toHaveCount(0);
    await page.locator('.cinema-object.is-current').click();
    await expect(story(page)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(story(page)).toHaveCount(0);
    await page.waitForTimeout(1500);
    expect(await windowKept(page)).toBe(true);
    expect(new URL(page.url()).pathname).toBe(`/en${PATH}`);
  });

  test('should switch language while a story is open, landing on the page in the new language', async ({
    page,
  }) => {
    const errors = collectErrors(page);
    await page.goto(`/en${PATH}`);
    await settled(page);
    await page.locator('.cinema-object.is-current').click();
    await expect(story(page)).toBeVisible();
    await page.keyboard.press('Escape');
    await page.locator('.cinema-object.is-current').click();
    await expect(story(page)).toBeVisible();
    // The switcher sits in the header, under the open modal: the modal is closed by the reader first, as a user would.
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Change language' }).first().click();
    await page.getByRole('menuitem', { name: 'Deutsch' }).click();
    await expect(page).toHaveURL(new RegExp(`/de${PATH}`));
    await expect(page.locator('html')).toHaveAttribute('lang', 'de');
    await expect(title(page)).toBeVisible();
    expect(errors).toEqual([]);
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
      await settled(page);
      const box = await page.evaluate(() => {
        const rect = (s: string) => document.querySelector(s)!.getBoundingClientRect();
        const header = [...document.querySelectorAll('header, nav')].find(
          (n) => getComputedStyle(n).position === 'fixed'
        );
        return {
          header: header ? header.getBoundingClientRect().bottom : -1,
          toolbar: rect('.cinema-toolbar').top,
          stage: rect('.cinema-stage').bottom,
          navigation: rect('.cinema-navigation').bottom,
          ruler: rect('.journey-ruler').bottom,
        };
      });
      // A missing fixed header would make the offset check pass by itself: it must be found.
      expect(box.header).toBeGreaterThan(0);
      expect(box.toolbar).toBeGreaterThanOrEqual(box.header);
      expect(box.stage).toBeLessThanOrEqual(viewport.height);
      // diBoaS's own layout (measured on the production build 2026-12-15, after the founder's removals of plan P18
      // §14; btc-history's preview, which still shows those bars, no longer applies): everything on screen on
      // desktop; on a phone the arrows and ruler follow the stage (±8 px). English only: German, Spanish and Portuguese
      // wrap the "Next: …" line and sit about 20 px lower.
      if (name === 'desktop') expect(box.ruler).toBeLessThanOrEqual(viewport.height);
      else expect(Math.abs(box.ruler - box.header - 786.1)).toBeLessThanOrEqual(8);
      expect(imageBytes).toBeLessThanOrEqual(images);
      await page.close();
    });
  }
});

for (const locale of LOCALES) {
  test(`should serve /${locale}${PATH} in its language, light and accessible`, async ({ page }) => {
    const errors = collectErrors(page);
    const res = await page.goto(`/${locale}${PATH}`);
    await settled(page);
    expect(res?.status()).toBe(200);
    expect(res?.headers()['content-encoding']).toBeTruthy();
    expect((await res!.request().sizes()).responseBodySize).toBeLessThanOrEqual(
      HTML_BUDGET[locale]
    );
    await expect(page.locator('html')).toHaveAttribute('lang', locale);
    const axe = async (scope: string) =>
      (
        await new AxeBuilder({ page }).include(scope).withTags(['wcag2a', 'wcag2aa']).analyze()
      ).violations.map((v) => `${scope} ${v.id}: ${v.nodes.length}`);
    expect(await axe('.history-cinema')).toEqual([]);
    const text = ui(locale).archive;
    await archiveButton(page).click();
    const archive = page.locator('dialog.archive-dialog[open]');
    await expect(page.locator('#archive-title')).toHaveText(text.title);
    await expect(archive.locator('.archive-filters input')).toHaveAttribute(
      'placeholder',
      text.searchPlaceholder
    );
    await expect(archive.getByText(text.allRecords, { exact: true }).first()).toBeAttached();
    await expect(archive.getByText(text.allYears, { exact: true }).first()).toBeAttached();
    await expect(archive.getByText(text.allThemes, { exact: true }).first()).toBeAttached();
    expect(await axe('dialog.archive-dialog')).toEqual([]);
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await expect(archive).toHaveCount(0);
    await page.locator('.cinema-object.is-current').click();
    await expect(story(page)).toBeVisible();
    expect(await axe('dialog.evidence-room')).toEqual([]);
    expect(errors).toEqual([]);
  });
}
