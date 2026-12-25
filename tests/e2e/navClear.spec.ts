/**
 * NAV-CLEAR-1 (registers 5.1169 points 2 to 4, 5.1067): the header and the cookie bar never hide text, with large text,
 * in a low window or on paper. Read from the rendered page: two style files of equal weight decide by their order.
 */
import { chromium, expect, test, type Page } from '@playwright/test';

const LOCALES = ['en', 'pt-BR', 'es', 'de'] as const;

const sitemapPaths = async (page: Page, locale: string) => {
  const xml = await (await page.request.get('/sitemap.xml')).text();
  const paths = [...xml.matchAll(/<loc>https:\/\/diboas\.com([^<]*)<\/loc>/g)].map(([, p]) => p);
  return [...new Set(paths)].filter((p) => p === `/${locale}` || p.startsWith(`/${locale}/`));
};

/** A fault of the shared layout is on every page: five are enough, and CI's time limit is not used up by waiting. */
const enough = () => expect(test.info().errors.length, 'five pages failed').toBeLessThan(5);

/** Letters of the main area that are really shown: not hidden, not faded, not folded to nothing. */
const words = (page: Page) =>
  page.evaluate(() => {
    let sum = 0;
    const all = document.querySelectorAll('#main-content *:not(script, style)');
    for (const el of all) {
      // Navigation and buttons are left out on purpose. The button that opens a calculator is a link with the same
      // words until the scripts run (docs #415): it counts as the button it becomes.
      if (el.closest('nav, button, a[href="#top"], a[class*="toggle"]')) continue;
      // A story's ways back, and its one sentence on the numbers and arrows to click: useless on paper (docs #419).
      if (el.closest('[class$="_back"], [class$="_backToText"], [class$="_sourcesNote"]')) continue;
      if (!el.checkVisibility({ visibilityProperty: true })) continue;
      const text = [...el.childNodes].filter((n) => n.nodeType === 3 && n.nodeValue!.trim());
      if (!text.length) continue;
      const box = el.getBoundingClientRect();
      let seen = true;
      let opacity = 1;
      for (let up: Element | null = el; up && seen; up = up.parentElement) {
        const style = getComputedStyle(up);
        opacity *= Number(style.opacity);
        if (up === el || style.overflowY === 'visible') continue;
        const edge = up.getBoundingClientRect();
        // Sideways scrollers may hide their right half; above and below, nothing may be cut whole.
        if (edge.height < 2 || (style.overflowY === 'hidden' && box.top >= edge.bottom))
          seen = false;
      }
      if (seen && opacity > 0.1) sum += text.reduce((n, t) => n + t.nodeValue!.trim().length, 0);
    }
    return sum;
  });

/** Every page asks for the cookie choice, and the server answers a hundred times a minute. These tests open more
 *  pages than that: they repeat the server's first answer, so that later tests are not refused. */
const askConsentOnce = async (page: Page) => {
  const answer = await page.request.get('/api/consent');
  expect(answer.status()).toBe(200);
  const body = await answer.body();
  await page.route('**/api/consent', (route) =>
    route.request().method() === 'GET'
      ? route.fulfill({ body, contentType: 'application/json' })
      : route.fallback()
  );
};

