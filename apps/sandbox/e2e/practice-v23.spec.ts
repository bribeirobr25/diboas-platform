import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { BrowserContext, Page } from '@playwright/test';
import { expect, test } from './harness';

/**
 * V23 (step 22, plan P42 v2, increment 9, #470) in the browser: the entries (Home rows under the unchanged card, Profile);
 * the journey to its summary with exact figures; save once, confirmed by readback; the Goals note; edit, archive, restore,
 * delete; Dot's D1 (a stale replay never recreates), D2 (an unreadable ex1 is kept byte for byte while other saves work;
 * erase removes it), D3 (the note goes only after a verified save), D4 (masked: nothing personal); the guard; reload;
 * the released V22.1 keeps ex1 untouched; 320 px with 32 px text.
 */
const DIR = join(__dirname, '../public/practice-v20');
const APP = readdirSync(DIR).find((f) => /^app\.[0-9a-f]{16}\.js$/.test(f)) ?? '';
const PROGRAM = readFileSync(join(DIR, APP), 'utf8');
const PAGE = readFileSync(join(DIR, 'index.html'), 'utf8');
const V23 = JSON.parse(
  readFileSync(join(__dirname, '../src/__tests__/practiceV20.v23.json'), 'utf8')
) as {
  page: [string, string][];
  program: [string, string][];
};
/** V23.1 step 23 (plan P44): each pair is [published text, V23 text]; undone before V23's own pairs. */
const V24 = JSON.parse(
  readFileSync(join(__dirname, '../src/__tests__/practiceV20.v24.json'), 'utf8')
) as {
  page: [string, string][];
  program: [string, string][];
};
const V231 = JSON.parse(
  readFileSync(join(__dirname, '../src/__tests__/practiceV20.v231.json'), 'utf8')
) as {
  page: [string, string][];
  program: [string, string][];
};
const undo = (text: string, pairs: [string, string][]) =>
  pairs.reduce((p, [now, was]) => {
    if (p.split(now).length !== 2) throw new Error('pair not found once: ' + was.slice(0, 60));
    return p.replace(now, () => was);
  }, text);
const N221 = 'app.7e7124ce26e49c7b.js';
const JS221 = undo(PROGRAM, [...V24.program, ...V231.program, ...V23.program]);
const HTML221 = undo(PAGE.replace(`/practice-v20/${APP}`, `/practice-v20/${N221}`), [
  ...V24.page,
  ...V231.page,
  ...V23.page,
]);
const NW_SRC = `window.NW=(()=>{const NAME='diboas-practice-v191';
const open=()=>new Promise((ok,no)=>{const q=indexedDB.open(NAME,1);q.onupgradeneeded=()=>q.result.createObjectStore('kv');q.onsuccess=()=>ok(q.result);q.onerror=()=>no(q.error)});
const tx=async(mode,fn)=>{const d=await open();return new Promise((ok,no)=>{let out;const x=d.transaction('kv',mode);x.oncomplete=()=>{d.close();ok(out)};x.onabort=()=>{d.close();no(x.error)};fn(x.objectStore('kv'),v=>out=v)})};
const dump=()=>tx('readonly',(s,out)=>{const r={};s.openCursor().onsuccess=e=>{const c=e.target.result;if(c){r[c.key]=c.value;c.continue()}else out(r)}});
const put=entries=>navigator.locks.request(NAME,()=>tx('readwrite',s=>{for(const [k,v] of Object.entries(entries))v===null?s.delete(k):s.put(v,k)}));
return {dump,put}})();`;
const ready = (p: Page) =>
  p.waitForFunction(() => typeof gate194 === 'undefined' || gate194 !== 'opening', null, {
    timeout: 15_000,
  });
const settle = (p: Page) =>
  p.waitForFunction(
    () => !busy && !ex22busy && (typeof op10busy === 'undefined' || !op10busy),
    null,
    { timeout: 10_000 }
  );
