/**
 * L33 A2 (docs #560, #568) on a production build with stub analytics keys: with consent granted, what Compound
 * Interest really sends to PostHog. A sentinel amount is typed, every request to the PostHog host is read (decoded
 * when gzip-compressed), and the computation event must carry `tool_key` and never the sentinel. Without consent,
 * nothing goes to PostHog at all. PostHog's host is routed here, so nothing leaves the machine.
 */
import { readFileSync } from 'node:fs';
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

// Calculator 12 (plan L29 §6, decision C): typed amounts stay on the page. With consent, every request the page makes
// (address and body, decoded: URL-encoding, gzip, base64), the page's address, its storage and its cookies are read
// after distinctive amounts are typed in both modes, once the events that follow the typing have gone out. A match
// allows any separator between the digits, so a leak written as 987612, 987,612, 987.612 or a URL-encoded comma is found.
const PP = (locale: string) =>
  JSON.parse(
    readFileSync(`packages/i18n/translations/${locale}/tools-payment-paths.json`, 'utf8')
  ) as Record<string, Record<string, string>>;
const SENTINELS = ['987,612', '876,523', '765,434', '543,219', '943,217', '832,106', '617,293'];
const pattern = (s: string) => new RegExp(s.replace(/\D/g, '').split('').join('\\D{0,3}'));
const decoded = (text: string) => {
  const out = [text];
  try {
    out.push(decodeURIComponent(text));
  } catch {
    /* not URL-encoded */
  }
  for (const m of text.matchAll(/data=([A-Za-z0-9+/=%_-]{16,})/g))
    try {
      out.push(Buffer.from(decodeURIComponent(m[1]), 'base64').toString('utf8'));
    } catch {
      /* not base64 */
    }
  return out.join('\n');
};

test('keeps every typed amount of Payment Paths on the page (plan L29)', async ({ page }) => {
  test.setTimeout(120_000);
  const t = PP('en');
  const posthog = await capture(page);
  const requests: string[] = [];
  page.on('request', (r) => requests.push(`${r.url()}\n${bodyOf(r)}`));
  await page.goto('/en/tools/payment-paths');
  const banner = page.getByRole('dialog');
  await banner.waitFor({ state: 'visible', timeout: 15_000 });
  await banner.getByRole('button', { name: 'Accept cookies' }).click();
  const computed = () =>
    posthog.filter((b) => b.includes('calculator_computation_completed')).length;
  const typeAll = async (fields: ReadonlyArray<readonly [string, string]>) => {
    const before = computed();
    for (const [name, value] of fields) {
      const field = page.getByRole('textbox', { name, exact: true });
      await field.fill(value);
      await field.press('Tab');
    }
    // An event that follows this typing has gone out, then one more flush window.
    await expect.poll(computed, { timeout: 45_000 }).toBeGreaterThan(before);
    await page.waitForTimeout(4_000);
  };
  await typeAll([
    [t.input.A, SENTINELS[0]],
    [t.input.P, SENTINELS[1]],
    [t.input.D, SENTINELS[2]],
    [t.input.p, SENTINELS[3]],
  ]);
  await page.getByRole('button', { name: t.mode.debt }).click();
  // An open end, so the typed balance cannot contradict the example's "settles" (that would show no result).
  await page.getByRole('radio', { name: t.debt.unknown }).check();
  await page.getByRole('button', { name: t.details.toggle }).click();
  await typeAll([
    [t.input.L, SENTINELS[4]],
    [t.input.Q, SENTINELS[5]],
    [t.details.costLater, SENTINELS[6]],
  ]);
  const sent = decoded([...requests, ...posthog].join('\n'));
  expect(sent).toContain('"tool_key":"payment-paths"');
  const stored = await page.evaluate(() =>
    JSON.stringify([{ ...localStorage }, { ...sessionStorage }, document.cookie, location.href])
  );
  const cookies = JSON.stringify(await page.context().cookies());
  for (const sentinel of SENTINELS) {
    expect(sent, sentinel).not.toMatch(pattern(sentinel));
    expect(decoded(stored), sentinel).not.toMatch(pattern(sentinel));
    expect(decoded(cookies), sentinel).not.toMatch(pattern(sentinel));
  }
});