const measure = (page: Page) =>
  page.evaluate(() => {
    const nav = document.querySelector('.minimal-navigation-bar')!;
    const header = nav.getBoundingClientRect();
    const main = document.querySelector('#main-content')!;
    const shown = (el: Element) =>
      el.checkVisibility({ opacityProperty: true, visibilityProperty: true });
    // The first line of text of the page, by its line box: a font's own box is taller than its letters.
    let first = Infinity;
    for (const el of main.querySelectorAll('*')) {
      if (el.closest('footer, script, style, .sr-only') || !shown(el)) continue;
      for (const node of el.childNodes) {
        if (node.nodeType !== Node.TEXT_NODE || !node.nodeValue!.trim()) continue;
        const range = document.createRange();
        range.selectNodeContents(node);
        const box = range.getClientRects()[0];
        if (!box || box.height < 3) continue;
        const line = parseFloat(getComputedStyle(el).lineHeight) || box.height;
        first = Math.min(first, box.top + (box.height - line) / 2);
      }
    }
    const jumps = [...document.querySelectorAll('main a[href^="#"]')].map((a) =>
      decodeURIComponent(a.getAttribute('href')!.slice(1))
    );
    // Buttons and links from other pages jump too, so every section with a name counts.
    const targets = [
      ...jumps.map((id) => document.getElementById(id)).filter((el) => el !== null),
      ...document.querySelectorAll('main :is(section, div)[id]'),
    ];
    const logo = nav.querySelector('.brand-logo')!.getBoundingClientRect();
    return {
      logoFree: [...nav.querySelectorAll('a:not(.brand-logo), button')]
        .filter(shown)
        .every((el) => el.getBoundingClientRect().left >= logo.right + 8),
      position: getComputedStyle(nav).position,
      height: header.height,
      // Where the header ends: a strip above it moves it down without making it higher.
      bottom: header.bottom,
      // JSON-safe: a page without any text would otherwise count as "nothing covered".
      first: Number.isFinite(first) ? Math.round(first) : null,
      // Anything else that stays on the screen, apart from the cookie bar.
      fixed: [...document.body.querySelectorAll('*')]
        .filter((el) => el !== nav && shown(el) && !el.closest('[role="dialog"]'))
        .filter((el) => getComputedStyle(el).position === 'fixed')
        .map((el) => el.className),
      wide: [...nav.querySelectorAll('*')]
        .filter((el) => shown(el) && el.getBoundingClientRect().right > window.innerWidth + 1)
        .map((el) => el.className),
      skipLink: document.querySelector('.skip-link')!.getBoundingClientRect().bottom,
      hiddenTargets: targets
        .filter((el) => parseFloat(getComputedStyle(el).scrollMarginTop) < header.height)
        .map((el) => el.id),
      lostTargets: jumps.filter((id) => !document.getElementById(id)),
      targets: targets.length,
    };
  });

for (const size of [16, 24, 32]) {
  test(`should start every page and every jump below the header with text at ${size}`, async ({
    baseURL,
  }) => {
    test.setTimeout(300_000);
    // The reader's own text size: a browser setting, which only a browser of its own can carry.
    const browser = await chromium.launch({ args: [`--blink-settings=defaultFontSize=${size}`] });
    let targets = 0;
    // 800: the paddings between phone and desktop are a rule of their own.
    for (const width of [1280, 800, 375]) {
      const page = await browser.newPage({
        baseURL,
        viewport: { width, height: 1000 },
        reducedMotion: 'reduce',
      });
      await askConsentOnce(page);
      const paths = await sitemapPaths(page, 'de');
      expect(paths.length).toBeGreaterThanOrEqual(35);
      for (const path of [...paths, '/de/delete-confirm', '/de/email-preferences']) {
        const where = `${path} at ${width}`;
        enough();
        await page.goto(path, { waitUntil: 'load' });
        // The setting works (control), and the header grows with it.
        expect((await measure(page)).height, where).toBe(5 * size);
        await expect.soft
          .poll(
            async () => {
              const {
                height: _h,
                bottom,
                first,
                skipLink,
                targets: _,
                ...rest
              } = await measure(page);
              return { ...rest, clear: first !== null && first >= bottom - 2, edge: skipLink > 0 };
            },
            { message: where, timeout: 2000 }
          )
          .toEqual({
            position: 'fixed',
            logoFree: true,
            clear: true,
            fixed: [],
            lostTargets: [],
            wide: [],
            edge: false,
            hiddenTargets: [],
          });
        targets += (await measure(page)).targets;
      }
      // A real jump, not only its number.
      await page.goto('/de/legal/terms', { waitUntil: 'load' });
      const last = page.locator('main a[href^="#"]:not([href="#top"])').last();
      const id = (await last.getAttribute('href'))!.slice(1);
      await last.click();
      await expect
        .poll(() =>
          page.evaluate((to) => document.getElementById(to)!.getBoundingClientRect().top, id)
        )
        .toBeGreaterThanOrEqual(5 * size);
      await page.close();
    }
    await browser.close();
    expect(targets).toBeGreaterThan(50);
  });
}

