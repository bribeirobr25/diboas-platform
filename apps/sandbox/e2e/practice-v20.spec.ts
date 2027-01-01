import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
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
  // the three primary ways in (V23 adds two secondary rows in their own group below the third, practice-v23.spec.ts)
  const ways = page.locator('#ways22 button[id^="way22-"]');
  await expect(ways).toHaveCount(3);
  await expect(page.locator('#ways22 .exw22 button')).toHaveCount(2);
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

/* The page's own globals (a classic script's top-level names), used inside `page.evaluate`. */
declare const H: any,
  pref: any,
  findM: any,
  go: any,
  item: any,
  openForm: any,
  R: any,
  list18: any,
  country: any,
  period: any,
  patch18: any;
declare let M: any;

/**
 * Plan P35 (docs #457, approved 2026-12-29): checks 7–12 of its §9 and the empty state of D5, on
 * the production build. The expected colours are the plan's, written here, not read from the page.
 */
const P35_GROUPS: Record<string, [string, string]> = {
  sovereign: ['#137090', '#d3effe'],
  bank: ['#56679d', '#e7eafd'],
  fund_etf: ['#9b5721', '#ffe6d7'],
  real_estate: ['#696c0f', '#f0ecc9'],
  equity: ['#994d92', '#fde4f9'],
  metal: ['#5d5247', '#ece7df'],
  crypto: ['#8f4f5e', '#f8e3e7'],
  defi: ['#3c5a66', '#dde8ec'],
};
const P35_PATHS: Record<string, [string, string]> = {
  1: ['#162826', '#ece7df'],
  3: ['#9a3f2c', '#fbe3dc'],
  2: ['#083f3d', '#f7f8f4'],
};
/** Each group's icon, written here: V20.5's drawing for seven, the candlesticks for stocks. */
const P35_ICONS: Record<string, string> = {
  sovereign: 'M2 9l10-6 10 6H2m3 3v6m7-6v6m7-6v6M2 21h20',
  bank: 'M11 17h3v2a1 1 0 0 0 1 1h2a1 1 0 0 0 1-1v-3a3.16 3.16 0 0 0 2-2h1a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1h-1a5 5 0 0 0-2-4V3a4 4 0 0 0-3.2 1.6l-.3.4H11a6 6 0 0 0-6 6v1a5 5 0 0 0 2 4v3a1 1 0 0 0 1 1h2a1 1 0 0 0 1-1zM16 10h.01M2 8v1a2 2 0 0 0 2 2h1',
  fund_etf: 'M3 7l9-4 9 4-9 4zM3 12l9 4 9-4M3 17l9 4 9-4',
  real_estate: 'M3 21V4h11v17m0-12h7v13H2M7 8h3m-3 4h3m-3 4h3',
  equity: 'M9 5v4M9 15v4M15 5v3M15 16v3M7 9h4v6H7zM13 8h4v8h-4z',
  metal: 'M2 18l4-10h12l4 10zM6 8l5 4h9m-9 0-2 6',
  crypto: 'M12 2a10 10 0 1 1-.01 0M9 7h4a2.5 2.5 0 0 1 0 5H9h5a2.5 2.5 0 0 1 0 5H9zm2-2v2m0 10v2',
  defi: 'M15 5a3 3 0 1 1-6 0 3 3 0 1 1 6 0M8 18a3 3 0 1 1-6 0 3 3 0 1 1 6 0M22 18a3 3 0 1 1-6 0 3 3 0 1 1 6 0M10.6 7.7 6.5 15.4M13.4 7.7l4.1 7.7M8 18h8',
};
/** The 40 market/group pairs with no product, written independently of the program (unit test D5). */
const P35_EMPTY_PAIRS = (
  JSON.parse(
    readFileSync(join(__dirname, '../src/__tests__/practiceV20.p35-empty.json'), 'utf8')
  ) as { pairs: string[] }
).pairs;
const rgb = (hex: string) =>
  `rgb(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(', ')})`;
const C_PALETTE = ['#326359', '#e7efe4'] as const;
type PaletteVersion = 'P35 historical' | 'C current';
const paletteGroup = (version: PaletteVersion, group: string) =>
  (version === 'P35 historical' ? P35_GROUPS[group] : C_PALETTE).map(rgb);
