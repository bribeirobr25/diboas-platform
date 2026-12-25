/**
 * Gate GOLD-JOURNEY-1: the reading journeys of /learn/gold-history on the production build. Shared link, Back, moving
 * between stories, the archive, focus, narrow phones, and per language the page weight and accessibility with each
 * dialog open. The unit tests cover every story's texts; this covers what only a browser can show.
 */
import fs from 'node:fs';
import path from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { test, expect, type Page } from '@playwright/test';

const LOCALES = ['en', 'pt-BR', 'es', 'de'] as const;
const PATH = '/learn/gold-history';
const BACK_TO_LEARN = {
  en: 'Back to Learn',
  'pt-BR': 'Voltar para a área de aprendizado',
  es: 'Volver a la sección de aprendizaje',
  de: 'Zurück zur Lernübersicht',
};
const ROOT = path.resolve(__dirname, '../..');
const catalogue = (locale: string) => {
  const [own, shared] = ['gold-history', 'story-timeline'].map((ns) =>
    JSON.parse(
      fs.readFileSync(path.join(ROOT, `packages/i18n/translations/${locale}/${ns}.json`), 'utf8')
    )
  );
  return { ...own, ui: shared.ui };
};
const en = catalogue('en');

/** Compressed document with its payload (measured 2026-12-25 with the calculator's texts), and pictures (2026-12-25: 37,100 bytes at 320 px,
    the same at 768), on the production build, plus 10%. */
const HTML_BUDGET = 43_900;
const IMAGE_BUDGET = 40_800;

/** The page's own dialogs are modal; the cookie banner is a dialog too, but not a modal one. */
const MODAL = '[role="dialog"][aria-modal="true"]';
const story = (page: Page) => page.locator(MODAL);
const read = (page: Page) => page.locator('.cinema-object.is-current');
const label = (page: Page) => read(page).locator('[data-read]');
const title = (page: Page) => page.locator('#timeline-current-title');
const nextArrow = (page: Page) => page.locator('.cinema-navigation button').last();
/** After a step the pictures glide for half a second. */
const still = (page: Page) => page.waitForTimeout(700);

/** One page copy, held. Pages no longer arrive twice (5.1124, NO-SCRIPT-1); kept as the wait for a ready page. */
const settled = (page: Page) =>
  expect
    .poll(
      () =>
        page.evaluate(async () => {
          for (let i = 0; i < 6; i += 1) {
            if (document.querySelectorAll('#timeline-current-title').length !== 1) return false;
            await new Promise((resolve) => setTimeout(resolve, 80));
          }
          return true;
        }),
      { timeout: 15_000 }
    )
    .toBe(true);

/** What the pictures weigh, every answer waited for. */
function weighPictures(page: Page) {
  const files: string[] = [];
  const weights: Promise<number>[] = [];
  page.on('requestfinished', (r) => {
    if (r.resourceType() !== 'image') return;
    files.push(r.url());
    weights.push(r.sizes().then((size) => size.responseBodySize));
  });
  return {
    files,
    bytes: async () => (await Promise.all(weights)).reduce((sum, w) => sum + w, 0),
  };
}

function collectErrors(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  return errors;
}

