import type { Page } from '@playwright/test';
import { expect, test } from './harness';

/**
 * V22 (step 20, plan P41 v3, increment 8, #468) in the browser: Profile as a hub; the shortcuts open what the tabs open;
 * masked names; the unsaved-changes guard (SO4) on a tab, the header, a shortcut, the bell's "Manage reminders" and
 * browser Back, for the goal form and for Profile's preferences and nickname; Keep editing keeps values and focus;
 * Discard completes the person's action; a clean form or a save never asks; the hub fits at 320 px with 32 px text.
 */
const ready = (p: Page) =>
  p.waitForFunction(() => typeof gate194 === 'undefined' || gate194 !== 'opening', null, {
    timeout: 15_000,
  });
const settle = (p: Page) => p.waitForFunction(() => !busy, null, { timeout: 10_000 });
test.beforeAll(async ({ server }) => {
  await server.stop();
  await server.start({ PRACTICE_V20: '' });
});
test.afterAll(async ({ server }) => {
  await server.stop();
  await server.start();
});
async function tab(ctx: import('@playwright/test').BrowserContext, lang = 'en', width = 1280) {
  const p = await ctx.newPage();
  const errs: string[] = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.setViewportSize({ width, height: 900 });
  await p.goto(`/${lang}`);
  await ready(p);
  await p.waitForTimeout(150);
  return Object.assign(p, { errs });
}
const create = (p: Page, name: string, day: number | null = 7) =>
  p.evaluate(
    async ([name, day]) => {
      openForm(2);
      await new Promise((r) => setTimeout(r, 30));
      $('label').value = name;
      $('amount').value = '2000';
      $('p').value = '300';
      if ($('yr')) {
        $('yr').value = '2028';
        $('mo').value = '12';
      }
      recalc();
      // a monthly amount, so a reminder can come due
      if (day != null && $('m')) {
        $('m').value = '100';
        recalc({ target: $('m') });
      }
      await submitGoal();
      await new Promise((r) => setTimeout(r, 60));
      const g = allGoals().at(-1);
      if (day != null && g) await mutate18(g.id, g.rev, 'rem', day);
      await new Promise((r) => setTimeout(r, 60));
      return allGoals().at(-1)?.id as string;
    },
    [name, day] as const
  );
const dialog = (p: Page) =>
  p.evaluate(() =>
    pop151.open
      ? {
          h: pop151.querySelector('h2')?.textContent,
          b: [...pop151.querySelectorAll('button')].map((x) => x.textContent),
          focus: document.activeElement?.textContent,
        }
      : null
  );
const discard = (p: Page) =>
  p.evaluate(() => (pop151.querySelectorAll('button')[1] as HTMLElement).click());
const keep = (p: Page) => p.keyboard.press('Enter');
// open a new own goal and type into its name the way a person does
async function dirtyForm(p: Page) {
  await p.evaluate(() => openForm(2));
  await p.waitForSelector('#label');
  await p.locator('#label').click();
  await p.keyboard.type('Trip');
  expect(await p.evaluate(() => [R.s, dirty20()])).toEqual(['form', true]);
}

