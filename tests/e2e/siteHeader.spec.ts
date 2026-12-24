/**
 * Register 5.1127 · plan P19 B1 — the website's header, measured in the rendered page
 * (gate SITE-HEADER-1).
 *
 * What the founder asked for on 2026-12-15 (DR-2026-12-16-site-header-home-footer-founder-
 * decisions), plus what the P19 audit found:
 * 1. the wordmark is not clipped (before P19 a `rounded-full` rule cut the "d" and the "S"):
 *    the image and every wrapper up to the logo link have no clip-path, and none of them both
 *    rounds a corner and hides overflow;
 * 2. the links are Market, BTC History, Real Talk, Money Tools, About, in that order, and they
 *    fit on one line beside the logo and the actions from 1024 px (64rem, at the usual text size) to
 *    1440 px in all four languages, and below 1024 px the menu button takes over;
 * 3. nothing in the header is gold, in any state (rest, hover, keyboard focus, over a dark hero,
 *    over a light hero, solid): every colour the App button and the language switch paint —
 *    text, fill, borders, outline, shadow and any gradient — is read after its transition ends
 *    and refused when its hue is gold's (about 25–55°), whatever token or value produced it;
 * 4. the App button is ONE link (no button inside it) with a visible keyboard focus ring;
 * 5. the language switch's text reads at 4.5:1 or more against its own fill or the bar, so a
 *    hero photo behind it cannot lower it.
 */
import { test, expect, type Locator, type Page } from '@playwright/test';

const PRACTICE = 'https://app.diboas.com';
const LOCALES = ['en', 'de', 'es', 'pt-BR'] as const;
const NAV_ORDER = ['market', 'learn/bitcoin-history', 'learn', 'tools', 'about'] as const;
const DARK_HERO = '/en';
const LIGHT_HERO = '/en/tools';

/** Wait until every running animation or transition on the element has finished. */
async function settle(locator: Locator): Promise<void> {
  await locator.evaluate((el) =>
    Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished.catch(() => null)))
  );
}

/** Every colour an element paints, as [r, g, b, a] tuples. */
async function paintedColours(locator: Locator): Promise<number[][]> {
  await settle(locator);
  const values = await locator.evaluate((el) => {
    const s = getComputedStyle(el);
    return [
      s.color,
      s.backgroundColor,
      s.backgroundImage,
      s.borderTopColor,
      s.borderRightColor,
      s.borderBottomColor,
      s.borderLeftColor,
      s.outlineColor,
      s.boxShadow,
    ].join(' ');
  });
  return [...values.matchAll(/rgba?\(([^)]+)\)/g)].map((m) =>
    m[1]!
      .split(/[\s,/]+/)
      .filter(Boolean)
      .map(Number)
  );
}

function isGold([r, g, b, a = 1]: number[]): boolean {
  if (a < 0.15) return false;
  const [R, G, B] = [r! / 255, g! / 255, b! / 255];
  const max = Math.max(R, G, B);
  const min = Math.min(R, G, B);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return false;
  const s = d / (1 - Math.abs(2 * l - 1));
  let h = max === R ? ((G - B) / d) % 6 : max === G ? (B - R) / d + 2 : (R - G) / d + 4;
  h = (h * 60 + 360) % 360;
  return h >= 25 && h <= 55 && s >= 0.35 && l >= 0.2 && l <= 0.85;
}

async function expectNoGold(locator: Locator, state: string): Promise<void> {
  const gold = (await paintedColours(locator)).filter(isGold);
  expect(gold, `${state}: gold colours`).toEqual([]);
}

