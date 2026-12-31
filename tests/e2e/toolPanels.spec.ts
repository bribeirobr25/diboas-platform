/**
 * Gate TOOL-PANEL-1: the calculators that open inside a talk or a story (docs #415), on the production build. The unit
 * tests cover the words and the figures; this covers what only a browser can show: the code comes at the first click,
 * the page does not move under the reader, nothing typed leaves the page, and slow or missing scripts do no harm.
 */
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { settled } from './helpers/settled';

const LOCALES = ['en', 'pt-BR', 'es', 'de'] as const;
/** Every page with a panel, and the tool page behind it. */
const PLACES = [
  ['/learn/compound-interest', '/tools/compound-interest'],
  ['/learn/money-objective', '/tools/goal-savings'],
  ['/learn/pay-yourself-first', '/tools/money-jobs'],
  ['/learn/ten-percent', '/tools/compound-interest'],
  ['/learn/seventy-percent', '/tools/money-jobs'],
  ['/learn/clearing-debt', '/tools/money-jobs'],
  ['/learn/putting-it-together', '/tools/money-jobs'],
  ['/learn/where-saving-can-come-from', '/tools/money-jobs'],
  ['/learn/saving-at-your-pace', '/tools/goal-savings'],
  ['/learn/money-paths', '/tools/payment-paths'],
  ['/learn/franklin-compound-interest', '/tools/compound-interest'],
  ['/learn/growth-is-not-a-straight-line', '/tools/asset-history'],
  ['/learn/monetary-reforms', '/tools/inflation-impact'],
  ['/learn/germany-hyperinflation-1923', '/tools/inflation-impact'],
  ['/learn/hyperinflation-history', '/tools/inflation-impact'],
  ['/learn/gold-history#story-british-convertibility-1821', '/tools/inflation-impact'],
  ['/learn/gold-history#story-bretton-woods', '/tools/currency-depreciation'],
  ['/learn/gold-history#story-gold-window-1971', '/tools/currency-depreciation'],
] as const;
/** What the calculator says it does not calculate. */
const NOT_CALCULATED: Record<string, string> = {
  '/learn/monetary-reforms': 'It does not calculate the cases in this story.',
  '/learn/germany-hyperinflation-1923': 'It does not calculate 1923.',
  '/learn/hyperinflation-history': 'It does not calculate the cases in this story.',
  '/learn/gold-history#story-british-convertibility-1821': 'It does not calculate 1821.',
  '/learn/gold-history#story-bretton-woods': 'It does not calculate 1944.',
  '/learn/gold-history#story-gold-window-1971': 'It does not calculate 1971.',
};
const PLACES_WITH_TABLE = new Set<string>(['/tools/compound-interest', '/tools/goal-savings']);
/** What the page may weigh with its panel closed (bytes of HTML; the heaviest language, plus 10%). Measured again on
    2026-12-29 with the stories' pictures (plan L25): 151,276, hyperinflation-history in Spanish. */
const HTML_LIMIT = 166_500;
/** The gold timeline: twenty-two stories. */
const TIMELINE_LIMIT = 167_000;

/** A story of the timeline opens in a dialog above the page. */
const IN_PAGE = ':is(main, [role="dialog"])';
const story = (page: Page) => page.locator('[role="dialog"][aria-modal="true"]');
const toggle = (page: Page) => page.locator(`${IN_PAGE} button[aria-expanded][class*="toggle"]`);
const panel = (page: Page) => page.locator(`${IN_PAGE} [role="region"][class*="region"]`);
const amount = (page: Page) => panel(page).locator('input[inputmode="decimal"]').first();
const goTo = async (page: Page, path: string) => {
  await page.goto(path);
  await settled(page);
  if (path.includes('#story-')) await expect(story(page)).toBeVisible();
};
/** The page may still be starting: a click that did nothing is made again. */
const open = async (page: Page) => {
  await expect(async () => {
    if ((await toggle(page).getAttribute('aria-expanded')) !== 'true') await toggle(page).click();
    await expect(amount(page)).toBeVisible({ timeout: 3000 });
  }).toPass();
};
const topOf = (page: Page) => toggle(page).evaluate((el) => el.getBoundingClientRect().top);
/** The code of a calculator: the file that asks for the words of its result. */
const calculatorCode = (page: Page) => {
  const files: Promise<string | null>[] = [];
  page.on('response', (res) => {
    if (!/\/_next\/static\/.*\.js/.test(res.url())) return;
    files.push(
      res
        .text()
        .then((code) =>
          /chartAriaLabel|contextual\.(headline|measure|pastNote|constantNote)|output\.costThrough/.test(
            code
          )
            ? res.url()
            : null
        )
        .catch(() => null)
    );
  });
  return async () => [...new Set((await Promise.all(files)).filter(Boolean))];
};

