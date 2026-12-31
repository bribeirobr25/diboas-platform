/**
 * WITHDRAW-1 (e2e) · Decline really stops GA4 and PostHog (market clean-up W-D1, spec §3.7).
 *
 * Runs only as the `withdrawal` project (`E2E_WITHDRAWAL=1`), against a build with stub analytics
 * keys: GA's and PostHog's hosts are routed here, so nothing leaves the machine. A `_ga` cookie is
 * planted before the Decline. "Cookie settings" lives on the cookie policy page, which the footer's
 * "Cookies" link opens (P19 B3, DR-2026-12-16 answer 3). Two paths: Accept on the home page, then
 * the footer's "Cookies" link and Decline from the policy's button, in one browsing session; and
 * Accept on the policy page → reload (consent present at load) → Decline. After the Decline:
 * GA4's `ga-disable-<ID>` flag is set, no `_ga*` cookie is left, and PostHog keeps no
 * `ph_*_posthog` item in cookies or storage.
 */
import { expect, test, type Page } from '@playwright/test';

const GA_ID = 'G-E2ESTUB1';

test.beforeEach(async ({ page }) => {
  await page.route(/googletagmanager\.com|google-analytics\.com/, (route) =>
    route.fulfill({ status: 200, contentType: 'application/javascript', body: '' })
  );
  await page.route(/posthog\.com/, (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: '{}' })
  );
});

async function accept(page: Page) {
  const banner = page.getByRole('dialog');
  await banner.waitFor({ state: 'visible', timeout: 15_000 });
  await banner.getByRole('button', { name: 'Accept cookies' }).click();
  await expect(banner).toBeHidden();
}

async function declineFromSettings(page: Page) {
  const settings = page.locator('#your-choices').getByRole('button', { name: 'Cookie settings' });
  await expect(settings).toHaveCount(1);
  await settings.click();
  const banner = page.getByRole('dialog');
  await expect(banner).toBeVisible();
  await banner.getByRole('button', { name: 'Decline cookies' }).click();
  await expect(banner).toBeHidden();
}

async function expectStopped(page: Page) {
  await expect
    .poll(() => page.evaluate((id) => (window as never)[`ga-disable-${id}`], GA_ID))
    .toBe(true);
  const cookies = await page.context().cookies();
  expect(cookies.filter((c) => /^_ga(_|$)/.test(c.name)).map((c) => c.name)).toEqual([]);
  expect(cookies.filter((c) => /^ph_.*_posthog$/.test(c.name)).map((c) => c.name)).toEqual([]);
  const stored = await page.evaluate(() => [
    ...Object.keys(window.localStorage),
    ...Object.keys(window.sessionStorage),
  ]);
  expect(stored.filter((k) => /^ph_.*_posthog$/.test(k))).toEqual([]);
}

/** The positive control: PostHog really started (it stored its state) before the Decline. */
async function expectPostHogStarted(page: Page) {
  await expect
    .poll(async () => {
      const cookies = (await page.context().cookies()).map((c) => c.name);
      const stored = await page.evaluate(() => Object.keys(window.localStorage));
      return [...cookies, ...stored].some((k) => /^ph_.*_posthog$/.test(k));
    })
    .toBe(true);
}

async function plantGaCookie(page: Page) {
  const { hostname } = new URL(page.url());
  await page.context().addCookies([
    { name: '_ga', value: 'GA1.1.123.456', domain: hostname, path: '/' },
    { name: `_ga_${GA_ID.slice(2)}`, value: 'GS1.1.1', domain: hostname, path: '/' },
  ]);
}

test('Accept, then Decline from "Cookie settings", stops GA4 and PostHog', async ({ page }) => {
  await page.goto('/en');
  await accept(page);
  await expectPostHogStarted(page);
  await plantGaCookie(page);
  await page.locator('footer').getByRole('link', { name: 'Cookies', exact: true }).click();
  await expect(page).toHaveURL(/\/en\/legal\/cookies$/);
  await declineFromSettings(page);
  await expectStopped(page);
});

