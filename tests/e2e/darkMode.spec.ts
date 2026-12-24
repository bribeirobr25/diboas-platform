/**
 * DARK-1 (rendered) and STATUS-TEXT-1 (rendered) · plan P15 B1a, registers 5.1073 and 5.1072(c).
 *
 * DARK-1: with the OS in dark mode the website must look exactly as in light mode, because it has
 * no dark theme (P15 D2). On each route the page is loaded once in light; every element's computed
 * colour, background, border, outline, fill and stroke are read; the media emulation switches to
 * dark IN THE SAME PAGE (so per-load randomness cannot differ); the same values are read again and
 * must all be equal. Transitions are switched off first so a colour never reads mid-change.
 *
 * STATUS-TEXT-1: the waitlist form's error text (rendered for real, through a stubbed 500 from the
 * signup API) reads at 4.5:1 or more over its own tint and the dark section behind it; the
 * delete-confirm and email-preferences titles read at 3:1 or more (large text) on white.
 * The source half of both gates is apps/web/src/lib/__tests__/noOsDarkMode.test.ts.
 */
import { expect, test, type Page } from '@playwright/test';
import { settled } from './helpers/settled';

const ROUTES = [
  '/en/legal/terms',
  '/en/legal/privacy',
  '/en/legal/cookies',
  '/de/legal/terms',
  '/en/delete-confirm',
  '/de/email-preferences',
  '/en/no-such-page-p15',
  '/de/no-such-page-p15',
  '/en',
  '/de/business',
];

const PROPS = [
  'color',
  'backgroundColor',
  'backgroundImage',
  'borderTopColor',
  'borderRightColor',
  'borderBottomColor',
  'borderLeftColor',
  'outlineColor',
  'boxShadow',
  'textShadow',
  'caretColor',
  'accentColor',
  'textDecorationColor',
  'webkitTextFillColor',
  'filter',
  'opacity',
  'fill',
  'stroke',
] as const;

/**
 * Each element's colours, keyed by a tag set at the first reading, so an element that mounts later
 * (a banner on a timer) can never shift the comparison: the second reading looks at tagged elements
 * only.
 */
async function computedColours(page: Page, tag: boolean): Promise<Record<string, string>> {
  return page.evaluate(
    ({ props, tag }) => {
      const out: Record<string, string> = {};
      const els = tag
        ? [...document.querySelectorAll('*')]
        : [...document.querySelectorAll('[data-p15-i]')];
      els.forEach((el, i) => {
        if (tag) el.setAttribute('data-p15-i', String(i));
        // The element and its ::before and ::after, which carry colour too.
        for (const pseudo of [null, '::before', '::after', '::placeholder']) {
          const s = getComputedStyle(el, pseudo);
          out[`${el.getAttribute('data-p15-i')}:${el.tagName}${pseudo ?? ''}`] = props
            .map((p) => s[p as keyof CSSStyleDeclaration])
            .join('|');
        }
      });
      return out;
    },
    { props: PROPS as unknown as string[], tag }
  );
}

test.describe('DARK-1 · OS dark mode changes no colour', () => {
  test.use({ viewport: { width: 375, height: 812 }, colorScheme: 'light' });

  for (const route of ROUTES) {
    test(`should render ${route} with the same colours when the OS is in dark mode`, async ({
      page,
    }) => {
      await page.goto(route);
      await page.waitForLoadState('networkidle');
      await page.addStyleTag({
        content: '*,*::before,*::after{transition:none!important;animation:none!important}',
      });
      // Client state can still render after network idle (delete-confirm resolves its token):
      // wait until the element count holds for 2 s, so both readings normally see the same DOM.
      await page.waitForFunction(
        () =>
          new Promise<boolean>((resolve) => {
            const before = document.querySelectorAll('*').length;
            setTimeout(() => resolve(document.querySelectorAll('*').length === before), 2000);
          }),
        null,
        { timeout: 15_000 }
      );
      const light = await computedColours(page, true);
      await page.emulateMedia({ colorScheme: 'dark' });
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => r(null))));
      const dark = await computedColours(page, false);
      const keys = Object.keys(light);
      expect(keys.length, 'the page rendered elements').toBeGreaterThan(50);
      const differences = keys
        .filter((k) => k in dark && dark[k] !== light[k])
        .map((k) => `${k}: ${light[k]} → ${dark[k]}`)
        .slice(0, 10);
      expect(differences).toEqual([]);
      // Tagged elements that vanished between readings are reported, never silently skipped.
      expect(keys.filter((k) => !(k in dark)).length, 'tagged elements still present').toBe(0);
    });
  }
});

