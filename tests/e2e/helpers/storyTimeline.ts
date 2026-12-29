/** What the browser tests of a story timeline share: its texts, the parts of its page, and the check of every language. */
import fs from 'node:fs';
import path from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { test, expect, type Page } from '@playwright/test';

export const LOCALES = ['en', 'pt-BR', 'es', 'de'] as const;
const BACK_TO_LEARN = {
  en: 'Back to Learn',
  'pt-BR': 'Voltar para a área de aprendizado',
  es: 'Volver a la sección de aprendizaje',
  de: 'Zurück zur Lernübersicht',
};
const ROOT = path.resolve(__dirname, '../../..');
export const catalogue = (namespace: string, locale: string) => {
  const [own, shared] = [namespace, 'story-timeline'].map((ns) =>
    JSON.parse(
      fs.readFileSync(path.join(ROOT, `packages/i18n/translations/${locale}/${ns}.json`), 'utf8')
    )
  );
  return { ...own, ui: shared.ui };
};
/** The page's own dialogs are modal; the cookie banner is a dialog too, but not a modal one. */
export const MODAL = '[role="dialog"][aria-modal="true"]';
export const story = (page: Page) => page.locator(MODAL);
export const read = (page: Page) => page.locator('.cinema-object.is-current');
export const label = (page: Page) => read(page).locator('[data-read]');
export const title = (page: Page) => page.locator('#timeline-current-title');
export const nextArrow = (page: Page) => page.locator('.cinema-navigation button').last();
/** After a step the pictures glide for half a second. */
export const still = (page: Page) => page.waitForTimeout(700);

/** One page copy, held. Pages no longer arrive twice (5.1124, NO-SCRIPT-1); kept as the wait for a ready page. */
export const settled = (page: Page) =>
  expect
    .poll(
      () =>
        page.evaluate(async () => {
          for (let i = 0; i < 6; i += 1) {
            if (document.querySelectorAll('#timeline-current-title').length !== 1) return false;
            await new Promise((resolve) => setTimeout(resolve, 80));
          }
          return true;
        }),
      { timeout: 15_000 }
    )
    .toBe(true);

/** What the pictures weigh, every answer waited for. */
export function weighPictures(page: Page) {
  const files: string[] = [];
  const weights: Promise<number>[] = [];
  page.on('requestfinished', (r) => {
    if (r.resourceType() !== 'image') return;
    files.push(r.url());
    weights.push(r.sizes().then((size) => size.responseBodySize));
  });
  return {
    files,
    bytes: async () => (await Promise.all(weights)).reduce((sum, w) => sum + w, 0),
  };
}

export function collectErrors(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  return errors;
}

interface Page320 {
  namespace: string;
  /** Compressed document, and pictures at 320 px, in bytes. */
  html: number;
  images: number;
  /** Part of the third story's picture file: an outer neighbour, not loaded on a narrow screen. */
  outer: string;
  /** A story, and the Learn article it leads to. */
  from: string;
  article: string;
}

/** Per language at 320 px: weight, language, nothing wider than the screen, axe on page and dialogs, the ways off. */
export function checkEveryLanguage({ namespace, html, images, outer, from, article }: Page320) {
  const address = `/learn/${namespace}`;
  for (const locale of LOCALES) {
    test(`should serve /${locale}${address} in its language, light, narrow and accessible`, async ({
      page,
    }) => {
      const texts = catalogue(namespace, locale);
      const errors = collectErrors(page);
      const pictures = weighPictures(page);
      await page.setViewportSize({ width: 320, height: 700 });
      const res = await page.goto(`/${locale}${address}`, { waitUntil: 'networkidle' });
      await settled(page);
      expect(res?.status()).toBe(200);
      const bytes = (await res!.request().sizes()).responseBodySize;
      expect(bytes).toBeLessThanOrEqual(html);
      expect(await pictures.bytes()).toBeLessThanOrEqual(images);
      // No outer neighbour's picture (the third story's) is loaded on a narrow screen.
      expect(await page.locator('#timeline-stage .cinema-object').count()).toBe(3);
      expect(pictures.files.filter((f) => f.includes(outer))).toEqual([]);
      await expect(page.locator('html')).toHaveAttribute('lang', locale);
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(texts.page.title);

      const check = async (where: string, scope: string) => {
        const wide = await page.evaluate(
          (s) =>
            [document.documentElement, ...document.querySelectorAll(`${s} div`)].filter(
              (e) =>
                e.scrollWidth > e.clientWidth + 1 &&
                e.getAttribute('role') !== 'tablist' &&
                // The stage reaches both edges of the screen, and its neighbours run out of it on purpose.
                !['timeline-stage', 'timeline-current'].includes(e.id) &&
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
      await check('page', 'main');
      await page.getByRole('button', { name: texts.ui.explore }).click();
      await check('archive', MODAL);
      await page.keyboard.press('Escape');
      await read(page).click();
      await check('story', MODAL);
      await page.keyboard.press('Escape');
      await expect(story(page)).toHaveCount(0);
      // Like Bitcoin History, no way back of its own (docs #456 LUX-05); the article link stays in the reader's language.
      await expect(
        page.locator('main').getByRole('link', { name: BACK_TO_LEARN[locale] })
      ).toHaveCount(0);
      await page.evaluate((id) => (location.hash = `#story-${id}`), from);
      await expect(story(page).locator(`a[href="/${locale}/learn/${article}"]`)).toHaveCount(1);
      expect(errors).toEqual([]);
    });
  }
}
