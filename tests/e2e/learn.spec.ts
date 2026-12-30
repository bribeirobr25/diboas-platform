/**
 * The Learn talks — smoke E2E (Phase 3 Slice A, RV-9).
 *
 * Runs against the production build (`pnpm --filter web start`, see
 * playwright.config.ts webServer) with no external services: the learn pages
 * read only the registry + i18n, so nothing needs stubbing.
 *
 * The start page and its search: learnLibrary.spec.ts.
 */

import { test, expect, type Page } from '@playwright/test';
import { settled } from './helpers/settled';

/** Talk 1's calculator starts closed (docs #415). The page may still be starting, so a lost click is made again. */
const openCalculator = (page: Page) =>
  expect(async () => {
    const button = page.locator('#beat3 button[aria-expanded]');
    if ((await button.getAttribute('aria-expanded')) !== 'true') await button.click();
    await expect(page.locator('li[data-scenario]')).toHaveCount(4, { timeout: 3000 });
  }).toPass();

test.describe('All conversations (/en/learn/conversations)', () => {
  test('renders the seven talks in three numbered lists, then the four extra ones unnumbered', async ({
    page,
  }) => {
    await page.goto('/en/learn/conversations');
    await settled(page);
    await expect(page.locator('ol > li')).toHaveCount(7);
    // The extra talks (docs #465, #482): their own list, never numbered.
    await expect(page.locator('main ul[aria-labelledby="learn-group-practice"] > li')).toHaveCount(
      4
    );
    const starts = await page
      .locator('main ol')
      .evaluateAll((lists) => lists.map((l) => (l as HTMLOListElement).start));
    expect(starts).toEqual([1, 3, 6]);
    await expect(page.locator('ol a[href*="/en/learn/"]')).toHaveCount(7);
  });

  test('serves llms.txt at the root, unredirected, listing the timeline', async ({ request }) => {
    const res = await request.get('/llms.txt', { maxRedirects: 0 });
    expect(res.status()).toBe(200);
    expect(res.headers()['content-type']).toContain('text/plain');
    const body = await res.text();
    expect(body).toContain('/en/learn/bitcoin-history');
    expect(body).toContain('/en/learn/gold-history');
  });
});

