import type { Page } from '@playwright/test';
import { expect, test } from './harness';

/**
 * Practice V20 (register `5.1165`) on the production build, under the live security policy:
 * the page opens, its controls work, a goal survives a reload, and a refused country gets
 * neither the page nor its program.
 */
test.beforeAll(async ({ server }) => {
  await server.stop();
  await server.start({ PRACTICE_V20: '' });
});
test.afterAll(async ({ server }) => {
  await server.stop();
  await server.start();
});

test('a visitor creates a goal, reloads and finds it', async ({ page }) => {
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));

  // An address of the earlier app leads to V20 in the same language.
  await page.goto('/en/goals');
  await expect(page).toHaveURL(/\/en$/);
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');

  await page.getByRole('button', { name: /^plan a goal/i }).click();
  await page.locator('#label').fill('Lisbon trip');
  await page.locator('#amount').fill('5000');
  await page.locator('#m').fill('300');
  // Filled by the page itself while typing: the form's input action ran.
  await expect(page.locator('#preview')).toContainText('5,000');
  await page.locator('#app [data-click="submitGoal()"]').click();
  await expect(page.locator('#app')).toContainText('Lisbon trip');

  await page.reload();
  await page.locator('#nav [data-click^="go(\'goals\'"]').click();
  await expect(page.locator('#app')).toContainText('Lisbon trip');
  expect(problems).toEqual([]);
});

test('a refused amount says why, and the header greets by nickname', async ({ page }) => {
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
  await page.goto('/en');
  await page.getByRole('button', { name: /^plan a goal/i }).click();
  await page.locator('#label').fill('Lisbon trip');
  await page.locator('#amount').fill('500');
  await page.locator('#p').fill('20000');
  await page.locator('#m').fill('10');
  await page.locator('#app [data-click="submitGoal()"]').click();
  // The goal takes 500, which is less than the 10,000 free credits: the smaller limit is the true one.
  await expect(page.locator('.fieldErr')).toContainText('You can use up to 500 credits.');
  await page.locator('#p').fill('500');
  await page.locator('#app [data-click="submitGoal()"]').click();
  await expect(page.locator('#app h1')).toHaveText('Goal reached');

  await page.locator('#who21').click();
  await page.locator('[data-click="saveNick18()"]').waitFor();
  await page.getByLabel(/optional nickname/i).fill('<b>Ana</b>');
  await page.locator('[data-click="saveNick18()"]').click();
  await expect(page.locator('#who21')).toHaveText('Hi, <b>Ana</b>');
  // The display currency has its own action: chosen, not yet saved.
  await page.locator('[data-change="currency21(this.value)"]').selectOption('EUR');
  await expect(page.locator('#prefs21')).toContainText('Changes not saved');
  expect(problems).toEqual([]);
});

test('Home offers three ways in, and each leads somewhere', async ({ page }) => {
  await page.goto('/en');
  const ways = page.locator('#ways22 button');
  await expect(ways).toHaveCount(3);
  await page.getByRole('button', { name: /^understand my assets/i }).click();
  await expect(page.locator('#app h1')).toHaveText('Assets');
  await page.locator('#nav22-home').click();
  await page.getByRole('button', { name: /^explore possibilities/i }).click();
  await expect(page.locator('#app h1')).toHaveText('Catalogue');
});