/** Fills in an example, and reads what the calculator makes of it. */
const figures = async (part: Locator, tool: string) => {
  const amounts = part.locator('input[inputmode="decimal"]');
  if (tool === '/tools/currency-depreciation') {
    // Only the cash example is measured alike on both pages (historyToolsWords.test.tsx).
    await part.locator('select').first().selectOption('BRL');
    await amounts.first().fill('1234');
    await part.locator('input[inputmode="numeric"]').fill('17');
    // By hand: 1,234 / 1.0621^17.
    await expect(part).toContainText(/(?<!\d)443(?!\d)/);
    return ['443'];
  }
  if (tool === '/tools/asset-history') {
    await part.locator('select').first().selectOption('GOLD');
    await part.locator('[role="group"] button').first().click();
    await amounts.first().fill('1234');
    const gain = /\+\d+([.,]\d+)?%/;
    await expect(part).toContainText(gain);
    return (await part.innerText()).match(gain)!.slice(0, 1);
  }
  if (tool === '/tools/inflation-impact') {
    // The tool page shows what the amount would buy, not the later price (inflationWords.test.tsx has both).
    await part.locator('[role="group"] button').nth(1).click();
    await amounts.first().fill('1234');
    await part.locator('input[inputmode="numeric"]').fill('17');
    // By hand: 1,234 / 1.059^17.
    await expect(part).toContainText(/(?<!\d)466(?!\d)/);
    return ['466'];
  }
  if (tool === '/tools/payment-paths') {
    // Calculator 12: the same price in the panel and on the page gives the same table, cell for cell.
    await amounts.nth(1).fill('6500');
    await expect(part.locator('table').first()).toContainText('6');
    return part.locator('table tbody td').allTextContents();
  }
  await amounts.first().fill('1234');
  if (tool === '/tools/money-jobs') {
    await amounts.nth(1).fill('700');
    await amounts.nth(2).fill('50');
    const results = part.locator('[class*="jobValue"], [class*="bandLegend"]');
    await expect(results.first()).toContainText('700');
    return results.allTextContents().then((all) => all.map((text) => text.replace(/[^\d.,]/g, '')));
  }
  await part.locator('input[inputmode="numeric"]').first().fill('17');
  await part.locator('select').first().selectOption('monthly');
  await expect(part.locator('table').first()).toContainText('17');
  return part.locator('table tbody td').allTextContents();
};

