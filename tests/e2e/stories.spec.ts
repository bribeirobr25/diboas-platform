/**
 * Gate STORY-JOURNEY-1: the Learn stories (docs #387) on the production build. The unit tests cover the texts; this
 * covers what only a browser can show: the way to a source and back, the pages the text opens, narrow screens in every
 * language, page weight and accessibility.
 */
import fs from 'node:fs';
import path from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { test, expect, type Page } from '@playwright/test';
import { settled } from './helpers/settled';

const LOCALES = ['en', 'pt-BR', 'es', 'de'] as const;
const WIDTHS = [320, 375, 390, 768, 1024, 1363, 1440];
const read = (locale: string, ns: string) =>
  JSON.parse(
    fs.readFileSync(
      path.resolve(__dirname, `../../packages/i18n/translations/${locale}/${ns}.json`),
      'utf8'
    )
  );
const REFORMS = '/learn/monetary-reforms';
const FRANKLIN = '/learn/franklin-compound-interest';
const GROWTH = '/learn/growth-is-not-a-straight-line';
const GERMANY = '/learn/germany-hyperinflation-1923';
const DOLLAR = '/learn/dollar-role-scenarios';
const STABLECOINS = '/learn/stablecoins';
const PHONE_BANKING = '/learn/phone-banking';
const HYPERINFLATION = '/learn/hyperinflation-history';
/**
 * Every story: the pages its text opens, whether it has an explanation to open, and the limit of its compressed document
 * (the heaviest language, measured on the production build when the story was published, plus 10%).
 */
/** `again`: links the closing names a second time. */
const STORIES: Record<
  string,
  { links: string[]; again?: string[]; details: boolean; html: number }
> = {
  'monetary-reforms': {
    links: ['/learn/germany-hyperinflation-1923', '/learn/hyperinflation-history'],
    details: true,
    html: 37_300,
  },
  'franklin-compound-interest': {
    links: ['/learn/compound-interest', '/learn/growth-is-not-a-straight-line'],
    details: false,
    html: 35_500,
  },
  'growth-is-not-a-straight-line': {
    links: ['/learn/compound-interest', '/learn/franklin-compound-interest'],
    details: true,
    // Measured again with its picture (plan L25, 2026-12-29): 31,228 bytes in German.
    html: 34_400,
  },
  'germany-hyperinflation-1923': {
    links: ['/learn/monetary-reforms', '/learn/hyperinflation-history'],
    details: false,
    html: 34_400,
  },
  'dollar-role-scenarios': {
    links: [
      '/learn/gold-history#story-gold-window-1971',
      '/learn/monetary-reforms',
      '/learn/gold-history',
    ],
    details: false,
    html: 36_700,
  },
  stablecoins: {
    links: ['/learn/monetary-reforms', '/learn/payment-history', '/learn/dollar-role-scenarios'],
    details: false,
    // Measured again with its picture (plan L25, 2026-12-29): 30,833 bytes in German.
    html: 34_000,
  },
  'phone-banking': {
    links: ['/learn/payment-history', '/learn/stablecoins'],
    details: false,
    html: 33_800,
  },
  'hyperinflation-history': {
    links: ['/learn/germany-hyperinflation-1923', '/learn/monetary-reforms'],
    again: ['/learn/germany-hyperinflation-1923', '/learn/monetary-reforms'],
    details: false,
    html: 36_700,
  },
};
/** The stories' catalogue stays on the server (`learn.stories.*` are the cards' own texts). */
const CATALOGUE = new RegExp(`(?<!learn\\.)\\bstories\\.(ui|${Object.keys(STORIES).join('|')})\\.`);
const HEADER = 80;

const top = (page: Page, selector: string) =>
  page.locator(selector).evaluate((el) => el.getBoundingClientRect().top);