test.describe('Gold history journeys', () => {
  test('should open a shared story link and close it in place', async ({ page }) => {
    await page.goto(`/en${PATH}#story-bretton-woods`);
    await settled(page);
    await expect(story(page)).toContainText(en.stories['bretton-woods'].title);
    await expect(page).toHaveTitle(`${en.stories['bretton-woods'].title} | diBoaS`);
    await page.keyboard.press('Escape');
    await expect(story(page)).toHaveCount(0);
    await expect(page).toHaveURL(/#event-bretton-woods$/);
    await expect(title(page)).toHaveText(en.stories['bretton-woods'].title);
  });

  test('should close a story with Back without reloading, keep the newer story, and leave the page next', async ({
    page,
  }) => {
    await page.goto('/en/learn');
    await page.goto(`/en${PATH}`);
    await settled(page);
    await page.evaluate(() => ((window as unknown as { kept: number }).kept = 1));
    await read(page).click();
    await story(page).getByRole('button', { name: en.stories['lydia-gold-coin'].title }).click();
    await expect(page.locator('#timeline-story-title')).toBeFocused();
    await page.goBack();
    await expect(story(page)).toHaveCount(0);
    await expect(title(page)).toHaveText(en.stories['lydia-gold-coin'].title);
    await expect(read(page)).toBeFocused();
    expect(await page.evaluate(() => (window as unknown as { kept?: number }).kept)).toBe(1);
    await page.goBack();
    await expect(page).toHaveURL(/\/en\/learn$/);
  });

  test('should lead from a story to the article and back into the open story', async ({ page }) => {
    for (const id of ['gold-window-1971', 'zimbabwe-zig']) {
      // A new visit each time: an address typed milliseconds after a close races the router's own write.
      await page.goto('about:blank');
      await page.goto(`/en${PATH}#story-${id}`);
      await settled(page);
      await story(page).getByRole('link', { name: 'When countries change their money' }).click();
      await expect(page).toHaveURL(/\/en\/learn\/monetary-reforms$/);
      await expect(page.locator('h1')).toHaveText('When countries change their money');
      await page.goBack();
      await expect(story(page)).toContainText(en.stories[id].title);
      await page.keyboard.press('Escape');
      await expect(story(page)).toHaveCount(0);
      await expect(title(page)).toHaveText(en.stories[id].title);
    }
  });

  test('should lead back to Learn', async ({ page }) => {
    await page.goto(`/en${PATH}`);
    await settled(page);
    const link = page.getByRole('main').getByRole('link', { name: 'Back to Learn' });
    expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(24);
    await link.click();
    await expect(page).toHaveURL(/\/en\/learn$/);
  });

  test('should keep focus and scrolling inside an open story', async ({ page }) => {
    await page.goto(`/en${PATH}`);
    await settled(page);
    await read(page).focus();
    await page.keyboard.press('Enter');
    await expect(story(page).getByRole('button', { name: en.ui.close })).toBeFocused();
    for (let i = 0; i < 14; i += 1) {
      await page.keyboard.press('Tab');
      expect(
        await page.evaluate(() => {
          // Safari's Tab skips buttons and rests on the page itself; nowhere may it reach a control behind.
          const at = document.activeElement;
          return !at || at === document.body || !!at.closest('[aria-modal="true"]');
        }),
        `Tab ${i + 1}`
      ).toBe(true);
    }
    expect(await page.evaluate(() => getComputedStyle(document.body).overflow)).toBe('hidden');
    await page.mouse.click(5, 5);
    await expect(story(page)).toHaveCount(0);
    await expect(read(page)).toBeFocused();
    expect(await page.evaluate(() => getComputedStyle(document.body).overflow)).not.toBe('hidden');
  });

  for (const [width, height] of [
    [320, 640],
    [375, 812],
    [768, 1024],
    [1440, 900],
  ])
    test(`should let the reader scroll both dialogs to their end at ${width} px`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height });
      await page.goto(`/en${PATH}`);
      await settled(page);
      for (const opener of [read(page), page.getByRole('button', { name: en.ui.explore })]) {
        await opener.click();
        await expect(story(page)).toBeVisible();
        const box = (await story(page).boundingBox())!;
        expect(box.y + box.height).toBeLessThanOrEqual(height);
        await page.mouse.move(width / 2, height / 2);
        await page.mouse.wheel(0, 20_000);
        await expect(story(page).getByRole('button').last()).toBeInViewport({ ratio: 0.5 });
        await page.keyboard.press('Escape');
        await expect(story(page)).toHaveCount(0);
      }
    });

  test('should leave a phone reader where they were after a step and after closing a story', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto(`/en${PATH}`);
    await settled(page);
    const next = nextArrow(page);
    await next.click();
    await expect(title(page)).toHaveText(en.stories['lydia-gold-coin'].title);
    await expect(next).toBeInViewport();
    await label(page).scrollIntoViewIfNeeded();
    await still(page);
    const before = (await label(page).boundingBox())!.y;
    await label(page).click();
    // Only a focus that has moved into the story has to come back.
    await expect(story(page).getByRole('button').first()).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(story(page)).toHaveCount(0);
    await page.waitForTimeout(400);
    await expect(read(page)).toBeFocused();
    expect(Math.abs((await label(page).boundingBox())!.y - before)).toBeLessThanOrEqual(1);
  });

  for (const [width, height] of [
    [390, 844],
    [320, 640],
  ])
    test(`should stay in place after a swipe, and after a tap beside the picture, at ${width} px`, async ({
      browser,
    }) => {
      const context = await browser.newContext({ viewport: { width, height }, hasTouch: true });
      const page = await context.newPage();
      await page.goto(`/en${PATH}`);
      await settled(page);
      await page.evaluate(() => {
        const at = document.querySelector('.is-current')!.getBoundingClientRect();
        window.scrollTo(0, at.top + window.scrollY - 100);
      });
      const place = () =>
        page.evaluate(() => {
          const art = document.getElementById('timeline-art')!.getBoundingClientRect();
          return {
            top: Math.round(art.top),
            middle: Math.round(art.left + art.width / 2),
            aside: document.getElementById('timeline-stage')!.scrollLeft,
          };
        });
      const before = await place();
      const steps = await page.evaluate(() => history.length);
      const y = before.top + 100;
      const touch = await context.newCDPSession(page);
      const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', x?: number) =>
        touch.send('Input.dispatchTouchEvent', {
          type,
          touchPoints: x === undefined ? [] : [{ x, y }],
        });
      await send('touchStart', width * 0.7);
      for (const part of [0.6, 0.5, 0.4, 0.3]) await send('touchMove', width * part);
      await send('touchEnd');
      await expect(title(page)).toHaveText(en.stories['lydia-gold-coin'].title);
      await still(page);
      await expect(read(page)).toBeFocused();
      // A swipe is a step, not a jump: Back still leaves the page.
      expect(await page.evaluate(() => history.length)).toBe(steps);
      const swiped = await place();
      expect(swiped.middle).toBe(width / 2);
      expect(swiped.aside).toBe(0);
      // The words above the picture may be a line longer or shorter; the page itself does not jump.
      expect(Math.abs(swiped.top - before.top)).toBeLessThanOrEqual(60);
      await expect(label(page)).toBeInViewport({ ratio: 1 });

      // The next picture shows a strip at the edge of the screen.
      await page.touchscreen.tap(width - 6, swiped.top + 100);
      await expect(title(page)).toHaveText(en.stories['gupta-gold-coin'].title);
      await still(page);
      const tapped = await place();
      expect(tapped.aside).toBe(0);
      expect(tapped.middle).toBe(width / 2);
      await expect(label(page)).toBeInViewport({ ratio: 1 });
      await expect(story(page)).toHaveCount(0);
      await context.close();
    });

  test('should enlarge the picture with two fingers and keep the story, then move the enlarged page', async ({
    browser,
  }) => {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
    });
    const page = await context.newPage();
    await page.goto(`/en${PATH}#event-mali-gold-trade`);
    await settled(page);
    const mali = en.stories['mali-gold-trade'].title;
    await expect(title(page)).toHaveText(mali);
    const box = (await page.locator('#timeline-art').boundingBox())!;
    const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
    const touch = await context.newCDPSession(page);
    // Two real fingers, spread sideways: a synthesized pinch would not ask the page whether it may.
    const fingers = (apart: number) => [
      { x: x - apart, y: y + 10, id: 0 },
      { x: x + apart, y: y - 10, id: 1 },
    ];
    await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: fingers(20) });
    for (let apart = 28; apart <= 124; apart += 8) {
      await touch.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: fingers(apart),
      });
      await page.waitForTimeout(16);
    }
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    const scale = () => page.evaluate(() => window.visualViewport!.scale);
    await expect.poll(scale).toBeGreaterThan(1.8);
    await expect(title(page)).toHaveText(mali);
    const aside = () => page.evaluate(() => window.visualViewport!.offsetLeft);
    const before = await aside();
    // One finger now moves the enlarged page: in a few steps, on the picture still.
    const finger = (dx: number) => [{ x: x + dx, y }];
    await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: finger(-60) });
    for (let dx = -50; dx <= 100; dx += 10) {
      await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: finger(dx) });
      await page.waitForTimeout(16);
    }
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await expect.poll(async () => Math.abs((await aside()) - before)).toBeGreaterThan(20);
    await expect(title(page)).toHaveText(mali);
    await context.close();
  });

  test('should keep the keyboard on the picture shown when Back takes the focused one away', async ({
    page,
  }) => {
    await page.goto(`/en${PATH}`);
    await settled(page);
    await page.getByRole('navigation', { name: en.ui.periods }).getByRole('button').last().click();
    await expect(read(page)).not.toHaveAttribute('data-story', 'egypt-gold-jewellery');
    await read(page).focus();
    await page.goBack();
    await expect(read(page)).toHaveAttribute('data-story', 'egypt-gold-jewellery');
    await expect(read(page)).toBeFocused();
  });

  test('should keep an open story and its close button on a small screen when the letters are doubled', async ({
    page,
  }) => {
    for (const width of [320, 390]) {
      await page.setViewportSize({ width, height: 844 });
      for (const locale of ['de', 'pt-BR']) {
        await page.goto('about:blank');
        await page.goto(`/${locale}${PATH}#story-bretton-woods`);
        await expect(story(page)).toBeVisible();
        await story(page).evaluate((dialog) => {
          const sizes = [dialog, ...dialog.querySelectorAll<HTMLElement>('*')].map(
            (el) => [el as HTMLElement, parseFloat(getComputedStyle(el).fontSize)] as const
          );
          for (const [el, size] of sizes) el.style.fontSize = `${size * 2}px`;
        });
        const past = await story(page).evaluate((dialog) =>
          [dialog, ...dialog.querySelectorAll('button, h2, h3, p, a, dd, dt')]
            .filter((el) => el.getBoundingClientRect().right > innerWidth + 0.5)
            .map((el) => el.textContent?.slice(0, 40))
        );
        expect(past, `${locale} ${width}`).toEqual([]);
      }
    }
  });

  test('should print an open story to its end', async ({ page }) => {
    await page.goto(`/en${PATH}#story-bretton-woods`);
    await expect(story(page)).toBeVisible();
    await page.emulateMedia({ media: 'print' });
    // On paper nothing scrolls: what a box hides is lost.
    const hidden = await story(page).evaluate((dialog) =>
      [dialog.parentElement!, dialog, ...dialog.querySelectorAll('*')]
        .filter((el) => {
          const { overflowY, position } = getComputedStyle(el);
          return (
            position === 'fixed' ||
            (overflowY !== 'visible' && el.scrollHeight > el.clientHeight + 1)
          );
        })
        .map((el) => el.className)
    );
    expect(hidden).toEqual([]);
  });

  test('should not move the page when a story closes whose button stands right below the header', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 600 });
    await page.goto(`/en${PATH}`);
    await settled(page);
    await label(page).evaluate((el) =>
      window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 85)
    );
    await still(page);
    const before = (await label(page).boundingBox())!.y;
    expect(before).toBeCloseTo(85, 0);
    await label(page).click();
    await expect(story(page).getByRole('button').first()).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(story(page)).toHaveCount(0);
    await page.waitForTimeout(400);
    expect(Math.abs((await label(page).boundingBox())!.y - before)).toBeLessThanOrEqual(1);
  });

  test('should open the story shown with Enter after a drag with the mouse', async ({ page }) => {
    await page.goto(`/en${PATH}`);
    await settled(page);
    const box = (await page.locator('#timeline-art').boundingBox())!;
    const y = box.y + box.height / 2;
    await page.mouse.move(box.x + 200, y);
    await page.mouse.down();
    await page.mouse.move(box.x + 60, y, { steps: 5 });
    await page.mouse.up();
    await expect(title(page)).toHaveText(en.stories['lydia-gold-coin'].title);
    await expect(story(page)).toHaveCount(0);
    await page.keyboard.press('Enter');
    await expect(story(page)).toContainText(en.stories['lydia-gold-coin'].whatHappened);
  });

  for (const [width, height, beside] of [
    [390, 844, 1],
    [768, 1024, 1],
    [1024, 768, 2],
    [1440, 900, 2],
  ])
    test(`should keep every neighbour clear of the current picture at ${width} px`, async ({
      page,
    }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.setViewportSize({ width, height });
      await page.goto(`/en${PATH}`);
      await settled(page);
      for (let i = 0; i < 22; i += 1) {
        await page.waitForTimeout(60);
        const { gap, shown, strip } = await page.evaluate(() => {
          const now = document.getElementById('timeline-art')!.getBoundingClientRect();
          const others = [
            ...document.querySelectorAll('#timeline-stage .cinema-object:not(.is-current)'),
          ]
            .map((el) => el.getBoundingClientRect())
            .filter((box) => box.width > 0);
          return {
            shown: others.length,
            strip: Math.max(
              ...others.map((o) => Math.min(o.right, innerWidth) - Math.max(o.left, 0))
            ),
            gap: Math.min(...others.map((o) => Math.max(o.left - now.right, now.left - o.right))),
          };
        });
        expect(gap, `story ${i + 1}`).toBeGreaterThanOrEqual(4);
        if (width >= 768) expect(strip, `story ${i + 1}`).toBeGreaterThanOrEqual(100);
        expect(shown, `story ${i + 1}`).toBe(Math.min(i, beside) + Math.min(21 - i, beside));
        if (i < 21) await nextArrow(page).click();
      }
    });

  test('should draw no letter smaller than 14 px, and none faded', async ({ page }) => {
    for (const width of [320, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(`/en${PATH}#event-gold-window-1971`);
      await settled(page);
      const wrong = await page.evaluate(() => {
        const out: string[] = [];
        const walk = document.createTreeWalker(
          document.getElementById('history')!,
          NodeFilter.SHOW_TEXT
        );
        for (let node = walk.nextNode(); node; node = walk.nextNode()) {
          const el = node.parentElement!;
          // The large year is decoration.
          if (!node.textContent!.trim() || el.closest('#timeline-stage > [aria-hidden="true"]'))
            continue;
          const drawn = el.getBoundingClientRect().height / ((el as HTMLElement).offsetHeight || 1);
          if (parseFloat(getComputedStyle(el).fontSize) * Math.min(1, drawn) < 13.9)
            out.push(`small: ${node.textContent}`);
          for (let up: Element | null = el; up; up = up.parentElement)
            if (getComputedStyle(up).opacity !== '1') out.push(`faded: ${node.textContent}`);
        }
        return out;
      });
      expect(wrong, `${width} px`).toEqual([]);
    }
  });

  test('should show the button on the first screen of a computer, above the cookie bar', async ({
    page,
  }) => {
    for (const locale of LOCALES) {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto(`/${locale}${PATH}`);
      await settled(page);
      const bar = page.locator('[role="dialog"]:not([aria-modal="true"])');
      await expect(bar).toBeVisible();
      await still(page);
      const button = (await label(page).boundingBox())!;
      expect(button.y + button.height, locale).toBeLessThanOrEqual((await bar.boundingBox())!.y);
      await page.setViewportSize({ width: 1024, height: 768 });
      const small = (await label(page).boundingBox())!;
      expect(small.y + small.height, locale).toBeLessThanOrEqual(768);
    }
  });

  test('should cut nothing off when the letters are twice as large', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto(`/de${PATH}#event-london-electronic-benchmark`);
    await settled(page);
    const cut = await page.evaluate(() => {
      const sizes = [...document.querySelectorAll<HTMLElement>('main *')].map(
        (el) => [el, parseFloat(getComputedStyle(el).fontSize)] as const
      );
      for (const [el, size] of sizes) el.style.fontSize = `${size * 2}px`;
      // The two bars scroll inside themselves; the stage lets its neighbours run out on purpose.
      const parts = document.querySelectorAll<HTMLElement>(
        'main h1, #history h2, #history p:not(.sr-only), #history small, .cinema-navigation button, [data-read]'
      );
      return [...parts]
        .filter((el) => !el.closest('[role="tablist"]'))
        .filter((el) => {
          const box = el.getBoundingClientRect();
          return (
            box.left < -1 ||
            box.right > window.innerWidth + 1 ||
            el.scrollWidth > el.clientWidth + 1 ||
            el.scrollHeight > el.clientHeight + 2
          );
        })
        .filter((el) => getComputedStyle(el).display !== 'inline')
        .map((el) => el.textContent);
    });
    expect(cut).toEqual([]);
    // The stage grew with its button.
    const inside = await page.evaluate(() => {
      const stage = document.getElementById('timeline-stage')!.getBoundingClientRect();
      return document.querySelector('[data-read]')!.getBoundingClientRect().bottom <= stage.bottom;
    });
    expect(inside).toBe(true);
  });

  test('should not animate for a reader who asked for less motion', async ({ page }) => {
    const seconds = () =>
      read(page).evaluate((el) =>
        Math.max(...getComputedStyle(el).transitionDuration.split(',').map(parseFloat))
      );
    await page.goto(`/en${PATH}`);
    await settled(page);
    expect(await seconds()).toBeGreaterThan(0.1);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    expect(await seconds()).toBeLessThan(0.001);
  });

  test('should begin an open story with its title, also after "Next story"', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto(`/de${PATH}#story-gold-window-1971`);
    await settled(page);
    const heading = page.locator('#timeline-story-title');
    await expect(heading).toBeInViewport({ ratio: 1 });
    const de = catalogue('de');
    const { title: name } = de.stories['central-bank-gold-agreement'];
    await story(page).getByRole('button', { name }).last().click();
    await expect(heading).toHaveText(name);
    await expect(heading).toBeFocused();
    await expect(heading).toBeInViewport({ ratio: 1 });
  });

  test('should keep the picture beside the text in sight, where all of it fits', async ({
    page,
  }) => {
    for (const [width, height, sticks] of [
      [1440, 900, true],
      [1366, 650, false],
    ] as const) {
      await page.setViewportSize({ width, height });
      await page.goto('about:blank');
      await page.goto(`/de${PATH}#story-gold-window-1971`);
      await settled(page);
      const figure = story(page).locator('figure');
      const [picture, text] = [
        (await figure.boundingBox())!,
        (await story(page).locator('h3').first().boundingBox())!,
      ];
      expect(picture.x + picture.width).toBeLessThan(text.x);
      await page.mouse.move(width / 2, height / 2);
      await page.mouse.wheel(0, 20_000);
      await expect(story(page).getByRole('button').last()).toBeInViewport({ ratio: 0.5 });
      if (sticks) await expect(figure).toBeInViewport({ ratio: 1 });
      else await expect(figure).not.toBeInViewport({ ratio: 0.9 });
    }
  });

  test('should return focus when a shared story is closed on the backdrop', async ({ page }) => {
    await page.goto(`/en${PATH}#story-bretton-woods`);
    await settled(page);
    await expect(story(page).getByRole('button', { name: en.ui.close })).toBeFocused();
    await page.mouse.click(5, 5);
    await expect(story(page)).toHaveCount(0);
    await expect(read(page)).toBeFocused();
  });

  test('should find a story in the archive and show it below the header', async ({ page }) => {
    await page.goto(`/en${PATH}`);
    await settled(page);
    await page.getByRole('button', { name: en.ui.explore }).click();
    const archive = page.locator(MODAL);
    await archive.getByRole('searchbox').fill('nothing like this');
    await expect(archive.getByText(en.ui.emptyHint)).toBeVisible();
    await archive.getByRole('searchbox').fill('Zimbabwe');
    await expect(archive.locator('[data-id]')).toHaveCount(1);
    await archive.locator('[data-id="zimbabwe-zig"]').click();
    await expect(archive).toHaveCount(0);
    await expect(title(page)).toHaveText(en.stories['zimbabwe-zig'].title);
    await expect(read(page)).toBeFocused();
    await expect
      .poll(() => title(page).evaluate((el) => el.getBoundingClientRect().top))
      .toBeGreaterThan(80);
    await expect(title(page)).toBeInViewport();
  });

  test('should say so when a picture cannot be loaded', async ({ page }) => {
    await page.route(/egypt-necklace/, (route) => route.abort());
    await page.goto(`/en${PATH}`);
    await expect(read(page).locator('p')).toHaveText(en.stories['egypt-gold-jewellery'].imageAlt);
  });

  test('should keep the chosen period in sight on a phone, and fade the edge that hides more', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    for (const [id, name] of [
      ['egypt-gold-jewellery', 'Antike'],
      ['bretton-woods', 'Abkommen'],
      ['gold-reserves-report-2026', 'Jüngst'],
    ]) {
      await page.goto('about:blank');
      await page.goto(`/de${PATH}#event-${id}`);
      await settled(page);
      const chosen = page.locator('nav [aria-current="true"]').filter({ hasText: name });
      const nav = page.getByRole('navigation', { name: 'Zeiträume der Zeitleiste' });
      const [bar, button] = [(await nav.boundingBox())!, (await chosen.boundingBox())!];
      expect.soft(button.x, name).toBeGreaterThanOrEqual(bar.x);
      expect.soft(button.x + button.width, name).toBeLessThanOrEqual(bar.x + bar.width);
      expect
        .soft(await nav.evaluate((el) => getComputedStyle(el).maskImage), name)
        .toContain('linear-gradient');
    }
  });

  test('should look as designed: focus, drawings, arrows, open story, paper and own colours', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`/en${PATH}#event-uk-leaves-gold`);
    await settled(page);
    const style = (at: ReturnType<typeof read>, name: string) =>
      at.evaluate((el, n) => getComputedStyle(el).getPropertyValue(n), name);
    // Muted gold on the dark ground, not the dark green of the paper page.
    await nextArrow(page).focus();
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Tab');
    expect.soft(await style(nextArrow(page), 'outline-color')).toBe('rgb(223, 201, 141)');
    const arrow = (await nextArrow(page).boundingBox())!;
    expect.soft([arrow.width, arrow.height]).toEqual([44, 44]);
    // The large year shines through a drawing's empty ground.
    expect.soft(await style(read(page), 'mix-blend-mode')).toBe('lighten');
    await page.emulateMedia({ forcedColors: 'active' });
    expect.soft(await style(read(page), 'mix-blend-mode')).toBe('normal');
    const year = page.locator('#timeline-stage > [aria-hidden="true"]');
    await expect.soft(year).toBeHidden();
    await page.emulateMedia({ forcedColors: 'none', media: 'print' });
    await expect.soft(year).toBeHidden();
    await expect.soft(nextArrow(page)).toBeHidden();
    await expect.soft(title(page)).toBeVisible();
    await page.emulateMedia({ media: 'screen' });
    await read(page).click();
    await expect(story(page)).toBeVisible();
    // Wide enough for the picture beside the text; on a tablet a drawing is no higher than 260 px.
    expect.soft((await story(page).boundingBox())!.width).toBeGreaterThan(1000);
    await page.setViewportSize({ width: 768, height: 1024 });
    expect
      .soft((await story(page).locator('figure img').boundingBox())!.height)
      .toBeLessThanOrEqual(261);
  });

  test('should jump to a period', async ({ page }) => {
    await page.goto(`/en${PATH}`);
    await settled(page);
    await page
      .getByRole('button', { name: 'Agreements: International monetary arrangements' })
      .click();
    await expect(title(page)).toHaveText(en.stories['uk-leaves-gold'].title);
    await expect(page).toHaveURL(/#event-uk-leaves-gold$/);
    await page.goBack();
    await expect(title(page)).toHaveText(en.stories['egypt-gold-jewellery'].title);
  });
});