const HEADS: Record<string, string[]> = {
  en: ['Your profile', 'My shortcuts', 'Preferences', 'Contribution reminders', 'Data and privacy'],
  'pt-BR': [
    'Seu perfil',
    'Meus atalhos',
    'Preferências',
    'Lembretes de aporte',
    'Dados e privacidade',
  ],
  es: [
    'Tu perfil',
    'Mis accesos',
    'Preferencias',
    'Recordatorios de aportación',
    'Datos y privacidad',
  ],
  de: [
    'Dein Profil',
    'Meine Bereiche',
    'Einstellungen',
    'Erinnerungen an Einzahlungen',
    'Daten und Datenschutz',
  ],
};
for (const lang of Object.keys(HEADS)) {
  test(`V22 · ${lang}: the hub's groups in order; each shortcut opens its tab's destination and Back returns to Profile`, async ({
    context,
  }) => {
    const p = await tab(context, lang);
    await p.evaluate(() => settingsOpen());
    expect(
      await p.evaluate(() => [...document.querySelectorAll('#app h2')].map((h) => h.textContent))
    ).toEqual(HEADS[lang]);
    // V22.1: each shortcut's words take most of the row (no stretched icon chip)
    const rows = await p.evaluate(() =>
      [...document.querySelectorAll('#app .box .item')]
        .filter((b) =>
          /go\('(goals|challenges|wealth)'|op10\('home'\)/.test(b.getAttribute('data-click') || '')
        )
        .map(
          (b) =>
            (b.firstElementChild as HTMLElement).getBoundingClientRect().width /
            b.getBoundingClientRect().width
        )
    );
    expect(rows.length).toBe(4);
    for (const r of rows) expect(r).toBeGreaterThan(0.6);
    for (const [act, route] of [
      ["go('goals',{global:true})", 'goals'],
      ["go('challenges',{global:true})", 'challenges'],
      ["go('wealth',{global:true})", 'wealth'],
      ["op10('home')", 'opps'],
    ]) {
      await p.locator(`#app button[data-click="${act}"]`).first().click();
      expect(await p.evaluate(() => R.s), act).toBe(route);
      if (route !== 'opps')
        expect(await p.locator(`#nav22-${route}`).getAttribute('class'), act).toContain('on');
      await p.goBack();
      await ready(p);
      expect(await p.evaluate(() => R.s), act).toBe('prefs');
    }
    expect(p.errs).toEqual([]);
  });
}

test('V22 · masked: no nickname in the header or Profile, "Goal hidden" in reminder rows, the reminder dialog and the history; Show reveals', async ({
  context,
}) => {
  const p = await tab(context);
  await p.evaluate(() => {
    vault.setItem(space + 'nick', JSON.stringify('Ana'));
    greet21();
  });
  await create(p, 'Secret trip', 7);
  await settle(p);
  await p.evaluate(() => {
    masked18 = true;
    settingsOpen();
  });
  const view = await p.evaluate(() => ({
    who: $('who21').textContent,
    whoLabel: $('who21').getAttribute('aria-label'),
    app: $('app').innerHTML,
  }));
  expect(view.who).toBe('Profile');
  expect(view.whoLabel ?? '').not.toContain('Ana');
  expect(view.app).not.toContain('Ana');
  expect(view.app).not.toContain('Secret trip');
  expect(view.app).toContain('Nickname hidden');
  expect(view.app).toContain('Goal hidden · Day 7 of each month');
  expect(await p.locator('#nickname').count()).toBe(0);
  await p.evaluate(() => manage18(allGoals().at(-1).id));
  expect((await dialog(p))?.h).toBe('Reminders · Goal hidden');
  await p.evaluate(() => dismiss151());
  await p.evaluate(() => go('history18'));
  const hist = await p.evaluate(() => $('app').innerHTML);
  expect(hist).not.toContain('Secret trip');
  expect(hist).toContain('Goal hidden');
  await p.evaluate(() => settingsOpen());
  await p.locator('#app button[data-click="masked18=false;render()"]').click();
  expect(await p.locator('#nickname').inputValue()).toBe('Ana');
  expect(await p.evaluate(() => $('who21').textContent)).toContain('Ana');
  expect(await p.evaluate(() => $('app').innerHTML)).toContain('Secret trip');
  expect(p.errs).toEqual([]);
});

test('V22 · empty reminders offer "View my goals"; the history keeps its name, the delete label follows #468', async ({
  context,
}) => {
  const p = await tab(context);
  await p.evaluate(() => settingsOpen());
  await p.locator('#reminders21 summary').click();
  await expect(p.locator('#reminders21')).toContainText('No reminders configured.');
  await p.locator('#reminders21 button', { hasText: 'View my goals' }).click();
  expect(await p.evaluate(() => R.s)).toBe('goals');
  await p.goBack();
  await ready(p);
  await expect(p.locator('#app')).toContainText('Practice history');
  await expect(p.locator('#app')).toContainText("Delete this practice's data");
  await expect(p.locator('#app')).toContainText(
    'Deletion affects only this practice in this browser. There is no account to delete.'
  );
});

test('V22 · SO4 tab: a dirty goal form asks; Keep editing keeps the text and the caret field; Discard goes; a clean form never asks', async ({
  context,
}) => {
  const p = await tab(context);
  await dirtyForm(p);
  await p.locator('#nav22-home').click();
  const d = await dialog(p);
  expect(d).toEqual({
    h: 'Discard changes?',
    b: ['Keep editing', 'Discard'],
    focus: 'Keep editing',
  });
  await keep(p);
  expect(await dialog(p)).toBeNull();
  expect(await p.evaluate(() => [R.s, $('label').value, document.activeElement?.id])).toEqual([
    'form',
    'Trip',
    'label',
  ]);
  // Escape is Keep editing, with the same focus (implementation audit B6)
  await p.locator('#nav22-home').click();
  await p.keyboard.press('Escape');
  expect(await dialog(p)).toBeNull();
  expect(await p.evaluate(() => [R.s, $('label').value, document.activeElement?.id])).toEqual([
    'form',
    'Trip',
    'label',
  ]);
  await p.locator('#nav22-home').click();
  await discard(p);
  expect(await p.evaluate(() => R.s)).toBe('home');
  // clean: opened and left untouched
  await p.evaluate(() => openForm(2));
  await p.waitForSelector('#label');
  await p.locator('#nav22-goals').click();
  expect(await dialog(p)).toBeNull();
  expect(await p.evaluate(() => R.s)).toBe('goals');
  // typed and restored is clean too
  await p.evaluate(() => openForm(2));
  await p.waitForSelector('#label');
  await p.locator('#label').click();
  await p.keyboard.type('x');
  await p.keyboard.press('Backspace');
  await p.locator('#nav22-home').click();
  expect(await dialog(p)).toBeNull();
  expect(p.errs).toEqual([]);
});

test('V22 · SO4 header, shortcut and bell Manage: Discard completes the whole action (Profile, reminders open and focused)', async ({
  context,
}) => {
  const p = await tab(context);
  await dirtyForm(p);
  await p.locator('#who21').click();
  expect((await dialog(p))?.h).toBe('Discard changes?');
  await discard(p);
  expect(await p.evaluate(() => R.s)).toBe('prefs');
  await dirtyForm(p);
  await p.evaluate(() => reminders21());
  expect((await dialog(p))?.h).toBe('Discard changes?');
  await discard(p);
  expect(
    await p.evaluate(() => [
      R.s,
      ($('reminders21') as HTMLDetailsElement).open,
      document.activeElement?.tagName,
    ])
  ).toEqual(['prefs', true, 'SUMMARY']);
  expect(p.errs).toEqual([]);
});

test('V22 · SO4 browser Back: asks on the same entry; Keep editing stays; Discard leaves without an extra history entry', async ({
  context,
}) => {
  const p = await tab(context);
  await p.evaluate(() => go('goals', { global: true }));
  await dirtyForm(p);
  const len = await p.evaluate(() => history.length);
  await p.evaluate(() => history.back());
  await p.waitForFunction(() => pop151.open, null, { timeout: 5000 });
  expect((await dialog(p))?.h).toBe('Discard changes?');
  await keep(p);
  expect(await p.evaluate(() => [R.s, $('label').value])).toEqual(['form', 'Trip']);
  await p.evaluate(() => history.back());
  await p.waitForFunction(() => pop151.open, null, { timeout: 5000 });
  await discard(p);
  await p.waitForFunction(() => R.s !== 'form', null, { timeout: 5000 });
  expect(await p.evaluate(() => [R.s, history.length])).toEqual(['goals', len]);
  expect(p.errs).toEqual([]);
});

test('V22 · SO4 a saved goal never asks; Profile preferences and nickname drafts ask and Discard reverts them', async ({
  context,
}) => {
  const p = await tab(context);
  const id = await create(p, 'Saved one', null);
  await settle(p);
  expect(id).toBeTruthy();
  expect(await dialog(p)).toBeNull();
  expect(await p.evaluate(() => R.s)).toBe('goal');
  // a previewed language
  await p.evaluate(() => settingsOpen());
  await p.locator('#app .filters button', { hasText: 'Deutsch' }).click();
  expect(await p.evaluate(() => L)).toBe('de');
  await p.locator('#nav22-home').click();
  expect((await dialog(p))?.h).toBe('Änderungen verwerfen?');
  await discard(p);
  expect(await p.evaluate(() => [R.s, L])).toEqual(['home', 'en']);
  // an unsaved nickname
  await p.evaluate(() => settingsOpen());
  await p.locator('#nickname').fill('Bo');
  await p.locator('#nav22-goals').click();
  expect((await dialog(p))?.h).toBe('Discard changes?');
  await keep(p);
  expect(await p.locator('#nickname').inputValue()).toBe('Bo');
  await p.locator('#who21').click();
  expect((await dialog(p))?.h).toBe('Discard changes?');
  await keep(p);
  expect(await p.locator('#nickname').inputValue()).toBe('Bo');
  await p.locator('#app button[data-click="saveNick18()"]').click();
  await settle(p);
  await p.locator('#nav22-goals').click();
  expect(await dialog(p)).toBeNull();
  expect(await p.evaluate(() => R.s)).toBe('goals');
  expect(p.errs).toEqual([]);
});

test('V22 · Dot 8240687978: both Profile drafts at once — saving preferences keeps the typed nickname, leaving still asks; reverting is clean', async ({
  context,
}) => {
  const p = await tab(context);
  await p.evaluate(() => settingsOpen());
  await p.locator('#nickname').fill('Bo');
  await p.locator('#app .filters button', { hasText: 'Deutsch' }).click();
  expect(await p.locator('#nickname').inputValue()).toBe('Bo');
  await p.locator('#app button[data-click="commitPrefs()"]').click();
  await settle(p);
  expect(await p.evaluate(() => [L, get(space + 'prefs15')?.l])).toEqual(['de', 'de']);
  expect(await p.locator('#nickname').inputValue()).toBe('Bo');
  await p.locator('#nav22-home').click();
  expect((await dialog(p))?.h).toBe('Änderungen verwerfen?');
  await keep(p);
  // typing the saved value back makes it clean again
  await p.locator('#nickname').fill('');
  await p.locator('#nav22-home').click();
  expect(await dialog(p)).toBeNull();
  expect(await p.evaluate(() => R.s)).toBe('home');
  // a previewed language set back to the saved one is clean
  await p.evaluate(() => settingsOpen());
  await p.locator('#app .filters button', { hasText: 'English' }).click();
  await p.locator('#app .filters button', { hasText: 'Deutsch' }).click();
  await p.locator('#nav22-goals').click();
  expect(await dialog(p)).toBeNull();
  expect(p.errs).toEqual([]);
});

test('V22 · Dot 8240687978: a bell alert is not marked read before Discard; Discard reads it and opens the goal', async ({
  context,
}) => {
  const p = await tab(context);
  const id = await create(p, 'Due one', 1);
  await settle(p);
  // a month later the reminder for day 1 is due
  const now = new Date();
  await p.clock.install({ time: new Date(now.getFullYear(), now.getMonth() + 1, 15, 12) });
  await p.reload();
  await ready(p);
  expect(await p.evaluate((id) => due18(allGoals().find((g) => g.id === id)), id)).toBe(true);
  await dirtyForm(p);
  await p.evaluate(() => alerts18());
  await p.locator('dialog[open] button', { hasText: 'Due one' }).click();
  expect((await dialog(p))?.h).toBe('Discard changes?');
  expect(await p.evaluate((id) => allGoals().find((g) => g.id === id).read ?? null, id)).toBeNull();
  await keep(p);
  expect(
    await p.evaluate((id) => [R.s, allGoals().find((g) => g.id === id).read ?? null], id)
  ).toEqual(['form', null]);
  await p.evaluate(() => alerts18());
  await p.locator('dialog[open] button', { hasText: 'Due one' }).click();
  await discard(p);
  await settle(p);
  await p.waitForFunction(() => R.s === 'goal', null, { timeout: 5000 });
  expect(
    await p.evaluate((id) => [R.uid, allGoals().find((g) => g.id === id).read === dayKey()], id)
  ).toEqual([id, true]);
  expect(p.errs).toEqual([]);
});

test('V22 · audit A1: after the P40 panel was used on a dirty goal form, Back still asks (no trap); Escape after a re-asked dialog keeps the caret', async ({
  context,
}) => {
  const p = await tab(context);
  await p.evaluate(() => go('goals', { global: true }));
  await dirtyForm(p);
  await p.locator('#o10-t').click();
  await p.waitForTimeout(200);
  await p.goBack();
  await p.waitForTimeout(400);
  expect(await p.evaluate(() => [R.s, pop151.open])).toEqual(['form', false]);
  await p.goBack();
  await p.waitForFunction(() => pop151.open, null, { timeout: 5000 });
  expect((await dialog(p))?.h).toBe('Discard changes?');
  // Back again while it is open re-asks; Escape is Keep editing with the caret in the field
  await p.goBack();
  await p.waitForTimeout(600);
  await p.waitForFunction(() => pop151.open, null, { timeout: 5000 });
  await p.keyboard.press('Escape');
  await p.waitForTimeout(200);
  expect(
    await p.evaluate(() => [R.s, pop151.open, document.activeElement?.id, $('label').value])
  ).toEqual(['form', false, 'label', 'Trip']);
  await p.goBack();
  await p.waitForFunction(() => pop151.open, null, { timeout: 5000 });
  await discard(p);
  await p.waitForFunction(() => R.s !== 'form', null, { timeout: 5000 });
  expect(await p.evaluate(() => R.s)).toBe('goals');
  expect(p.errs).toEqual([]);
});

test('V22 · Dot 8240687978: Back again while the dialog is open neither loops nor adds history; Keep editing still keeps the form', async ({
  context,
}) => {
  const p = await tab(context);
  await p.evaluate(() => go('goals', { global: true }));
  await dirtyForm(p);
  const len = await p.evaluate(() => history.length);
  await p.evaluate(() => history.back());
  await p.waitForFunction(() => pop151.open, null, { timeout: 5000 });
  await p.evaluate(() => history.back());
  await p.waitForTimeout(400);
  await p.waitForFunction(() => pop151.open, null, { timeout: 5000 });
  expect(
    await p.evaluate(() => [R.s, history.length, document.querySelectorAll('dialog[open]').length])
  ).toEqual(['form', len, 1]);
  await keep(p);
  await p.waitForTimeout(200);
  expect(await p.evaluate(() => [R.s, $('label').value, pop151.open])).toEqual([
    'form',
    'Trip',
    false,
  ]);
  expect(p.errs).toEqual([]);
});

test('V22 · the hub fits at 320 px with 32 px root text in four languages (no sideways scroll, targets at least 44 px)', async ({
  context,
}) => {
  for (const lang of Object.keys(HEADS)) {
    const p = await tab(context, lang, 320);
    await p.evaluate(() => {
      document.documentElement.style.fontSize = '32px';
      settingsOpen();
    });
    await p.waitForTimeout(100);
    const m = await p.evaluate(() => ({
      over: document.scrollingElement!.scrollWidth - innerWidth,
      small: [...document.querySelectorAll('#app button')]
        .map((b) => b.getBoundingClientRect())
        .filter((r) => r.width > 0 && r.height < 44).length,
    }));
    expect(m.over, lang).toBeLessThanOrEqual(0);
    expect(m.small, lang).toBe(0);
    await p.close();
  }
});

declare const gate194: any,
  busy: any,
  pop151: any,
  vault: any,
  space: any,
  L: any,
  $: (id: string) => any,
  go: (s: string, o?: Record<string, unknown>) => void,
  openForm: (k: number, id?: string) => void,
  recalc: (e?: any) => void,
  submitGoal: () => Promise<void>,
  allGoals: () => any[],
  mutate18: (id: string, rev: number, op: string, v?: number) => Promise<void>,
  settingsOpen: () => void,
  greet21: () => void,
  manage18: (id: string) => void,
  dismiss151: () => void,
  reminders21: () => void,
  dirty20: () => boolean,
  get: (k: string) => any,
  alerts18: () => void,
  due18: (g: any) => boolean,
  dayKey: () => number;
declare let R: any, masked18: any;