test.describe('When countries change their money', () => {
  test('should lead by keyboard from a number to its source and back to the same paragraph', async ({
    page,
  }) => {
    for (const [width, height] of [
      [375, 812],
      [1440, 900],
    ]) {
      await page.setViewportSize({ width, height });
      await page.goto(`/en${REFORMS}`);
      await settled(page);
      const number = page.getByRole('link', { name: 'Source 6', exact: true });
      await number.focus();
      await page.keyboard.press('Enter');
      const source = page.locator('#source-conversion');
      await expect(source).toBeInViewport({ ratio: 1 });
      await expect.poll(() => top(page, '#source-conversion')).toBeGreaterThanOrEqual(HEADER);
      await expect(source).toBeFocused();
      await source.getByRole('link', { name: 'Back to the text, source 6, passage 1' }).click();
      await expect(number).toBeInViewport({ ratio: 1 });
      // The paragraph above the number is in view, not only the number.
      await expect
        .poll(() => top(page, 'p:has(> * > #cite-conversion-argentina-1)'))
        .toBeGreaterThan(HEADER);
    }
  });

  test('should open the two gold stories, the calculator and Learn', async ({ page }) => {
    const gold = read('en', 'gold-history').stories;
    for (const [name, id] of [
      ['the story of the ZiG', 'zimbabwe-zig'],
      ['The official promise about gold ends', 'gold-window-1971'],
    ]) {
      await page.goto(`/en${REFORMS}`);
      await settled(page);
      await page.getByRole('link', { name }).click();
      await expect(page.locator('[role="dialog"][aria-modal="true"]')).toContainText(
        gold[id].title
      );
    }
    await page.goto(`/en${REFORMS}`);
    await settled(page);
    await page.getByRole('button', { name: 'Try: Inflation Impact' }).click();
    await page.getByRole('link', { name: 'Open the complete tool on the website' }).click();
    await expect(page).toHaveURL(/\/en\/tools\/inflation-impact$/);
    await page.goto(`/en${REFORMS}`);
    await settled(page);
    await page.getByRole('link', { name: 'Back to Learn' }).last().click();
    await expect(page).toHaveURL(/\/en\/learn$/);
  });

  test('should open the explanation by keyboard', async ({ page }) => {
    await page.goto(`/en${REFORMS}`);
    await settled(page);
    const text = page.getByText('devaluation changes its value relative to another currency');
    await expect(text).toBeHidden();
    await page.locator('summary:not(:has(#story-sources-title))').first().focus();
    await page.keyboard.press('Enter');
    await expect(text).toBeVisible();
  });
});

test.describe('The way back from a source', () => {
  for (const id of Object.keys(STORIES))
    test(`should lead from every numbered arrow to its own passage: ${id}`, async ({ page }) => {
      await page.setViewportSize({ width: 320, height: 800 });
      await page.goto(`/de/learn/${id}`);
      await settled(page);
      // The sources are folded (docs #456 LUX-09): the reader opens them first.
      await page.locator('details:has(#story-sources-title) summary').click();
      const arrows = page.locator('li[id^="source-"] a[href^="#cite-"]');
      const targets = await arrows.evaluateAll((els) => els.map((el) => el.getAttribute('href')!));
      // The number of the source each arrow stands beside: the passage it leads to carries the same one.
      const numbers = await arrows.evaluateAll((els) =>
        els.map((el) => {
          const source = el.closest('li')!;
          return String([...source.parentElement!.children].indexOf(source) + 1);
        })
      );
      expect(targets.length).toBeGreaterThan(3);
      expect(new Set(targets).size).toBe(targets.length);
      // Large enough for a finger, whole on a small phone, and none on top of another.
      const boxes = await arrows.evaluateAll((els) =>
        els.map((el) => {
          const { left, right, top, bottom } = el.getBoundingClientRect();
          return { left, right, top, bottom };
        })
      );
      boxes.forEach((a, i) => {
        expect(a.right - a.left).toBeGreaterThanOrEqual(24);
        expect(a.bottom - a.top).toBeGreaterThanOrEqual(24);
        expect(a.left).toBeGreaterThanOrEqual(0);
        expect(a.right).toBeLessThanOrEqual(320);
        for (const b of boxes.slice(i + 1))
          expect(
            a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top
          ).toBe(true);
      });
      for (const [i, target] of targets.entries()) {
        await arrows.nth(i).click();
        const passage = page.locator(target);
        await expect(passage).toBeInViewport({ ratio: 1 });
        await expect(passage).toBeFocused();
        await expect(passage).toHaveText(numbers[i]);
      }
    });
});