test('should keep the buttons of the cookie bar in the window when a wide, low window meets doubled text', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const [width, height] of [
    [844, 390],
    [800, 600],
    [1024, 600],
  ]) {
    const where = `${width} × ${height}`;
    await page.context().clearCookies();
    await page.setViewportSize({ width, height });
    await page.goto('/de/learn', { waitUntil: 'load' });
    await page.evaluate(() => window.localStorage.clear());
    await page.reload({ waitUntil: 'load' });
    // A browser that enlarges only the text (Firefox): the sizes of the text double, the window does not change.
    await page.evaluate(() => {
      for (const [name, size] of [
        ['--font-size-xs', '24px'],
        ['--font-size-sm', '28px'],
      ])
        document.documentElement.style.setProperty(name, size);
    });
    const bar = page.getByRole('dialog');
    await expect(bar.getByRole('button'), where).toHaveCount(2);
    await expect
      .poll(async () => (await bar.boundingBox())!.y + (await bar.boundingBox())!.height, where)
      .toBeCloseTo(height, 0);
    expect(
      await bar
        .locator('p')
        .first()
        .evaluate((p) => getComputedStyle(p).fontSize)
    ).toBe('28px');
    const box = (await bar.boundingBox())!;
    expect(box.height, where).toBeLessThanOrEqual(height / 2 + 0.5);
    for (const button of await bar.getByRole('button').all()) {
      const { y, height: tall } = (await button.boundingBox())!;
      expect(y, where).toBeGreaterThanOrEqual(box.y);
      expect(y + tall, where).toBeLessThanOrEqual(height);
    }
    // The text scrolls inside the bar and does not run out of the window.
    const text = await bar
      .locator('p')
      .first()
      .evaluate((p) => {
        const content = p.parentElement!;
        return {
          bottom: content.getBoundingClientRect().bottom,
          cut: content.scrollHeight - content.clientHeight,
        };
      });
    expect(text.bottom, where).toBeLessThanOrEqual(height);
    expect(text.cut, where).toBeGreaterThan(0);
  }
});

test('should show the whole focus ring of the cookie links and the skip link above the header', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const [width, height] of [
    [1440, 900],
    [375, 812],
    [320, 256],
  ]) {
    const where = `${width} × ${height}`;
    await page.setViewportSize({ width, height });
    await page.goto('/de/learn', { waitUntil: 'load' });
    const bar = page.getByRole('dialog');
    await expect(bar.getByRole('button'), where).toHaveCount(2);
    for (const link of await bar.getByRole('link').all()) {
      await link.focus();
      const cut = await link.evaluate((a) => {
        const ring =
          parseFloat(getComputedStyle(a).outlineWidth) +
          parseFloat(getComputedStyle(a).outlineOffset);
        const box = a.closest('p')!.parentElement!.getBoundingClientRect();
        const rects = [...a.getClientRects()];
        return {
          ring,
          left: Math.min(...rects.map((r) => r.left)) - ring < box.left - 0.5,
          right: Math.max(...rects.map((r) => r.right)) + ring > box.right + 0.5,
          top: Math.min(...rects.map((r) => r.top)) - ring < box.top - 0.5,
          bottom: Math.max(...rects.map((r) => r.bottom)) + ring > box.bottom + 0.5,
        };
      });
      expect(cut, where).toEqual({ ring: 4, left: false, right: false, top: false, bottom: false });
    }
    const skip = page.locator('.skip-link');
    await skip.focus();
    // It slides in; at rest it is whole and nothing lies on it.
    await expect
      .poll(
        () =>
          skip.evaluate((a) => {
            const { left, top, width, height } = a.getBoundingClientRect();
            return top === 0 && document.elementFromPoint(left + width / 2, height / 2) === a;
          }),
        where
      )
      .toBe(true);
  }
});