/** Rebuild the exact previous release; original P35 visual assertions run on its actual bytes. */
async function serveP35Baseline(page: Page) {
  const dir = join(__dirname, '../public/practice-v20');
  const app = readdirSync(dir).find((f) => /^app\.[0-9a-f]{16}\.js$/.test(f)) ?? '';
  const fixture = JSON.parse(
    readFileSync(join(__dirname, '../src/__tests__/practiceV20.v24.json'), 'utf8')
  ) as {
    v231: { page: string; program: string };
    page: [string, string][];
    program: [string, string][];
  };
  const undo = (text: string, pairs: [string, string][]) =>
    pairs.reduce((out, [now, was]) => {
      if (out.split(now).length !== 2) throw new Error('Visual undo pair is not unique');
      return out.replace(now, () => was);
    }, text);
  const oldApp = 'app.dbb712badb8432b7.js';
  const program = undo(readFileSync(join(dir, app), 'utf8'), fixture.program);
  const html = undo(readFileSync(join(dir, 'index.html'), 'utf8'), fixture.page).replace(
    `/practice-v20/${app}`,
    `/practice-v20/${oldApp}`
  );
  expect(createHash('sha256').update(program).digest('hex')).toBe(fixture.v231.program);
  expect(createHash('sha256').update(html).digest('hex')).toBe(fixture.v231.page);
  await page
    .context()
    .route(/\/practice-v20\/app\.dbb712badb8432b7\.js$/, (route) =>
      route.fulfill({ body: program, contentType: 'text/javascript' })
    );
  await page.context().route(/\/(en|pt-BR|es|de)(\?.*)?$/, async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, body: html });
  });
}

const CROWN_V205 =
  'M0 4Q-43-4-55 27Q-27 4 0 9Q-19 18-21 44Q-9 22 3 8Q31 12 48 34Q39 9 10 4Q32-4 60 5Q42-13 9 0Q24-22 46-23Q20-31 2-3Q-11-30-38-27Q-20-22-5-3Q-39-21-60-6Q-30-11 0 4';

/** The catalogue of one market, drawn by the page itself; each card with its id and colours. */
async function catalogueCards(page: Page, market: string) {
  return page.evaluate((m) => {
    pref.k = m;
    M = findM(m);
    go('catalog', { global: true });
    return [...document.querySelectorAll<HTMLElement>('.grid button.item')].map((x) => {
      const chip = x.querySelector('.chip') as HTMLElement;
      const cs = getComputedStyle(chip);
      return {
        k: x.dataset.group ?? '',
        // The group the card opens: its true id, whatever the card claims.
        opens: /k:'([a-z_]+)'/.exec(x.dataset.click ?? '')?.[1] ?? '',
        fg: cs.color,
        bg: cs.backgroundColor,
        d: chip.querySelector('path')?.getAttribute('d') ?? '',
        small: x.querySelector('small')?.textContent ?? '',
      };
    });
  }, market);
}

for (const paletteVersion of ['P35 historical', 'C current'] as const) {
  test(`${paletteVersion} · P35 · goal chips keep their colours; the paths have their accents and the focus ring`, async ({
    page,
  }) => {
    if (paletteVersion === 'P35 historical') await serveP35Baseline(page);
    for (const width of [1440, 320]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto('/en');
      // Check 7: V20.5's goal identities, and tone0 (the legacy Lisbon goal), drawn by the page's own item().
      const chips = await page
        .locator('#goals22 .chip')
        .evaluateAll((all) =>
          all.map((c) => `${getComputedStyle(c).color}|${getComputedStyle(c).backgroundColor}`)
        );
      if (paletteVersion === 'P35 historical') {
        expect(chips).toContain(`${rgb('#006b60')}|${rgb('#dff3ea')}`);
        expect(chips).toContain(`${rgb('#995605')}|${rgb('#ffefd6')}`);
      } else {
        expect(chips.length).toBeGreaterThanOrEqual(2);
        expect(chips.every((chip) => chip === `${rgb(C_PALETTE[0])}|${rgb(C_PALETTE[1])}`)).toBe(
          true
        );
      }
      const tone0 = await page.evaluate(() => {
        const box = document.createElement('div');
        box.innerHTML = item('Lisboa', '1', 'history.back()', 0);
        document.getElementById('app')?.append(box);
        const cs = getComputedStyle(box.querySelector('.chip') as HTMLElement);
        const out = `${cs.color}|${cs.backgroundColor}|${box.querySelector('[data-group]') === null}`;
        box.remove();
        return out;
      });
      expect(tone0).toBe(
        paletteVersion === 'P35 historical'
          ? `${rgb('#6b34b9')}|${rgb('#efe5ff')}|true`
          : `${rgb(C_PALETTE[0])}|${rgb(C_PALETTE[1])}|true`
      );
      // Check 3 and §5: each path its accent; the Explore chip its ring.
      for (const [i, [fg, bg]] of Object.entries(P35_PATHS)) {
        const chip = page.locator(`#way22-${i} .chip`);
        await expect(chip).toHaveCSS(
          'color',
          rgb(paletteVersion === 'P35 historical' ? fg : C_PALETTE[0])
        );
        await expect(chip).toHaveCSS(
          'background-color',
          rgb(paletteVersion === 'P35 historical' ? bg : C_PALETTE[1])
        );
      }
      await expect(page.locator('#way22-2 .chip')).toHaveCSS('box-shadow', /inset/);
      // Check 11: the keyboard ring on a path card.
      await page.locator('#way22-1').focus();
      await expect(page.locator('#way22-1')).toHaveCSS('outline-style', 'solid');
      await expect(page.locator('#way22-1')).toHaveCSS('outline-width', '3px');
    }
  });
}

