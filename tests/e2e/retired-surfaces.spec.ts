/**
 * ⛑ RETIRED-SURFACES-1 guard 10 · the retired demo and Dream Mode in the browser (plan P13; `5.112`).
 *
 * On the production build: the demo's old addresses answer 308 to exactly Practice's address (no
 * path, no query: the welcome emails' `utm_*` never reach Practice); every link to Practice on the
 * four landings has exactly that address; and a click on the navigation's "App" button leaves
 * for Practice and opens no dialog (before P13 a document-level interceptor turned every
 * app.diboas.com link into the waitlist modal). Practice itself is never reached: its requests
 * are answered here.
 */
import { test, expect } from '@playwright/test';

const PRACTICE = 'https://app.diboas.com';

test.describe('the retired demo and Dream Mode (P13)', () => {
  for (const path of [
    '/de/demo',
    '/en/demo?utm_source=x&ref=DIBOAS-1',
    '/demo',
    '/en/dream-mode?utm_source=x',
    '/pt-BR/dream-mode',
    '/dream-mode',
  ]) {
    test(`should answer ${path} with a 308 to exactly the Practice address`, async ({
      request,
    }) => {
      const res = await request.get(path, { maxRedirects: 0 });
      expect(res.status()).toBe(308);
      expect(res.headers()['location']).toBe(`${PRACTICE}/`);
    });
  }

  test('should end a trailing-slash address at Practice after Next strips the slash', async ({
    request,
  }) => {
    const first = await request.get('/en/demo/', { maxRedirects: 0 });
    expect([301, 308]).toContain(first.status());
    const next = first.headers()['location'] ?? '';
    expect(next).not.toContain(PRACTICE);
    const second = await request.get(next, { maxRedirects: 0 });
    expect(second.status()).toBe(308);
    expect(second.headers()['location']).toBe(`${PRACTICE}/`);
  });

  for (const locale of ['en', 'pt-BR', 'de', 'es']) {
    test(`should give every Practice link on /${locale} exactly the Practice address`, async ({
      page,
    }) => {
      // The play-money tool CTA is picked at random per visit and is the last of its set: force it.
      await page.addInitScript(() => {
        Math.random = () => 0.999;
      });
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(e.message));
      // Every console error is a fault: the Sentry relay no longer refuses for want of a store
      // (P15 B1c), so a 429 from /api/monitoring would be a real fault too.
      page.on('console', (m) => {
        if (m.type() !== 'error') return;
        errors.push(m.text());
      });
      await page.goto(`/${locale}`);
      // The play-money CTA sits in the "picture the future" section (pt-BR: "imagine"), which
      // renders as it scrolls into view: go there and wait for it, rather than racing a scroll.
      const future = page
        .locator(
          '[data-section-id^="picture-future-section"], [data-section-id="imagine-section-ptbr"]'
        )
        .first();
      await expect(() => future.scrollIntoViewIfNeeded({ timeout: 2000 })).toPass({
        timeout: 15_000,
      });
      await expect(future.locator(`a[href="${PRACTICE}"]`)).toHaveCount(1);
      await page.mouse.wheel(0, 20000);
      const hrefs = await page
        .locator('a[href*="app.diboas.com"]')
        .evaluateAll((as) => as.map((a) => a.getAttribute('href')));
      // the two navigation CTAs (desktop and mobile) and the play-money CTA
      expect(hrefs.length).toBeGreaterThanOrEqual(3);
      for (const href of hrefs) expect(href).toBe(PRACTICE);
      expect(await page.locator('a[href*="/demo"]').count()).toBe(0);
      expect(errors).toEqual([]);
    });
  }

  test('should leave for Practice and open no dialog when the "App" button is clicked', async ({
    page,
  }) => {
    const visited: string[] = [];
    await page.route(`${PRACTICE}/**`, async (route) => {
      visited.push(route.request().url());
      await route.fulfill({ status: 200, contentType: 'text/html', body: '<p>Practice</p>' });
    });
    await page.goto('/en');
    await page
      .getByRole('link', { name: 'App', exact: true })
      .filter({ visible: true })
      .first()
      .click();
    await expect.poll(() => visited.length).toBeGreaterThan(0);
    expect(visited[0]).toBe(`${PRACTICE}/`);
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });
});

/**
 * ⛑ RETIRED-SURFACES-1 guard 12 · the removed strategies page in the browser (plan P34; `5.1136`).
 * On the production build each old address answers a permanent redirect to its home page, and the
 * home page then loads; the case variants and a trailing slash end there too (Next matches config
 * redirects without case, and the destinations are literal, so `/pt-br/strategies` cannot be
 * forwarded to a locale that does not exist). No landing links to the removed page, and
 * `/protocols` keeps one `<main>` (the landing layout's; the page had added a second).
 */
test.describe('the removed strategies page (P34)', () => {
  for (const [path, home] of [
    ['/en/strategies', '/en'],
    ['/pt-BR/strategies', '/pt-BR'],
    ['/es/strategies', '/es'],
    ['/de/strategies', '/de'],
    ['/strategies', '/'],
    ['/pt-br/strategies', '/pt-BR'],
    ['/EN/strategies', '/en'],
  ] as const) {
    test(`should answer ${path} with a permanent redirect to ${home}`, async ({ request }) => {
      const res = await request.get(path, { maxRedirects: 0 });
      expect(res.status()).toBe(308);
      expect(new URL(res.headers()['location'] ?? '', 'http://x').pathname).toBe(home);
      const landed = await request.get(path);
      expect(landed.status()).toBe(200);
    });
  }

  test('should end a trailing-slash address on the home page', async ({ request }) => {
    const res = await request.get('/en/strategies/');
    expect(res.status()).toBe(200);
    expect(new URL(res.url()).pathname).toBe('/en');
  });

  for (const locale of ['en', 'pt-BR', 'de', 'es']) {
    test(`should link nowhere to the removed page from /${locale}`, async ({ page }) => {
      await page.goto(`/${locale}`);
      await page.mouse.wheel(0, 20000);
      // Positive control: the footer has rendered (it links to /protocols), so a count of 0 below
      // means "no link", not "nothing loaded yet".
      await expect(page.locator(`footer a[href$="/protocols"]`).first()).toBeAttached();
      expect(await page.locator('a[href*="/strategies"]').count()).toBe(0);
    });

    test(`should keep one main landmark on /${locale}/protocols`, async ({ page }) => {
      await page.goto(`/${locale}/protocols`);
      await expect(page.locator('main')).toHaveCount(1);
      await expect(page.locator('main#main-content')).toHaveCount(1);
    });
  }
});
