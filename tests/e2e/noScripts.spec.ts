/**
 * NO-SCRIPT-1 · The server sends the whole page, once (register 5.1169, 5.1124).
 *
 * A loading screen above the pages made Next.js send a spinner first and the text hidden behind it, for a script to swap:
 * without scripts nobody could read a page, some pages held their body twice for a moment, and an unknown address
 * answered 200. The pages are read from the sitemap, so a new one is covered without a line here.
 */
import { expect, test, type Page } from '@playwright/test';

const LOCALES = ['en', 'pt-BR', 'es', 'de'] as const;

const NEEDS_SCRIPTS = {
  en: "This part needs JavaScript. You can switch it on in your browser's settings.",
  'pt-BR':
    'Esta parte precisa de JavaScript. Você pode ativá-lo nas configurações do seu navegador.',
  es: 'Esta parte necesita JavaScript. Puedes activarlo en los ajustes de tu navegador.',
  de: 'Dieser Teil braucht JavaScript. Du kannst es in den Einstellungen deines Browsers einschalten.',
};

const sitemapPaths = async (page: Page, locale: string) => {
  const xml = await (await page.request.get('/sitemap.xml')).text();
  const paths = [...xml.matchAll(/<loc>https:\/\/diboas\.com([^<]*)<\/loc>/g)].map(([, p]) => p);
  return [...new Set(paths)].filter((p) => p === `/${locale}` || p.startsWith(`/${locale}/`));
};

/**
 * What a reader sees, whatever hides it (`toBeVisible` accepts opacity 0) and without the footer, which stands inside the
 * main area of most pages. `over` is what lies on the headline: a veil waiting for a photo covered three of them.
 */
const seen = (page: Page) =>
  page.evaluate(() => {
    const main = document.querySelector('#main-content')!;
    const shown = (el: Element | null) =>
      !!el && el.checkVisibility({ opacityProperty: true, visibilityProperty: true });
    const own = [...main.querySelectorAll('*')].filter(
      (el) => !el.closest('footer, script, style')
    );
    const text = own
      .filter(shown)
      .flatMap((el) => [...el.childNodes])
      .filter((node) => node.nodeType === Node.TEXT_NODE)
      .reduce((sum, node) => sum + node.nodeValue!.trim().length, 0);
    const [h1, ...more] = [...main.querySelectorAll('h1')].filter(shown);
    let over: string | null = null;
    // Bitcoin History's own headline is for screen readers only.
    if (h1 && !h1.classList.contains('sr-only')) {
      h1.scrollIntoView({ block: 'center' });
      const range = document.createRange();
      range.selectNodeContents(h1);
      const box = range.getClientRects()[0];
      const top = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
      if (!top || !(h1.contains(top) || top.contains(h1)))
        over = top?.outerHTML.slice(0, 80) ?? '-';
    }
    const headings = own.filter((el) => /^H[23]$/.test(el.tagName) && shown(el));
    return {
      h1: h1 ? 1 + more.length : 0,
      over,
      text,
      headings: headings.map((el) => (el.textContent ?? '').trim()),
    };
  });

/** The story timelines that share `StoryTimeline` (Bitcoin History has its own page). */
const STORY_TIMELINES = /\/learn\/(gold-history|payment-history|financial-crises)$/;

test.describe('without scripts', () => {
  test.use({ javaScriptEnabled: false });

  for (const locale of LOCALES) {
    test(`should show the text of every page in ${locale}`, async ({ page }) => {
      test.setTimeout(120_000);
      const paths = await sitemapPaths(page, locale);
      expect(paths.length).toBeGreaterThanOrEqual(35);
      for (const path of paths) {
        const response = await page.goto(path, { waitUntil: 'load' });
        expect(response?.status(), path).toBe(200);
        // The shortest page of the sitemap has over 800 characters of its own; a story timeline, whose introduction
        // went with the new look (docs #456), over 400, and it must show its first story whole without scripts.
        const timeline = STORY_TIMELINES.test(path);
        await expect.soft
          .poll(async () => (await seen(page)).text, { message: path, timeout: 1000 })
          .toBeGreaterThan(timeline ? 400 : 500);
        if (timeline) {
          const first = page.locator('#timeline-current');
          await expect.soft(first.locator('h2'), path).toBeVisible();
          expect.soft((await first.innerText()).trim().length, path).toBeGreaterThan(120);
        }
        expect.soft(await seen(page), path).toMatchObject({ h1: 1, over: null });
        // Sent once: React's mark for a part that arrives hidden, to be put in place by a script.
        expect.soft(await response!.text(), path).not.toMatch(/<div hidden[^>]* id="S:/);
      }
    });

    test(`should say what needs scripts instead of offering it in ${locale}`, async ({ page }) => {
      for (const path of [
        'business',
        'tools/money-jobs',
        'delete-confirm?token=x',
        'email-preferences?id=x&token=x',
      ]) {
        await page.goto(`/${locale}/${path}`, { waitUntil: 'domcontentloaded' });
        const said = page.locator('noscript p').first();
        await expect(said, path).toHaveText(NEEDS_SCRIPTS[locale]);
        await expect(said, path).toBeVisible();
        await expect(page.locator('.needs-scripts:visible'), path).toHaveCount(0);
        await expect(page.locator('input[type="email"]:visible'), path).toHaveCount(0);
      }
    });

    test(`should lead a shared link to the home page in ${locale}`, async ({ page }) => {
      await page.goto(`/${locale}/share?type=waitlist&position=247`, { waitUntil: 'commit' });
      await expect(page).toHaveURL(new RegExp(`/${locale}$`), { timeout: 15_000 });
    });
  }
});

test('should show without scripts every heading it shows with them', async ({ page, browser }) => {
  test.setTimeout(180_000);
  const plain = await (await browser.newContext({ javaScriptEnabled: false })).newPage();
  for (const path of await sitemapPaths(page, 'en')) {
    await page.goto(path, { waitUntil: 'load' });
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.waitForTimeout(400);
    const { headings } = await seen(page);
    await plain.goto(new URL(path, page.url()).href, { waitUntil: 'load' });
    await expect
      .poll(async () => {
        const there = (await seen(plain)).headings;
        return headings.filter((heading) => !there.includes(heading));
      }, path)
      .toEqual([]);
  }
  await plain.context().close();
});

test('should answer a shared link with its own card, not with a redirect', async ({ request }) => {
  for (const [query, title, image] of [
    ['?type=waitlist&position=247', '#247', 'type=waitlist&amp;position=247'],
    ['', 'diBoaS', '/api/og/default'],
  ]) {
    const response = await request.get(`/de/share${query}`, { maxRedirects: 0 });
    expect(response.status(), query).toBe(200);
    const html = await response.text();
    expect(html.match(/property="og:title" content="([^"]*)"/)?.[1]).toContain(title);
    expect(html.match(/property="og:image" content="([^"]*)"/)?.[1]).toContain(image);
    expect(html).toContain('href="/de">Zur Startseite</a>');
  }
});

test('should answer an unknown address with 404 and say so', async ({ page }) => {
  for (const path of ['/en/learn/not-a-talk', '/en/market/not-a-view', '/en/tools/not-a-tool']) {
    const response = await page.goto(path);
    expect(response?.status(), path).toBe(404);
    await expect(page.getByRole('heading', { name: 'Page Not Found' }), path).toBeVisible();
    await expect(page.getByText('Something went wrong'), path).toHaveCount(0);
  }
});