test.describe('A story on paper and in large letters', () => {
  for (const id of Object.keys(STORIES))
    test(`should keep every source number in sight with letters twice as large, and no heading alone in print: ${id}`, async ({
      page,
    }) => {
      for (const locale of ['de', 'pt-BR']) {
        await page.setViewportSize({ width: 320, height: 900 });
        await page.goto(`/${locale}/learn/${id}`);
        await settled(page);
        await page.locator('article').evaluate((article) => {
          const all = [article, ...article.querySelectorAll<HTMLElement>('*')] as HTMLElement[];
          const sizes = all.map((el) => parseFloat(getComputedStyle(el).fontSize));
          all.forEach((el, i) =>
            el.style.setProperty('font-size', `${sizes[i] * 2}px`, 'important')
          );
        });
        const numbers = page.locator('article p a[href^="#"]');
        expect(await numbers.count(), locale).toBeGreaterThan(0);
        const right = await numbers.evaluateAll((els) =>
          Math.max(...els.map((el) => el.getBoundingClientRect().right))
        );
        expect(right, locale).toBeLessThanOrEqual(320);
      }
      await page.emulateMedia({ media: 'print' });
      const alone = await page
        .locator('article :is(h2, h3)')
        .evaluateAll((els) =>
          els
            .filter((el) => getComputedStyle(el).breakAfter !== 'avoid')
            .map((el) => el.textContent)
        );
      expect(alone).toEqual([]);
      // The sources in print: their addresses written out, and no word about arrows that are not there.
      const sources = page.locator('article details:has(#story-sources-title)');
      await expect(sources.locator('p').first()).toBeHidden();
      const printed = await sources
        .locator('li a[target="_blank"]')
        .evaluateAll((els) =>
          els.map((el) => [el.getAttribute('href'), getComputedStyle(el, '::after').content])
        );
      expect(printed.length).toBeGreaterThan(0);
      for (const [href, content] of printed) expect(content).toBe(`" (${href})"`);
      // Folded, yet on paper; the row to the stories before and after leads nowhere there.
      await expect(sources.locator('li a[target="_blank"]').first()).toBeVisible();
      await expect(page.locator('article > nav')).toBeHidden();
    });
});

test.describe('A gift designed to outlive its giver', () => {
  test('should show the whole print beside the text on a wide screen and after the first section on a phone', async ({
    page,
  }) => {
    await page.goto(`/en${FRANKLIN}`);
    await settled(page);
    const print = page.locator('article img');
    const first = page.locator('article section').first();
    for (const width of [375, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await print.scrollIntoViewIfNeeded();
      const picture = (await print.boundingBox())!;
      const text = (await first.boundingBox())!;
      expect(picture.width / picture.height).toBeCloseTo(775 / 1024, 2);
      if (width < 1100) expect(picture.y).toBeGreaterThanOrEqual(text.y + text.height);
      else expect(picture.x).toBeGreaterThanOrEqual(text.x + text.width);
      expect(text.width).toBeGreaterThan(width < 1100 ? 300 : 560);
    }
  });

  test('should show the description when the print cannot be loaded', async ({ page }) => {
    await page.route(/franklin-print/, (route) => route.abort());
    await page.goto(`/en${FRANKLIN}`);
    await settled(page);
    await page.locator('#photo-franklin-print').scrollIntoViewIfNeeded();
    await expect(
      page.locator('article figure p', { hasText: 'An engraving of Benjamin Franklin' })
    ).toBeVisible();
    await expect(page.locator('article img')).toHaveCount(0);
  });

  test('should keep the table whole on a small phone with text half as large again', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 700 });
    for (const [story, locale] of [FRANKLIN, DOLLAR].flatMap((s) =>
      LOCALES.map((l) => [s, l] as const)
    )) {
      await page.goto(`/${locale}${story}`);
      await settled(page);
      await page.addStyleTag({
        content: 'article table, article table * { font-size: 24px !important; }',
      });
      const cut = await page.locator('article :is(table,th,td)').evaluateAll(
        (els) =>
          els.filter((el) => {
            const range = document.createRange();
            range.selectNodeContents(el);
            return (
              Math.max(range.getBoundingClientRect().right, el.getBoundingClientRect().right) >
              window.innerWidth
            );
          }).length
      );
      expect(cut, `${story} ${locale}`).toBe(0);
    }
  });

  // Its calculator opens on the page: toolPanels.spec.ts.
  test('should open the conversation', async ({ page }) => {
    await page.goto(`/en${FRANKLIN}`);
    await settled(page);
    await page.locator('article').getByRole('link', { name: 'How money can grow' }).click();
    await expect(page).toHaveURL(/\/en\/learn\/compound-interest$/);
  });
});