test.beforeAll(async ({ server }) => {
  await server.stop();
  await server.start({ PRACTICE_V20: '' });
});
test.afterAll(async ({ server }) => {
  await server.stop();
  await server.start();
});
async function serveOld(ctx: BrowserContext) {
  await ctx.route(new RegExp(`/practice-v20/${N221.replace(/\./g, '\\.')}$`), (r) =>
    r.fulfill({ status: 200, contentType: 'application/javascript', body: JS221 })
  );
  await ctx.route(/\/en\?b=221$/, (r) =>
    r.fulfill({ status: 200, contentType: 'text/html', body: HTML221 })
  );
}
type Tab = Page & { errs: string[] };
let opened: Tab[] = [];
test.beforeEach(() => {
  opened = [];
});
test.afterEach(() => {
  for (const t of opened) expect(t.errs, 'page errors').toEqual([]);
});
async function tab(ctx: BrowserContext, lang = 'en', width = 1280, old = false) {
  const p = await ctx.newPage();
  const errs: string[] = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.addInitScript(NW_SRC);
  await p.setViewportSize({ width, height: 900 });
  await p.goto(old ? '/en?b=221' : `/${lang}`);
  await ready(p);
  await p.waitForTimeout(150);
  const t = Object.assign(p, { errs }) as Tab;
  opened.push(t);
  return t;
}
const click = (p: Page, act: string) =>
  p.locator(`#app button[data-click="${act}"]`).first().click();
const next = (p: Page) => click(p, "ex22('next')");
// the journey through the screens as a person does it
async function journey(
  p: Page,
  o: {
    rc?: string;
    aq?: string;
    a?: string;
    mq?: string;
    m?: string;
    n?: string;
    rq?: string;
    tg?: string;
    held?: string;
    lq?: string;
    al?: string;
  } = {}
) {
  const j = {
    rc: 'got',
    aq: 'known',
    a: '20000',
    mq: 'yes',
    m: '1000',
    n: '12',
    rq: 'some',
    tg: '5000',
    held: '2000',
    lq: 'set',
    al: '3000',
    ...o,
  };
  await p.evaluate(() => ex22('start'));
  await p.locator(`#x22-rc-${j.rc}`).check();
  await next(p);
  await p.locator(`#x22-aq-${j.aq}`).check();
  if (j.aq !== 'unk') await p.locator('#x22-a').fill(j.a);
  await next(p);
  await p.locator(`#x22-mq-${j.mq}`).check();
  if (j.mq === 'yes') {
    await p.locator('#x22-m').fill(j.m);
    await p.locator('#x22-n').fill(j.n);
  }
  await next(p);
  await p.locator(`#x22-rq-${j.rq}`).check();
  if (j.rq === 'none' || j.rq === 'some') await p.locator('#x22-tg').fill(j.tg);
  if (j.rq === 'some') await p.locator('#x22-held').fill(j.held);
  if (j.rq !== 'enough') {
    await p.locator(`#x22-lq-${j.lq}`).check();
    if (j.lq === 'set') await p.locator('#x22-al').fill(j.al);
  }
  await next(p);
}
const ex1 = async (p: Page) => {
  const d = await p.evaluate(() => NW.dump());
  return d.ex1 ? { raw: d.ex1.raw as string, list: JSON.parse(d.ex1.raw) as any[] } : null;
};
const fmt = (p: Page, v: number) => p.evaluate((v) => fmt10(v, x22?.cur ?? pref.c), v);

test('V23 · W1 entries: three Home cards stay, two secondary rows under them; Profile shortcut; five tabs', async ({
  context,
}) => {
  const p = await tab(context);
  await p.evaluate(() => go('home', { global: true }));
  expect(await p.locator('#way22-1, #way22-2, #way22-3').count()).toBe(3);
  expect(await p.locator('.exw22 .item').count()).toBe(2);
  expect(await p.locator('#nav button').count()).toBe(5);
  await p.locator('.exw22 .item').first().click();
  expect(await p.evaluate(() => [R.s, x22?.step])).toEqual(['expl', 1]);
  await p.evaluate(() => {
    x22.dirty = false;
    settingsOpen();
  });
  await click(p, "go('exps',{global:true})");
  expect(await p.evaluate(() => R.s)).toBe('exps');
  await expect(p.locator('#app h1')).toHaveText('My explorations');
});