test('the list is one ranking-free order, and two products compare from its end', async ({
  page,
}) => {
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/en');
  await page.locator('#nav22-catalog').click();
  await page.getByRole('button', { name: 'List', exact: true }).click();
  await page.locator('.head18 button').nth(1).click();
  await expect(page.locator('#app')).toContainText('Sorting is not an investment ranking.');
  // One descending order over every kind of product; a missing figure ("—") comes last.
  const figures = await page.locator('.line18 .columns18').evaluateAll((rows) =>
    rows.map((row) => {
      const text = (row.children[2] as HTMLElement).innerText;
      const figure = /-?[\d,]+(?:\.\d+)?(?=%)/.exec(text);
      return figure ? Number(figure[0].replace(/,/g, '')) : null;
    })
  );
  const known = figures.filter((v): v is number => v !== null);
  expect(known.length).toBeGreaterThan(10);
  expect(known).toEqual([...known].sort((a, b) => b - a));
  expect(figures.slice(0, known.length)).toEqual(known);

  const boxes = page.locator('.line18 input');
  await boxes.nth(1).check();
  await boxes.nth(2).check();
  await page.locator('.line18').last().scrollIntoViewIfNeeded();
  await page.locator('#compareBar22').click();
  await expect(page.locator('.cmp22')).toHaveCount(2);
  await page.goBack();
  await expect(boxes.nth(1)).toBeChecked();
  expect(problems).toEqual([]);
});

/**
 * For a third of a second after the calculator opens or closes, a click counts as the tail of a
 * double click and does nothing. A test is faster than a hand.
 */
const afterDoubleClickPause = (page: Page) => page.waitForTimeout(400);

test('a calculator of the website opens inside the emergency fund form and changes nothing', async ({
  page,
}) => {
  const problems: string[] = [];
  const asked: string[] = [];
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/de');
  // The way in is the first-goal choice; the form itself is what this test is about.
  await page.evaluate(() => (globalThis as unknown as { openForm(k: number): void }).openForm(0));
  await page.locator('#amount').fill('2700');
  await page.locator('#m').fill('270');
  const preview = await page.locator('#preview').innerText();
  page.on('request', (r) => asked.push(new URL(r.url()).pathname));

  await page.locator('#open23').click();
  const fields = page.locator('#host23 input');
  await expect(fields).toHaveCount(3);
  expect(asked).toEqual(['/practice-v20/tools.js']);
  await fields.nth(0).fill('2.700');
  await fields.nth(1).fill('270');
  await expect(page.locator('#host23')).toContainText('Ziel: 16.200');
  // The field in use stays in sight, above the bottom menu.
  const field = (await fields.nth(1).boundingBox())!;
  expect(field.y).toBeGreaterThan(0);
  expect(field.y + field.height).toBeLessThan((await page.locator('#nav').boundingBox())!.y);
  expect(await page.locator('#preview').innerText()).toBe(preview);

  await afterDoubleClickPause(page);
  await page.locator('[data-click="end23()"]').click();
  await expect(page.locator('#panel23')).toBeHidden();
  await expect(page.locator('#open23')).toBeFocused();
  await afterDoubleClickPause(page);
  await page.locator('#app [data-click="submitGoal()"]').click();
  await expect(page.locator('#editor')).toHaveCount(0);
  expect(asked).toHaveLength(1);
  expect(problems).toEqual([]);
});

test('a calculator that does not load leaves the form as it was and offers another try', async ({
  page,
}) => {
  await page.route('**/practice-v20/tools.js', (route) => route.abort());
  await page.goto('/en');
  await page.evaluate(() => (globalThis as unknown as { openForm(k: number): void }).openForm(0));
  await page.locator('#amount').fill('2700');
  await page.locator('#m').fill('270');
  await page.locator('#open23').click();
  const message = page.locator('#wait23[role="alert"]');
  await expect(message).toContainText('Your work on this page is unchanged');
  await expect(message.locator('a')).toHaveAttribute(
    'href',
    'https://diboas.com/en/tools/emergency-fund'
  );
  await expect(page.locator('#amount')).toHaveValue('2700');
  await page.unroute('**/practice-v20/tools.js');
  await afterDoubleClickPause(page);
  await message.locator('button').click();
  await expect(page.locator('#host23 input')).toHaveCount(3);
  await expect(message).toHaveCount(0);
});

