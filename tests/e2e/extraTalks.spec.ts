/**
 * The two extra talks (docs #465, plan L26) on the production build: every language at four widths, the extra badge,
 * the paired row back and on, the quiz, the calculator panel, the hero focus, axe, and twice-larger text.
 */
import fs from 'node:fs';
import path from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { test, expect } from '@playwright/test';
import { settled } from './helpers/settled';

const LOCALES = ['en', 'pt-BR', 'es', 'de'] as const;
const TALKS = ['where-saving-can-come-from', 'saving-at-your-pace'] as const;
const ROOT = path.resolve(__dirname, '../../packages/i18n/translations');
const read = (locale: string, ns: string) =>
  JSON.parse(fs.readFileSync(path.join(ROOT, locale, `${ns}.json`), 'utf8'));
/** A: back to all talks, on to B. B: back to A, on to all talks. */
const ROW: Record<(typeof TALKS)[number], [string, string]> = {
  'where-saving-can-come-from': ['/learn/conversations', '/learn/saving-at-your-pace'],
  'saving-at-your-pace': ['/learn/where-saving-can-come-from', '/learn/conversations'],
};

for (const locale of LOCALES)
  for (const talk of TALKS)
    test(`serves /${locale}/learn/${talk}: its title, the extra badge, the row back and on, accessible at four widths`, async ({
      page,
    }) => {
      const texts = read(locale, `learn-${talk}`);
      const learn = read(locale, 'learn');
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(e.message));
      for (const width of [320, 390, 768, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        const res = await page.goto(`/${locale}/learn/${talk}`);
        await settled(page);
        expect(res?.status()).toBe(200);
        await expect(page.locator('html')).toHaveAttribute('lang', locale);
        await expect(page.getByRole('heading', { level: 1 })).toHaveText(texts.lesson.h1);
        await expect(page.getByText(learn.arc.extraBadge, { exact: true })).toBeVisible();
        // Never numbered: no "Talk N of 7" badge of any number (the pattern read from the catalogue).
        const numbered = new RegExp(learn.arc.badge.replace('{n}', '\\d+'));
        expect(await page.locator('main').textContent()).not.toMatch(numbered);
        const row = page.locator(`nav[aria-label="${learn.talkNav.label}"] a`);
        expect(
          await row.evaluateAll((links) =>
            links.map((a) => new URL((a as HTMLAnchorElement).href).pathname)
          )
        ).toEqual(ROW[talk].map((p) => `/${locale}${p}`));
        const wide = await page.evaluate(
          () => document.documentElement.scrollWidth > window.innerWidth + 1
        );
        expect(wide, `${width}`).toBe(false);
      }
      // axe at the narrowest and the widest screen.
      for (const width of [320, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        await page.goto(`/${locale}/learn/${talk}`);
        await settled(page);
        const axe = await new AxeBuilder({ page })
          .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
          .analyze();
        expect(axe.violations.map((v) => `${width}: ${v.id}`)).toEqual([]);
      }
      expect(errors).toEqual([]);
    });

test('answers the quizzes honestly in the four languages, the right answer as approved', async ({
  page,
}) => {
  const RIGHT: Record<(typeof TALKS)[number], [number, number]> = {
    'where-saving-can-come-from': [1, 1],
    'saving-at-your-pace': [0, 2],
  };
  for (const locale of LOCALES)
    for (const talk of TALKS) {
      await page.goto(`/${locale}/learn/${talk}`);
      await settled(page);
      const quiz = page.locator('details:has(#talk-quiz-title)');
      await quiz.locator('summary').click();
      for (const q of [0, 1]) {
        const options = quiz.locator('fieldset').nth(q).locator('button');
        await options.nth(RIGHT[talk][q]).click();
        await expect(options.nth(RIGHT[talk][q])).toHaveAttribute('data-state', 'correct');
      }
    }
});

test('opens the calculator in place: Money Jobs in A, goal savings in B', async ({ page }) => {
  for (const [talk, tool] of [
    ['where-saving-can-come-from', '/tools/money-jobs'],
    ['saving-at-your-pace', '/tools/goal-savings'],
  ] as const) {
    await page.goto(`/en/learn/${talk}`);
    await settled(page);
    const button = page.locator('#beat3 button[aria-expanded]');
    await expect(async () => {
      if ((await button.getAttribute('aria-expanded')) !== 'true') await button.click();
      await expect(button).toHaveAttribute('aria-expanded', 'true', { timeout: 2000 });
    }).toPass();
    await expect(page.locator(`#beat3 a[href$="${tool}"]`).first()).toBeAttached();
  }
});

const FOCUS: Record<(typeof TALKS)[number], string> = {
  'where-saving-can-come-from': '50% 35%',
  'saving-at-your-pace': '50% 24%',
};

test('keeps the faces in the hero banner and every word inside at twice the text size', async ({
  page,
}) => {
  for (const width of [320, 390])
    for (const talk of TALKS) {
      await page.setViewportSize({ width, height: 844 });
      await page.goto(`/de/learn/${talk}`);
      await settled(page);
      const position = await page
        .locator('header img')
        .first()
        .evaluate((img) => getComputedStyle(img).objectPosition);
      expect(position).toBe(FOCUS[talk]);
      await page.evaluate(() => {
        document.documentElement.style.fontSize = '200%';
      });
      // Every block of text: none wider than its own box, whatever its overflow, and the page no wider than the screen.
      const cut = await page.evaluate(() =>
        [
          ...document.querySelectorAll(
            'main h1, main h2, main h3, main p, main li, main button, main summary'
          ),
        ]
          .filter((e) => e.scrollWidth > e.clientWidth + 1)
          .map((e) => `${e.tagName}: ${(e.textContent ?? '').slice(0, 40)}`)
      );
      expect(cut, `${talk} ${width}`).toEqual([]);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)
      ).toBe(true);
    }
});