for (const [path, tool] of PLACES)
  test.describe(path, () => {
    const jobs = tool === '/tools/money-jobs';
    test('should fetch the calculator at the first click, and move nothing above it', async ({
      page,
    }) => {
      const loaded = calculatorCode(page);
      await goTo(page, `/en${path}`);
      await page.waitForLoadState('networkidle');
      expect(await loaded()).toEqual([]);
      await expect(toggle(page)).toHaveCount(1);
      await expect(toggle(page)).toHaveAttribute('aria-expanded', 'false');
      await expect(panel(page)).toHaveCount(0);

      await toggle(page).scrollIntoViewIfNeeded();
      const before = await topOf(page);
      await open(page);
      expect((await loaded()).length).toBeGreaterThan(0);
      if (path in NOT_CALCULATED) await expect(panel(page)).toContainText(NOT_CALCULATED[path]);
      else await expect(panel(page)).not.toContainText('It does not calculate');
      expect(Math.abs((await topOf(page)) - before)).toBeLessThanOrEqual(1);
      await expect(toggle(page)).toBeFocused();
    });

    test('should bring the reader back to the button from the end of the panel, also after a double click', async ({
      page,
    }) => {
      for (const width of [390, 1440]) {
        await page.setViewportSize({ width, height: 800 });
        await goTo(page, `/de${path}`);
        await toggle(page).scrollIntoViewIfNeeded();
        await open(page);
        const before = await topOf(page);
        const close = panel(page).locator('button', { hasText: 'Rechner schließen' });
        await close.scrollIntoViewIfNeeded();
        await close.dblclick();
        await expect(panel(page)).toHaveCount(0);
        await expect(toggle(page)).toBeFocused();
        expect(Math.abs((await topOf(page)) - before)).toBeLessThanOrEqual(2);
        expect(new URL(page.url()).pathname).toBe(`/de${path.split('#')[0]}`);
      }
    });

    test('should keep what is typed on the page: no address, no storage, no request', async ({
      page,
    }) => {
      await goTo(page, `/en${path}`);
      await open(page);
      await page.waitForLoadState('networkidle');
      const kept = () =>
        page.evaluate(() => {
          // The site notes its own start some seconds after the page has opened; any other line would count.
          const { diboas_logs: log = '[]', ...local } = { ...localStorage };
          const lines = (JSON.parse(log) as { message: string }[])
            .map(({ message }) => message)
            .filter((message) => message !== 'Error reporting service initialized');
          return [
            location.href,
            document.cookie,
            JSON.stringify(local),
            JSON.stringify({ ...sessionStorage }),
            ...lines,
          ];
        });
      const before = await kept();
      const sent: string[] = [];
      page.on('request', (r) => {
        // The site loads linked pages ahead, such as the cookie notice's: a plain address, nothing with it.
        const ahead = r.method() === 'GET' && /\/en\/[a-z/-]+\?_rsc=[\w-]+$/.test(r.url());
        if (!ahead) sent.push(`${r.method()} ${r.url()} ${r.postData() ?? ''}`);
      });
      await amount(page).fill('4321');
      if (jobs) await panel(page).locator('input[inputmode="decimal"]').nth(2).fill('23');
      else if (tool === '/tools/asset-history') {
        await panel(page).locator('select').first().selectOption('BTC');
        await panel(page).locator('select').nth(1).selectOption('2018');
      } else if (tool === '/tools/currency-depreciation') {
        await panel(page).locator('input[inputmode="numeric"]').fill('23');
        await panel(page).locator('select').selectOption('JPY');
      } else if (tool === '/tools/inflation-impact') {
        await panel(page).locator('input[inputmode="numeric"]').fill('23');
        await panel(page).getByRole('button', { name: 'Brazil (BRL)' }).click();
      } else if (tool === '/tools/payment-paths') {
        await panel(page).locator('input[inputmode="numeric"]').first().fill('23');
        await panel(page).locator('select').first().selectOption('GBP');
      } else {
        await panel(page).locator('input[inputmode="numeric"]').fill('23');
        await panel(page).locator('select').selectOption('yearly');
      }
      // Longer than the wait of the calculator's own measurement (1 s).
      await page.waitForTimeout(1500);
      expect(await kept()).toEqual(before);
      expect(sent).toEqual([]);
      // Closed and opened again, or loaded again: the example starts anew.
      await toggle(page).click();
      await open(page);
      await expect(amount(page)).not.toHaveValue('4321');
      await amount(page).fill('4321');
      await page.reload();
      await settled(page);
      await expect(panel(page)).toHaveCount(0);
    });

    test('should show the figures of the tool page for the same numbers', async ({ page }) => {
      // Talk 1 leaves exchange rates out on purpose; in English there are none.
      const locales = path === '/learn/compound-interest' ? (['en'] as const) : LOCALES;
      for (const locale of locales) {
        await goTo(page, `/${locale}${path}`);
        await open(page);
        const here = await figures(panel(page), tool);
        const link = panel(page).locator('a[href*="/tools/"]');
        await expect(link).toHaveAttribute('href', `/${locale}${tool}`);
        await goTo(page, `/${locale}${tool}`);
        if (jobs || PLACES_WITH_TABLE.has(tool) || tool === '/tools/payment-paths')
          expect(here.length).toBeGreaterThan(3);
        expect(await figures(page.locator('main'), tool), locale).toEqual(here);
      }
    });

    for (const locale of LOCALES)
      test(`should keep every word inside and stay accessible in ${locale}`, async ({ page }) => {
        const errors: string[] = [];
        page.on('pageerror', (e) => errors.push(e.message));
        const res = await page.goto(`/${locale}${path}`);
        await settled(page);
        const html = await res!.text();
        // The short market data: never the monthly rows of 448 KB (TOOLS-PAYLOAD-1).
        expect(html).not.toMatch(/\\?"(monthlySeries|closeLocalPerUsd|yoyPct)\\?"\s*:/);
        expect(Buffer.byteLength(html)).toBeLessThan(
          path.includes('#') ? TIMELINE_LIMIT : HTML_LIMIT
        );
        await open(page);
        await amount(page).fill('x');
        await amount(page).blur();
        await expect(panel(page).getByRole('alert')).toBeVisible();
        const cut = () =>
          panel(page)
            .locator(':is(p,label,li,a,button,span,input,select):not(.sr-only *)')
            .evaluateAll((els) =>
              els
                .filter((el) => {
                  const range = document.createRange();
                  range.selectNodeContents(el);
                  const box = (el.childNodes.length ? range : el).getBoundingClientRect();
                  return box.right > innerWidth + 0.5 || box.left < 0;
                })
                .map((el) => el.outerHTML.slice(0, 80))
            );
        for (const width of [320, 390, 768, 1024, 1440]) {
          await page.setViewportSize({ width, height: 800 });
          expect(await cut(), `${width}`).toEqual([]);
        }
        const small = await panel(page)
          .locator('button, a, input, select')
          .evaluateAll((els) =>
            els
              // A control in a closed section (`hidden`) cannot be tapped: it is not a target.
              .filter((el) => !el.closest('[hidden]'))
              .map((el) => [el.outerHTML.slice(0, 60), el.getBoundingClientRect()] as const)
              .filter(([, box]) => box.width < 24 || box.height < 24)
          );
        expect(small).toEqual([]);
        await amount(page).fill('100');
        const axe = await new AxeBuilder({ page })
          .include('[role="region"][class*="region"]')
          .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
          .analyze();
        expect(axe.violations.map((v) => v.id)).toEqual([]);
        expect(errors).toEqual([]);
      });
  });

