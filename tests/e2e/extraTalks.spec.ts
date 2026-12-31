/**
 * The extra talks A and B (docs #465, plan L26) and C and D (docs #482, plan L30) on the production build: every language at four widths, the extra badge,
 * the paired row back and on, the quiz, the calculator panel, the hero focus, axe, and twice-larger text.
 */
import fs from 'node:fs';
import path from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { test, expect } from '@playwright/test';
import { settled } from './helpers/settled';

const LOCALES = ['en', 'pt-BR', 'es', 'de'] as const;
const TALKS = [
  'where-saving-can-come-from',
  'saving-at-your-pace',
  'received-money',
  'money-paths',
] as const;
const ROOT = path.resolve(__dirname, '../../packages/i18n/translations');
const read = (locale: string, ns: string) =>
  JSON.parse(fs.readFileSync(path.join(ROOT, locale, `${ns}.json`), 'utf8'));
/** A: back to all talks, on to B. B: back to A, on to all talks. */
const ROW: Record<(typeof TALKS)[number], [string, string]> = {
  'where-saving-can-come-from': ['/learn/conversations', '/learn/saving-at-your-pace'],
  'saving-at-your-pace': ['/learn/where-saving-can-come-from', '/learn/conversations'],
  // C: back to all talks, on to D. D: back to C, on to all talks (never across to A or B).
  'received-money': ['/learn/conversations', '/learn/money-paths'],
  'money-paths': ['/learn/received-money', '/learn/conversations'],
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
    'received-money': [0, 1],
    'money-paths': [1, 1],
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

test('links C quietly to the live Emergency Fund page, opens calculator 12 in D, and links Talk 6 to it', async ({
  page,
}) => {
  for (const locale of LOCALES) {
    const c = read(locale, 'learn-received-money');
    await page.goto(`/${locale}/learn/received-money`);
    await settled(page);
    await expect(page.locator('#beat3 button[aria-expanded]')).toHaveCount(0);
    // The tool link; the workbook link (plan L34 PR 2) is checked on its own below.
    const link = page.locator('#beat3 a[href*="/tools/"]:not([href*="/tools/resources/"])');
    await expect(link).toHaveCount(1);
    await expect(link).toHaveText(c.beat3.toolLink);
    expect(new URL((await link.getAttribute('href'))!, page.url()).pathname).toBe(
      `/${locale}/tools/emergency-fund`
    );

    const d = read(locale, 'learn-money-paths');
    const shared = read(locale, 'tools-shared');
    const pp = read(locale, 'tools-payment-paths');
    await page.goto(`/${locale}/learn/money-paths`);
    await settled(page);
    // Calculator 12 opens in place (plan L29 B3): one panel, its tool sentence, and Talk 6's no-lending sentence.
    await expect(page.locator('#beat3 button[aria-expanded]')).toHaveCount(1);
    // The panel's own button; once open, the calculator inside has its details button too.
    const open = page.locator('#beat3 button[aria-expanded]').first();
    await expect(open).toHaveText(shared.contextual.open['payment-paths']);
    const beat3 = (await page.locator('#beat3').textContent()) ?? '';
    expect(beat3).toContain(d.beat3.intro[1]);
    expect(beat3).toContain(d.beat3.intro[2]);
    expect(beat3).not.toContain(d.beat3.introNoTool[1]);
    await expect(async () => {
      if ((await open.getAttribute('aria-expanded')) !== 'true') await open.click();
      await expect(open).toHaveAttribute('aria-expanded', 'true', { timeout: 2000 });
    }).toPass();
    const table = page.locator('#beat3').getByRole('table', { name: pp.output.title });
    await expect(table).toBeVisible();
    await expect(page.locator('#beat3').getByText(pp.disclaimer)).toBeVisible();
    const full = page.locator('#beat3 a[href*="/tools/payment-paths"]');
    expect(new URL((await full.first().getAttribute('href'))!, page.url()).pathname).toBe(
      `/${locale}/tools/payment-paths`
    );
    expect(beat3).toContain(d.beat3.toolTagline);

    // C and D link the third workbook after Beat 3's closing paragraphs (plan L34 PR 2, #482's text); it answers 200.
    for (const [slug, texts] of [
      ['received-money', c],
      ['money-paths', d],
    ] as const) {
      await page.goto(`/${locale}/learn/${slug}`);
      await settled(page);
      const workbook = page.locator('#beat3 a[href*="/tools/resources/"]');
      await expect(workbook).toHaveCount(1);
      await expect(workbook).toHaveText(texts.beat3.resourceLink);
      const href = new URL((await workbook.getAttribute('href'))!, page.url()).pathname;
      expect(href).toBe(`/${locale}/tools/resources/one-amount-different-paths`);
      expect((await page.request.get(href)).status()).toBe(200);
    }

    // Talk 6: its budget example stays, and one quiet link to calculator 12 follows it (docs #481 §8).
    const six = read(locale, 'learn-clearing-debt');
    await page.goto(`/${locale}/learn/clearing-debt`);
    await settled(page);
    await expect(page.locator('#beat3 button[aria-expanded]')).toHaveCount(1);
    const related = page.locator('#beat3 a[href*="/tools/payment-paths"]');
    await expect(related).toHaveCount(1);
    await expect(related).toHaveText(six.beat3.relatedToolLink);
    expect(new URL((await related.getAttribute('href'))!, page.url()).pathname).toBe(
      `/${locale}/tools/payment-paths`
    );
  }
});

const FOCUS: Partial<Record<(typeof TALKS)[number], string>> = {
  'where-saving-can-come-from': '50% 35%',
  'saving-at-your-pace': '50% 24%',
  'received-money': '50% 26%',
  'money-paths': '50% 26%',
};

test('keeps the faces in the hero banner, and every word inside at double zoom', async ({
  page,
}) => {
  // The banner's focus, at phone widths.
  for (const width of [320, 390])
    for (const talk of Object.keys(FOCUS) as (keyof typeof FOCUS)[]) {
      await page.setViewportSize({ width, height: 844 });
      await page.goto(`/de/learn/${talk}`);
      await settled(page);
      const position = await page
        .locator('header img')
        .first()
        .evaluate((img) => getComputedStyle(img).objectPosition);
      expect(position).toBe(FOCUS[talk]);
    }
  // Double zoom as a reader sets it (audit of #1207: doubling the root font-size changed nothing, the page sizes text in px).
  // A 640 or 780 px window at zoom 2 lays the page out at 320 or 390 CSS px, the widths WCAG's reflow asks for.
  for (const width of [640, 780])
    for (const talk of TALKS) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(`/de/learn/${talk}`);
      await settled(page);
      await page.evaluate(() => {
        document.documentElement.style.zoom = '2';
      });
      const doubled = await page
        .locator('main p')
        .first()
        .evaluate(
          (p) =>
            p.getBoundingClientRect().height > 0 &&
            getComputedStyle(document.documentElement).zoom === '2'
        );
      expect(doubled).toBe(true);
      // Every block of text: none wider than its own box, and the page no wider than the screen.
      const cut = await page.evaluate(() =>
        [
          ...document.querySelectorAll(
            'main h1, main h2, main h3, main p, main li, main button, main summary, main a'
          ),
        ]
          .filter((e) => e.scrollWidth > e.clientWidth + 1)
          .map((e) => `${e.tagName}: ${(e.textContent ?? '').slice(0, 40)}`)
      );
      expect(cut, `${talk} ${width}`).toEqual([]);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1
        ),
        `${talk} ${width}`
      ).toBe(true);
    }
});