function luminance([r, g, b]: number[]): number {
  const c = [r!, g!, b!].map((v) => {
    const x = v / 255;
    return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!;
}

function contrast(a: number[], b: number[]): number {
  const [L1, L2] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (L1! + 0.05) / (L2! + 0.05);
}

/**
 * The switch's text against its own fill, or against the bar when the fill is transparent. A fill
 * or bar that is not fully opaque is composited over black and over white, and the worse of the
 * two counts, so whatever scrolls behind the solid bar (alpha 0.95) cannot lower the result.
 */
async function switchContrast(page: Page): Promise<number> {
  const lang = page.locator('.minimal-nav-lang-desktop button[aria-haspopup="true"]');
  await settle(lang);
  await settle(page.locator('.minimal-navigation-bar'));
  const [fg, own, bar] = await lang.evaluate((el) => {
    const navBar = el.closest('.minimal-navigation-bar') as HTMLElement;
    return [
      getComputedStyle(el).color,
      getComputedStyle(el).backgroundColor,
      getComputedStyle(navBar).backgroundColor,
    ];
  });
  const parse = (v: string) => (v.match(/[\d.]+/g) ?? []).map(Number);
  const ownC = parse(own);
  const bg = (ownC[3] ?? 1) > 0 ? ownC : parse(bar);
  const alpha = bg[3] ?? 1;
  // A hero photo behind a translucent switch would decide its contrast: refuse that outright.
  expect(
    alpha,
    `the switch's background is nearly opaque (${own} / ${bar})`
  ).toBeGreaterThanOrEqual(0.9);
  const over = (base: number) => bg.slice(0, 3).map((c) => c * alpha + base * (1 - alpha));
  return Math.min(contrast(parse(fg), over(0)), contrast(parse(fg), over(255)));
}

/**
 * Scroll until the bar turns solid, retrying for up to 15 s. A single scroll then a 5 s wait
 * failed 1 run in 3 in the full suite (P19 B3); the cause is not known (the header reads the
 * scroll position when it mounts, so a scroll made before hydration is not it). Scrolling again
 * to the same place fires no event, so each try goes back to the top first. A bar that never
 * turns solid still fails.
 */
async function toSolid(page: Page): Promise<void> {
  const solid = page.locator('.minimal-navigation-bar.nav-solid');
  await expect(async () => {
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.evaluate(() => window.scrollTo(0, 600));
    await expect(solid).toHaveCount(1, { timeout: 1_000 });
  }).toPass({ timeout: 15_000 });
}

for (const width of [1440, 375] as const) {
  test.describe(`the site header at ${width}px`, () => {
    test.use({ viewport: { width, height: 900 } });

    test('should show the wordmark with no rounded clipping', async ({ page }) => {
      await page.goto('/en');
      const img = page.locator('.brand-logo .brand-wordmark-img img').filter({ visible: true });
      await expect(img).toHaveCount(1);
      const clipped = await img.evaluate((el) => {
        const found: string[] = [];
        for (let n: Element | null = el; n; n = n.parentElement) {
          const s = getComputedStyle(n);
          const radii = [
            s.borderTopLeftRadius,
            s.borderTopRightRadius,
            s.borderBottomRightRadius,
            s.borderBottomLeftRadius,
          ];
          const rounded = radii.some((r) => parseFloat(r) > 0);
          const hides = n === el || s.overflow !== 'visible' || s.overflowX !== 'visible';
          if (s.clipPath !== 'none') found.push(`${n.className}: clip-path ${s.clipPath}`);
          if (rounded && hides) found.push(`${n.className}: radius ${radii.join(' ')}`);
          if (n.classList.contains('brand-logo')) break;
        }
        return found;
      });
      expect(clipped).toEqual([]);
    });

    test('should show one "App" link, with no button inside it, that opens Practice', async ({
      page,
    }) => {
      await page.goto('/en');
      const app = page
        .locator('nav')
        .getByRole('link', { name: 'App', exact: true })
        .filter({ visible: true });
      await expect(app).toHaveCount(1);
      expect(new URL((await app.getAttribute('href')) ?? '').origin).toBe(PRACTICE);
      await expect(app.locator('button')).toHaveCount(0);
      await expect(page.locator('nav').getByRole('button', { name: 'App' })).toHaveCount(0);
    });

    test('should paint the App button without gold at rest, on hover and when solid', async ({
      page,
    }) => {
      await page.goto(DARK_HERO);
      const app = page.locator('.minimal-nav-cta').filter({ visible: true }).first();
      await expectNoGold(app, 'over the dark hero');
      await app.hover();
      await expectNoGold(app, 'hover over the dark hero');
      await page.mouse.move(0, 800);
      await toSolid(page);
      await expectNoGold(app, 'solid');
      await app.hover();
      await expectNoGold(app, 'hover, solid');
      await page.goto(LIGHT_HERO);
      await expectNoGold(
        page.locator('.minimal-nav-cta').filter({ visible: true }).first(),
        'light hero'
      );
    });
  });
}

test.describe('the site header at 1440px', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test('should list Market, BTC History, Real Talk, Money Tools and About in order', async ({
    page,
  }) => {
    await page.goto('/en');
    const hrefs = await page
      .locator('.minimal-nav-links a')
      .evaluateAll((links) => links.map((a) => new URL((a as HTMLAnchorElement).href).pathname));
    expect(hrefs).toEqual(NAV_ORDER.map((p) => `/en/${p}`));
    await expect(page.locator('.minimal-nav-links')).not.toContainText('For Business');
    await expect(page.locator('.minimal-nav-links')).not.toContainText('Adelaide');
  });

  test('should show the App button a visible keyboard focus ring', async ({ page }) => {
    await page.goto(DARK_HERO);
    const app = page.locator('.minimal-nav-cta').filter({ visible: true }).first();
    await page.keyboard.press('Tab');
    await app.focus();
    expect(await app.evaluate((el) => el.matches(':focus-visible'))).toBe(true);
    await settle(app);
    const ring = await app.evaluate((el) => {
      const s = getComputedStyle(el);
      return {
        style: s.outlineStyle,
        width: s.outlineWidth,
        colour: s.outlineColor,
        halo: s.boxShadow,
      };
    });
    expect(ring.style).toBe('solid');
    expect(parseFloat(ring.width)).toBeGreaterThanOrEqual(2);
    // An ink ring with a white halo: one of the two contrasts with any background.
    expect(ring.colour).toBe('rgb(11, 31, 36)');
    expect(ring.halo).toContain('rgb(255, 255, 255)');
    await expectNoGold(app, 'keyboard focus');
  });

  for (const [where, path, solid] of [
    ['over the dark hero', DARK_HERO, false],
    ['over the light hero', LIGHT_HERO, false],
    ['on the solid bar', DARK_HERO, true],
  ] as const) {
    test(`should keep the language switch readable and not gold ${where}`, async ({ page }) => {
      await page.goto(path);
      if (solid) await toSolid(page);
      const lang = page.locator('.minimal-nav-lang-desktop button[aria-haspopup="true"]');
      expect(await switchContrast(page)).toBeGreaterThanOrEqual(4.5);
      await expectNoGold(lang, `${where}, rest`);
      await lang.hover();
      expect(await switchContrast(page)).toBeGreaterThanOrEqual(4.5);
      await expectNoGold(lang, `${where}, hover`);
    });
  }
});

for (const locale of LOCALES) {
  test(`should fit the ${locale} header on one line from 1024 to 1440px`, async ({ page }) => {
    const problems: string[] = [];
    for (const width of [1024, 1100, 1280, 1440]) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto(`/${locale}`);
      const read = await page.evaluate(() => {
        const box = (sel: string) => {
          const el = document.querySelector(sel) as HTMLElement | null;
          if (!el || getComputedStyle(el).display === 'none') return null;
          const r = el.getBoundingClientRect();
          return { left: r.left, right: r.right };
        };
        const links = [...document.querySelectorAll('.minimal-nav-links a')] as HTMLElement[];
        const actions = [...document.querySelectorAll('.minimal-nav-actions > *')]
          .filter((el) => getComputedStyle(el).display !== 'none')
          .map((el) => el.getBoundingClientRect())
          .filter((r) => r.width > 0);
        return {
          logo: box('.brand-logo'),
          links: box('.minimal-nav-links'),
          actionsLeft: actions.length ? Math.min(...actions.map((r) => r.left)) : null,
          // a block-level link reports one box however many lines it takes: count its text's lines
          wrapped: links
            .filter((a) => {
              const range = document.createRange();
              range.selectNodeContents(a);
              const tops = new Set([...range.getClientRects()].map((r) => Math.round(r.top)));
              return tops.size > 1;
            })
            .map((a) => a.textContent),
          overflow: document.documentElement.scrollWidth - window.innerWidth,
        };
      });
      if (!read.links) problems.push(`${width}: the links are hidden`);
      if (read.logo && read.links && read.logo.right > read.links.left)
        problems.push(`${width}: logo overlaps the links`);
      if (read.links && read.actionsLeft !== null && read.links.right > read.actionsLeft)
        problems.push(`${width}: links overlap the actions`);
      if (read.wrapped.length) problems.push(`${width}: wrapped ${read.wrapped.join(', ')}`);
      if (read.overflow > 0) problems.push(`${width}: page overflows by ${read.overflow}px`);
    }
    // Below the desktop breakpoint the links fold into the menu button.
    await page.setViewportSize({ width: 1023, height: 800 });
    await page.goto(`/${locale}`);
    await expect(page.locator('.minimal-nav-links')).toBeHidden();
    await expect(page.locator('.minimal-nav-hamburger')).toBeVisible();
    expect(problems).toEqual([]);
  });
}