test('should say that the calculator did not load, and load it when asked again', async ({
  page,
}) => {
  await goTo(page, '/en/learn/ten-percent');
  await page.waitForLoadState('networkidle');
  await page.route('**/_next/static/**/*.js*', (route) => route.abort());
  await toggle(page).click();
  await expect(panel(page).getByRole('status')).toHaveText(
    'The calculator did not load. Your work on this page is unchanged.'
  );
  await page.unroute('**/_next/static/**/*.js*');
  await panel(page).getByRole('button', { name: 'Try again' }).click();
  await expect(amount(page)).toBeVisible();
});

test('should give up on a request without an answer, and start the page anew at the second try', async ({
  page,
}) => {
  test.setTimeout(75_000);
  await goTo(page, '/en/learn/ten-percent');
  await page.waitForLoadState('networkidle');
  // Never answered, neither loaded nor failed; a request made later, by a new page, is answered.
  let isStuck = true;
  await page.route('**/_next/static/**/*.js*', (route) => (isStuck ? undefined : route.continue()));
  await toggle(page).click();
  const again = panel(page).getByRole('button', { name: 'Try again' });
  await expect(again).toBeVisible({ timeout: 20_000 });
  await again.focus();
  await page.keyboard.press('Enter');
  await expect(toggle(page)).toBeFocused();
  await expect(again).toBeVisible({ timeout: 20_000 });
  isStuck = false;
  await again.click();
  await expect(panel(page)).toHaveCount(0);
  await settled(page);
  await open(page);
});

test('should stay open after a double click on its button', async ({ page }) => {
  await goTo(page, '/en/learn/ten-percent');
  await page.waitForLoadState('networkidle');
  await toggle(page).dblclick();
  await expect(amount(page)).toBeVisible();
});

test('should give a sliding hand whole amounts', async ({ page }) => {
  await goTo(page, '/en/learn/ten-percent');
  await open(page);
  const slider = panel(page).locator('input[type="range"]').first();
  await slider.focus();
  await page.keyboard.press('ArrowRight');
  await expect(amount(page)).toHaveValue('6');
});

for (const [path, control] of [
  ['/learn/seventy-percent', 'button'],
  ['/learn/ten-percent', 'button'],
  ['/learn/seventy-percent', 'link'],
] as const)
  test(`should obey the first press after an unreadable amount: ${control} on ${path}`, async ({
    page,
  }) => {
    // Everything in sight: scrolling, the browser would make up for the page that moves.
    await page.setViewportSize({ width: 1280, height: 4000 });
    await goTo(page, `/en${path}`);
    await open(page);
    await amount(page).fill('x');
    const target = panel(page).getByRole(control).last();
    const { x, y, width, height } = (await target.boundingBox())!;
    await page.mouse.move(x + width / 2, y + height - 4);
    await page.mouse.down();
    await page.waitForTimeout(150);
    await page.mouse.up();
    if (control === 'button') await expect(panel(page)).toHaveCount(0);
    else await expect(page).toHaveURL(/\/en\/tools\/money-jobs$/);
  });

