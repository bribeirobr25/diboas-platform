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

/* The page's own globals (a classic script's top-level names), used inside `page.evaluate`. */
declare const H: any,
  pref: any,
  findM: any,
  go: any,
  item: any,
  art: any,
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
const rgb = (hex: string) =>
  `rgb(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(', ')})`;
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

test('P35 · goal chips keep their colours; the paths have their accents and the focus ring', async ({
  page,
}) => {
  for (const width of [1440, 320]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/en');
    // Check 7: V20.5's goal identities, and tone0 (the legacy Lisbon goal), drawn by the page's own item().
    const chips = await page
      .locator('#goals22 .chip')
      .evaluateAll((all) =>
        all.map((c) => `${getComputedStyle(c).color}|${getComputedStyle(c).backgroundColor}`)
      );
    expect(chips).toContain(`${rgb('#006b60')}|${rgb('#dff3ea')}`);
    expect(chips).toContain(`${rgb('#995605')}|${rgb('#ffefd6')}`);
    const tone0 = await page.evaluate(() => {
      const box = document.createElement('div');
      box.innerHTML = item('Lisboa', '1', 'history.back()', 0);
      document.getElementById('app')?.append(box);
      const cs = getComputedStyle(box.querySelector('.chip') as HTMLElement);
      const out = `${cs.color}|${cs.backgroundColor}|${box.querySelector('[data-group]') === null}`;
      box.remove();
      return out;
    });
    expect(tone0).toBe(`${rgb('#6b34b9')}|${rgb('#efe5ff')}|true`);
    // Check 3 and §5: each path its accent; the Explore chip its ring.
    for (const [i, [fg, bg]] of Object.entries(P35_PATHS)) {
      const chip = page.locator(`#way22-${i} .chip`);
      await expect(chip).toHaveCSS('color', rgb(fg));
      await expect(chip).toHaveCSS('background-color', rgb(bg));
    }
    await expect(page.locator('#way22-2 .chip')).toHaveCSS('box-shadow', /inset/);
    // Check 11: the keyboard ring on a path card.
    await page.locator('#way22-1').focus();
    await expect(page.locator('#way22-1')).toHaveCSS('outline-style', 'solid');
    await expect(page.locator('#way22-1')).toHaveCSS('outline-width', '3px');
  }
});

test('P35 · each catalogue card takes its group id’s colours, in any order and any market', async ({
  page,
}) => {
  await page.goto('/en');
  for (const market of ['BR', 'CL']) {
    const cards = await catalogueCards(page, market);
    expect(cards.map((c) => c.k)).toEqual(Object.keys(P35_GROUPS));
    expect(cards.map((c) => c.opens)).toEqual(Object.keys(P35_GROUPS));
    for (const c of cards) {
      expect([c.fg, c.bg], `${market} ${c.k}`).toEqual(P35_GROUPS[c.k].map(rgb));
    }
    expect(cards.find((c) => c.k === 'equity')?.d).toBe(
      'M9 5v4M9 15v4M15 3v4M15 13v4M7 9h4v6H7zM13 7h4v6h-4z'
    );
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
      expect([c.fg, c.bg], `${mode} ${c.opens}`).toEqual(P35_GROUPS[c.opens].map(rgb));
    }
  }
  // Check 11: the keyboard ring on a group card.
  await catalogueCards(page, 'BR');
  await page.locator('.grid button.item').first().focus();
  await expect(page.locator('.grid button.item').first()).toHaveCSS('outline-width', '3px');
});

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
  // The legacy Lisbon goal's picture reuses the scene: it shows the same new crown.
  const lisbonCrown = await page.evaluate(() => {
    const box = document.createElement('div');
    box.innerHTML = art({ id: 'lisboa' });
    return box.querySelectorAll('g path')[1]?.getAttribute('d');
  });
  expect(lisbonCrown).toMatch(/^M0 4Q-34\.4-4-44 27/);
  expect(problems).toEqual([]);
});

test('P35 · in forced colours every icon follows the text colour; four destinations until increment 5', async ({
  browser,
  server,
}) => {
  const context = await browser.newContext({ forcedColors: 'active', baseURL: server.origin });
  const page = await context.newPage();
  await page.goto('/en');
  await expect(page.locator('#nav button')).toHaveCount(4);
  await catalogueCards(page, 'BR');
  const icons = await page
    .locator('.grid .chip svg, #nav svg, #ways22 .chip svg')
    .evaluateAll((all) => all.map((v) => getComputedStyle(v).stroke === getComputedStyle(v).color));
  expect(icons.length).toBe(12); // eight groups and four destinations
  expect(icons.every(Boolean)).toBe(true);
  await context.close();
});

const P35_EMPTY: Record<string, [card: string, sentence: string, old: string, none: string]> = {
  'pt-BR': [
    'Ainda sem produtos',
    'Ainda não há produtos deste grupo para {c}.',
    'Nenhum resultado neste grupo.',
    'Nenhum resultado',
  ],
  en: [
    'No products yet',
    'There are no products in this group for {c} yet.',
    'No results in this group.',
    'No results',
  ],
  es: [
    'Aún sin productos',
    'Aún no hay productos de este grupo para {c}.',
    'Sin resultados en este grupo.',
    'Sin resultados',
  ],
  de: [
    'Noch keine Produkte',
    'Für {c} gibt es in dieser Gruppe noch keine Produkte.',
    'Keine Treffer in dieser Gruppe.',
    'Keine Treffer',
  ],
};

test('P35 D5 · every market and language: eight groups, and an empty one says so plainly', async ({
  page,
}) => {
  test.setTimeout(240_000);
  let empties = 0;
  for (const [locale, [card, sentence, old, none]] of Object.entries(P35_EMPTY)) {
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
        if (n === 0) {
          empties++;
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
          expect(opened).not.toContain(`${none}\n`);
        } else expect(opened, `${locale} ${market} ${c.k} opened`).not.toContain(said);
      }
    }
  }
  // Chile has groups with no product today; the test must have met some.
  expect(empties).toBeGreaterThan(0);
});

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
  await expect(page.locator('#app')).toContainText(
    `There are no products in this group for ${empty!.name} yet.`
  );
  await expect(page.locator('#app')).toContainText('Clear filters');
  await page.getByRole('button', { name: 'Groups', exact: true }).click();
  await page
    .locator('#app input[type=search], #app .search input')
    .first()
    .fill('zzzz-no-such-product');
  await expect(page.locator('#app')).toContainText('No results');
  await expect(page.locator('#app')).not.toContainText('There are no products in this group');
});