test('V23 · W6/W8: the journey gives the exact summary; save once by readback; nothing in Practice changes; the Goals note opens it', async ({
  context,
}) => {
  const p = await tab(context);
  const before = await p.evaluate(() => JSON.stringify([allGoals(), balance(), practiceTotal4()]));
  await journey(p);
  const s = await p.locator('.x22s').innerText();
  for (const v of [2_000_000, 1_200_000, 300_000, 500_000]) expect(s).toContain(await fmt(p, v));
  expect(s).toContain('For the next 12 months');
  await p.locator(`#app button[data-click="ex22('save')"]`).dblclick();
  await settle(p);
  await p.waitForFunction(() => R.s === 'exp');
  await expect(p.locator('#x22-m')).toHaveText('Saved on this browser.');
  const e = await ex1(p);
  expect(e?.list).toHaveLength(1);
  expect(e?.list[0]).toMatchObject({
    t: 'ex',
    rev: 1,
    st: 's',
    rc: 'got',
    a: { q: 'known', v: 2_000_000 },
    mo: { q: 'yes', m: 100_000, n: 12 },
    rs: { q: 'some', tg: 500_000, held: 200_000, al: { q: 'yes', v: 300_000 } },
  });
  expect(await p.evaluate(() => JSON.stringify([allGoals(), balance(), practiceTotal4()]))).toBe(
    before
  );
  await p.evaluate(() => go('goals', { global: true }));
  await expect(p.locator('.x22g')).toHaveText('You saved a reserve example outside Practice. ›');
  await p.locator('.x22g button').click();
  expect(await p.evaluate(() => R.s)).toBe('exp');
});

test('V23 · Dot D3: editing into "decide later" removes the Goals note only after the verified save; no stale hidden amounts', async ({
  context,
}) => {
  const p = await tab(context);
  await journey(p);
  await click(p, "ex22('save')");
  await settle(p);
  const id = (await ex1(p))!.list[0].id;
  await click(p, `ex22('edit','${id}')`);
  for (let i = 0; i < 3; i++) await next(p);
  await p.locator('#x22-lq-later').check();
  await next(p);
  // before saving, the note is still there (the saved example is unchanged)
  expect(await p.evaluate(() => note22())).toContain('You saved a reserve example');
  await click(p, "ex22('save')");
  await settle(p);
  const r = (await ex1(p))!.list[0];
  expect(r).toMatchObject({
    rev: 2,
    rs: { q: 'some', tg: 500_000, held: 200_000, al: { q: 'unk' } },
  });
  expect(r.rs.al.v).toBeUndefined();
  expect(await p.evaluate(() => note22())).toBe('');
  // monthly "no" leaves no hidden monthly amount
  await click(p, `ex22('edit','${id}')`);
  await next(p);
  await next(p);
  await p.locator('#x22-mq-no').check();
  await next(p);
  await next(p);
  await click(p, "ex22('save')");
  await settle(p);
  expect((await ex1(p))!.list[0].mo).toEqual({ q: 'no' });
});

test('V23 · unknown amount: "Still to work out", saved as needs review, no Goals note; over-allocation refused at entry', async ({
  context,
}) => {
  const p = await tab(context);
  await journey(p, { aq: 'unk', lq: 'later' });
  await expect(p.locator('.x22s')).toContainText('Still to work out');
  await expect(p.locator('#app')).toContainText('We still need an amount to work this out.');
  await click(p, "ex22('save')");
  await settle(p);
  await p.evaluate(() => go('exps'));
  await expect(p.locator('#app')).toContainText('Needs review');
  expect(await p.evaluate(() => note22())).toBe('');
  // more than is left (20,000 − 12 × 1,000 = 8,000): refused on the reserve step
  await p.evaluate(() => ex22('start'));
  await p.locator('#x22-rc-try').check();
  await next(p);
  await p.locator('#x22-aq-known').check();
  await p.locator('#x22-a').fill('20000');
  await next(p);
  await p.locator('#x22-mq-yes').check();
  await p.locator('#x22-m').fill('1000');
  await p.locator('#x22-n').fill('12');
  await next(p);
  await p.locator('#x22-rq-none').check();
  await p.locator('#x22-lq-set').check();
  await p.locator('#x22-al').fill('9000');
  await next(p);
  await expect(p.locator('#x22-e-al')).toContainText("That's more than is left in this example");
  expect(await p.evaluate(() => x22.step)).toBe(4);
  expect(await p.locator('#x22-al').getAttribute('aria-invalid')).toBe('true');
});