/** Before the scripts run, and without them, the same words are a link: nothing on the page is dead. */
const link = (page: Page) => page.locator('main a[class*="toggle"]');

test('should lead to the tool page while the scripts are still on their way', async ({ page }) => {
  await page.route('**/_next/static/**/*.js*', () => {});
  await page.goto('/en/learn/ten-percent', { waitUntil: 'commit' });
  await expect(link(page)).toHaveText('Try: Compound Interest');
  await expect(toggle(page)).toHaveCount(0);
  await link(page).click({ noWaitAfter: true });
  await expect(page).toHaveURL(/\/en\/tools\/compound-interest$/, { timeout: 15_000 });
});

test('should not move the page when the link becomes the button', async ({ page }) => {
  const size = (locator: ReturnType<typeof link>) => locator.boundingBox();
  await page.setViewportSize({ width: 390, height: 800 });
  await page.route('**/_next/static/**/*.js*', () => {});
  await page.goto('/de/learn/ten-percent', { waitUntil: 'commit' });
  // The style may still be on its way: the link is measured once it wears it.
  await expect(link(page)).toHaveCSS('min-height', '44px');
  await page.evaluate(() => document.fonts.ready);
  const before = await size(link(page));
  await page.unrouteAll({ behavior: 'ignoreErrors' });
  await goTo(page, '/de/learn/ten-percent');
  await expect(toggle(page)).toBeVisible();
  const after = await size(toggle(page));
  expect([after!.width, after!.height]).toEqual([before!.width, before!.height]);
});

test('should read an amount on the Money Jobs page as the page writes it', async ({ page }) => {
  for (const [locale, typed] of [
    ['en', '2,700'],
    ['de', '2.700'],
  ] as const) {
    await goTo(page, `/${locale}/tools/money-jobs`);
    const essentials = page.locator('main input[inputmode="decimal"]').nth(1);
    await essentials.fill(typed);
    await expect(page.locator('main [class*="jobValue"]').first()).toContainText(typed);
    // Half typed: no result for it, and the page keeps its height.
    const height = () => page.locator('main [class*="results"]').first().boundingBox();
    const before = (await height())!.height;
    await essentials.fill(`${typed}${locale === 'en' ? ',' : '.'}`);
    await expect(page.locator('main [class*="jobValue"]').first()).toBeHidden();
    expect((await height())!.height).toBe(before);
  }
});

test('should keep a result clear of its name when the text is twice as large', async ({ page }) => {
  for (const [path, width] of [
    ['/de/learn/money-objective', 768],
    ['/de/learn/compound-interest', 320],
    ['/pt-BR/learn/money-objective', 768],
    ['/de/tools/compound-interest', 320],
  ] as const) {
    await page.setViewportSize({ width, height: 900 });
    await goTo(page, path);
    if (path.includes('/learn/')) await open(page);
    await page.addStyleTag({ content: 'li[data-scenario] * { font-size: 28px !important; }' });
    await page.addStyleTag({ content: 'li[data-scenario] { font-size: 28px !important; }' });
    const clear = await page.locator('main li[data-scenario]').evaluateAll((items) =>
      items.map((item) => {
        const box = (part: string) => {
          const range = document.createRange();
          range.selectNodeContents(item.querySelector(part)!);
          return range.getBoundingClientRect();
        };
        const [name, value] = [box('[class*="legendLabel"]'), box('[class*="legendValue"]')];
        const beside = name.right <= value.left + 1 || name.bottom <= value.top + 1;
        return beside && value.right <= innerWidth;
      })
    );
    expect(clear, `${path} ${width}`).toEqual([true, true, true, true]);
  }
});

test('should not move the story under the reader after the screen was turned', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await goTo(page, '/de/learn/gold-history#story-bretton-woods');
  await open(page);
  await panel(page).locator('button', { hasText: 'Rechner schließen' }).click();
  await page.setViewportSize({ width: 1440, height: 800 });
  await story(page)
    .locator('[class*="dialogBody"]')
    .evaluate((el) => el.scrollTo({ top: el.scrollHeight, behavior: 'instant' }));
  // A click right after "Close" does nothing (the second half of a double click).
  await page.waitForTimeout(400);
  const before = await topOf(page);
  await toggle(page).click();
  await expect(amount(page)).toBeVisible();
  await page.waitForTimeout(300);
  expect(Math.abs((await topOf(page)) - before)).toBeLessThanOrEqual(1);
});

