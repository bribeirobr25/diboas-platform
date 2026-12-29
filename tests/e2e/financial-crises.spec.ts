/**
 * Gate CRISES-JOURNEY-1: what is particular to /learn/financial-crises, on the production build. The journeys of the
 * shared timeline itself run on gold (`gold-history.spec.ts`) and on every timeline (`timelines.spec.ts`).
 */
import { test, expect } from '@playwright/test';
import {
  catalogue,
  checkEveryLanguage,
  label,
  read,
  settled,
  story,
  title,
} from './helpers/storyTimeline';

const PATH = '/learn/financial-crises';
const en = catalogue('financial-crises', 'en');

test.describe('Financial crises journeys', () => {
  test('should jump to a period, step on, and find a story by a name people use', async ({
    page,
  }) => {
    await page.goto(`/en${PATH}`);
    await settled(page);
    await expect(title(page)).toHaveText(en.stories['london-1866'].title);
    await page
      .getByRole('button', { name: `${en.periodsShort.linked}: ${en.periods.linked}` })
      .click();
    await expect(title(page)).toHaveText(en.stories['global-2008'].title);
    await page.getByRole('button', { name: en.ui.next }).click();
    await expect(title(page)).toHaveText(en.stories['euro-area'].title);
    await page.getByRole('button', { name: en.ui.explore }).click();
    await page.getByRole('searchbox').fill('SVB');
    const found = story(page).locator('[data-id]');
    await expect(found).toHaveCount(1);
    await found.first().click();
    await expect(title(page)).toHaveText(en.stories.svb.title);
  });

  test('should tell the two stories of 1997 apart, and the two of 2023', async ({ page }) => {
    for (const [first, second] of [
      ['asia-1997', 'japan-1997'],
      ['svb', 'credit-suisse'],
    ]) {
      // A new visit each time: an address typed milliseconds after a step races the router's own write.
      await page.goto('about:blank');
      await page.goto(`/en${PATH}#story-${first}`);
      await settled(page);
      await expect(story(page).getByRole('heading', { level: 2 }).first()).toHaveText(
        en.stories[first].title
      );
      await page.keyboard.press('Escape');
      await page.getByRole('button', { name: en.ui.next }).click();
      await expect(title(page)).toHaveText(en.stories[second].title);
    }
  });

  test('should wear its own colours, on the page and in an open story', async ({ page }) => {
    await page.goto(`/en${PATH}`);
    await settled(page);
    const ground = (selector: string) =>
      page
        .locator(selector)
        .evaluate((el) => getComputedStyle(el).getPropertyValue('--timeline-ground').trim());
    expect(await ground('#history')).toBe('#35243b');
    await read(page).click();
    expect(await ground('[role="dialog"][aria-modal="true"]')).toBe('#35243b');
    await page.goto('/en/learn/payment-history');
    await settled(page);
    expect(await ground('#history')).toBe('#14293a');
  });

  test('should show the first picture on the first screen of a phone and a computer, and there its button too', async ({
    page,
  }) => {
    for (const [width, height] of [
      [390, 844],
      [1440, 900],
    ]) {
      await page.setViewportSize({ width, height });
      await page.goto(`/en${PATH}`);
      await settled(page);
      const picture = await read(page).locator('img').boundingBox();
      expect(picture!.y, `${width}`).toBeLessThan(height * 0.95);
      if (width < 1000) continue;
      const button = (await label(page).boundingBox())!;
      expect(button.y + button.height).toBeLessThanOrEqual(height);
    }
  });
});

// Measured on the production build, plus 10%: the German document 33,727 bytes (2026-12-29); the first two photographs of
// plan L25 with the logo 78,852 at 320 and at 768 px (2026-12-29; the drawings were 22,125).
checkEveryLanguage({
  namespace: 'financial-crises',
  html: 37_100,
  images: 86_800,
  outer: 'depression.webp',
  from: 'latin-america',
  article: 'monetary-reforms',
});