test('should keep an open menu in the window when the phone is turned sideways', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 375, height: 667 });
  await page.goto('/de/learn', { waitUntil: 'load' });
  await page.getByRole('dialog').getByRole('button').first().click();
  await page.evaluate(() => window.scrollTo(0, 900));
  await page.locator('.minimal-nav-hamburger').click();
  await expect(page.locator('#mobile-menu')).toBeVisible();
  await page.setViewportSize({ width: 667, height: 375 });
  await expect(page.locator('.minimal-navigation-bar')).toHaveCSS('position', 'fixed');
  expect((await page.locator('#mobile-menu').boundingBox())!.y).toBeCloseTo(80, 0);
  // Closing it leaves the reader where they were: the header, and the focus, are back at the top.
  const place = await page.evaluate(() => window.scrollY);
  expect(place).toBeGreaterThan(300);
  await page.keyboard.press('Escape');
  await expect(page.locator('#mobile-menu')).toHaveCount(0);
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => done(null))));
  expect(await page.evaluate(() => window.scrollY)).toBe(place);
});

for (const locale of LOCALES) {
  test(`should reach every menu entry while the cookie bar is open in ${locale}`, async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    for (const [width, height] of [
      [320, 256],
      [844, 390],
      [375, 667],
      [375, 740],
    ]) {
      const where = `${width} × ${height}`;
      await page.setViewportSize({ width, height });
      await page.goto(`/${locale}/learn`, { waitUntil: 'load' });
      await expect(page.getByRole('dialog').getByRole('button'), where).toHaveCount(2);
      await page.locator('.minimal-nav-hamburger').click();
      const controls = page.locator('#mobile-menu').locator('a, button');
      await expect(controls, where).toHaveCount(9);
      for (const control of await controls.all()) {
        // As the Tab key does: the browser alone brings it into view.
        await control.focus();
        const free = await control.evaluate((el) => {
          const { left, top, width: w, height: h } = el.getBoundingClientRect();
          return el.contains(document.elementFromPoint(left + w / 2, top + h / 2));
        });
        expect(free, `${where}: ${await control.textContent()}`).toBe(true);
      }
    }
  });
}

test('should fit the header at every width when the reader chose smaller text', async ({
  baseURL,
}) => {
  const browser = await chromium.launch({ args: ['--blink-settings=defaultFontSize=12'] });
  for (const width of [770, 1023, 1024]) {
    const page = await browser.newPage({ baseURL, viewport: { width, height: 900 } });
    for (const locale of LOCALES) {
      const where = `${locale} at ${width}`;
      await page.goto(`/${locale}/learn`, { waitUntil: 'load' });
      await expect(page.locator('.minimal-nav-hamburger')).toBeVisible({ visible: width < 1024 });
      const { height, wide, logoFree } = await measure(page);
      expect({ height, wide, logoFree }, where).toEqual({ height: 60, wide: [], logoFree: true });
    }
    await page.close();
  }
  await browser.close();
});

for (const size of [16, 24, 32]) {
  test(`should keep the phone header and the cookie buttons apart and whole with text at ${size}`, async ({
    baseURL,
  }) => {
    // docs #452: the logo ran into the App button, and "Akzeptieren" had one pixel left before it broke in two.
    const browser = await chromium.launch({ args: [`--blink-settings=defaultFontSize=${size}`] });
    const page = await browser.newPage({ baseURL, reducedMotion: 'reduce' });
    await askConsentOnce(page);
    for (const locale of LOCALES) {
      await page.setViewportSize({ width: 320, height: 844 });
      await page.goto(`/${locale}/learn`, { waitUntil: 'load' });
      await page.evaluate(() => window.localStorage.clear());
      await page.reload({ waitUntil: 'load' });
      await expect(page.getByRole('dialog').getByRole('button')).toHaveCount(2);
      for (const width of [320, 360, 375]) {
        const where = `${locale} at ${width}`;
        await page.setViewportSize({ width, height: 844 });
        const { gaps, labels } = await page.evaluate(() => {
          const seen = (selector: string) =>
            [...document.querySelectorAll(selector)]
              .map((el) => el.getBoundingClientRect())
              .find((box) => box.width > 0)!;
          const logo = seen('.minimal-navigation-content .brand-logo img');
          const app = seen('.minimal-nav-mobile-center a');
          const menu = seen('.minimal-nav-hamburger');
          return {
            gaps: [logo.left, app.left - logo.right, menu.left - app.right],
            labels: [...document.querySelectorAll('[role="dialog"] button')].map((button) => {
              const text = document.createRange();
              text.selectNodeContents(button);
              const lines = new Set([...text.getClientRects()].map((r) => Math.round(r.top))).size;
              const style = getComputedStyle(button);
              const room =
                button.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
              return { lines, spare: room - text.getBoundingClientRect().width };
            }),
          };
        });
        for (const gap of gaps) expect(gap, where).toBeGreaterThanOrEqual(8);
        // Room for a font a tenth wider than this computer's.
        for (const { lines, spare } of labels) {
          expect(lines, where).toBe(1);
          expect(spare, where).toBeGreaterThanOrEqual(8);
        }
      }
    }
    await browser.close();
  });
}

