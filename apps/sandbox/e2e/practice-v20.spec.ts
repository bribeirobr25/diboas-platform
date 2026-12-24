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

  for (const path of ['/en', program]) {
    const refused = await request.get(path, { headers: { 'x-vercel-ip-country': 'CN' } });
    expect(refused.status(), path).toBe(451);
    expect(refused.headers()['cache-control'] ?? '', path).not.toContain('immutable');
  }
});