test.describe('Talk page (/en/learn/compound-interest)', () => {
  test('renders the three beats, the folded quiz, share and sources, and one row back and on', async ({
    page,
  }) => {
    await page.goto('/en/learn/compound-interest');
    await settled(page);

    // Three beats by their stable section ids (Phase-0 progress-bar contract).
    for (const beat of ['beat1', 'beat2', 'beat3']) {
      await expect(page.locator(`#${beat}`)).toBeAttached();
    }

    // Quiz, share and sources are closed parts of their own (docs #456 LUX-04), outside #beat3.
    const folds = page.locator('main details');
    await expect(folds).toHaveCount(3);
    for (const fold of await folds.all()) await expect(fold).not.toHaveAttribute('open', '');
    const quiz = page.locator('details:has(#talk-quiz-title)');
    await expect(quiz.locator('fieldset')).toHaveCount(2);
    await expect(quiz.locator('input, textarea, select')).toHaveCount(0);
    await expect(page.locator('#beat3 details, #beat3 fieldset')).toHaveCount(0);

    // A way back to Learn at the top, and in the end row where Talk 1 has no talk before it; no Practice promotion.
    await expect(page.locator('main a[href$="/en/learn/conversations"]')).toHaveCount(2);
    await expect(page.locator('main a[href*="app.diboas.com"]')).toHaveCount(0);
  });

  test('names each amount in the habit table by its own column', async ({ page }) => {
    await page.goto('/en/learn/compound-interest');
    await settled(page);
    const table = page.locator('#beat2 table');
    const columns = await table.locator('thead th').allTextContents();
    for (const row of await table.locator('tbody tr').all())
      expect(
        await row.locator('td').evaluateAll((tds) => tds.map((td) => td.getAttribute('data-label')))
      ).toEqual(columns.slice(1));
  });

  test('quiz gives honest feedback and never gates the result', async ({ page }) => {
    await page.goto('/en/learn/compound-interest');
    await settled(page);

    const quiz = page.locator('details:has(#talk-quiz-title)');
    await quiz.locator('summary').click();
    const q1Options = quiz.locator('fieldset').nth(0).locator('button');
    const q2Options = quiz.locator('fieldset').nth(1).locator('button');

    // Answer both (deliberately one wrong): feedback + score render with no
    // gate, no retry loop, and the correct answer is revealed.
    await q1Options.nth(0).click(); // wrong (correct is index 1)
    await expect(quiz.locator('[data-state="correct"]').first()).toBeAttached();
    await q2Options.nth(0).click(); // correct
    await expect(quiz.locator('fieldset').nth(0).locator('button').nth(0)).toHaveAttribute(
      'aria-disabled',
      'true'
    );
  });

  test('quiz keeps keyboard focus on the chosen answer and ignores a second one', async ({
    page,
  }) => {
    await page.goto('/en/learn/compound-interest');
    await settled(page);
    await page.locator('details:has(#talk-quiz-title) summary').click();
    const options = page.locator('fieldset').nth(0).locator('button');
    // The page may still be hydrating; pressing again is harmless (only the first answer counts).
    await expect(async () => {
      await options.nth(0).focus();
      await page.keyboard.press('Enter');
      await expect(options.nth(0)).toHaveAttribute('data-state', 'incorrect', { timeout: 500 });
    }).toPass();
    await expect(options.nth(0)).toBeFocused();
    await options.nth(1).focus();
    await page.keyboard.press('Enter');
    await expect(options.nth(0)).toHaveAttribute('data-state', 'incorrect');
  });
});

