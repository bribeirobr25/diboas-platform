/**
 * SITE-FOOTER-1 (e2e) · register 5.1127, plan P19 B3 — the footer as the founder asked for it
 * (DR-2026-12-16-site-header-home-footer-founder-decisions), measured in the built page.
 *
 * In all four locales, on a standard page (/about):
 * 1. the footer's text paragraphs are exactly the hero sentence, then the educational-purposes
 *    paragraph, then the AI paragraph — no other notice;
 * 2. the links read, in order: For You, Market, Money Tools, BTC History, Real Talk, About,
 *    Protocols, Help, each to its page;
 * 3. there is no "Cookie settings" button in the footer, and its "Cookies" link opens the policy,
 *    with the 44 px target the button had.
 * On /market the page's own forward-looking note follows the two paragraphs, after the same hero
 * sentence as every other page (5.1131: its views passed no `taglineKey` until 2026-12-16).
 * In English, the withdrawal path works in two clicks: the footer's "Cookies" link, then the
 * policy's "Cookie settings" button, which reopens the banner. Because that link is now the way
 * to the button from every page, every English page in the sitemap must render the footer with
 * it (WITHDRAW-1's import walk proves a page imports the footer, not that it renders it).
 *
 * Expected texts are read from the catalogues, so the test follows a copy edit and fails only on
 * structure: a paragraph added or dropped, a link moved, the button back in the footer.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';

const LOCALES = ['en', 'pt-BR', 'es', 'de'] as const;
const TRANSLATIONS = join(__dirname, '../../packages/i18n/translations');
type Json = Record<string, unknown>;
const read = (locale: string, ns: string): Json =>
  JSON.parse(readFileSync(join(TRANSLATIONS, locale, `${ns}.json`), 'utf8')) as Json;
const at = (obj: Json, path: string): string =>
  path.split('.').reduce<unknown>((o, k) => (o as Json | undefined)?.[k], obj) as string;

const LINKS: ReadonlyArray<[string, string]> = [
  ['forYou', ''],
  ['market', '/market'],
  ['moneyTools', '/tools'],
  ['btcHistory', '/learn/bitcoin-history'],
  ['learn', '/learn'],
  ['about', '/about'],
  ['protocols', '/protocols'],
  ['help', '/help'],
];

for (const locale of LOCALES) {
  const b2c = read(locale, 'landing-b2c');
  const common = read(locale, 'common');
  const sentence = at(b2c, 'footer.tagline');
  const general = at(b2c, 'footer.disclosures.general');
  const ai = at(b2c, 'footer.disclosures.ai');

  test(`should render the ${locale} footer with the hero sentence, two paragraphs and eight links`, async ({
    page,
  }) => {
    await page.goto(`/${locale}/about`);
    const footer = page.locator('footer');
    await expect(footer).toHaveCount(1);

    await expect(footer.locator('p')).toHaveText([sentence, general, ai]);

    const product = footer.locator('nav').first().getByRole('link');
    await expect(product).toHaveText(LINKS.map(([id]) => at(b2c, `footer.nav.${id}`)));
    const hrefs = await product.evaluateAll((links) => links.map((a) => a.getAttribute('href')));
    expect(hrefs).toEqual(LINKS.map(([, path]) => `/${locale}${path}`));

    await expect(
      footer.getByRole('button', { name: at(common, 'cookieConsent.settings') })
    ).toHaveCount(0);
    await expect(
      footer.getByRole('link', {
        name: at(common, 'footer.sections.legal.links.cookies'),
        exact: true,
      })
    ).toHaveAttribute('href', `/${locale}/legal/cookies`);
  });

  for (const path of ['/market', '/market/bitcoin']) {
    test(`should add only the page's own note to the ${locale} ${path} footer`, async ({
      page,
    }) => {
      await page.goto(`/${locale}${path}`);
      await expect(page.locator('footer p')).toHaveText([
        sentence,
        general,
        ai,
        at(b2c, 'footer.disclosures.marketAnalysis'),
      ]);
    });
  }
}

test('should render the footer with its Cookies link on every English page in the sitemap', async ({
  page,
  request,
}) => {
  test.setTimeout(240_000);
  const xml = await (await request.get('/sitemap.xml')).text();
  const paths = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)]
    .map(([, url]) => new URL(url).pathname)
    .filter((path) => path === '/en' || path.startsWith('/en/'));
  expect(paths.length).toBeGreaterThan(20);
  const missing: string[] = [];
  for (const path of [...new Set(paths)]) {
    await page.goto(path);
    // Retried: right after load a streamed page can briefly hold a hidden second copy, or none.
    const footer = page
      .locator('footer:has(a[href="/en/legal/cookies"])')
      .filter({ visible: true });
    try {
      await expect(footer).toHaveCount(1, { timeout: 10_000 });
    } catch {
      missing.push(path);
    }
  }
  expect(missing).toEqual([]);
});

test('should reach "Cookie settings" in two clicks: the footer\'s Cookies link, then the policy button', async ({
  page,
}) => {
  await page.goto('/en/about');
  const banner = page.getByRole('dialog');
  await banner.waitFor({ state: 'visible', timeout: 15_000 });
  await banner.getByRole('button', { name: 'Decline cookies' }).click();
  await expect(banner).toBeHidden();

  const cookies = page.locator('footer').getByRole('link', { name: 'Cookies', exact: true });
  const link = await cookies.boundingBox();
  expect(link?.height ?? 0).toBeGreaterThanOrEqual(44);
  await cookies.click();
  await expect(page).toHaveURL(/\/en\/legal\/cookies$/);
  const button = page.locator('#your-choices').getByRole('button', { name: 'Cookie settings' });
  await expect(button).toHaveCount(1);
  const box = await button.boundingBox();
  expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
  await button.click();
  await expect(banner).toBeVisible();
});