type RGBA = [number, number, number, number];
const parse = (value: string): RGBA => {
  const m = /rgba?\(([^)]+)\)/.exec(value);
  if (!m) throw new Error(`unparseable colour: ${value}`);
  const p = m[1]
    .split(/[\s,/]+/)
    .filter(Boolean)
    .map(Number);
  return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1];
};
const over = (top: RGBA, bottom: RGBA): RGBA =>
  [0, 1, 2].map((i) => top[i] * top[3] + bottom[i] * (1 - top[3])).concat(1) as RGBA;
const luminance = ([r, g, b]: RGBA) => {
  const lin = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
};
const ratio = (a: RGBA, b: RGBA) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

/** The element's text colour against its own background layered over the first opaque ancestor. */
async function textContrast(page: Page, selector: string): Promise<number> {
  const read = await page
    .locator(selector)
    .first()
    .evaluate((el) => {
      const layers: string[] = [];
      for (let p: Element | null = el; p; p = p.parentElement) {
        const bg = getComputedStyle(p).backgroundColor;
        layers.push(bg);
        if (/^rgb\(/.test(bg)) break;
      }
      const own = getComputedStyle(el);
      // The visible text colour: a text fill colour wins over color; ancestor opacity fades it.
      const fill = own.webkitTextFillColor;
      const color =
        fill && fill !== own.color && !/rgba?\([^)]*,\s*0\)$/.test(fill) ? fill : own.color;
      let opacity = 1;
      for (let p: Element | null = el; p; p = p.parentElement)
        opacity *= Number(getComputedStyle(p).opacity);
      return { color, layers, opacity };
    });
  let backdrop: RGBA = [255, 255, 255, 1];
  for (const layer of read.layers.reverse()) {
    const c = parse(layer);
    if (c[3] > 0) backdrop = over(c, backdrop);
  }
  const text = parse(read.color);
  text[3] *= read.opacity;
  return ratio(over(text, backdrop), backdrop);
}

/** WCAG's minimum for this element's text: 3:1 when large (24 px, or 18.66 px bold), else 4.5:1. */
async function minimumFor(page: Page, selector: string): Promise<number> {
  return page
    .locator(selector)
    .first()
    .evaluate((el) => {
      const s = getComputedStyle(el);
      const size = parseFloat(s.fontSize);
      const bold = Number(s.fontWeight) >= 700;
      return size >= 24 || (bold && size >= 18.66) ? 3 : 4.5;
    });
}

test.describe('DARK-1 · a page loaded in OS dark mode matches one loaded in light', () => {
  // Catches script that reads the OS preference at load (switching media after load cannot).
  for (const route of ['/en/legal/terms', '/de/email-preferences']) {
    test(`should render ${route} with the same colours when it is first loaded in OS dark mode`, async ({
      browser,
    }) => {
      const read = async (colorScheme: 'light' | 'dark') => {
        const context = await browser.newContext({
          colorScheme,
          viewport: { width: 375, height: 812 },
        });
        const page = await context.newPage();
        await page.goto(route);
        await page.waitForLoadState('networkidle');
        await page.addStyleTag({
          content: '*,*::before,*::after{transition:none!important;animation:none!important}',
        });
        await page.waitForFunction(
          () =>
            new Promise<boolean>((resolve) => {
              const before = document.querySelectorAll('*').length;
              setTimeout(() => resolve(document.querySelectorAll('*').length === before), 2000);
            }),
          null,
          { timeout: 15_000 }
        );
        const colours = await computedColours(page, true);
        await context.close();
        return colours;
      };
      const light = await read('light');
      const dark = await read('dark');
      const keys = Object.keys(light);
      expect(keys.length).toBeGreaterThan(50);
      expect(Object.keys(dark).length, 'same DOM in both loads').toBe(keys.length);
      expect(keys.filter((k) => dark[k] !== light[k]).slice(0, 10)).toEqual([]);
    });
  }
});