test('V23 · archive, restore and delete; the list shows no amounts', async ({ context }) => {
  const p = await tab(context);
  await journey(p);
  await click(p, "ex22('save')");
  await settle(p);
  const id = (await ex1(p))!.list[0].id;
  await click(p, `ex22('st','${id}','r')`);
  await settle(p);
  expect((await ex1(p))!.list[0].st).toBe('r');
  await p.evaluate(() => go('exps'));
  await expect(p.locator('#app details')).toContainText('Archived');
  const list = await p.locator('#app').innerText();
  expect(list).not.toMatch(/20,000|20.000/);
  await p.evaluate((id) => ex22('open', id), id);
  await click(p, `ex22('st','${id}','s')`);
  await settle(p);
  expect((await ex1(p))!.list[0].st).toBe('s');
  await click(p, `ex22('del','${id}')`);
  await expect(p.locator('dialog[open] h2')).toHaveText('Delete this example?');
  await p.evaluate(() => (pop151.querySelectorAll('button')[1] as HTMLElement).click());
  await settle(p);
  await p.waitForFunction(() => R.s === 'exps');
  await expect(p.locator('#x22-m')).toHaveText('Example deleted.');
  expect((await ex1(p))!.list).toEqual([]);
});

test('V23 · Dot D1: after another tab deletes the example, a stale archive or edit save neither confirms nor recreates it', async ({
  context,
}) => {
  const a = await tab(context);
  await journey(a);
  await click(a, "ex22('save')");
  await settle(a);
  const saved = (await ex1(a))!.list[0];
  const id = saved.id;
  const b = await tab(context);
  await b.evaluate((id) => ex22('open', id), id);
  await click(b, `ex22('del','${id}')`);
  await b.evaluate(() => (pop151.querySelectorAll('button')[1] as HTMLElement).click());
  await settle(b);
  expect((await ex1(b))!.list).toEqual([]);
  // tab a acts on what it last saw: its archive and its edit save fail closed
  expect(
    await a.evaluate(({ id, saved }) => save22(st22(id, saved.rev, 'r')).then((r) => [r, why22]), {
      id,
      saved,
    })
  ).toEqual(['already', 'gone']);
  expect((await ex1(a))!.list).toEqual([]);
  await a.evaluate((saved) => {
    x22 = fromRec22(saved);
  }, saved);
  await a.evaluate(() => go('expl'));
  await a.evaluate(() => {
    x22.step = 5;
    x22.dirty = true;
    render(false);
  });
  await click(a, "ex22('save')");
  await settle(a);
  expect((await ex1(a))!.list).toEqual([]);
  expect(await a.evaluate(() => msg22v)).not.toBe('Saved on this browser.');
});

test('V23 · Dot D2: an unreadable ex1 stays byte for byte while a goal saves; the list says so; erase removes it', async ({
  context,
}) => {
  const p = await tab(context);
  const gen = await p.evaluate(() => generation);
  const bad = { v: 1, gen, raw: '{"not":"a list"}' };
  await p.evaluate((bad) => NW.put({ ex1: bad }), bad);
  await p.reload();
  await ready(p);
  expect(await p.evaluate(() => rec7.bad22)).toBe(true);
  await p.evaluate(() => go('exps'));
  await expect(p.locator('#app')).toContainText(
    'Saved examples could not be read. Nothing was overwritten.'
  );
  await p.evaluate(async () => {
    openForm(2);
    await new Promise((r) => setTimeout(r, 30));
    $('label').value = 'Trip';
    $('amount').value = '2000';
    $('p').value = '300';
    if ($('yr')) {
      $('yr').value = '2028';
      $('mo').value = '12';
    }
    recalc();
    await submitGoal();
  });
  await settle(p);
  expect(
    await p.evaluate(() => allGoals().some((g) => g.name === 'Trip' || g.label === 'Trip'))
  ).toBe(true);
  expect((await p.evaluate(() => NW.dump())).ex1).toEqual(bad);
  // a save of an example is refused, nothing written
  await p.evaluate(() => {
    x22 = { ...blank22(), rc: 'try', aq: 'unk', mq: 'no', rq: 'unk', lq: 'later', step: 5 };
  });
  expect(await p.evaluate(() => save22(add22({ ...toRec22(x22), id: x22.id })))).toBe('damaged22');
  expect((await p.evaluate(() => NW.dump())).ex1).toEqual(bad);
  // the deliberate erase removes it
  await p.evaluate(() => {
    erase18();
    accept151();
  });
  await p.waitForEvent('load');
  await ready(p);
  expect((await p.evaluate(() => NW.dump())).ex1).toBeUndefined();
});