test("should keep the cookie bar opaque and its buttons outlined in the reader's own colours", async ({
  page,
}) => {
  await page.emulateMedia({ forcedColors: 'active', reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/de/learn', { waitUntil: 'load' });
  const bar = page.getByRole('dialog');
  await expect(bar.getByRole('button')).toHaveCount(2);
  expect(await bar.evaluate((el) => getComputedStyle(el).backgroundColor)).toMatch(/^rgb\(/);
  for (const button of await bar.getByRole('button').all())
    await expect(button).toHaveCSS('border-top-width', '1px');
  const text = bar.locator('p').first().locator('..');
  await expect(text).toHaveCSS('border-bottom-width', '1px');
});

for (const locale of LOCALES) {
  test(`should leave half of a low window free and reach every menu link in ${locale}`, async ({
    page,
  }) => {
    for (const [width, height] of [
      [320, 256],
      [667, 330],
      [375, 553],
    ]) {
      const where = `${width} × ${height}`;
      await page.context().clearCookies();
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.setViewportSize({ width, height });
      await page.goto(`/${locale}/learn`, { waitUntil: 'load' });
      await page.evaluate(() => window.localStorage.clear());
      await page.reload({ waitUntil: 'load' });
      const bar = page.getByRole('dialog');
      const buttons = bar.getByRole('button');
      await expect(buttons, where).toHaveCount(2);
      await expect
        .poll(async () => (await bar.boundingBox())!.y + (await bar.boundingBox())!.height, where)
        .toBeCloseTo(height, 0);
      expect((await bar.boundingBox())!.height, where).toBeLessThanOrEqual(height / 2 + 0.5);
      const [decline, accept] = [
        (await buttons.nth(0).boundingBox())!,
        (await buttons.nth(1).boundingBox())!,
      ];
      expect(decline.y, where).toBe(accept.y);
      expect(decline.height, where).toBe(accept.height);
      expect(Math.abs(decline.width - accept.width), where).toBeLessThan(8);
      expect(accept.height, where).toBeGreaterThanOrEqual(44);
      expect(accept.y + accept.height, where).toBeLessThanOrEqual(height);
      // Its text scrolls: both links can be brought into view.
      for (const link of await bar.getByRole('link').all()) {
        await link.scrollIntoViewIfNeeded();
        await link.click({ trial: true });
      }
      for (const button of await buttons.all()) {
        await button.click({ trial: true });
        // Nothing lies on it, not even on its edge: a trial click asks for the middle only.
        const free = await button.evaluate((el) => {
          const { left, top, width, height } = el.getBoundingClientRect();
          return [0.1, 0.5, 0.9].every((part) =>
            el.contains(document.elementFromPoint(left + width * part, top + height / 2))
          );
        });
        expect(free, where).toBe(true);
        expect(await button.evaluate((el) => el.scrollWidth - el.clientWidth), where).toBeLessThan(
          2
        );
      }
      const looks = await buttons.evaluateAll((all) =>
        all.map((el) => [getComputedStyle(el).fontSize, getComputedStyle(el).opacity].join())
      );
      expect(looks[0], where).toBe(looks[1]);
      await buttons.nth(0).click();
      await expect(bar, where).toHaveCount(0);

      await expect(page.locator('.minimal-navigation-bar'), where).toHaveCSS(
        'position',
        height <= 480 ? 'absolute' : 'fixed'
      );
      await page.locator('.minimal-nav-hamburger').click();
      const menu = page.locator('#mobile-menu');
      expect((await menu.boundingBox())!.y, where).toBeCloseTo(80, 0);
      expect((await menu.boundingBox())!.height, where).toBeLessThanOrEqual(height - 79.5);
      // Five pages and four languages; the language buttons arrive a moment later.
      const controls = menu.locator('a, button');
      await expect(controls, where).toHaveCount(9);
      for (const control of await controls.all()) await control.click({ trial: true });
    }
  });
}

test('should print every page without a fixed bar over its text and with nothing faded out', async ({
  page,
}) => {
  test.setTimeout(180_000);
  await askConsentOnce(page);
  const paths = await sitemapPaths(page, 'de');
  expect(paths.length).toBeGreaterThanOrEqual(35);
  // The width of an A4 sheet between its margins: rules by width look at the sheet, not at the window.
  await page.setViewportSize({ width: 718, height: 1000 });
  for (const path of [...paths, '/de/delete-confirm', '/de/email-preferences']) {
    enough();
    await page.emulateMedia({ media: 'screen', reducedMotion: 'reduce' });
    await page.goto(path, { waitUntil: 'load' });
    // The cookie bar comes after a moment; it is the same on every page, so one wait is enough.
    if (path === '/de') await expect(page.getByRole('dialog')).toBeVisible();
    const onScreen = await words(page);
    expect.soft(onScreen, path).toBeGreaterThan(0);
    await page.emulateMedia({ media: 'print' });
    // A poll takes the first good answer: read only when what the change of medium started has ended.
    await page.evaluate(async () => {
      await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
      const changes = document.getAnimations().filter((a) => a instanceof CSSTransition);
      await Promise.all(changes.map((a) => a.finished.catch(() => null)));
    });
    await expect.soft
      .poll(
        () =>
          page.evaluate(() => {
            const all = [...document.body.querySelectorAll('*')].filter((el) =>
              el.checkVisibility()
            );
            // The name of the object in Bitcoin History's film: shown by the film, and only there.
            const NEVER_SHOWN = '.cinema-object-label';
            const folded = (el: Element) =>
              getComputedStyle(el).overflow === 'hidden' &&
              [...el.children].some((child) => child.scrollHeight > child.clientHeight + 1);
            const nav = document.querySelector('.minimal-navigation-bar')!;
            const logo = [...nav.querySelectorAll('img')].filter((img) => img.checkVisibility());
            return {
              fixed: all
                .filter((el) => /fixed|sticky/.test(getComputedStyle(el).position))
                .map((el) => el.className),
              faded: all
                // Closed cards and table rows stay closed on paper: folded to nothing, with their content cut off.
                .filter((el) => el.textContent!.trim() && !folded(el) && !el.matches(NEVER_SHOWN))
                .filter((el) => Number(getComputedStyle(el).opacity) < 0.05)
                .map((el) => el.className),
              logo: logo.map((img) => img.src.split('/').at(-1)),
              controls: [...nav.querySelectorAll('a, button')].filter((el) => el.checkVisibility())
                .length,
              ground: getComputedStyle(nav).backgroundColor,
              above:
                nav.getBoundingClientRect().bottom <=
                document.querySelector('#main-content')!.getBoundingClientRect().top,
            };
          }),
        { message: path, timeout: 5000 }
      )
      .toEqual({
        fixed: [],
        faded: [],
        logo: ['logo-wordmark-onlight.webp'],
        controls: 1,
        ground: 'rgb(255, 255, 255)',
        above: true,
      });
    // Whatever way a section is hidden: the paper holds the words of the screen.
    await expect.soft
      .poll(() => words(page), { message: `${path}: text on paper`, timeout: 5000 })
      .toBeGreaterThanOrEqual(onScreen);
  }
});
