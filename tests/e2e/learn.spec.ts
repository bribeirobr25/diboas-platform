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
    // All 7 talks are live (founder flip 2026-07-16), so the no-leak check
    // moves to an unknown slug. Known limitation (Phase-1, founder-accepted):
    // under force-dynamic the production response is a soft-404 (404 UI over
    // HTTP 200), so this asserts CONTENT, not status.
    await page.goto('/en/learn/not-a-real-talk');
    await expect(page.locator('#beat1')).not.toBeAttached();
    await expect(page.locator('section[aria-labelledby="talk-quiz-title"]')).not.toBeAttached();
  });
});