for (const paletteVersion of ['P35 historical', 'C current'] as const) {
  test(`${paletteVersion} · P35 · each catalogue card takes its group id’s colours, in any order and any market`, async ({
    page,
  }) => {
    if (paletteVersion === 'P35 historical') await serveP35Baseline(page);
    await page.goto('/en');
    for (const market of ['BR', 'CL']) {
      const cards = await catalogueCards(page, market);
      expect(cards.map((c) => c.k)).toEqual(Object.keys(P35_GROUPS));
      expect(cards.map((c) => c.opens)).toEqual(Object.keys(P35_GROUPS));
      for (const c of cards) {
        expect([c.fg, c.bg], `${market} ${c.k}`).toEqual(paletteGroup(paletteVersion, c.k));
      }
      for (const c of cards) expect(c.d, `${market} ${c.k} icon`).toBe(P35_ICONS[c.k]);
    }
    // A real click on every card opens that card's own group (an empty one says so after the click).
    for (const market of ['BR', 'CL']) {
      for (let i = 0; i < 8; i++) {
        const cards = await catalogueCards(page, market);
        await page.locator('.grid button.item').nth(i).click();
        const state = await page.evaluate(() => ({
          s: R.s,
          k: R.k,
          text: document.getElementById('app')?.innerText ?? '',
        }));
        expect(state.s, `${market} card ${i}`).toBe('group');
        expect(state.k, `${market} card ${i}`).toBe(cards[i].k);
        if (P35_EMPTY_PAIRS.includes(`${market}:${cards[i].k}`))
          expect(state.text, `${market} ${cards[i].k}`).toContain(
            ': there are no products in this group yet.'
          );
      }
    }
    // Check 8 and check 1: reversed and filtered orders keep each id's colours (a lookup by place fails here).
    for (const mode of ['reverse', 'filter']) {
      const cards = await page.evaluate((mode) => {
        const order = [...H.categoryOrder];
        const next =
          mode === 'reverse' ? [...order].reverse() : order.filter((_: string, i: number) => i % 2);
        H.categoryOrder.splice(0, order.length, ...next);
        pref.k = 'BR';
        M = findM('BR');
        go('catalog', { global: true });
        const out = [...document.querySelectorAll<HTMLElement>('.grid button.item')].map((x) => {
          const cs = getComputedStyle(x.querySelector('.chip') as HTMLElement);
          const opens = /k:'([a-z_]+)'/.exec(x.dataset.click ?? '')?.[1] ?? '';
          return { k: x.dataset.group ?? '', opens, fg: cs.color, bg: cs.backgroundColor };
        });
        H.categoryOrder.splice(0, H.categoryOrder.length, ...order);
        return out;
      }, mode);
      expect(cards).toHaveLength(mode === 'reverse' ? 8 : 4);
      for (const c of cards) {
        expect(c.k, `${mode} ${c.opens}`).toBe(c.opens);
        expect([c.fg, c.bg], `${mode} ${c.opens}`).toEqual(paletteGroup(paletteVersion, c.opens));
      }
    }
    // Check 11: the keyboard ring on a group card.
    await catalogueCards(page, 'BR');
    await page.locator('.grid button.item').first().focus();
    await expect(page.locator('.grid button.item').first()).toHaveCSS('outline-width', '3px');
  });
}

