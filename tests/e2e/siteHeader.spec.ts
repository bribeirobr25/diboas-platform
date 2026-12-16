/**
 * Register 5.1127 · plan P19 B1 — the website's header, measured in the rendered page.
 *
 * Three things the founder asked for on 2026-12-15 (DR-2026-12-16-site-header-home-footer-
 * founder-decisions):
 * 1. the wordmark is not clipped: before P19 a `rounded-full` rule gave the 108×26 wordmark
 *    image a 9999 px radius, cutting the "d" and the "S";
 * 2. the header links are Market, BTC History, Real Talk, Money Tools, About, in that order;
 * 3. the "App" button and the language switch are not gold, over a dark hero and on the
 *    solid bar (the old gold was rgb(232, 161, 75), its text-safe shade rgb(138, 101, 38)).
 *
 * Proven at 1440 px (desktop bar) and 375 px (phone: logo and the centred App button).
 */
import { test, expect, type Locator } from '@playwright/test';

const PRACTICE = 'https://app.diboas.com';
const WIDTHS = [1440, 375] as const;
const NAV_ORDER = [
  '/en/market',
  '/en/learn/bitcoin-history',
  '/en/learn',
  '/en/tools',
  '/en/about',
] as const;
const GOLDS = ['rgb(232, 161, 75)', 'rgb(214, 143, 55)', 'rgb(138, 101, 38)'];

async function colours(locator: Locator): Promise<string[]> {
  return locator.evaluate((el) => {
    const s = getComputedStyle(el);
    return [s.backgroundColor, s.color, s.borderTopColor, s.boxShadow];
  });
}

function expectNoGold(values: string[]): void {
  for (const value of values) for (const gold of GOLDS) expect(value).not.toContain(gold);
}

for (const width of WIDTHS) {
  test.describe(`the site header at ${width}px`, () => {
    test.use({ viewport: { width, height: 900 } });

    test('should show the wordmark with no rounded clipping', async ({ page }) => {
      await page.goto('/en');
      const img = page.locator('.brand-logo .brand-wordmark-img img').filter({ visible: true });
      await expect(img).toHaveCount(1);
      const radius = await img.evaluate((el) => getComputedStyle(el).borderTopLeftRadius);
      expect(radius).toBe('0px');
    });

    test('should label the button "App" and open Practice from it', async ({ page }) => {
      await page.goto('/en');
      const app = page
        .locator('nav')
        .getByRole('link', { name: 'App', exact: true })
        .filter({ visible: true });
      await expect(app).toHaveCount(1);
      expect(new URL((await app.getAttribute('href')) ?? '').origin).toBe(PRACTICE);
    });

    test('should paint the App button without gold over the dark hero and when solid', async ({
      page,
    }) => {
      await page.goto('/en');
      const button = page.locator('.minimal-nav-cta').filter({ visible: true }).first();
      expectNoGold(await colours(button));
      await page.evaluate(() => window.scrollTo(0, 400));
      await expect(page.locator('.minimal-navigation-bar.nav-solid')).toHaveCount(1);
      expectNoGold(await colours(button));
    });
  });
}

test.describe('the site header links and language switch at 1440px', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test('should list Market, BTC History, Real Talk, Money Tools and About in order', async ({
    page,
  }) => {
    await page.goto('/en');
    const hrefs = await page
      .locator('.minimal-nav-links a')
      .evaluateAll((links) => links.map((a) => new URL((a as HTMLAnchorElement).href).pathname));
    expect(hrefs).toEqual([...NAV_ORDER]);
    await expect(page.locator('.minimal-nav-links')).not.toContainText('For Business');
    await expect(page.locator('.minimal-nav-links')).not.toContainText('Adelaide');
  });

  test('should paint the language switch without gold, at rest and on hover', async ({ page }) => {
    await page.goto('/en');
    const lang = page.locator('.minimal-nav-lang-desktop button[aria-haspopup="true"]');
    expectNoGold(await colours(lang));
    await lang.hover();
    expectNoGold(await colours(lang));
    await page.evaluate(() => window.scrollTo(0, 400));
    await expect(page.locator('.minimal-navigation-bar.nav-solid')).toHaveCount(1);
    await page.mouse.move(0, 600);
    expectNoGold(await colours(lang));
  });
});