test.describe('STATUS-TEXT-1 · status texts stay readable', () => {
  for (const [route, source] of [
    // P19 B2: the home waitlist is hidden; the business form is the one left.
    ['/en/business#waitlist', 'business'],
  ] as const) {
    test(`should show the ${source} waitlist error at 4.5:1 or more when the signup fails on its dark section`, async ({
      page,
    }) => {
      await page.route('**/api/waitlist/signup', (r) =>
        r.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({ success: false, error: 'server_error' }),
        })
      );
      await page.route('**/api/waitlist/stats**', (r) =>
        r.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            totalSignups: 100,
            foundingMemberSpotsRemaining: 1100,
            foundingMemberCap: 1200,
          }),
        })
      );
      await page.goto(route);
      await settled(page);
      const section = page.locator('#waitlist');
      await section.waitFor({ state: 'visible', timeout: 15_000 });
      await section.locator('input[name="email"]').first().fill('e2e+p15@example.com');
      await section.locator('form button[type="submit"]').first().click();
      const error = section.locator('[role="alert"]').first();
      await expect(error).toBeVisible({ timeout: 10_000 });
      await page.addStyleTag({ content: '*{transition:none!important}' });
      expect(await textContrast(page, '#waitlist [role="alert"]')).toBeGreaterThanOrEqual(4.5);
    });
  }

  for (const route of ['/en/delete-confirm', '/en/email-preferences']) {
    test(`should show the ${route} title and text at their size minimum when no token is given`, async ({
      page,
    }) => {
      await page.goto(route);
      await page.waitForLoadState('networkidle');
      for (const selector of ['main h1, main h2', 'main p']) {
        await expect(page.locator(selector).first()).toBeVisible();
        expect(await textContrast(page, selector), selector).toBeGreaterThanOrEqual(
          await minimumFor(page, selector)
        );
      }
    });
  }
});

test.describe('STATUS-TEXT-1 · the sign-up confirmation stays readable on its dark section', () => {
  for (const route of ['/en/business#waitlist', '/de/business#waitlist']) {
    test(`should show the ${route} confirmation texts at their size minimum when the signup succeeds`, async ({
      page,
    }) => {
      await page.route('**/api/waitlist/signup', (r) =>
        r.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            success: true,
            position: 421,
            referralCode: 'DIBOAS-E2E1',
            referralUrl: 'https://diboas.com/?ref=DIBOAS-E2E1',
            tier: 'founding_member',
          }),
        })
      );
      await page.route('**/api/waitlist/stats**', (r) =>
        r.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            totalSignups: 100,
            foundingMemberSpotsRemaining: 1100,
            foundingMemberCap: 1200,
          }),
        })
      );
      await page.goto(route);
      await settled(page);
      const section = page.locator('#waitlist');
      await section.waitFor({ state: 'visible', timeout: 15_000 });
      await section.locator('input[name="email"]').first().fill('e2e+p15@example.com');
      await section.locator('form button[type="submit"]').first().click();
      await expect(section.getByText('421')).toBeVisible({ timeout: 10_000 });
      await page.addStyleTag({
        content: '*,*::before,*::after{transition:none!important;animation:none!important}',
      });
      // Headline (large, on the dark section) 3:1; card texts (on the white cards) 4.5:1.
      expect(await textContrast(page, '#waitlist h2')).toBeGreaterThanOrEqual(3);
      for (const selector of [
        '#waitlist [data-surface="light"] span',
        '#waitlist [data-surface="light"] p',
      ]) {
        expect(await textContrast(page, selector), selector).toBeGreaterThanOrEqual(4.5);
      }
    });
  }
});