test('P35 · the palm’s crown is 0.8 times as wide; trunk, sun, card and text do not move', async ({
  page,
}) => {
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(e.message));
  for (const width of [1440, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 700 });
    await page.goto('/en');
    // V20.5's crown is put back for a moment, so both drawings are measured in the same page.
    const geo = await page.evaluate((v205) => {
      const fg = document.querySelectorAll('.hero svg')[1] as SVGSVGElement;
      const [trunk, crown] = [...fg.querySelectorAll('g path')] as SVGPathElement[];
      const box = (e: Element) => {
        const r = e.getBoundingClientRect();
        return [r.x, r.y, r.width, r.height].map((v) => +v.toFixed(2));
      };
      const g = fg.querySelector('g') as SVGGElement;
      const all = () => ({
        trunk: box(trunk),
        crown: box(crown),
        sun: box(fg.querySelector('circle') as Element),
        card: box(document.querySelector('.hero') as Element),
        text: box(document.querySelector('.hero strong') as Element),
        scale: [g.getScreenCTM()?.a, g.getScreenCTM()?.d].map((v) => +(v ?? 0).toFixed(4)),
      });
      const now = all();
      const d = crown.getAttribute('d') ?? '';
      crown.setAttribute('d', v205);
      const before = all();
      crown.setAttribute('d', d);
      return { now, before };
    }, CROWN_V205);
    for (const k of ['trunk', 'sun', 'card', 'text', 'scale'] as const)
      expect(geo.now[k], `${width} ${k}`).toEqual(geo.before[k]);
    expect(
      Math.abs(geo.now.crown[2] - 0.8 * geo.before.crown[2]),
      `${width} width`
    ).toBeLessThanOrEqual(0.6);
    expect(Math.abs(geo.now.crown[3] - geo.before.crown[3]), `${width} height`).toBeLessThanOrEqual(
      0.01
    );
  }
  expect(problems).toEqual([]);
});

test('P35 · a legacy Lisbon goal, read from storage, shows the new crown in its picture', async ({
  browser,
  server,
}) => {
  const context = await browser.newContext({ baseURL: server.origin });
  const page = await context.newPage();
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(e.message));
  // As an early V20 saved it: id "lisboa", no create event, 500 credits already saved.
  const lisboa = {
    currency: 'BRL',
    original: 0,
    income: 500000,
    byDate: false,
    manual: true,
    saved: false,
    start: 24324,
    id: 'lisboa',
    name: 'Lisboa',
    k: 2,
    n: 12,
    p: 50000,
    initial: 0,
    m: 30000,
    target: 500000,
    rev: 0,
    day: 5,
    from: 24324,
    events: [],
  };
  await page.addInitScript((g) => {
    if (!sessionStorage.getItem('seeded')) {
      localStorage.setItem('db191:v1:first:BRL:goals', JSON.stringify([g]));
      sessionStorage.setItem('seeded', '1');
    }
  }, lisboa);
  await page.goto('/en');
  await expect(page.locator('#app')).toContainText('Lisboa');
  const picture = await page.evaluate(() => {
    openForm(2, 'lisboa');
    const art = document.querySelector('#art .art');
    return {
      coast: art?.classList.contains('coast'),
      crown: art?.querySelectorAll('g path')[1]?.getAttribute('d'),
    };
  });
  expect(picture.coast).toBe(true);
  expect(picture.crown).toBe(
    'M0 4Q-34.4-4-44 27Q-21.6 4 0 9Q-15.2 18-16.8 44Q-7.2 22 2.4 8Q24.8 12 38.4 34Q31.2 9 8 4Q25.6-4 48 5Q33.6-13 7.2 0Q19.2-22 36.8-23Q16-31 1.6-3Q-8.8-30-30.4-27Q-16-22-4-3Q-31.2-21-48-6Q-24-11 0 4'
  );
  expect(problems).toEqual([]);
  await context.close();
});

