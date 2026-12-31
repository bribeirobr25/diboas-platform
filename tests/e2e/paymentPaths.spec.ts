/**
 * Calculator 12, Payment Paths (plan L29 §4 and §6), on the production build: the example in four languages, both
 * modes, an unknown and a shortfall, phones and double zoom, the keyboard, and nothing of a later feature on the page.
 * The typed amounts' privacy is checked with stub analytics keys in withdrawal/calculatorPayload.spec.ts.
 */
import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

const LOCALES = ['en', 'pt-BR', 'es', 'de'] as const;
type Catalogue = Record<string, Record<string, string>> & { disclaimer: string };
const read = (locale: string): Catalogue =>
  JSON.parse(
    readFileSync(`packages/i18n/translations/${locale}/tools-payment-paths.json`, 'utf8')
  ) as Catalogue;
const shared = (locale: string) =>
  JSON.parse(readFileSync(`packages/i18n/translations/${locale}/tools-shared.json`, 'utf8')) as {
    disclaimer: string;
  };

async function settled(page: Page) {
  await page.waitForLoadState('networkidle');
  const consent = page.getByRole('dialog');
  if (await consent.isVisible().catch(() => false))
    await consent
      .getByRole('button')
      .last()
      .click()
      .catch(() => {});
}

const cellText = async (page: Page, row: string) =>
  page
    .locator('table tr', { has: page.locator('th', { hasText: row }) })
    .locator('td')
    .allInnerTexts();

for (const locale of LOCALES) {
  test(`shows the example as two equal paths, with its own disclaimer only, in ${locale}`, async ({
    page,
  }) => {
    const t = read(locale);
    await page.goto(`/${locale}/tools/payment-paths`);
    await settled(page);
    await expect(page.locator('article h1')).toHaveText(t.hero.headline);
    const table = page.getByRole('table', { name: t.output.title });
    await expect(table).toBeVisible();
    await expect(table.getByRole('columnheader')).toHaveText([t.output.now, t.output.later]);
    // The example (docs #480): 6,000 now; 2,000 down and 10 × 450; 9,000 available.
    const today = await cellText(page, t.output.today);
    expect(today.map((x) => x.replace(/\D/g, ''))).toEqual([
      expect.stringMatching(/^6000(00)?$/),
      expect.stringMatching(/^2000(00)?$/),
    ]);
    const body = await page.locator('body').innerText();
    expect(body).toContain(t.disclaimer);
    expect(body).not.toContain(shared(locale).disclaimer.slice(0, 40));
    // Not in the page source either: the page's texts go to the browser (live check of #1205).
    expect(await page.content()).not.toContain(shared(locale).disclaimer.slice(0, 40));
    // The page's own talk, and nothing of the later features (return illustration, workbook, talk panel).
    await expect(page.locator(`article a[href="/${locale}/learn/money-paths"]`)).toHaveCount(1);
    const html = await page.content();
    expect(html).not.toMatch(/tools-payment-paths\.(return|action\.(workbook|panel|talk|edit))/);
  });
}

test('switches to a debt, keeps the currency, and marks an unknown end as unknown', async ({
  page,
}) => {
  const t = read('en');
  await page.goto('/en/tools/payment-paths');
  await settled(page);
  await page.getByLabel(t.input.currency).selectOption('GBP');
  await expect(page.getByText(t.currency.change)).toBeVisible();
  await page.getByRole('button', { name: t.mode.debt }).click();
  await expect(page.getByRole('button', { name: t.mode.debt })).toHaveAttribute(
    'aria-pressed',
    'true'
  );
  await expect(page.getByLabel(t.input.currency)).toHaveValue('GBP');
  await expect(page.getByRole('textbox', { name: t.input.L })).toHaveValue('4,000');
  expect((await cellText(page, t.output.debt)).every((x) => /^GBP\s0\.00$/.test(x))).toBe(true);
  await page.getByRole('radio', { name: t.debt.unknown }).check();
  expect((await cellText(page, t.output.debt))[1]).toBe(t.output.unknownCell);
});

test('hides old results while an amount cannot be read, and names a shortfall', async ({
  page,
}) => {
  const t = read('en');
  await page.goto('/en/tools/payment-paths');
  await settled(page);
  const payment = page.getByRole('textbox', { name: t.input.p });
  await payment.fill('4,50');
  await payment.press('Tab');
  await expect(page.getByRole('alert').filter({ hasText: '1,500' })).toBeVisible();
  await expect(page.getByRole('table')).toBeHidden();
  await payment.fill('1,000');
  await page.getByRole('textbox', { name: t.input.A }).fill('3,000');
  await expect(page.getByRole('table')).toBeVisible();
  await expect(
    page.getByText(/In month 2, this example would be short by USD\s1,000\.00/)
  ).toBeVisible();
  expect((await cellText(page, t.output.leftAtH))[1]).toBe(t.output.shortCell);
});

test('opens the details from the keyboard and needs a confirmed repeat for an unknown count', async ({
  page,
}) => {
  const t = read('en');
  await page.goto('/en/tools/payment-paths');
  await settled(page);
  const toggle = page.getByRole('button', { name: t.details.toggle });
  await toggle.focus();
  await page.keyboard.press('Enter');
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await page.getByRole('checkbox', { name: t.input.partialPeriod }).check();
  // Named at the field the comparison waits for, and in the notice where the results stand.
  await expect(page.getByText(t.errors.missing)).toHaveCount(2);
  await expect(page.getByRole('textbox', { name: t.input.H })).toHaveAttribute(
    'aria-invalid',
    'true'
  );
  await page.getByRole('textbox', { name: t.input.H }).fill('6');
  expect((await cellText(page, t.output.full))[1]).toBe(t.output.unknownCell);
  expect((await cellText(page, t.output.costThrough.replace(' {month}', '')))[1]).toBe(
    t.output.unknownCell
  );
});

for (const width of [320, 375, 1440])
  test(`fits ${width} px in German, with no scroll sideways`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/de/tools/payment-paths');
    await settled(page);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });

test('stays readable at double zoom', async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 900 });
  await page.goto('/de/tools/payment-paths');
  await settled(page);
  await page.evaluate(() => {
    document.documentElement.style.zoom = '2';
  });
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth
  );
  expect(overflow).toBeLessThanOrEqual(1);
});