test('V23 · Dot D4: masked, the three routes show only the mask screen; the Goals note carries no amount or label', async ({
  context,
}) => {
  const p = await tab(context);
  await journey(p);
  await p.locator('#x22-nm').fill('Secret bonus');
  await click(p, "ex22('save')");
  await settle(p);
  await p.evaluate(() => {
    masked18 = true;
    go('exps');
  });
  const html = await p.evaluate(() => $('app').innerHTML);
  expect(html).toContain('Amounts hidden. Show them to continue.');
  expect(html).not.toContain('Secret bonus');
  await p.evaluate(() => go('goals', { global: true }));
  const g = await p.evaluate(() => $('app').innerHTML);
  expect(g).not.toContain('Secret bonus');
  expect(await p.locator('.x22g').innerText()).toBe(
    'You saved a reserve example outside Practice. ›'
  );
});

test('V23 · the guard on the journey (tab and Back); reload keeps saved examples and lands a journey on the list', async ({
  context,
}) => {
  const p = await tab(context);
  await p.evaluate(() => go('exps', { global: true }));
  await click(p, "ex22('start')");
  await p.locator('#x22-rc-got').check();
  await p.locator('#nav22-home').click();
  expect(
    await p.evaluate(() => (pop151.open ? pop151.querySelector('h2')?.textContent : null))
  ).toBe('Discard changes?');
  await p.keyboard.press('Enter');
  expect(await p.evaluate(() => [R.s, x22.rc])).toEqual(['expl', 'got']);
  await p.evaluate(() => history.back());
  await p.waitForFunction(() => pop151.open, null, { timeout: 5000 });
  await p.evaluate(() => (pop151.querySelectorAll('button')[1] as HTMLElement).click());
  await p.waitForFunction(() => R.s !== 'expl', null, { timeout: 5000 });
  expect(await p.evaluate(() => R.s)).toBe('exps');
  await journey(p, { lq: 'no' });
  await click(p, "ex22('save')");
  await settle(p);
  await p.evaluate(() => ex22('start'));
  await p.reload();
  await ready(p);
  expect(await p.evaluate(() => [R.s, known22().length])).toEqual(['exps', 1]);
  expect(JSON.stringify(await p.evaluate(() => history.state))).not.toMatch(/x-[0-9a-f]{8}-/);
});

test('V23 · audits: Discard drops the draft (no reload trap); lost examples offer Start fresh; amounts keep their language; one month reads singular; Save goes to the first error', async ({
  context,
}) => {
  const p = await tab(context);
  await p.evaluate(() => ex22('start'));
  await p.locator('#x22-rc-got').check();
  await p.locator('#nav22-home').click();
  await p.evaluate(() => (pop151.querySelectorAll('button')[1] as HTMLElement).click());
  expect(await p.evaluate(() => [R.s, x22])).toEqual(['home', null]);
  expect(
    await p.evaluate(() => {
      const e = new Event('beforeunload', { cancelable: true });
      dispatchEvent(e);
      return e.defaultPrevented;
    })
  ).toBe(false);
  // the language a number was typed in
  await p.evaluate(() => ex22('start'));
  await p.locator('#x22-rc-try').check();
  await next(p);
  await p.locator('#x22-aq-known').check();
  await p.locator('#x22-a').fill('20,000.50');
  await p.evaluate(() => {
    L = 'de';
    render(false);
  });
  expect(await p.evaluate(() => toRec22(x22).a.v)).toBe(2_000_050);
  await p.evaluate(() => {
    L = 'en';
    x22.dirty = false;
    go('exps');
  });
  // one month
  await journey(p, { n: '1', lq: 'no' });
  await expect(p.locator('.x22s')).toContainText('For the next month');
  // an answer broken after the summary: Save goes to its step with the error, nothing written
  await p.evaluate(() => {
    x22.a = 'abc';
  });
  await click(p, "ex22('save')");
  expect(await p.evaluate(() => [x22.step, Object.keys(x22.err)])).toEqual([2, ['a']]);
  expect(await ex1(p)).toBeNull();
  // lost: the marker says examples existed, the key is gone
  await p.evaluate(() => {
    x22.dirty = false;
    vault.setItem(space + 'exk22', '1');
  });
  await p.reload();
  await ready(p);
  await p.evaluate(() => go('exps'));
  await expect(p.locator('#app')).toContainText('You can start fresh.');
  await click(p, "ex22('fresh')");
  // Start fresh finishes under the lock after a store sync
  await p.waitForFunction(() => !rec7.lost22, null, { timeout: 10_000 });
  expect(await p.evaluate(() => [rec7.lost22, dur22()])).toEqual([false, 'durable']);
});

