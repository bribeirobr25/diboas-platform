/**
 * Gate PAYMENT-JOURNEY-1: what is particular to /learn/payment-history, on the production build. The journeys of the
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

const PATH = '/learn/payment-history';
const en = catalogue('payment-history', 'en');

test.describe('Payment history journeys', () => {
  test('should lead from Pix to the story of Bitcoin and back into the open story', async ({
    page,
  }) => {
    await page.goto(`/en${PATH}#story-pix`);
    await settled(page);
    await expect(story(page)).toBeVisible();
    await story(page).getByRole('link', { name: 'Bitcoin: The Human Story' }).click();
    await expect(page).toHaveURL(/\/en\/learn\/bitcoin-history/);
    // Bitcoin's page keeps its own first story: nothing of this timeline goes along.
    await expect(page.locator('.cinema-object.is-current')).toHaveCount(1);
    expect(page.url()).not.toContain('pix');
    await page.goBack();
    await expect(story(page).getByRole('heading', { level: 2 }).first()).toHaveText(
      en.stories.pix.title
    );
    await page.keyboard.press('Escape');
    await expect(title(page)).toHaveText(en.stories.pix.title);
  });

  test('should jump to a period, step on, and find a story by a word people use', async ({
    page,
  }) => {
    await page.goto(`/en${PATH}`);
    await settled(page);
    await expect(title(page)).toHaveText(en.stories.spei.title);
    await page.getByRole('button', { name: 'Everyday: Everyday reach, 2020 to 2023' }).click();
    await expect(title(page)).toHaveText(en.stories.pix.title);
    await page.getByRole('button', { name: en.ui.next }).click();
    await expect(title(page)).toHaveText(en.stories['paynow-promptpay'].title);
    await page.getByRole('button', { name: en.ui.explore }).click();
    await page.getByRole('searchbox').fill('kenya');
    const found = story(page).locator('[data-id]');
    await expect(found).toHaveCount(1);
    await found.first().click();
    await expect(title(page)).toHaveText(en.stories.mpesa.title);
  });

  test('should wear its own colours, on the page and in an open story', async ({ page }) => {
    await page.goto(`/en${PATH}`);
    await settled(page);
    const ground = (selector: string) =>
      page
        .locator(selector)
        .evaluate((el) => getComputedStyle(el).getPropertyValue('--timeline-ground').trim());
    expect(await ground('#history')).toBe('#14293a');
    await read(page).click();
    expect(await ground('[role="dialog"][aria-modal="true"]')).toBe('#14293a');
    await page.goto('/en/learn/gold-history');
    await settled(page);
    expect(await ground('#history')).toBe('#172f29');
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

// Measured on the production build, plus 10%: the German document 30,245 bytes (2026-12-29); the first two photographs and AI
// illustrations of plan L25 with the logo 49,794 at 320 and at 768 px (2026-12-29; the drawings were 22,187).
checkEveryLanguage({
  namespace: 'payment-history',
  html: 33_300,
  images: 54_800,
  outer: 'fps.webp',
  from: 'pix',
  article: 'bitcoin-history',
});