test('Accept, reload, then Decline stops them too (consent present at load)', async ({ page }) => {
  await page.goto('/en/legal/cookies');
  await accept(page);
  await page.reload();
  await expectPostHogStarted(page);
  await plantGaCookie(page);
  await declineFromSettings(page);
  await expectStopped(page);
});

/**
 * The workbook's download (docs #427): the press reaches the analytics SDK only after Accept. Here, because this is the only
 * build with analytics keys; in the others nothing is ever sent, so a test there would prove nothing.
 */
const DOWNLOAD_EVENT = 'tools_resource_download_clicked';

async function pressDownload(page: Page) {
  await Promise.all([page.waitForEvent('download'), page.locator('a[download]').first().click()]);
  // The service sends its queue when the page is left.
  await page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
}

const sentDownloads = (page: Page) =>
  page.evaluate(
    (name) =>
      (((window as never)['dataLayer'] ?? []) as ArrayLike<unknown>[])
        .filter((entry) => entry[0] === 'event' && entry[1] === name)
        .map((entry) => entry[2] as Record<string, unknown>),
    DOWNLOAD_EVENT
  );

test('a workbook download is reported after Accept, with the file and nothing personal', async ({
  page,
}) => {
  await page.goto('/de/tools/resources/adelaide-money-workbook');
  const banner = page.getByRole('dialog');
  await banner.getByRole('button').last().click();
  await expect(banner).toBeHidden();
  await expectPostHogStarted(page);
  await pressDownload(page);
  await expect.poll(async () => (await sentDownloads(page)).length).toBe(1);
  const [sent] = await sentDownloads(page);
  expect(sent).toMatchObject({
    resource: 'adelaide-money-workbook',
    resource_language: 'de',
    variant: 'digital',
  });
  // Every field, so that one added anywhere on the way is noticed.
  expect(Object.keys(sent).sort()).toEqual([
    'language',
    'locale',
    'resource',
    'resource_language',
    'user_agent',
    'variant',
    'viewport',
  ]);
});

test('a download from the third workbook names that workbook, and nothing personal', async ({
  page,
}) => {
  await page.goto('/de/tools/resources/one-amount-different-paths');
  const banner = page.getByRole('dialog');
  await banner.getByRole('button').last().click();
  await expect(banner).toBeHidden();
  await expectPostHogStarted(page);
  await pressDownload(page);
  await expect.poll(async () => (await sentDownloads(page)).length).toBe(1);
  const [sent] = await sentDownloads(page);
  expect(sent).toMatchObject({
    resource: 'one-amount-different-paths',
    resource_language: 'de',
    variant: 'digital',
  });
  expect(Object.keys(sent).sort()).toEqual([
    'language',
    'locale',
    'resource',
    'resource_language',
    'user_agent',
    'variant',
    'viewport',
  ]);
});

test('a download from the second workbook names that workbook, and nothing personal', async ({
  page,
}) => {
  await page.goto('/es/tools/resources/where-could-this-money-come-from');
  const banner = page.getByRole('dialog');
  await banner.getByRole('button').last().click();
  await expect(banner).toBeHidden();
  await expectPostHogStarted(page);
  await pressDownload(page);
  await expect.poll(async () => (await sentDownloads(page)).length).toBe(1);
  const [sent] = await sentDownloads(page);
  expect(sent).toMatchObject({
    resource: 'where-could-this-money-come-from',
    resource_language: 'es',
    variant: 'digital',
  });
  expect(Object.keys(sent).sort()).toEqual([
    'language',
    'locale',
    'resource',
    'resource_language',
    'user_agent',
    'variant',
    'viewport',
  ]);
});

test('a workbook download is not reported after Decline', async ({ page }) => {
  const toPostHog: string[] = [];
  page.on('request', (req) => {
    if (/posthog\.com/.test(req.url())) toPostHog.push(req.url());
  });
  await page.goto('/en/tools/resources/adelaide-money-workbook');
  await page.getByRole('dialog').getByRole('button', { name: 'Decline cookies' }).click();
  await pressDownload(page);
  await page.waitForTimeout(500);
  expect(await sentDownloads(page)).toEqual([]);
  expect(toPostHog).toEqual([]);
});
