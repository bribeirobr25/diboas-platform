/**
 * Learn / Real Talk — smoke E2E (Phase 3 Slice A, RV-9).
 *
 * Runs against the production build (`pnpm --filter web start`, see
 * playwright.config.ts webServer) with no external services: the learn pages
 * read only the registry + i18n, so nothing needs stubbing.
 *
 * Assertions are DRIP-STABLE by design: flipping a talk from announced to
 * live must never break this spec. Counts come from structure (7 arc items),
 * not from which talks happen to be live this week.
 */

import { test, expect } from '@playwright/test';
import { settled } from './helpers/settled';

test.describe('Real Talk index (/en/learn)', () => {
  test('renders the 7-talk arc with at least one live card and honest announced cards', async ({
    page,
  }) => {
    await page.goto('/en/learn');
    await settled(page);

    // Seven talks in three topic lists, numbered on from one list to the next.
    const arcItems = page.locator('ol > li');
    await expect(arcItems).toHaveCount(7);
    const starts = await page
      .locator('#conversations ol')
      .evaluateAll((lists) => lists.map((l) => (l as HTMLOListElement).start));
    expect(starts).toEqual([1, 3, 6]);

    // The three ways in lead to sections that exist, clear of the fixed header.
    for (const id of ['conversations', 'stories', 'tools']) {
      await page.locator(`header a[href="#${id}"]`).click();
      await expect(page.locator(`#${id} h2`)).toBeInViewport();
      const top = await page.locator(`#${id} h2`).evaluate((el) => el.getBoundingClientRect().top);
      expect(top).toBeGreaterThanOrEqual(80);
    }

    // Heading levels never skip.
    const levels = await page
      .locator('main :is(h1,h2,h3,h4,h5,h6):not(footer *)')
      .evaluateAll((hs) => hs.map((h) => Number(h.tagName[1])));
    expect(levels[0]).toBe(1);
    levels.forEach((level, i) => {
      if (i > 0) expect(level - levels[i - 1]).toBeLessThanOrEqual(1);
    });

    // At least one live talk links into /learn/<slug>.
    const liveLinks = page.locator('ol a[href*="/learn/"]');
    expect(await liveLinks.count()).toBeGreaterThanOrEqual(1);

    // Announced cards are non-interactive articles (no role, no tabindex),
    // marked with the availability badge. Adapt this block when all 7 are
    // live (there will be no announced cards left).
    const announced = page.locator('[data-status="announced"]');
    if ((await announced.count()) > 0) {
      await expect(announced.first()).toContainText(/Coming soon/i);
      await expect(announced.first()).not.toHaveAttribute('role', /.+/);
      await expect(announced.first()).not.toHaveAttribute('tabindex', /.+/);
    }
  });
});