test.describe('Growth is not a straight line', () => {
  test('should open its detail by keyboard, and again when a source leads back into it', async ({
    page,
  }) => {
    await page.goto(`/en${GROWTH}`);
    await settled(page);
    const fold = page.locator('article details:not(:has(#story-sources-title))');
    const inside = page.getByText('A market investment may also pay out money');
    await expect(inside).toBeHidden();
    await page.locator('summary:not(:has(#story-sources-title))').first().focus();
    await page.keyboard.press('Enter');
    await expect(inside).toBeVisible();
    await page.keyboard.press('Enter');
    await expect(inside).toBeHidden();
    await page.locator('details:has(#story-sources-title) summary').click();
    await page.getByRole('link', { name: 'Back to the text, source 5, passage 1' }).click();
    await expect(fold).toHaveAttribute('open', '');
    await expect(page.locator('#cite-dividend-detail-1')).toBeInViewport({ ratio: 1 });
  });

  test('should keep every number whole when the text is twice as large', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 900 });
    await page.goto(`/de${GROWTH}`);
    await settled(page);
    await page.addStyleTag({ content: 'article figure li * { font-size: 36px !important; }' });
    await page.addStyleTag({ content: 'article figure ol { font-size: 32px !important; }' });
    const fits = await page.locator('article figure strong').evaluateAll((els) =>
      els.every((el) => {
        const box = el.getBoundingClientRect();
        return el.getClientRects().length === 1 && box.left >= 0 && box.right <= innerWidth;
      })
    );
    expect(fits).toBe(true);
  });

  test('should print the closed part', async ({ page }) => {
    await page.goto(`/en${GROWTH}`);
    await settled(page);
    const height = () =>
      page
        .locator('article details:not(:has(#story-sources-title))')
        .evaluate((el) => el.getBoundingClientRect().height);
    const closed = await height();
    await page.emulateMedia({ media: 'print' });
    expect(await height()).toBeGreaterThan(closed * 3);
  });

  test('should draw every bar on one scale', async ({ page }) => {
    for (const width of [320, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(`/en${GROWTH}`);
      await settled(page);
      const bars = await page
        .locator('article figure rect')
        .evaluateAll((els) => els.map((el) => el.getBoundingClientRect().height));
      [100, 80, 96, 100, 105, 110.25].forEach((value, i) =>
        expect(bars[i] / bars[0]).toBeCloseTo(value / 100, 2)
      );
    }
  });
});

test.describe("When tomorrow's groceries cost more", () => {
  test('should show both photographs whole, from their original files, inside the text column', async ({
    page,
  }) => {
    for (const width of [320, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(`/en${GERMANY}`);
      await settled(page);
      const text = (await page.locator('article p').last().boundingBox())!;
      for (const [file, w, h] of [
        ['million-mark-pad', 792, 544],
        ['rentenmark-queue', 799, 524],
      ] as const) {
        const photo = page.locator(`article img[src$="/assets/stories/${file}.jpg"]`);
        await photo.scrollIntoViewIfNeeded();
        await expect
          .poll(() => photo.evaluate((img: HTMLImageElement) => img.naturalWidth))
          .toBe(w);
        const box = (await photo.boundingBox())!;
        expect(box.width / box.height).toBeCloseTo(w / h, 2);
        expect(box.width).toBeLessThanOrEqual(w);
        expect(box.x).toBeCloseTo(text.x, 0);
        expect(box.x + box.width).toBeLessThanOrEqual(width);
      }
    }
  });

  test('should keep the two prices readable when the text is twice as large', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 900 });
    for (const locale of ['de', 'es']) {
      await page.goto(`/${locale}${GERMANY}`);
      await settled(page);
      await page.addStyleTag({
        content: 'article figure ul, article figure li * { font-size: 32px !important; }',
      });
      const boxes = await page.locator('article figure li').evaluateAll((els) =>
        els.map((el) => {
          const { left, right, top } = el.getBoundingClientRect();
          return { left, right, top, cut: el.scrollWidth > el.clientWidth };
        })
      );
      expect(boxes).toHaveLength(2);
      expect(boxes[1].top).toBeGreaterThan(boxes[0].top);
      for (const b of boxes) {
        expect(b.cut).toBe(false);
        expect(b.right).toBeLessThanOrEqual(320);
      }
    }
  });
});