test('a double click on the calculator never presses what lies underneath', async ({ page }) => {
  await page.goto('/en');
  await page.evaluate(() => (globalThis as unknown as { openForm(k: number): void }).openForm(0));
  await page.locator('#amount').fill('2700');
  await page.locator('#m').fill('270');
  await page.locator('#open23').dblclick();
  await expect(page.locator('#host23 input')).toHaveCount(3);
  await afterDoubleClickPause(page);
  await page.locator('[data-click="end23()"]').click();
  // Closing moves the page. The second click of the pair lands on "Save".
  const save = page.locator('#app [data-click="submitGoal()"]');
  await save.scrollIntoViewIfNeeded();
  const box = (await save.boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2, { clickCount: 2 });
  await expect(page.locator('#editor')).toHaveCount(1);
  await expect(page.locator('#amount')).toHaveValue('2700');
  // A click of its own still saves.
  await afterDoubleClickPause(page);
  await save.click();
  await expect(page.locator('#editor')).toHaveCount(0);
});

test('the calculator fits a small phone with text at twice the size', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 844 });
  await page.goto('/de');
  await page.evaluate(() => {
    document.documentElement.style.fontSize = '32px';
    (globalThis as unknown as { openForm(k: number): void }).openForm(0);
  });
  await page.locator('#amount').fill('2700');
  await page.locator('#m').fill('270');
  await page.locator('#open23').click();
  const field = page.locator('#host23 input').first();
  await expect(field).toHaveCSS('font-size', '32px');
  const box = (await field.boundingBox())!;
  expect(box.x + box.width).toBeLessThanOrEqual(320);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test('rising prices: the second calculator opens in the form of a new own goal only', async ({
  page,
}) => {
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/es');
  const openForm = (kind: number, id?: string) =>
    page.evaluate(
      ([k, i]) =>
        (globalThis as unknown as { openForm(k: number, i?: string): void }).openForm(
          k as number,
          i as string | undefined
        ),
      [kind, id] as const
    );
  await openForm(2);
  await page.locator('#label').fill('Bicicleta');
  await page.locator('#amount').fill('2700');
  await page.locator('#m').fill('270');
  const preview = await page.locator('#preview').innerText();
  await page.locator('#open23').click();
  const fields = page.locator('#host23 input');
  await expect(fields).toHaveCount(2);
  await fields.nth(0).fill('2.700');
  await fields.nth(1).fill('10');
  await expect(page.locator('#host23')).toContainText('4035');
  await afterDoubleClickPause(page);
  await page.locator('#host23').getByRole('button', { name: 'Brasil (BRL)' }).click();
  await expect(page.locator('#host23')).toContainText('media de 5 años en Brasil');
  // High contrast drops shadows and backgrounds: the chosen country keeps a border.
  await page.emulateMedia({ forcedColors: 'active' });
  const chosen = page.locator('#host23 [aria-pressed="true"]');
  await expect(chosen).toHaveText('Brasil (BRL)');
  await expect(chosen).toHaveCSS('border-top-width', '2px');
  await page.emulateMedia({ forcedColors: null });
  expect(await page.locator('#preview').innerText()).toBe(preview);
  await expect(page.locator('#amount')).toHaveValue('2700');

  await afterDoubleClickPause(page);
  await page.locator('#app [data-click="submitGoal()"]').click();
  await expect(page.locator('#editor')).toHaveCount(0);
  await expect(page.locator('#host23')).toHaveCount(0);
  expect(problems).toEqual([]);
});

test('rising prices: the calculator begins with the chosen market, not with the language', async ({
  page,
}) => {
  const elsewhere = 'gelten nicht für den Markt, den du gewählt hast';
  for (const [market, currency] of [
    ['BR', '(BRL)'],
    ['US', '(USD)'],
    ['ES', 'Spanien (EUR)'],
    ['DE', 'Deutschland (EUR)'],
    // A market the calculator has no figures for: the language's own country, and a sentence that says so.
    ['MX', 'Deutschland (EUR)'],
  ] as const) {
    await page.goto(`/de?market=${market}`);
    await page.evaluate(() => (globalThis as unknown as { openForm(k: number): void }).openForm(2));
    await page.locator('#open23').click();
    await expect(page.locator('#host23 [aria-pressed="true"]')).toContainText(currency);
    const note = page.locator('.note23');
    if (market === 'MX') await expect(note).toContainText(elsewhere);
    else await expect(note).not.toContainText(elsewhere);
  }
});

