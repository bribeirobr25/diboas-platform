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

// Calculator 12 (plan L29 §6, decision C): typed amounts stay on the page. Every request the page makes, its address
// and body, the page's address, its storage and its cookies are read after sentinel amounts are typed, with consent.
test('keeps every typed amount of Payment Paths on the page (plan L29)', async ({ page }) => {
  test.setTimeout(90_000);
  const posthog = await capture(page);
  const requests: string[] = [];
  page.on('request', (r) => requests.push(`${r.url()}\n${bodyOf(r)}`));
  await page.goto('/en/tools/payment-paths');
  const banner = page.getByRole('dialog');
  await banner.waitFor({ state: 'visible', timeout: 15_000 });
  await banner.getByRole('button', { name: 'Accept cookies' }).click();
  const fields = [
    ['How much money is available in this example? (optional)', '987,654'],
    ['Price if paid now', '876,543'],
    ['Monthly installment amount', '7,654'],
  ] as const;
  for (const [name, value] of fields) {
    const field = page.getByRole('textbox', { name });
    await field.fill(value);
    await field.press('Tab');
  }
  await expect
    .poll(() => posthog.some((b) => b.includes('calculator_computation_completed')), {
      timeout: 45_000,
    })
    .toBe(true);
  const sent = [...requests, ...posthog].join('\n');
  expect(sent).toContain('"tool_key":"payment-paths"');
  const stored = await page.evaluate(() =>
    JSON.stringify([{ ...localStorage }, { ...sessionStorage }, document.cookie, location.href])
  );
  const cookies = JSON.stringify(await page.context().cookies());
  for (const sentinel of ['987654', '987,654', '876543', '876,543', '7654', '7,654']) {
    expect(sent, sentinel).not.toContain(sentinel);
    expect(stored, sentinel).not.toContain(sentinel);
    expect(cookies, sentinel).not.toContain(sentinel);
  }
});