test.describe("What if the dollar's role in the world changed?", () => {
  test('should show the four jobs as equal cards, two by two on a phone and in one row on a computer', async ({
    page,
  }) => {
    for (const [width, columns] of [
      [320, 2],
      [390, 2],
      [1440, 4],
    ])
      for (const locale of ['de', 'pt-BR']) {
        await page.setViewportSize({ width, height: 900 });
        await page.goto(`/${locale}${DOLLAR}`);
        await settled(page);
        const boxes = await page.locator('article figure li').evaluateAll((els) =>
          els.map((el) => {
            const { left, top, width: w, height } = el.getBoundingClientRect();
            return { left, top, w, height, cut: el.scrollWidth > el.clientWidth };
          })
        );
        expect(boxes).toHaveLength(4);
        expect(new Set(boxes.map((b) => Math.round(b.left))).size).toBe(columns);
        for (const b of boxes) {
          expect(b.cut).toBe(false);
          expect(b.w).toBeCloseTo(boxes[0].w, 0);
        }
        for (const i of [0, 2]) expect(boxes[i].height).toBeCloseTo(boxes[i + 1].height, 0);
      }
  });

  test('should keep every amount and every word whole when the text is twice as large', async ({
    page,
  }) => {
    for (const width of [320, 390])
      for (const locale of LOCALES) {
        await page.setViewportSize({ width, height: 900 });
        await page.goto(`/${locale}${DOLLAR}`);
        await settled(page);
        await page.addStyleTag({
          content: 'article figure :is(ul, li, table, th, td) { font-size: 32px !important; }',
        });
        const where = `${locale} ${width}`;
        // Word by word: a word in two lines, or outside its own cell, can be read as another word or amount.
        const broken = await page.locator('article figure :is(td, th)').evaluateAll((els) =>
          els.flatMap((el) => {
            const node = el.firstChild as Text;
            const box = el.getBoundingClientRect();
            return [...node.data.matchAll(/\S+/g)].flatMap(({ 0: word, index }) => {
              const range = document.createRange();
              range.setStart(node, index);
              range.setEnd(node, index + word.length);
              const { left, right } = range.getBoundingClientRect();
              const whole = range.getClientRects().length === 1;
              return whole && left >= box.left - 1 && right <= box.right + 1 ? [] : [word];
            });
          })
        );
        expect(broken, where).toEqual([]);
        expect(await page.locator('article td').count(), where).toBe(6);
        const cards = await page.locator('article figure li').evaluateAll((els) =>
          els.map((el) => {
            const range = document.createRange();
            range.selectNodeContents(el);
            return range.getBoundingClientRect().right <= el.getBoundingClientRect().right;
          })
        );
        expect(cards, where).toEqual(Array(4).fill(true));
      }
  });

  test('should place each small heading nearer to its own paragraph than to the one before', async ({
    page,
  }) => {
    for (const width of [320, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(`/de${DOLLAR}`);
      await settled(page);
      const gaps = await page.locator('article h3').evaluateAll((els) =>
        els.map((el) => {
          const box = (e: Element) => e.getBoundingClientRect();
          return [
            box(el).top - box(el.previousElementSibling!).bottom,
            box(el.nextElementSibling!).top - box(el).bottom,
          ];
        })
      );
      expect(gaps).toHaveLength(12);
      for (const [before, after] of gaps) {
        expect(after).toBeGreaterThan(0);
        expect(before).toBeGreaterThan(after * 2);
      }
    }
  });

  test('should open the gold story of 1971 and the currency reforms', async ({ page }) => {
    await page.goto(`/en${DOLLAR}`);
    await settled(page);
    await page.getByRole('link', { name: 'The official promise about gold ends' }).click();
    await expect(page.locator('[role="dialog"][aria-modal="true"]')).toContainText(
      read('en', 'gold-history').stories['gold-window-1971'].title
    );
    await page.goto(`/en${DOLLAR}`);
    await settled(page);
    await page.locator('article').getByRole('link', { name: 'When countries change' }).click();
    await expect(page).toHaveURL(/\/en\/learn\/monetary-reforms$/);
  });
});

for (const [id, expected] of Object.entries(STORIES))
  for (const locale of LOCALES) {
    test(`should serve ${id} in ${locale}: whole, light and accessible at every width`, async ({
      page,
    }) => {
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(e.message));
      page.on('console', (m) => {
        // All tests share one address, so late in a full run the consent request can meet its per-address limit.
        if (/429/.test(m.text()) && m.location().url.endsWith('/api/consent')) return;
        if (m.type() === 'error') errors.push(m.text());
      });
      await page.setViewportSize({ width: 320, height: 700 });
      const res = await page.goto(`/${locale}/learn/${id}`, { waitUntil: 'networkidle' });
      await settled(page);
      expect(res?.status()).toBe(200);
      expect((await res!.request().sizes()).responseBodySize).toBeLessThanOrEqual(expected.html);
      expect(await res!.text()).not.toMatch(CATALOGUE);
      expect(await (await page.request.get(`/${locale}/learn`)).text()).not.toMatch(CATALOGUE);
      for (const link of expected.links)
        // Links in the text only; the row to the stories before and after has its own test.
        await expect(
          page.locator(`article a[href="/${locale}${link}"]:not(article > nav a)`)
        ).toHaveCount(expected.again?.includes(link) ? 2 : 1);
      await expect(page.locator('html')).toHaveAttribute('lang', locale);
      const story = read(locale, 'stories')[id];
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(story.title);
      if (expected.details)
        await page.locator('summary:not(:has(#story-sources-title))').first().click();
      for (const picture of await page.locator('article img').all()) {
        await picture.scrollIntoViewIfNeeded();
        await expect
          .poll(() => picture.evaluate((el: HTMLImageElement) => el.naturalWidth))
          .toBeGreaterThan(0);
      }
      await page.evaluate(() => document.fonts.ready);
      for (const width of WIDTHS) {
        await page.setViewportSize({ width, height: 800 });
        // Measured on the words: the page clips sideways overflow, so its scroll width hides it.
        const cut = await page
          .locator('article :is(h1,h2,h3,p,li,summary,a,span,caption,th,td,figcaption,img)')
          .evaluateAll((els) =>
            els
              .filter((el) => {
                // Text for screen readers only is clipped on purpose and never seen.
                if (el.closest('.sr-only')) return false;
                if (el.tagName === 'IMG') {
                  const box = el.getBoundingClientRect();
                  return box.right > window.innerWidth || box.left < 0;
                }
                const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
                for (let node = walker.nextNode(); node; node = walker.nextNode()) {
                  if (node.parentElement?.closest('.sr-only')) continue;
                  const range = document.createRange();
                  range.selectNodeContents(node);
                  const box = range.getBoundingClientRect();
                  if (box.width && (box.right > window.innerWidth || box.left < 0)) return true;
                }
                return false;
              })
              .map((el) => el.textContent?.slice(0, 60))
          );
        expect(cut, `${width} px`).toEqual([]);
        const small = await page
          .locator('article a[id^="cite-"], article a[href^="#cite-"]')
          .evaluateAll((els) =>
            els
              .map((el) => el.getBoundingClientRect())
              .filter((box) => box.width < 24 || box.height < 24)
          );
        expect(small, `${width} px: targets of at least 24 px`).toEqual([]);
      }
      const axe = await new AxeBuilder({ page })
        .include('article')
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .analyze();
      expect(axe.violations.map((v) => v.id)).toEqual([]);
      expect(errors).toEqual([]);
    });
  }