test('Money Jobs opens in the form of a new 10% rule and leaves the rule as it was', async ({
  page,
}) => {
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/pt-BR');
  const openForm = (id?: string) =>
    page.evaluate(
      (i) =>
        (globalThis as unknown as { openForm(k: number, i?: string): void }).openForm(
          1,
          i ?? undefined
        ),
      id
    );
  await openForm();
  await page.locator('#amount').fill('2700');
  await expect(page.locator('#m')).toHaveValue('270');
  const preview = await page.locator('#preview').innerText();
  await page.locator('#open23').click();
  const panel = page.locator('#host23');
  await expect(panel.locator('input')).toHaveCount(4);
  await panel.getByRole('textbox').nth(0).fill('2.000');
  await panel.getByRole('textbox').nth(1).fill('1.300');
  await expect(panel).toContainText('Sobra após as despesas essenciais');
  await expect(panel).toContainText('R$ 700');
  // Only a finger's width for the slider, and a line that is heard but not seen.
  expect((await panel.getByRole('slider').boundingBox())!.height).toBeGreaterThanOrEqual(44);
  const heard = (await panel.locator('.sr-only').boundingBox())!;
  expect(Math.max(heard.width, heard.height)).toBeLessThanOrEqual(1);
  await expect(page.locator('#amount')).toHaveValue('2700');
  await expect(page.locator('#m')).toHaveValue('270');
  expect(await page.locator('#preview').innerText()).toBe(preview);

  await afterDoubleClickPause(page);
  await page.locator('#app [data-click="submitGoal()"]').click();
  await expect(page.locator('#editor')).toHaveCount(0);
  // Not when the rule is changed later.
  const id = await page.evaluate(() => {
    const g = globalThis as unknown as {
      get(key: string, none: unknown[]): { id: string; k: number }[];
      root(): string;
    };
    return g.get(`${g.root()}goals`, []).find((goal) => goal.k === 1)?.id;
  });
  expect(id).toBeTruthy();
  await openForm(id);
  await expect(page.locator('#m')).toHaveValue('270');
  await expect(page.locator('#open23')).toHaveCount(0);
  expect(problems).toEqual([]);
});

test('the language of the address is the language of the page', async ({ browser, server }) => {
  for (const lang of ['pt-BR', 'es', 'de']) {
    const context = await browser.newContext({ locale: 'en-US' });
    const page = await context.newPage();
    await page.goto(`${server.origin}/${lang}`);
    await expect(page.locator('html')).toHaveAttribute('lang', lang);
    await context.close();
  }
});

test('delivery: headers, caching and the refused countries', async ({ request }) => {
  const page = await request.get('/en');
  expect(page.status()).toBe(200);
  expect(page.headers()['cache-control']).toContain('no-store');
  expect(page.headers()['x-robots-tag']).toContain('noindex');
  expect(page.headers()['content-security-policy']).not.toContain("script-src 'self' 'unsafe");
  const program =
    /src="(\/practice-v20\/app\.[0-9a-f]{16}\.js)"/.exec(await page.text())?.[1] ?? '';

  const file = await request.get(program);
  expect(file.status()).toBe(200);
  expect(file.headers()['cache-control']).toContain('immutable');
  expect((await request.get('/practice-v20/index.html')).status()).toBe(404);
  const tools = await request.get('/practice-v20/tools.js');
  expect(tools.status()).toBe(200);
  expect(tools.headers()['cache-control']).toContain('must-revalidate');

  for (const path of ['/en', program, '/practice-v20/tools.js']) {
    const refused = await request.get(path, { headers: { 'x-vercel-ip-country': 'CN' } });
    expect(refused.status(), path).toBe(451);
    expect(refused.headers()['cache-control'] ?? '', path).not.toContain('immutable');
  }
});