test('should keep the keyboard inside the story, and close the calculator with it', async ({
  page,
}) => {
  await goTo(page, '/en/learn/gold-history#story-bretton-woods');
  await open(page);
  const inDialog = () => page.evaluate(() => !!document.activeElement?.closest('[role="dialog"]'));
  // Through the calculator and once around the dialog, forwards and back.
  await toggle(page).focus();
  const stops = await story(page).locator('a, button, input, select').count();
  const seen = new Set<string>();
  for (let i = 0; i < stops + 2; i += 1) {
    await page.keyboard.press('Tab');
    expect(await inDialog()).toBe(true);
    seen.add(await page.evaluate(() => document.activeElement!.getAttribute('inputmode') ?? ''));
  }
  expect([...seen]).toEqual(expect.arrayContaining(['decimal', 'numeric']));
  // An arrow in a field moves in the field, not to another story.
  await amount(page).focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowLeft');
  await expect(page.locator('#timeline-story-title')).toHaveText(
    'Countries agree how their currencies relate'
  );
  await expect(amount(page)).toBeFocused();
  // Another story: its own calculator, closed.
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /^1971:/ })
    .click();
  await expect(toggle(page)).toHaveAttribute('aria-expanded', 'false');
  await open(page);
  await expect(panel(page)).toContainText('It does not calculate 1971.');
  await amount(page).focus();
  await page.keyboard.press('Escape');
  await expect(story(page)).toHaveCount(0);
});

test('should bring the reader back to the calculator’s place in the story', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await goTo(page, '/en/learn/gold-history#story-gold-window-1971');
  await open(page);
  const away = panel(page).locator('a[href*="/tools/"]');
  await away.scrollIntoViewIfNeeded();
  await away.click();
  await expect(page).toHaveURL(/\/en\/tools\/currency-depreciation$/);
  await page.goBack();
  await expect(story(page)).toBeVisible();
  await expect(toggle(page)).toBeInViewport();
});

/** The calculator is closed on the way back and the page shorter: the browser's own memory ends in the footer. */
for (const path of ['/en/learn/growth-is-not-a-straight-line', '/de/learn/compound-interest'])
  for (const width of [390, 1280])
    test(`should bring the reader back to the calculator on ${path} at ${width}`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 800 });
      await goTo(page, path);
      await open(page);
      const away = panel(page).locator('a[href*="/tools/"]');
      await away.scrollIntoViewIfNeeded();
      await away.click();
      await expect(page).toHaveURL(/\/tools\/[a-z-]+$/);
      await page.goBack();
      await expect(toggle(page)).toHaveAttribute('aria-expanded', 'false');
      const top = async () => Math.round((await toggle(page).boundingBox())!.y);
      await expect.poll(top).toBeGreaterThan(200);
      await expect.poll(top).toBeLessThan(340);
      // It stays there, and the reader can go on from there.
      await page.waitForTimeout(600);
      expect(await top()).toBeLessThan(340);
      // The page scrolls on by the whole wheel, or to its end where less is left (the folded sources made a story
      // shorter, docs #456): nothing holds it back.
      const before = await page.evaluate(() => ({
        y: window.scrollY,
        room: document.documentElement.scrollHeight - window.innerHeight - window.scrollY,
      }));
      const at = await top();
      await page.mouse.wheel(0, 300);
      const moved = Math.min(300, before.room);
      expect(moved).toBeGreaterThan(100);
      await expect
        .poll(async () => Math.round(at - (await top())))
        .toBeGreaterThanOrEqual(moved - 2);
    });

test.describe('without scripts', () => {
  test.use({ javaScriptEnabled: false });
  // The stories of a timeline open with scripts only; its page is read by noScripts.spec.ts.
  for (const [path, tool] of PLACES.filter(([place]) => !place.includes('#')))
    test(`should lead from ${path} to the tool page instead of a dead button`, async ({ page }) => {
      await page.goto(`/en${path}`);
      await expect(toggle(page)).toHaveCount(0);
      await expect(link(page)).toBeVisible();
      await expect(link(page)).toHaveAttribute('href', `/en${tool}`);
    });
});