test.describe('Ways into Bitcoin: The Human Story (P18 B3)', () => {
  test('the Learn hub links to the timeline outside the talk lists, and the footer links to Learn', async ({
    page,
  }) => {
    await page.goto('/en/learn');
    await settled(page);

    // The card sits below the arc, never inside it: the arc stays seven talks.
    await expect(page.locator('ol > li')).toHaveCount(7);
    await expect(page.locator('ol a[href$="/learn/bitcoin-history"]')).toHaveCount(0);
    // The footer sits inside <main> on these pages and links to the timeline too (P19 B3).
    const card = page.locator('main a[href$="/learn/bitcoin-history"]:not(footer a)');
    await expect(card).toHaveCount(1);
    await expect(card.getByRole('heading', { level: 3 })).toHaveText('Bitcoin: The Human Story');
    const gold = page.locator('main a[href$="/en/learn/gold-history"]');
    await expect(gold).toHaveCount(1);
    await expect(gold.getByRole('heading', { level: 3 })).toHaveText(
      'Gold: the story of a metal people value'
    );

    const reforms = page.locator('main a[href$="/en/learn/monetary-reforms"]');
    await expect(reforms.getByRole('heading', { level: 3 })).toHaveText(
      'When countries change their money'
    );
    const franklin = page.locator('main a[href$="/en/learn/franklin-compound-interest"]');
    await expect(franklin.getByRole('heading', { level: 3 })).toHaveText(
      'A gift designed to outlive its giver'
    );
    const growth = page.locator('main a[href$="/en/learn/growth-is-not-a-straight-line"]');
    await expect(growth.getByRole('heading', { level: 3 })).toHaveText(
      'Growth is not a straight line'
    );
    const germany = page.locator('main a[href$="/en/learn/germany-hyperinflation-1923"]');
    await expect(germany.getByRole('heading', { level: 3 })).toHaveText(
      "When tomorrow's groceries cost more"
    );

    // Every page with the B2C footer now reaches /learn and the timeline in one click.
    await expect(page.locator('footer a[href$="/en/learn"]')).toHaveCount(1);
    await expect(page.locator('footer a[href$="/en/learn/bitcoin-history"]')).toHaveCount(1);

    await card.click();
    await expect(page).toHaveURL(/\/en\/learn\/bitcoin-history$/);
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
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
  test('renders the three beats, the quiz, and the education-first CTA group', async ({ page }) => {
    await page.goto('/en/learn/compound-interest');
    await settled(page);

    // Three beats by their stable section ids (Phase-0 progress-bar contract).
    for (const beat of ['beat1', 'beat2', 'beat3']) {
      await expect(page.locator(`#${beat}`)).toBeAttached();
    }

    // Quiz: one fieldset per graded question (registry-driven; Talk 1 = 2),
    // no input elements anywhere in it (the reflection is never a capture).
    const quiz = page.locator('section[aria-labelledby="talk-quiz-title"]');
    await expect(quiz).toBeAttached();
    await expect(quiz.locator('fieldset')).toHaveCount(2);
    await expect(quiz.locator('input, textarea, select')).toHaveCount(0);

    // The quiz and the ending sit outside #beat3, so "back to the tool" lands on the tool.
    await expect(page.locator('#beat3 fieldset')).toHaveCount(0);
    await expect(page.locator('a[href="#beat3"]').last()).toBeAttached();

    // A way back to Learn at the top and at the end.
    await expect(page.locator('main a[href$="/en/learn"]:not(footer a)')).toHaveCount(2);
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

    const quiz = page.locator('section[aria-labelledby="talk-quiz-title"]');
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
    test(`draws four different lines at once in Talk 1 (motion: ${reducedMotion})`, async ({
      page,
    }) => {
      await page.emulateMedia({ reducedMotion });
      await page.goto('/en/learn/compound-interest');
      await settled(page);
      const lines = await page.locator('path[data-scenario]').evaluateAll((paths) =>
        paths.map((p) => {
          const style = getComputedStyle(p);
          return `${style.strokeDasharray} | ${style.strokeDashoffset} | ${style.animationName}`;
        })
      );
      // The computed pattern, not the attribute: a stylesheet rule can switch it off.
      expect(lines).toEqual([
        '3px, 7px | 0px | none',
        'none | 0px | none',
        '12px, 8px | 0px | none',
        '20px, 6px, 4px, 6px | 0px | none',
      ]);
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
          const parts = ['#beat1', '#beat2', '#beat3', '[aria-labelledby="talk-quiz-title"]'];
          return parts.slice(1).map((s, i) => Math.round(box(s).top - box(parts[i]).bottom));
        });
        expect(gaps, talk).toEqual([between, between, 48]);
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

  test('keeps the next talk on its side when there is no talk before it', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/en/learn/compound-interest');
    await settled(page);
    const nav = page
      .locator('main nav')
      .filter({ has: page.locator('a[href$="money-objective"]') });
    const [outer, link] = [await nav.boundingBox(), await nav.locator('a').boundingBox()];
    expect(link!.x).toBeGreaterThan(outer!.x + outer!.width / 2);
  });

  for (const [width, rows] of [
    [320, [4, 3]],
    [1440, [7]],
  ] as const)
    test(`offers seven full-size share buttons in tidy rows at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto('/de/learn/ten-percent');
      await settled(page);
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
  for (const path of ['/de/learn/putting-it-together', '/es/learn/money-objective', '/de/learn'])
    test(`shows every word of ${path} at 320px`, async ({ page }) => {
      await page.goto(path);
      await page.evaluate(() => document.fonts.ready);
      // Measured on the text itself: the page clips sideways overflow, so scroll width hides it.
      const cut = await page
        .locator('main :is(h1,h2,h3,h4,p,a,button,li):not(footer *)')
        .evaluateAll((els) =>
          els
            .filter((el) => {
              const range = document.createRange();
              range.selectNodeContents(el);
              return range.getBoundingClientRect().right > window.innerWidth;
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
    await expect(page.locator('section[aria-labelledby="talk-quiz-title"]')).not.toBeAttached();
  });
});
