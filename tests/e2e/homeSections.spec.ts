/**
 * Register 5.1127 · plan P19 B2 — the home page as the founder asked for it (2026-12-15,
 * DR-2026-12-16-site-header-home-footer-founder-decisions), measured in the built page.
 *
 * In all four locales:
 * 1. the fees section (and the comparison chart inside it) and the waitlist section are not in
 *    the page at all: no section id and no `#fees` / `#comparison` / `#waitlist` anchor, even
 *    after scrolling to the bottom so every lazily loaded section has rendered;
 * 2. the hero has one button, it opens the App, and its label is the locale's "Open the App";
 * 3. no sign-up form and no fee or comparison table remain on the page;
 * 4. the line under the hero button says the App runs on play money.
 */
import { test, expect } from '@playwright/test';

const PRACTICE = 'https://app.diboas.com';
const OPEN_APP = {
  en: 'Open the App',
  de: 'App öffnen',
  es: 'Abrir la App',
  'pt-BR': 'Abrir o App',
};
const NOTE = {
  en: 'The App runs on play money. No real money moves.',
  de: 'Die App läuft mit Spielgeld. Es fließt kein echtes Geld.',
  es: 'La App funciona con dinero de juguete. No se mueve dinero real.',
  'pt-BR': 'O App funciona com dinheiro de teste. Não envolve dinheiro real.',
};
const HIDDEN_IDS = ['fees-section-b2c', 'comparison-section-b2c', 'waitlist-section-b2c'];
const HIDDEN_ANCHORS = ['fees', 'comparison', 'waitlist'];

for (const [locale, label] of Object.entries(OPEN_APP)) {
  test(`should render the ${locale} home page with one App button and without the hidden sections`, async ({
    page,
  }) => {
    await page.goto(`/${locale}`);

    const hero = page.locator('section[aria-labelledby="hero-b2c-title"]');
    const heroLinks = hero.locator('a');
    await expect(heroLinks).toHaveCount(1);
    await expect(heroLinks.first()).toHaveText(label);
    expect(new URL((await heroLinks.first().getAttribute('href')) ?? '').origin).toBe(PRACTICE);

    // Bring every lazily loaded section in before asserting what is absent.
    for (let y = 0; y < 20; y += 1) {
      await page.mouse.wheel(0, 1200);
      await page.waitForTimeout(120);
    }
    await expect(page.locator('footer').first()).toBeVisible();

    for (const id of HIDDEN_IDS)
      await expect(page.locator(`[data-section-id="${id}"]`)).toHaveCount(0);
    for (const anchor of HIDDEN_ANCHORS)
      await expect(page.locator(`[id="${anchor}"]`)).toHaveCount(0);
    await expect(page.locator('form input[name="email"]')).toHaveCount(0);
    // The fee table and the comparison chart both render a <table>, and nothing else on the home
    // page does: none may appear, whatever id or component name it comes back under.
    await expect(page.locator('main table')).toHaveCount(0);
    // The hero's one line under the button says the App runs on play money (F-R4, P19 audit).
    await expect(hero.locator('p').last()).toHaveText(NOTE[locale as keyof typeof NOTE]);
  });
}