test.describe('What are stablecoins?', () => {
  test('should keep its steps and amounts whole on a small phone with text twice as large', async ({
    page,
  }) => {
    for (const width of [320, 390])
      for (const locale of LOCALES) {
        await page.setViewportSize({ width, height: 900 });
        await page.goto(`/${locale}${STABLECOINS}`);
        await settled(page);
        await page.addStyleTag({
          content:
            'article figure :is(ol, li, span, table, th, td) { font-size: 32px !important; }',
        });
        const where = `${locale} ${width}`;
        const cut = await page.locator('article figure :is(li > span, td, th)').evaluateAll((els) =>
          els
            .filter((el) => {
              const range = document.createRange();
              range.selectNodeContents(el);
              const text = range.getBoundingClientRect();
              const box = el.closest('li, td, th')!.getBoundingClientRect();
              return (
                text.left < box.left - 1 || text.right > box.right + 1 || box.right > innerWidth
              );
            })
            .map((el) => el.textContent)
        );
        expect(cut, where).toEqual([]);
        // An amount broken in two lines reads as another amount.
        const lines = await page.locator('article td').evaluateAll((els) =>
          els.map((el) => {
            const range = document.createRange();
            range.selectNodeContents(el);
            return range.getClientRects().length;
          })
        );
        expect(lines, where).toEqual(Array(6).fill(1));
      }
  });

  test('should show the four steps one below the other, each number beside its words', async ({
    page,
  }) => {
    for (const width of [320, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(`/de${STABLECOINS}`);
      await settled(page);
      const steps = await page.locator('article figure ol > li').evaluateAll((els) =>
        els.map((el) => {
          const [number, words] = [...el.children].map((c) => c.getBoundingClientRect());
          return { top: el.getBoundingClientRect().top, beside: number.right < words.left };
        })
      );
      expect(steps).toHaveLength(4);
      expect(steps.every((s) => s.beside)).toBe(true);
      expect(steps.map((s) => s.top)).toEqual(steps.map((s) => s.top).sort((a, b) => a - b));
      expect(new Set(steps.map((s) => s.top)).size).toBe(4);
    }
  });
});

/** The tables with two columns: how many cells each story has in them. */
for (const [path, count] of [
  [PHONE_BANKING, 2 + 2 * 3 + 2 + 3 * 3],
  [HYPERINFLATION, 2 + 3 * 3],
] as const)
  for (const size of [24, 32])
    test(`should keep the tables of ${path} whole on a small phone with text of ${size} pixels`, async ({
      page,
    }) => {
      for (const width of [320, 390])
        for (const locale of LOCALES) {
          await page.setViewportSize({ width, height: 900 });
          await page.goto(`/${locale}${path}`);
          await settled(page);
          await page.addStyleTag({
            content: `article figure :is(span, table, th, td) { font-size: ${size}px !important; }`,
          });
          const where = `${locale} ${width}`;
          const cells = await page.locator('article figure :is(td, th)').evaluateAll((els) =>
            els.map((el) => {
              const range = document.createRange();
              range.selectNodeContents(el);
              const text = range.getBoundingClientRect();
              const box = el.getBoundingClientRect();
              const next = el.nextElementSibling?.getBoundingClientRect();
              return {
                text: el.textContent,
                cut:
                  text.left < box.left - 1 || text.right > box.right + 1 || box.right > innerWidth,
                gap: next ? next.left - text.right : null,
                lines: range.getClientRects().length,
              };
            })
          );
          expect(cells.length, where).toBe(count);
          expect(
            cells.filter((c) => c.cut),
            where
          ).toEqual([]);
          // The end of one cell never reads into the other column, and an amount is never divided.
          for (const c of cells) {
            if (c.gap !== null) expect(c.gap, `${where} ${c.text}`).toBeGreaterThan(8);
            if (/^[\d.,]+$/.test(c.text!)) expect(c.lines, `${where} ${c.text}`).toBe(1);
          }
        }
    });

test('should keep each link of the line under a picture on the same line as the words before it', async ({
  page,
}) => {
  // The site's base style makes an icon a block: after the licence link the line broke (plan L25 PR 4c, visual check).
  await page.setViewportSize({ width: 1440, height: 900 });
  // A wide picture's line fits on one line; beside the text (250 px) it may wrap, but never at an icon.
  for (const [path, wide] of [
    ['/learn/monetary-reforms', true],
    ['/learn/phone-banking', true],
    ['/learn/germany-hyperinflation-1923', true],
    ['/learn/hyperinflation-history', false],
  ] as const) {
    await page.goto(`/en${path}`);
    await settled(page);
    const line = page
      .locator('figure[aria-labelledby^="photo-"] figcaption > span:nth-child(2)')
      .first();
    const { tops, icons } = await line.evaluate((l) => ({
      tops: [...l.querySelectorAll('a')].map((a) => a.getClientRects()[0].top),
      icons: [...l.querySelectorAll('svg')].map((icon) => getComputedStyle(icon).display),
    }));
    expect(icons, path).toEqual(['inline', 'inline']);
    if (wide) expect(Math.abs(tops[0] - tops[1]), path).toBeLessThan(2);
  }
});

test('should print every section, both figures and the picture of the three hyperinflations', async ({
  page,
}) => {
  await page.goto(`/de${HYPERINFLATION}`);
  await settled(page);
  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('article h2:visible')).toHaveCount(8);
  // Both figures, and the picture beside the text (plan L25).
  await expect(page.locator('article figure:not([aria-labelledby^="photo-"]):visible')).toHaveCount(
    2
  );
  await expect(page.locator('article figure[aria-labelledby^="photo-"]:visible')).toHaveCount(1);
  await expect(page.locator('article a:visible', { hasText: 'Zurück' })).toHaveCount(0);
  // Nor the numbered ways back in front of the sources.
  await expect(page.locator('article li a[href^="#"]:visible')).toHaveCount(0);
});