test('V23 · Dot 8244215239 (1): an edit that keeps its earmark but lowers the amount saves explicitly as Needs review; the Goals note goes after the save', async ({
  context,
}) => {
  const p = await tab(context);
  await journey(p, { rq: 'none', tg: '', lq: 'set', al: '3000' });
  await click(p, "ex22('save')");
  await settle(p);
  const id = (await ex1(p))!.list[0].id;
  expect(await p.evaluate(() => note22())).toContain('You saved a reserve example');
  await click(p, `ex22('edit','${id}')`);
  await next(p);
  await p.locator('#x22-a').fill('13000');
  await next(p);
  await next(p);
  await next(p);
  expect(await p.evaluate(() => x22.step)).toBe(5);
  await expect(p.locator('#app')).toContainText('The plan goes beyond the amount in mind.');
  await expect(p.locator('.x22s')).toContainText('Missing for this plan');
  await click(p, "ex22('save')");
  await settle(p);
  const r = (await ex1(p))!.list[0];
  expect(r).toMatchObject({
    rev: 2,
    a: { q: 'known', v: 1_300_000 },
    rs: { q: 'none', al: { q: 'yes', v: 300_000 } },
  });
  await p.evaluate(() => go('exps'));
  await expect(p.locator('#app')).toContainText('Needs review');
  expect(await p.evaluate(() => note22())).toBe('');
});

test('V23 · the released V22.1 keeps ex1 byte for byte when it saves a goal (older builds keep the new key)', async ({
  context,
}) => {
  await serveOld(context);
  const p = await tab(context);
  await journey(p);
  await click(p, "ex22('save')");
  await settle(p);
  const before = (await p.evaluate(() => NW.dump())).ex1;
  const o = await tab(context, 'en', 1280, true);
  expect(await o.evaluate(() => typeof ex22)).toBe('undefined');
  await o.evaluate(async () => {
    openForm(2);
    await new Promise((r) => setTimeout(r, 30));
    $('label').value = 'Old tab goal';
    $('amount').value = '2000';
    $('p').value = '300';
    if ($('yr')) {
      $('yr').value = '2028';
      $('mo').value = '12';
    }
    recalc();
    await submitGoal();
  });
  await o.waitForFunction(() => !busy, null, { timeout: 10_000 });
  expect((await o.evaluate(() => NW.dump())).ex1).toEqual(before);
  await p.reload();
  await ready(p);
  expect(await p.evaluate(() => known22().length)).toBe(1);
});

test('V23 · 320 px with 32 px text in German: the list and each journey step have no sideways scroll; targets at least 44 px', async ({
  context,
}) => {
  const p = await tab(context, 'de', 320);
  await p.evaluate(() => (document.documentElement.style.fontSize = '32px'));
  const measure = () =>
    p.evaluate(() => ({
      over: document.scrollingElement!.scrollWidth - innerWidth,
      small: [...document.querySelectorAll('#app button, #app input[type=radio]')]
        .map((b) => (b.closest('label') ?? b).getBoundingClientRect())
        .filter((r) => r.width > 0 && r.height < 44).length,
    }));
  await p.evaluate(() => go('exps'));
  expect(await measure()).toEqual({ over: 0, small: 0 });
  await journey(p);
  expect(await measure()).toEqual({ over: 0, small: 0 });
  for (const s of [1, 2, 3, 4]) {
    await p.evaluate((s) => {
      x22.step = s;
      render(false);
    }, s);
    expect(await measure(), 'step ' + s).toEqual({ over: 0, small: 0 });
  }
});

declare const gate194: any,
  busy: any,
  ex22busy: any,
  op10busy: any,
  pop151: any,
  generation: any,
  NW: any,
  pref: any,
  $: (id: string) => any,
  go: (s: string, o?: Record<string, unknown>) => void,
  ex22: (...a: any[]) => Promise<void>,
  note22: () => string,
  known22: () => any[],
  fmt10: (v: number, c: string) => string,
  fromRec22: (x: any) => any,
  blank22: () => any,
  toRec22: (d: any) => any,
  add22: (x: any) => any,
  save22: (b: any) => Promise<string>,
  st22: (id: string, base: number, to: string) => any,
  openForm: (k: number) => void,
  recalc: () => void,
  submitGoal: () => Promise<void>,
  allGoals: () => any[],
  balance: () => number,
  practiceTotal4: () => number,
  settingsOpen: () => void,
  erase18: () => void,
  accept151: () => void,
  render: (top?: boolean) => void,
  vault: any,
  space: any,
  dur22: () => string;
declare let R: any, x22: any, masked18: any, rec7: any, msg22v: any, why22: any, L: any;