test('P35 · in forced colours every icon follows the text colour; five destinations since increment 5 (P38)', async ({
  browser,
  server,
}) => {
  const context = await browser.newContext({ forcedColors: 'active', baseURL: server.origin });
  const page = await context.newPage();
  await page.goto('/en');
  await expect(page.locator('#nav button')).toHaveCount(5);
  const follows = (all: Element[]) =>
    all.map((v) => getComputedStyle(v).stroke === getComputedStyle(v).color);
  // Home: three path icons and five destinations.
  const home = await page.locator('#ways22 .chip svg, #nav svg').evaluateAll(follows);
  expect(home.length).toBe(8);
  expect(home.every(Boolean)).toBe(true);
  await catalogueCards(page, 'BR');
  const icons = await page.locator('.grid .chip svg, #nav svg').evaluateAll(follows);
  expect(icons.length).toBe(13); // eight groups and five destinations
  expect(icons.every(Boolean)).toBe(true);
  await context.close();
});

const P35_EMPTY: Record<string, [card: string, sentence: string, old: string, none: string]> = {
  'pt-BR': [
    'Ainda sem produtos',
    '{c}: ainda não há produtos deste grupo.',
    'Nenhum resultado neste grupo.',
    'Nenhum resultado',
  ],
  en: [
    'No products yet',
    '{c}: there are no products in this group yet.',
    'No results in this group.',
    'No results',
  ],
  es: [
    'Aún sin productos',
    '{c}: aún no hay productos de este grupo.',
    'Sin resultados en este grupo.',
    'Sin resultados',
  ],
  de: [
    'Noch keine Produkte',
    '{c}: In dieser Gruppe gibt es noch keine Produkte.',
    'Keine Treffer in dieser Gruppe.',
    'Keine Treffer',
  ],
};

for (const paletteVersion of ['P35 historical', 'C current'] as const) {
  test(`${paletteVersion} · P35 D5 · every market and language: eight groups, and an empty one says so plainly`, async ({
    page,
  }) => {
    if (paletteVersion === 'P35 historical') await serveP35Baseline(page);
    test.setTimeout(240_000);
    let empties = 0;
    for (const [locale, [card, sentence, old, none]] of Object.entries(P35_EMPTY)) {
      const emptyHere: string[] = [];
      await page.goto(`/${locale}`);
      const markets = await page.evaluate(() => {
        return [...new Set(H.history.map((x: { market: string }) => x.market))] as string[];
      });
      expect(markets.length).toBeGreaterThanOrEqual(20);
      for (const market of markets) {
        const cards = await catalogueCards(page, market);
        const facts = await page.evaluate((m) => {
          const counts = Object.fromEntries(
            H.categoryOrder.map((k: string) => [
              k,
              list18().filter((x: { group: string }) => x.group === k).length,
            ])
          );
          return { counts, name: country(m) as string };
        }, market);
        expect(cards, `${locale} ${market}`).toHaveLength(8);
        for (const c of cards) {
          const n = facts.counts[c.k];
          // Colours, icon and the group it opens, in every language and market.
          expect(c.opens, `${locale} ${market} ${c.k}`).toBe(c.k);
          expect([c.fg, c.bg], `${locale} ${market} ${c.k}`).toEqual(
            paletteGroup(paletteVersion, c.k)
          );
          expect(c.d, `${locale} ${market} ${c.k} icon`).toBe(P35_ICONS[c.k]);
          if (n === 0) {
            empties++;
            emptyHere.push(`${market}:${c.k}`);
            expect(c.small, `${locale} ${market} ${c.k}`).toBe(`${card} · ${facts.name}`);
          } else {
            expect(c.small, `${locale} ${market} ${c.k}`).toBe(`${n} · ${facts.name}`);
          }
          expect(c.small).not.toMatch(/^0 ·/);
          // Opened: an empty group says so in a sentence; a full one never does.
          const opened = await page.evaluate((k) => {
            go('group', { k, period: period() });
            return document.getElementById('app')?.innerText ?? '';
          }, c.k);
          const said = sentence.replace('{c}', facts.name);
          if (n === 0) {
            expect(opened, `${locale} ${market} ${c.k} opened`).toContain(said);
            expect(opened).not.toContain(old);
            expect(opened.split('\n').map((line) => line.trim())).not.toContain(none);
          } else expect(opened, `${locale} ${market} ${c.k} opened`).not.toContain(said);
        }
      }
      // The empty pairs the page shows are exactly the 40 written independently.
      expect(emptyHere.sort(), locale).toEqual([...P35_EMPTY_PAIRS].sort());
    }
    // Chile has groups with no product today; the test must have met some.
    expect(empties).toBe(4 * P35_EMPTY_PAIRS.length);
  });
}

