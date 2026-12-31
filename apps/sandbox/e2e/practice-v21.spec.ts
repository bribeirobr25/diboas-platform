import type { Page } from '@playwright/test';
import { expect, test } from './harness';

/**
 * V21 (step 19) in the browser: the free resource links of O1 (the founder, 31 Dec 2026: the app's titles need not match
 * the PDF titles). Each challenge's start screen links to its own page and the Saving opportunities home to the
 * "Where could this money come from?" page, in the reader's language, in a new tab, with the new-tab note in the accessible
 * name; the link opens nothing inside the app and the screen stays as it was. The del10 guard is proved on the builders in
 * src/__tests__/practiceV20.v21.test.ts (failing on V20.10's code, passing on V21's).
 */
const ready = (p: Page) =>
  p.waitForFunction(() => typeof gate194 === 'undefined' || gate194 !== 'opening', null, {
    timeout: 15_000,
  });
const WORDS: Record<string, [string, string]> = {
  'pt-BR': ['Ver material gratuito', '(abre em uma nova aba)'],
  en: ['See free resource', '(opens in a new tab)'],
  es: ['Ver material gratuito', '(se abre en una pestaña nueva)'],
  de: ['Kostenloses Material ansehen', '(öffnet sich in einem neuen Tab)'],
};
const SCREENS: [string, string, string, string][] = [
  ['ch01', 'chset', 'c5-res', 'a-little-at-a-time'],
  ['ch02', 'chset', 'c6-res', 'at-my-own-pace'],
  ['ch03', 'chset', 'c6-res', 'a-plan-to-get-there'],
  ['ch04', 'chset', 'c6-res', 'four-weeks-to-get-started'],
  ['', 'opps', 'o10-free', 'where-could-this-money-come-from'],
];

// the published V20 page, as the other Practice suites start it
test.beforeAll(async ({ server }) => {
  await server.stop();
  await server.start({ PRACTICE_V20: '' });
});
test.afterAll(async ({ server }) => {
  await server.stop();
  await server.start();
});

for (const lang of Object.keys(WORDS)) {
  test(`V21 · ${lang}: every challenge start screen and the Saving opportunities home link to their own live page in a new tab`, async ({
    context,
  }) => {
    const p = await context.newPage();
    const errs: string[] = [];
    p.on('pageerror', (e) => errs.push(e.message));
    const popups: string[] = [];
    context.on('page', (x) => popups.push(x.url()));
    await p.goto(`/${lang}`);
    await ready(p);
    for (const [ty, route, id, slug] of SCREENS) {
      await p.evaluate(([route, ty]) => go(route, ty ? { ty } : {}), [route, ty] as const);
      const a = p.locator(`#${id}`);
      await expect(a, `${lang} ${ty || route}`).toBeVisible();
      expect(await a.count()).toBe(1);
      expect(
        await a.evaluate((el) => ({
          href: el.getAttribute('href'),
          target: el.getAttribute('target'),
          rel: el.getAttribute('rel'),
          label: el.getAttribute('aria-label'),
          text: el.textContent,
        }))
      ).toEqual({
        href: `https://diboas.com/${lang}/tools/resources/${slug}`,
        target: '_blank',
        rel: 'noopener noreferrer',
        label: `${WORDS[lang][0]} ${WORDS[lang][1]}`,
        text: `${WORDS[lang][0]}\u00a0↗`,
      });
      // the accessible name is what a screen reader announces
      await expect(
        p.getByRole('link', { name: `${WORDS[lang][0]} ${WORDS[lang][1]}` })
      ).toHaveCount(1);
      // the link sits inside the screen, before anything that saves (no state goes with it)
      expect(await p.evaluate(() => R.s)).toBe(route);
    }
    // nothing was opened by rendering the links, and no page error happened
    expect(popups).toEqual([]);
    expect(errs).toEqual([]);
  });
}

test('V21 · keyboard: Tab reaches the link right after the intro on a start screen, with a visible focus ring', async ({
  context,
}) => {
  const p = await context.newPage();
  await p.goto('/en');
  await ready(p);
  await p.evaluate(() => go('chset', { ty: 'ch02' }));
  // start from the screen's back control, the focusable element before the title and intro
  await p.locator('#app button').first().focus();
  let hops = 0;
  while (
    hops < 6 &&
    !(await p.locator('#c6-res').evaluate((el) => el === document.activeElement))
  ) {
    await p.keyboard.press('Tab');
    hops++;
  }
  await expect(p.locator('#c6-res')).toBeFocused();
  expect(hops).toBeGreaterThan(0);
  expect(await p.locator('#c6-res').evaluate((el) => getComputedStyle(el).outlineStyle)).not.toBe(
    'none'
  );
});

declare const gate194: any, go: (route: string, x?: Record<string, unknown>) => void;
declare let R: any;