test('should stay light on a tablet', async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 1024 });
  const pictures = weighPictures(page);
  await page.goto(`/en${PATH}`, { waitUntil: 'networkidle' });
  await settled(page);
  const bytes = await pictures.bytes();
  expect(pictures.files.some((f) => f.includes('lydia'))).toBe(true);
  expect(pictures.files.filter((f) => f.includes('gupta'))).toEqual([]);
  expect(bytes).toBeLessThanOrEqual(IMAGE_BUDGET);
});

for (const locale of LOCALES) {
  test(`should serve /${locale}${PATH} in its language, light, narrow and accessible`, async ({
    page,
  }) => {
    const texts = catalogue(locale);
    const errors = collectErrors(page);
    const pictures = weighPictures(page);
    await page.setViewportSize({ width: 320, height: 700 });
    const res = await page.goto(`/${locale}${PATH}`, { waitUntil: 'networkidle' });
    await settled(page);
    expect(res?.status()).toBe(200);
    const bytes = (await res!.request().sizes()).responseBodySize;
    expect(bytes).toBeLessThanOrEqual(HTML_BUDGET);
    expect(await pictures.bytes()).toBeLessThanOrEqual(IMAGE_BUDGET);
    // No outer neighbour's picture (the third story's) is loaded on a narrow screen.
    expect(await page.locator('#timeline-stage .cinema-object').count()).toBe(3);
    expect(pictures.files.filter((f) => f.includes('gupta'))).toEqual([]);
    await expect(page.locator('html')).toHaveAttribute('lang', locale);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(texts.page.title);

    const check = async (where: string, scope: string) => {
      const wide = await page.evaluate(
        (s) =>
          [document.documentElement, ...document.querySelectorAll(`${s} div`)].filter(
            (e) =>
              e.scrollWidth > e.clientWidth + 1 &&
              e.getAttribute('role') !== 'tablist' &&
              // The stage reaches both edges of the screen, and its neighbours run out of it on purpose.
              !['timeline-stage', 'timeline-current'].includes(e.id) &&
              getComputedStyle(e).display !== 'inline'
          ).length,
        scope
      );
      expect(wide, `${where}: nothing wider than the screen`).toBe(0);
      const axe = await new AxeBuilder({ page })
        .include(scope)
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .analyze();
      expect(axe.violations.map((v) => `${where}: ${v.id}`)).toEqual([]);
    };
    await check('page', 'main');
    await page.getByRole('button', { name: texts.ui.explore }).click();
    await check('archive', MODAL);
    await page.keyboard.press('Escape');
    await read(page).click();
    await check('story', MODAL);
    await page.keyboard.press('Escape');
    await expect(story(page)).toHaveCount(0);
    // The two ways off the page stay in the reader's language, without help from a redirect.
    await expect(page.getByRole('link', { name: BACK_TO_LEARN[locale] })).toHaveAttribute(
      'href',
      `/${locale}/learn`
    );
    await page.evaluate(() => (location.hash = '#story-zimbabwe-zig'));
    await expect(story(page).locator(`a[href="/${locale}/learn/monetary-reforms"]`)).toHaveCount(1);
    expect(errors).toEqual([]);
  });
}