test('P35 D5 · the list filtered to an empty group says so; a search without a match keeps “No results”', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/en');
  const empty = await page.evaluate(() => {
    for (const m of [...new Set(H.history.map((x: { market: string }) => x.market))] as string[]) {
      pref.k = m;
      M = findM(m);
      const k = H.categoryOrder.find(
        (g: string) => !list18().some((x: { group: string }) => x.group === g)
      );
      if (k) return { m, k, name: country(m) as string };
    }
    return null;
  });
  expect(empty).not.toBeNull();
  await catalogueCards(page, empty!.m);
  await page.getByRole('button', { name: 'List', exact: true }).click();
  await page.evaluate((k) => patch18({ filter: k }), empty!.k);
  const sentence = `${empty!.name}: there are no products in this group yet.`;
  await expect(page.locator('#app')).toContainText(sentence);
  await expect(page.locator('#app')).toContainText('Clear filters');
  // The sentence alone: no "0 · … · Select 2 or 3" line above it.
  const lines = (await page.locator('#app').innerText()).split('\n').map((l) => l.trim());
  expect(lines.filter((l) => /^0 ·/.test(l))).toEqual([]);
  expect(lines).not.toContain('Select 2 or 3');
  // The same empty group with a search typed: no match is "No results", never the sentence.
  await page.evaluate(() => patch18({ q: 'zzzz-no-such-product' }));
  await expect(page.locator('#app')).toContainText('No results');
  await expect(page.locator('#app')).not.toContainText(sentence);
  // A group WITH products, filtered in the list, with a search that matches nothing: "No results".
  const full = await page.evaluate(
    () =>
      H.categoryOrder.find((g: string) =>
        list18().some((x: { group: string }) => x.group === g)
      ) as string
  );
  await page.evaluate((k) => patch18({ filter: k, q: 'zzzz-no-such-product' }), full);
  await expect(page.locator('#app')).toContainText('No results');
  await expect(page.locator('#app')).not.toContainText('there are no products in this group');
  await page.evaluate(() => patch18({ filter: '', q: '' }));
  // An opened group WITH products, searched with no match: "No results", never the empty sentence.
  const opened = await page.evaluate((k) => {
    go('group', { k, period: period() });
    patch18({ q: 'zzzz-no-such-product' });
    const text = document.getElementById('app')?.innerText ?? '';
    patch18({ q: '' });
    go('catalog', { global: true });
    return text;
  }, full);
  expect(opened.split('\n').map((l) => l.trim())).toContain('No results');
  expect(opened).not.toContain('there are no products in this group');
  await page.getByRole('button', { name: 'Groups', exact: true }).click();
  await page
    .locator('#app input[type=search], #app .search input')
    .first()
    .fill('zzzz-no-such-product');
  await expect(page.locator('#app')).toContainText('No results');
  await expect(page.locator('#app')).not.toContainText('there are no products in this group');
});

for (const paletteVersion of ['P35 historical', 'C current'] as const) {
  test(`${paletteVersion} · P35 · on a phone (320 and 375 px) the catalogue keeps its colours and nothing overflows`, async ({
    page,
  }) => {
    if (paletteVersion === 'P35 historical') await serveP35Baseline(page);
    for (const locale of ['en', 'de']) {
      for (const width of [320, 375]) {
        await page.setViewportSize({ width, height: 800 });
        await page.goto(`/${locale}`);
        for (const market of ['CL', 'ID']) {
          const cards = await catalogueCards(page, market);
          expect(cards).toHaveLength(8);
          for (const c of cards) {
            expect([c.fg, c.bg], `${locale} ${width} ${market} ${c.k}`).toEqual(
              paletteGroup(paletteVersion, c.k)
            );
            expect(c.d, `${locale} ${width} ${market} ${c.k}`).toBe(P35_ICONS[c.k]);
          }
          const overflow = await page.evaluate(() => ({
            page: document.documentElement.scrollWidth - innerWidth,
            cards: [...document.querySelectorAll<HTMLElement>('.grid button.item')]
              .filter((b) => b.scrollWidth > b.clientWidth + 1)
              .map((b) => b.dataset.group),
          }));
          expect(overflow.page, `${locale} ${width} ${market} page`).toBeLessThanOrEqual(0);
          expect(overflow.cards, `${locale} ${width} ${market} cards`).toEqual([]);
        }
      }
    }
  });
}
