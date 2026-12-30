/**
 * L33 A2 (docs #560, #568) on a production build with stub analytics keys: with consent granted, what Compound
 * Interest really sends to PostHog. A sentinel amount is typed, every request to the PostHog host is read (decoded
 * when gzip-compressed), and the computation event must carry `tool_key` and never the sentinel. Without consent,
 * nothing goes to PostHog at all. PostHog's host is routed here, so nothing leaves the machine.
 */
import { gunzipSync } from 'node:zlib';
import { expect, test, type Page, type Request } from '@playwright/test';

const SENTINEL = '987654';
// PostHog drops events from an automated browser as a bot (correct in production). These tests stand for a real
// visitor's browser, so the page sees an ordinary desktop browser: a normal user agent, `navigator.webdriver` false
// and no `userAgentData` (which names HeadlessChrome).
test.use({
  userAgent:
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
});

function bodyOf(request: Request): string {
  const raw = request.postDataBuffer();
  if (!raw) return '';
  if (/compression=gzip/.test(request.url())) {
    try {
      return gunzipSync(raw).toString('utf8');
    } catch {
      return raw.toString('utf8');
    }
  }
  return raw.toString('utf8');
}

async function capture(page: Page): Promise<string[]> {
  const bodies: string[] = [];
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'webdriver', { get: () => false });
    Object.defineProperty(navigator, 'userAgentData', { get: () => undefined });
  });
  await page.route(/googletagmanager\.com|google-analytics\.com/, (route) =>
    route.fulfill({ status: 200, contentType: 'application/javascript', body: '' })
  );
  await page.route(/posthog\.com/, (route) => {
    bodies.push(`${route.request().url()}\n${bodyOf(route.request())}`);
    return route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
  });
  return bodies;
}

async function typeSentinel(page: Page) {
  const amount = page.getByRole('textbox', { name: 'Amount' }).first();
  await amount.fill(SENTINEL);
  await amount.press('Tab');
}

test('sends tool_key and never the typed amount once consent is given (L33 A2)', async ({
  page,
}) => {
  test.setTimeout(90_000);
  const bodies = await capture(page);
  await page.goto('/en/tools/compound-interest');
  const banner = page.getByRole('dialog');
  await banner.waitFor({ state: 'visible', timeout: 15_000 });
  await banner.getByRole('button', { name: 'Accept cookies' }).click();
  await typeSentinel(page);
  await expect
    .poll(() => bodies.some((b) => b.includes('calculator_computation_completed')), {
      timeout: 45_000,
    })
    .toBe(true);
  const sent = bodies.join('\n');
  expect(sent).toContain('"tool_key":"compound-interest"');
  expect(sent).not.toContain(SENTINEL);
});

test('sends nothing to PostHog without consent', async ({ page }) => {
  const bodies = await capture(page);
  await page.goto('/en/tools/compound-interest');
  await page.getByRole('dialog').waitFor({ state: 'visible', timeout: 15_000 });
  await typeSentinel(page);
  await page.waitForTimeout(6_000);
  expect(bodies).toEqual([]);
});
