/**
 * HERO-CONTRAST-1 · plan P15 B1a, register 5.1074 (decision D1).
 *
 * The home hero's words sat on the bright sky of its photograph at 1.01–1.27:1 on phones. Every
 * word of the hero text that sits on the photo (not on a button's own fill) must now read at 3:1
 * or more for the title (large text) and 4.5:1 or more for the rest, against the brightest tenth
 * of the pixels behind it.
 *
 * Method, made deterministic:
 * - device-pixel-ratio 1; the photo decoded and the fonts ready before reading;
 * - each word's box and its text colour are read first;
 * - the text is hidden with an injected stylesheet (never an inline style, which hydration can
 *   re-render), the hero is screenshotted, and the screenshot is decoded inside the page through a
 *   canvas (no new dependency);
 * - under each word box the pixel at the 90th luminance percentile is taken as the background;
 * - semi-transparent text is blended over that pixel before the ratio is computed.
 * Runs with reduced motion and without; the scene behind the photo does not change the result.
 */
import { expect, test, type Page } from '@playwright/test';

const LOCALES = ['en', 'pt-BR', 'es', 'de'] as const;
const WIDTHS = [375, 1440] as const;
const HIDE = '[data-p15-hero] :is(h1, h2, p, a, span, li) { visibility: hidden !important; }';
// The cookie banner would cover hero words and be measured in place of the photo.
const NO_BANNER = '[role="dialog"] { display: none !important; }';

interface Word {
  x: number;
  y: number;
  w: number;
  h: number;
  color: string;
  title: boolean;
  text: string;
  /** Another element sits on top of the word (only checked inside the viewport). */
  covered: boolean;
}

async function readWords(page: Page): Promise<{ words: Word[]; box: DOMRect }> {
  return page.evaluate(() => {
    const hero = document.querySelector('[data-align][data-theme]') as HTMLElement;
    hero.setAttribute('data-p15-hero', '');
    const box = hero.getBoundingClientRect();
    const words: Word[] = [];
    const walker = document.createTreeWalker(hero, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const el = node.parentElement!;
      if (el.closest('[aria-hidden="true"], canvas, picture, svg')) continue;
      const style = getComputedStyle(el);
      if (style.visibility === 'hidden' || style.display === 'none') continue;
      // The visible colour: the text fill colour if set, faded by every ancestor's opacity.
      const fill = style.webkitTextFillColor;
      let shown =
        fill && fill !== style.color && !/rgba?\([^)]*,\s*0\)$/.test(fill) ? fill : style.color;
      let opacity = 1;
      for (let p: Element | null = el; p; p = p.parentElement)
        opacity *= Number(getComputedStyle(p).opacity);
      if (opacity < 1) {
        const m = /rgba?\(([^)]+)\)/.exec(shown)!;
        const p = m[1]
          .split(/[\s,/]+/)
          .filter(Boolean)
          .map(Number);
        shown = `rgba(${p[0]}, ${p[1]}, ${p[2]}, ${(p.length > 3 ? p[3] : 1) * opacity})`;
      }
      // Text on its own opaque fill (a button) is measured elsewhere (BTN-CONTRAST-1).
      let onFill = false;
      for (let p: Element | null = el; p && p !== hero; p = p.parentElement) {
        const bg = getComputedStyle(p).backgroundColor;
        const bgImage = getComputedStyle(p).backgroundImage;
        if ((/^rgb\(/.test(bg) || bgImage !== 'none') && p !== hero) {
          onFill = true;
          break;
        }
      }
      if (onFill) continue;
      const text = node.textContent ?? '';
      const re = /\S+/g;
      for (let m = re.exec(text); m; m = re.exec(text)) {
        const range = document.createRange();
        range.setStart(node, m.index);
        range.setEnd(node, m.index + m[0].length);
        for (const r of range.getClientRects()) {
          if (r.width < 2 || r.height < 2) continue;
          const cx = r.left + r.width / 2;
          const cy = r.top + r.height / 2;
          const inView = cy >= 0 && cy < innerHeight && cx >= 0 && cx < innerWidth;
          const hit = inView ? document.elementFromPoint(cx, cy) : null;
          words.push({
            covered: inView && !!hit && !(el.contains(hit) || hit.contains(el)),
            x: r.left - box.left,
            y: r.top - box.top,
            w: r.width,
            h: r.height,
            color: shown,
            title: !!el.closest('h1'),
            text: m[0],
          });
        }
      }
    }
    return { words, box: box.toJSON() as DOMRect };
  });
}

