import { expect, type Page } from '@playwright/test';

/** One page copy, held for half a second. Pages no longer arrive twice (5.1124, NO-SCRIPT-1); kept as the wait for a ready page. */
export const settled = (page: Page) =>
  expect
    .poll(
      () =>
        page.evaluate(async () => {
          for (let i = 0; i < 6; i += 1) {
            if (document.querySelectorAll('main h1').length !== 1) return false;
            await new Promise((resolve) => setTimeout(resolve, 80));
          }
          return true;
        }),
      { timeout: 15_000 }
    )
    .toBe(true);
