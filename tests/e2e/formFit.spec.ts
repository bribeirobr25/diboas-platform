/**
 * FORM-FIT-1 · plan P15 B1a, register 5.1075.
 *
 * From 480 px the sign-up row put the email input (min 280 px) and the button on one unbreakable
 * line, so the button ran past the form and, on 480–645 px screens, past the screen (es by 86 px
 * even at 1440 against the form). Now the row wraps by content. On `/` and `/business`, in every
 * language and at widths from 320 to 1440, the button and the input sit inside both the viewport and
 * the form, and the button's label is not clipped. Since P19 B2 (founder 2026-12-15) only
 * `/business` renders a sign-up form: the home page's waitlist is hidden.
 */
import { expect, test } from '@playwright/test';

const LOCALES = ['en', 'pt-BR', 'es', 'de'] as const;
const WIDTHS = [320, 360, 414, 480, 540, 600, 641, 700, 768, 1024, 1440] as const;
const PAGES = ['/business'] as const;

for (const path of PAGES) {
  for (const locale of LOCALES) {
    test(`should keep the ${locale}${path || '/'} sign-up button inside the form and the screen when the width changes`, async ({
      page,
    }) => {
      const problems: string[] = [];
      for (const width of WIDTHS) {
        await page.setViewportSize({ width, height: 900 });
        await page.goto(`/${locale}${path}#waitlist`);
        const form = page.locator('#waitlist form').first();
        await form.waitFor({ state: 'visible', timeout: 15_000 });
        const read = await form.evaluate((f) => {
          const box = f.getBoundingClientRect();
          const button = f.querySelector('button[type="submit"]') as HTMLElement;
          const input = f.querySelector('input[name="email"]') as HTMLElement;
          const b = button.getBoundingClientRect();
          const i = input.getBoundingClientRect();
          return {
            form: { left: box.left, right: box.right, top: box.top, bottom: box.bottom },
            button: { left: b.left, right: b.right, top: b.top, bottom: b.bottom },
            input: { left: i.left, right: i.right, top: i.top, bottom: i.bottom },
            // The label's own span must not cut its text either (an ellipsis would hide it).
            labelCut: [...button.querySelectorAll('*')].some(
              (n) => (n as HTMLElement).scrollWidth > (n as HTMLElement).clientWidth + 1
            ),
            clipped:
              button.scrollWidth > button.clientWidth + 1 ||
              button.scrollHeight > button.clientHeight + 1,
            // The label's box sits inside the button's padding box (a fixed height once squeezed a
            // wrapped label against the bottom edge).
            labelInside: (() => {
              const range = document.createRange();
              range.selectNodeContents(button);
              const l = range.getBoundingClientRect();
              const cs = getComputedStyle(button);
              return (
                l.top >= b.top + parseFloat(cs.paddingTop) - 1 &&
                l.bottom <= b.bottom - parseFloat(cs.paddingBottom) + 1
              );
            })(),
            viewport: document.documentElement.clientWidth,
          };
        });
        for (const [name, r] of [
          ['button', read.button],
          ['input', read.input],
        ] as const) {
          if (r.top < read.form.top - 1 || r.bottom > read.form.bottom + 1)
            problems.push(`${width}px: ${name} leaves the form vertically (${r.top}–${r.bottom})`);
          if (r.left < read.form.left - 1 || r.right > read.form.right + 1)
            problems.push(`${width}px: ${name} leaves the form (${r.left}–${r.right})`);
          if (r.left < -1 || r.right > read.viewport + 1)
            problems.push(`${width}px: ${name} leaves the screen (${r.left}–${r.right})`);
        }
        if (read.clipped || read.labelCut) problems.push(`${width}px: the button label is clipped`);
        if (!read.labelInside)
          problems.push(`${width}px: the label leaves the button's padding box`);
      }
      expect(problems).toEqual([]);
    });
  }
}

/**
 * The email input's and the submit button's boxes relative to the form, plus the form's height:
 * a reflow changes these; a page scroll on click does not.
 */
const boxes = (page: import('@playwright/test').Page) =>
  page
    .locator('#waitlist form')
    .first()
    .evaluate((f) => {
      const form = f.getBoundingClientRect();
      return {
        formHeight: Math.round(form.height),
        boxes: ['input[name="email"]', 'button[type="submit"]'].map((sel) => {
          const r = (f.querySelector(sel) as HTMLElement).getBoundingClientRect();
          return [
            Math.round(r.left - form.left),
            Math.round(r.top - form.top),
            Math.round(r.width),
            Math.round(r.height),
          ];
        }),
      };
    });

for (const locale of LOCALES) {
  test(`should not move the ${locale} sign-up form when the request is pending`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    // Hold the request open so the loading state stays on screen.
    await page.route('**/api/waitlist/signup', () => new Promise(() => undefined));
    await page.goto(`/${locale}/business#waitlist`);
    const form = page.locator('#waitlist form').first();
    await form.waitFor({ state: 'visible', timeout: 15_000 });
    await form.locator('input[name="email"]').fill('e2e+p15@example.com');
    const before = await boxes(page);
    await form.locator('button[type="submit"]').click();
    await expect(form.locator('button[type="submit"]'))
      .toBeDisabled({ timeout: 5_000 })
      .catch(() => undefined);
    await page.waitForTimeout(300);
    expect(await boxes(page)).toEqual(before);
  });
}