// Docs #413: what only a browser can show, on the page as a visitor gets it.
test.describe('Talk layout', () => {
  for (const reducedMotion of ['no-preference', 'reduce'] as const)
    test(`draws four different lines at once in Talk 1 and on a tool page (motion: ${reducedMotion})`, async ({
      page,
    }) => {
      await page.emulateMedia({ reducedMotion });
      for (const path of ['/en/learn/compound-interest', '/en/tools/compound-interest']) {
        await page.goto(path);
        await settled(page);
        if (path.includes('/learn/')) await openCalculator(page);
        await expect(page.locator('path[data-scenario]')).toHaveCount(4);
        const lines = await page.locator('path[data-scenario]').evaluateAll((paths) =>
          paths.map((p) => {
            const style = getComputedStyle(p);
            return `${style.strokeDasharray} | ${style.strokeDashoffset} | ${style.animationName}`;
          })
        );
        // The computed pattern, not the attribute: a stylesheet rule can switch it off.
        expect(lines, path).toEqual([
          '3px, 7px | 0px | none',
          'none | 0px | none',
          '12px, 8px | 0px | none',
          '20px, 6px, 4px, 6px | 0px | none',
        ]);
      }
    });

  for (const [width, between] of [
    [1440, 40],
    [390, 32],
  ])
    test(`keeps the parts close together at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      for (const talk of ['compound-interest', 'clearing-debt']) {
        await page.goto(`/en/learn/${talk}`);
        await settled(page);
        const gaps = await page.evaluate(() => {
          const box = (selector: string) =>
            (document.querySelector(selector) as Element).getBoundingClientRect();
          const parts = ['#beat1', '#beat2', '#beat3', 'details:has(#talk-quiz-title)'];
          return parts.slice(1).map((s, i) => Math.round(box(s).top - box(parts[i]).bottom));
        });
        // The folded quiz has no margin of its own since docs #456: its rule line is the boundary.
        expect(gaps, talk).toEqual([between, between, 24]);
      }
    });

  test('shows the heading of a part below the header after its link is used', async ({ page }) => {
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: 812 });
      await page.goto('/de/learn/clearing-debt');
      await settled(page);
      for (const part of ['beat2', 'beat3']) {
        await page.locator(`main a[href="#${part}"]`).first().click();
        await expect
          .poll(() =>
            page.evaluate((id) => {
              const top = (document.querySelector(`#${id} h2`) as Element).getBoundingClientRect()
                .top;
              const header = Math.max(
                0,
                ...[...document.querySelectorAll('header')]
                  .filter((h) => /fixed|sticky/.test(getComputedStyle(h).position))
                  .map((h) => h.getBoundingClientRect().bottom)
              );
              return top >= header && top < window.innerHeight / 2;
            }, part)
          )
          .toBe(true);
      }
    }
  });

  test('keeps the arrows of previous and next whole, whatever the title', async ({ page }) => {
    for (const width of [320, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto('/de/learn/clearing-debt');
      await settled(page);
      const sizes = await page
        .locator('main nav a[href*="/learn/"] svg')
        .evaluateAll((els) => els.map((el) => el.getBoundingClientRect().width));
      expect(sizes.length).toBeGreaterThanOrEqual(2);
      expect(new Set(sizes), `${width}px`).toEqual(new Set([12]));
    }
  });

  test('keeps the calculator names and figures inside their boxes at 320px', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 900 });
    for (const locale of ['pt-BR', 'de']) {
      await page.goto(`/${locale}/learn/compound-interest`);
      await settled(page);
      await openCalculator(page);
      const out = await page.locator('li[data-scenario]').evaluateAll((items) =>
        items.map((item) => {
          const list = (item.parentElement as Element).getBoundingClientRect();
          return item.getBoundingClientRect().right - list.right;
        })
      );
      expect(out).toHaveLength(4);
      for (const px of out) expect(px, locale).toBeLessThanOrEqual(0.5);
    }
  });

  test('keeps the two links of the end row on one line, back on the left and on on the right', async ({
    page,
  }) => {
    for (const [width, path] of [
      [1440, '/en/learn/compound-interest'],
      [320, '/de/learn/money-objective'],
      [320, '/es/learn/putting-it-together'],
    ] as const) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(path);
      await settled(page);
      // The row right after the last folded part.
      const nav = page.locator('main details').last().locator('xpath=following::nav[1]');
      const [left, right] = await nav
        .locator('a')
        .evaluateAll((links) => links.map((a) => a.getBoundingClientRect().toJSON()));
      expect(Math.round(left.top), path).toBe(Math.round(right.top));
      expect(left.right, path).toBeLessThan(right.left);
      expect(right.right, path).toBeLessThanOrEqual(width);
      for (const box of [left, right]) expect(box.height, path).toBeGreaterThanOrEqual(44);
    }
  });

  test('stacks the end row, every label inside its own link, when the letters are twice as large', async ({
    page,
  }) => {
    for (const [width, path] of [
      [320, '/de/learn/money-objective'],
      [375, '/pt-BR/learn/compound-interest'],
      [375, '/es/learn/putting-it-together'],
      [375, '/en/learn/seventy-percent'],
    ] as const) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(path);
      await settled(page);
      const nav = page.locator('main details').last().locator('xpath=following::nav[1]');
      // Every letter of the row twice as large, as with the browser's text size at 200%: all sizes read first, or each
      // child would double its parent's doubled size again.
      await nav.evaluate((row) => {
        const all = [row, ...row.querySelectorAll<HTMLElement>('*')] as HTMLElement[];
        const sizes = all.map((el) => parseFloat(getComputedStyle(el).fontSize));
        all.forEach((el, i) => el.style.setProperty('font-size', `${sizes[i] * 2}px`, 'important'));
      });
      const spill = await nav.locator('a').evaluateAll((links) =>
        links.flatMap((a) => {
          const own = a.getBoundingClientRect();
          const range = document.createRange();
          range.selectNodeContents(a.querySelector('span') as Element);
          return [...range.getClientRects()]
            .filter((r) => r.left < own.left - 0.5 || r.right > own.right + 0.5)
            .map(() => a.textContent);
        })
      );
      expect(spill, path).toEqual([]);
      // No word cut in two: a label never takes more lines than it has words.
      const cut = await nav.locator('a span').evaluateAll((labels) =>
        labels
          .filter((label) => {
            const range = document.createRange();
            range.selectNodeContents(label);
            const lines = new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size;
            return lines > (label.textContent ?? '').trim().split(/\s+/).length;
          })
          .map((label) => label.textContent)
      );
      expect(cut, path).toEqual([]);
      const [left, right] = await nav
        .locator('a')
        .evaluateAll((links) => links.map((a) => a.getBoundingClientRect().toJSON()));
      // Side by side without touching, or one above the other.
      expect(left.right <= right.left || left.bottom <= right.top, path).toBe(true);
    }
  });

  test('prints the folded quiz, share and sources, and not the row back and on', async ({
    page,
  }) => {
    await page.goto('/en/learn/compound-interest');
    await settled(page);
    await page.emulateMedia({ media: 'print' });
    const parts = page.locator('main details');
    await expect(parts).toHaveCount(3);
    await expect(parts.nth(0).locator('fieldset').first()).toBeVisible();
    await expect(parts.nth(2).locator('li a').first()).toBeVisible();
    await expect(parts.last().locator('xpath=following::nav[1]')).toBeHidden();
  });

  for (const [width, rows] of [
    [320, [4, 3]],
    [1440, [7]],
  ] as const)
    test(`offers seven full-size share buttons in tidy rows at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto('/de/learn/ten-percent');
      await settled(page);
      await page.locator('details:has(#talk-share-title) summary').click();
      const boxes = await page
        .locator('[class*="shareIconButton"]')
        .evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON()));
      for (const box of boxes) {
        expect(box.width).toBeGreaterThanOrEqual(44);
        expect(box.height).toBeGreaterThanOrEqual(44);
        expect(box.right).toBeLessThanOrEqual(width);
      }
      const tops = [...new Set(boxes.map((box) => Math.round(box.top)))];
      expect(tops.map((top) => boxes.filter((b) => Math.round(b.top) === top).length)).toEqual([
        ...rows,
      ]);
    });
});

test.describe('Small phones', () => {
  test.use({ viewport: { width: 320, height: 640 } });
  for (const path of [
    '/de/learn/putting-it-together',
    '/es/learn/money-objective',
    '/de/learn/conversations',
  ])
    test(`shows every word of ${path} at 320px`, async ({ page }) => {
      await page.goto(path);
      await page.evaluate(() => document.fonts.ready);
      // Measured on the text itself: the page clips sideways overflow, so scroll width hides it.
      const cut = await page
        .locator('main :is(h1,h2,h3,h4,p,a,button,li):not(footer *)')
        .evaluateAll((els) =>
          els
            .filter((el) => {
              // Text for screen readers only is clipped on purpose and never seen.
              const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
              for (let node = walker.nextNode(); node; node = walker.nextNode()) {
                if (node.parentElement?.closest('.sr-only')) continue;
                const range = document.createRange();
                range.selectNodeContents(node);
                if (range.getBoundingClientRect().right > window.innerWidth) return true;
              }
              return false;
            })
            .map((el) => el.textContent?.slice(0, 60))
        );
      expect(cut).toEqual([]);
    });
});

test.describe('Unknown talk slug', () => {
  test('shows the 404 UI and leaks no talk content', async ({ page }) => {
    // All 7 talks are live (founder flip 2026-07-16), so the no-leak check moves to an unknown slug.
    const response = await page.goto('/en/learn/not-a-real-talk');
    expect(response?.status()).toBe(404);
    await expect(page.getByRole('heading', { name: 'Page Not Found' })).toBeVisible();
    await expect(page.locator('#beat1')).not.toBeAttached();
    await expect(page.locator('#talk-quiz-title')).not.toBeAttached();
  });
});