async function measure(page: Page) {
  await page.waitForLoadState('networkidle');
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all(
      [...document.querySelectorAll('[data-align][data-theme] img')].map((img) =>
        (img as HTMLImageElement).decode().catch(() => undefined)
      )
    );
  });
  // The reveal animation settles: every text element of the hero fully opaque.
  await page.waitForFunction(
    () =>
      [...document.querySelectorAll('[data-align][data-theme] :is(h1, p, a)')].every(
        (el) => Number(getComputedStyle(el).opacity) === 1
      ),
    null,
    { timeout: 15_000 }
  );
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.addStyleTag({ content: NO_BANNER });
  const { words, box } = await readWords(page);
  await page.addStyleTag({ content: HIDE });
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => r(null))));
  // The hero is at the top and the page is not scrolled, so viewport and page coordinates agree.
  // fullPage, or a hero taller than the viewport is cut at the fold and the words below it would be
  // read against transparent black (which every light text passes).
  const shot = await page.screenshot({
    fullPage: true,
    clip: { x: box.x, y: box.y, width: box.width, height: box.height },
  });
  const results = await page.evaluate(
    async ({ png, words }) => {
      const img = new Image();
      img.src = `data:image/png;base64,${png}`;
      await img.decode();
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext('2d')!;
      ctx.drawImage(img, 0, 0);
      const lin = (c: number) => {
        const s = c / 255;
        return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
      };
      const lum = (r: number, g: number, b: number) =>
        0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
      return words.map((w) => {
        const x = Math.max(0, Math.floor(w.x));
        const y = Math.max(0, Math.floor(w.y));
        const width = Math.max(1, Math.min(canvas.width - x, Math.ceil(w.w)));
        const height = Math.max(1, Math.min(canvas.height - y, Math.ceil(w.h)));
        const data = ctx.getImageData(x, y, width, height).data;
        const pixels: [number, number, number, number][] = [];
        for (let i = 0; i < data.length; i += 4)
          pixels.push([data[i], data[i + 1], data[i + 2], lum(data[i], data[i + 1], data[i + 2])]);
        pixels.sort((a, b) => a[3] - b[3]);
        const bg = pixels[Math.min(pixels.length - 1, Math.floor(pixels.length * 0.9))];
        const m = /rgba?\(([^)]+)\)/.exec(w.color)!;
        const p = m[1]
          .split(/[\s,/]+/)
          .filter(Boolean)
          .map(Number);
        const a = p.length > 3 ? p[3] : 1;
        const fg = [0, 1, 2].map((i) => p[i] * a + bg[i] * (1 - a));
        const lf = lum(fg[0], fg[1], fg[2]);
        const [hi, lo] = [lf, bg[3]].sort((u, v) => v - u);
        return {
          text: w.text,
          title: w.title,
          covered: w.covered,
          outside: w.x + w.w > canvas.width + 1 || w.y + w.h > canvas.height + 1,
          ratio: (hi + 0.05) / (lo + 0.05),
        };
      });
    },
    { png: shot.toString('base64'), words }
  );
  return results;
}

/** The words that fail: covered, outside the capture, or under their contrast minimum. */
const failures = (results: Awaited<ReturnType<typeof measure>>) =>
  results.flatMap((r) => {
    if (r.covered) return [`${r.text} covered by another element`];
    if (r.outside) return [`${r.text} outside the captured hero`];
    return r.ratio < (r.title ? 3 : 4.5)
      ? [`${r.text} ${r.ratio.toFixed(2)}${r.title ? ' (title)' : ''}`]
      : [];
  });

for (const reducedMotion of ['reduce', 'no-preference'] as const) {
  for (const width of WIDTHS) {
    test.describe(`HERO-CONTRAST-1 · ${width}px, motion ${reducedMotion}`, () => {
      test.use({
        viewport: { width, height: width < 768 ? 812 : 900 },
        deviceScaleFactor: 1,
        reducedMotion,
      });
      for (const locale of LOCALES) {
        test(`should keep every ${locale} hero word legible when it sits on the photo`, async ({
          page,
        }) => {
          await page.goto(`/${locale}`);
          const results = await measure(page);
          expect(results.length, 'words were found on the photo').toBeGreaterThanOrEqual(5);
          expect(failures(results)).toEqual([]);
        });
      }
    });
  }
}

// The 1024 px switch to the gradient, a wide screen, and the centred heroes: protocols (the
// dark one, since /strategies was removed in P34, 5.1136) and tools (light; the only page left
// on the short-screen rule since Learn dropped its hero, docs #393), with a landscape phone.
const MORE: { path: string; width: number; height: number }[] = [
  ...LOCALES.flatMap((l) => [
    { path: `/${l}`, width: 1024, height: 768 },
    { path: `/${l}`, width: 1920, height: 1080 },
  ]),
  ...['en', 'de'].flatMap((l) => [
    { path: `/${l}/protocols`, width: 375, height: 812 },
    { path: `/${l}/protocols`, width: 1440, height: 900 },
    { path: `/${l}/tools`, width: 375, height: 812 },
    { path: `/${l}/tools`, width: 1440, height: 900 },
    { path: `/${l}/tools`, width: 667, height: 375 },
  ]),
];
// The even wash on short screens. Its first failure was Learn's title, which no longer sits on a
// photograph, and the /tools words pass without it today, so the rule is asserted directly: the
// next light hero with a taller title depends on it.
test.describe('HERO-CONTRAST-1 · the short-screen wash', () => {
  for (const [height, gradient] of [
    [375, false],
    [900, true],
  ] as const)
    test(`should be ${gradient ? 'a gradient' : 'even'} when the screen is ${height}px high`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: 667, height });
      await page.goto('/de/tools');
      const image = await page
        .locator('[data-align="center"] [class*="scrim"]')
        .first()
        .evaluate((el) => getComputedStyle(el).backgroundImage);
      expect(image.includes('gradient')).toBe(gradient);
    });
});

for (const { path, width, height } of MORE) {
  test.describe(`HERO-CONTRAST-1 · ${path} at ${width}×${height}`, () => {
    test.use({ viewport: { width, height }, deviceScaleFactor: 1, reducedMotion: 'reduce' });
    test(`should keep every hero word legible when ${path} is ${width}×${height}`, async ({
      page,
    }) => {
      await page.goto(path);
      const results = await measure(page);
      expect(results.length, 'words were found on the photo').toBeGreaterThanOrEqual(5);
      expect(failures(results)).toEqual([]);
    });
  });
}
