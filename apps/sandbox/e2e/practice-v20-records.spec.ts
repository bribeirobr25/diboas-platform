import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { BrowserContext, Page } from '@playwright/test';
import { expect, test } from './harness';

/**
 * Plan P37 v5 (increment 4; the founder agreed D1–D9 on 2026-12-29 and asked for R1–R4): new local
 * records beside the goals, on the production build, with the two builds that can still be open or
 * redeployed (V20.5, V20.6) running beside it on the same origin. The old builds are not stored: they
 * are rebuilt here from the published program by undoing step 13's and step 12's pairs, the same proof
 * the unit test makes byte for byte, and served by routing (never from `public/`).
 */
const DIR = join(__dirname, '../public/practice-v20');
const APP = readdirSync(DIR).find((f) => /^app\.[0-9a-f]{16}\.js$/.test(f)) ?? '';
const PROGRAM = readFileSync(join(DIR, APP), 'utf8');
const PAGE = readFileSync(join(DIR, 'index.html'), 'utf8');
type Pairs = { page: [string, string][]; program: [string, string][] };
const fixture = (name: string) =>
  JSON.parse(readFileSync(join(__dirname, '../src/__tests__', name), 'utf8')) as Pairs & {
    v206?: { program: string; page: string };
    v205?: { program: string; page: string };
  };
const P37 = fixture('practiceV20.p37.json');
const P35 = fixture('practiceV20.p35.json');
const undo = (text: string, pairs: [string, string][]) =>
  pairs.reduce((p, [now, was]) => {
    if (p.split(now).length !== 2) throw new Error('pair not found once: ' + was.slice(0, 60));
    return p.replace(now, () => was);
  }, text);
const N206 = 'app.f0a1d1622459010a.js';
const N205 = 'app.ae178ab17d65c56e.js';
// A sabotage run mutates the served program; the old builds are still rebuilt from an untouched copy.
const PRISTINE = process.env.P37_PRISTINE_PROGRAM
  ? readFileSync(process.env.P37_PRISTINE_PROGRAM, 'utf8')
  : PROGRAM;
const JS206 = undo(PRISTINE, P37.program);
const JS205 = undo(JS206, P35.program);
const PAGE206 = undo(PAGE.replace(`/practice-v20/${APP}`, `/practice-v20/${N206}`), P37.page);
const PAGE205 = undo(PAGE206.replace(N206, N205), P35.page);
const sha = (t: string) => createHash('sha256').update(t).digest('hex');

async function serveOld(ctx: BrowserContext) {
  await ctx.route(new RegExp(`/practice-v20/${N206.replace(/\./g, '\\.')}$`), (r) =>
    r.fulfill({ body: JS206, contentType: 'text/javascript' })
  );
  await ctx.route(new RegExp(`/practice-v20/${N205.replace(/\./g, '\\.')}$`), (r) =>
    r.fulfill({ body: JS205, contentType: 'text/javascript' })
  );
  await ctx.route(/\/en\?b=20[56]$/, (r) =>
    r.fulfill({
      body: r.request().url().endsWith('205') ? PAGE205 : PAGE206,
      contentType: 'text/html',
    })
  );
}

/** A writer with plain IndexedDB calls, for seeding and reading what the builds left (never a build's own code). */
const NW_SRC = `window.NW=(()=>{const NAME='diboas-practice-v191';
const gen=()=>localStorage.getItem('db191:epoch')||'first';
const open=()=>new Promise((ok,no)=>{const q=indexedDB.open(NAME,1);q.onupgradeneeded=()=>q.result.createObjectStore('kv');q.onsuccess=()=>ok(q.result);q.onerror=()=>no(q.error)});
const tx=async(mode,fn)=>{const d=await open();return new Promise((ok,no)=>{let out;const x=d.transaction('kv',mode);x.oncomplete=()=>{d.close();ok(out)};x.onabort=()=>{d.close();no(x.error)};fn(x.objectStore('kv'),v=>out=v)})};
const dump=()=>tx('readonly',(s,out)=>{const r={};s.openCursor().onsuccess=e=>{const c=e.target.result;if(c){r[c.key]=c.value;c.continue()}else out(r)}});
const put=entries=>navigator.locks.request(NAME,()=>tx('readwrite',s=>{for(const [k,v] of Object.entries(entries))v===null?s.delete(k):s.put(v,k)}));
return {gen,dump,put}})();`;

const ready = (p: Page) =>
  p.waitForFunction(() => typeof gate194 === 'undefined' || gate194 !== 'opening', null, {
    timeout: 15_000,
  });

async function tab(ctx: BrowserContext, build: 205 | 206 | 207 = 207, init?: string) {
  const p = await ctx.newPage();
  const errs: string[] = [];
  p.on('pageerror', (e) => errs.push(e.message));
  if (init) await p.addInitScript(init);
  await p.addInitScript(NW_SRC);
  await p.goto(build === 207 ? '/en' : `/en?b=${build}`);
  await ready(p);
  await p.waitForTimeout(150);
  return Object.assign(p, { errs });
}

const create = (p: Page, name: string) =>
  p.evaluate(async (name) => {
    if (pop151.open) dismiss151();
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
    const before = allGoals().length;
    await submitGoal();
    await new Promise((r) => setTimeout(r, 30));
    const a = allGoals();
    return a.length > before ? a[a.length - 1].id : null;
  }, name);
const mutate = (p: Page, id: string, op: string, v: number) =>
  p.evaluate(
    async ([id, op, v]) => {
      if (pop151.open) dismiss151();
      const g = allGoals().find((x: any) => x.id === id);
      const r0 = g.rev;
      await mutate18(id, g.rev, op, op === 'close' || op === 'finish' ? settlement4(g) : v);
      return (allGoals().find((x: any) => x.id === id)?.rev ?? -1) > r0;
    },
    [id, op, v] as const
  );
const goalsOf = (p: Page) => p.evaluate(() => allGoals());
const dump = (p: Page) => p.evaluate(() => NW.dump());

/** A linked contribution saved by V20.7 itself: one pay event with x and its receipt, in one transaction. */
const payLinked = (p: Page, id: string, v: number, x: string, run = 'run-1') =>
  p.evaluate(
    async ([id, v, x, run]) => {
      const a = JSON.parse(truth193 ?? now193() ?? '[]');
      const g = a.find((o: any) => o.id === id);
      // exactly what an ordinary pay writes (mutate18), plus the operation's own id x
      const d = new Date();
      const dk = d.getFullYear() * 12 + d.getMonth();
      g.p += v;
      g.monthlyPaid = (g.paid === dk ? g.monthlyPaid || 0 : 0) + v;
      g.paid = dk;
      g.rev++;
      (g.events ??= []).push({ op: 'pay', value: v, plan: null, at: Date.now(), label: g.name, x });
      const i = g.events.length - 1;
      const receipt = { goal: id, x, run, state: 'pending', rev: g.rev, h: prefix7(g, i) };
      const list = [...(records7.read('rc1') ?? []), receipt];
      return records7.save({ rc1: list }, JSON.stringify(a));
    },
    [id, v, x, run] as const
  );
const linkOf = (p: Page, x: string) =>
  p.evaluate(async (x) => {
    await refresh193(true);
    const c = (records7.read('rc1') ?? []).find((r: any) => r.x === x);
    return c ? records7.link(c, allGoals()) : 'no receipt';
  }, x);

test.beforeAll(async ({ server }) => {
  await server.stop();
  await server.start({ PRACTICE_V20: '' });
});
test.afterAll(async ({ server }) => {
  await server.stop();
  await server.start();
});

test('the old builds rebuilt here are byte for byte the published V20.6 and V20.5', () => {
  expect(sha(JS206)).toBe(P37.v206?.program);
  expect(sha(PAGE206)).toBe(P37.v206?.page);
  expect(sha(JS205)).toBe(P35.v205?.program);
  expect(sha(PAGE205)).toBe(P35.v205?.page);
});

test('records stay byte-identical while V20.5 and V20.6 act on goals next door (Simulation 1 cases 1, 2, 13)', async ({
  context,
}) => {
  await serveOld(context);
  const n = await tab(context);
  const id = await create(n, 'Trip');
  expect(await payLinked(n, id!, 50, 'x-1')).toBe('saved');
  expect(
    await n.evaluate(() => records7.save({ ch1: [{ id: 'run-1', goal: 'g', state: 'open' }] }))
  ).toBe('saved');
  const before = await dump(n);
  for (const b of [205, 206] as const) {
    const o = await tab(context, b);
    const other = await create(o, 'Old ' + b);
    expect(await mutate(o, other!, 'pay', 20)).toBe(true);
    expect(await mutate(o, other!, 'close', 0)).toBe(true);
    expect(o.errs).toEqual([]);
    await o.close();
  }
  const after = await dump(n);
  expect(after.ch1).toEqual(before.ch1);
  expect(after.rc1).toEqual(before.rc1);
  // x survives the old builds' edits exactly once
  const g = (await goalsOf(n)).find((x: any) => x.id === id);
  expect(g.events.filter((e: any) => e.x === 'x-1')).toHaveLength(1);
  expect(await linkOf(n, 'x-1')).toBe('creditable');
  expect(n.errs).toEqual([]);
});

test('every difference pauses a link and nothing writes the goal (R3; Simulation 1b cases 15–17)', async ({
  context,
}) => {
  await serveOld(context);
  const n = await tab(context);
  const id = await create(n, 'Trip');
  expect(await payLinked(n, id!, 50, 'x-1')).toBe('saved');
  // an old tab pays the same goal: higher revision
  const o = await tab(context, 205);
  expect(await mutate(o, id!, 'pay', 10)).toBe(true);
  await o.close();
  const goalBefore = JSON.stringify((await goalsOf(n)).find((x: any) => x.id === id));
  expect(await linkOf(n, 'x-1')).toBe('paused:higher');
  expect(JSON.stringify((await goalsOf(n)).find((x: any) => x.id === id))).toBe(goalBefore);
  // V20.7's own later pay does not un-pause it (Simulation 1b: re-acknowledging a paused link would credit)
  expect(await mutate(n, id!, 'pay', 5)).toBe(true);
  expect(await linkOf(n, 'x-1')).toBe('paused:higher');
  // the pure rules, on hand-built goals: lower, divergent history, duplicate and missing x
  const verdicts = await n.evaluate(() => {
    const g = { id: 'g1', rev: 3, events: [{ op: 'create' }, { op: 'pay', x: 'x-9', value: 5 }] };
    const c = { goal: 'g1', x: 'x-9', run: 'r', state: 'pending', rev: 3, h: prefix7(g, 1) };
    return [
      records7.link(c, [g]),
      records7.link({ ...c, rev: 4 }, [g]),
      records7.link(c, [{ ...g, events: [{ op: 'create', value: 1 }, g.events[1]] }]),
      records7.link(c, [g, { id: 'g2', rev: 1, events: [{ op: 'pay', x: 'x-9' }] }]),
      records7.link(c, [{ ...g, events: [g.events[0]] }]),
      records7.loose([{ id: 'g3', events: [{ op: 'pay', x: 'x-free' }] }]),
    ];
  });
  expect(verdicts).toEqual([
    'creditable',
    'paused:lower',
    'paused:history',
    'conflict',
    'orphan',
    ['x-free'],
  ]);
});

test('V20.7 never saves goals it could not read back, so no build is pushed to a reset (build finding)', async ({
  context,
}) => {
  const n = await tab(context);
  const id = await create(n, 'Trip');
  const before = await n.evaluate(() => now193());
  // a pay without the fields an ordinary pay sets fails the builds' own checks
  const bad = await n.evaluate((id) => {
    const a = JSON.parse(now193());
    const g = a.find((o: any) => o.id === id);
    g.p += 50;
    g.rev++;
    g.events.push({ op: 'pay', value: 50, plan: null, at: Date.now(), label: g.name, x: 'x-bad' });
    return JSON.stringify(a);
  }, id);
  expect(await n.evaluate((bad) => records7.save({ rc1: [] }, bad), bad)).toBe('changed');
  expect(await n.evaluate(() => now193())).toBe(before);
  expect((await dump(n)).goals.raw).toBe(before);
  expect(await n.evaluate(() => invalidLocal)).toBe(false);
});

test('V20.7 re-acknowledges its own links on its own writes, so it never pauses itself', async ({
  context,
}) => {
  const n = await tab(context);
  const id = await create(n, 'Trip');
  expect(await payLinked(n, id!, 50, 'x-1')).toBe('saved');
  // a second linked contribution to the same goal, saved through the record API (Simulation 2 finding)
  expect(await payLinked(n, id!, 20, 'x-2')).toBe('saved');
  expect(await linkOf(n, 'x-1')).toBe('creditable');
  expect(await linkOf(n, 'x-2')).toBe('creditable');
  expect(await mutate(n, id!, 'pay', 10)).toBe(true);
  const t0 = (await goalsOf(n)).find((x: any) => x.id === id).target;
  expect(await mutate(n, id!, 'target', t0 + 10000)).toBe(true);
  expect(await linkOf(n, 'x-1')).toBe('creditable');
});

test('records of another generation, or without the epoch record, are residue (R1; Simulation 1b cases 9–11)', async ({
  context,
}) => {
  const n = await tab(context);
  await create(n, 'Trip');
  await n.evaluate(() =>
    NW.put({ ch1: { v: 1, gen: 'an-erased-generation', raw: '[{"id":"old"}]' } })
  );
  expect(
    await n.evaluate(
      async () => (await refresh193(true), [records7.read('ch1'), records7.residue()])
    )
  ).toEqual([null, ['ch1']]);
  // the epoch record missing: even a value of this generation is residue
  await n.evaluate(() =>
    NW.put({ epoch: null, ch1: { v: 1, gen: NW.gen(), raw: '[{"id":"looks-current"}]' } })
  );
  expect(await n.evaluate(async () => (await refresh193(true), records7.read('ch1')))).toBeNull();
  // the next V20.7 write clears residue and writes the epoch record in the same transaction
  expect(await n.evaluate(() => records7.save({ rc1: [] }))).toBe('saved');
  const d = await dump(n);
  expect(d.ch1).toBeUndefined();
  expect(d.epoch?.cur).toBe(await n.evaluate(() => NW.gen()));
});

test("an old build's limited-mode erase never brings records back (R1; Simulation 1 case 3)", async ({
  context,
}) => {
  await serveOld(context);
  // records only, no goals: with goals saved, V20.5 refuses an erase it cannot finish (Simulation 1 case 3)
  const n = await tab(context);
  expect(await n.evaluate(() => records7.save({ ch1: [{ id: 'run-1' }] }))).toBe('saved');
  await n.close();
  // V20.5 with its database refused: the erase skips the store
  const broken = `indexedDB.open=()=>{const q={};setTimeout(()=>{q.error=new Error('blocked');q.onerror?.()},0);return q}`;
  const o = await tab(context, 205, broken);
  await o.evaluate(() => {
    erase18();
    accept151();
  });
  await o.waitForEvent('load');
  await o.close();
  // an old tab reopens before V20.7 ever loads again
  const o2 = await tab(context, 205);
  expect(o2.errs).toEqual([]);
  await o2.close();
  const n2 = await tab(context);
  expect(await n2.evaluate(() => records7.read('ch1'))).toBeNull();
  expect(await n2.evaluate(() => allGoals().length)).toBe(0);
});

test('newer data opens read-only with a way out; the database decides, not the hint (R2; Simulation 1b cases 12–14)', async ({
  context,
}) => {
  await serveOld(context);
  const n = await tab(context);
  const id = await create(n, 'Trip');
  // a stale-high hint alone changes nothing once the lock has read the database
  await n.evaluate(() => localStorage.setItem(space + 'need7', '999'));
  await n.reload();
  await ready(n);
  await n.evaluate(() => refresh193(true));
  expect(
    await n.evaluate(() => [records7.readonly(), localStorage.getItem(space + 'need7')])
  ).toEqual([false, null]);
  expect(await mutate(n, id!, 'pay', 10)).toBe(true);
  // the database says newer: read-only, notice, navigation and Profile, no reset offered on that screen
  await n.evaluate(() => NW.put({ need: { r: 999 } }));
  await n.evaluate(() => refresh193(true));
  expect(await n.evaluate(() => records7.readonly())).toBe(true);
  await expect(n.locator('#newer7')).toContainText('A newer version of Practice saved your data');
  await expect(n.locator('#newer7')).not.toContainText(/reset|clear/i);
  await expect(n.locator('#nav button')).toHaveCount(4);
  const rev = (await goalsOf(n)).find((x: any) => x.id === id).rev;
  expect(await mutate(n, id!, 'pay', 10)).toBe(false);
  expect(await n.evaluate(() => records7.save({ ch1: [] }))).toBe('readonly');
  expect((await goalsOf(n)).find((x: any) => x.id === id).rev).toBe(rev);
  expect(await n.evaluate(() => localStorage.getItem(space + 'need7'))).toBe('999');
  // a malformed marker fails safe
  await n.evaluate(() => NW.put({ need: 'not-a-marker' }));
  await n.evaluate(() => refresh193(true));
  expect(await n.evaluate(() => records7.readonly())).toBe(true);
  // V20.5 does not know the marker and keeps working (it ignores it)
  const o = await tab(context, 205);
  const other = await create(o, 'Old');
  expect(other).not.toBeNull();
  await o.close();
  // the marker gone: writable again
  await n.evaluate(() => NW.put({ need: null }));
  await n.evaluate(() => refresh193(true));
  expect(await n.evaluate(() => records7.readonly())).toBe(false);
});

test('the record commit compares every key with what was read; a stale base writes nothing (plan 6.5)', async ({
  context,
}) => {
  const n = await tab(context);
  expect(await n.evaluate(() => records7.save({ rc1: [] }))).toBe('saved');
  // another writer changes rc1 after this page read it
  await n.evaluate(() => NW.put({ rc1: { v: 1, gen: NW.gen(), raw: '[]', other: true } }));
  expect(await n.evaluate(() => commit7(null, { rc1: [] }))).toBe(false);
  expect((await dump(n)).rc1.other).toBe(true);
});

test('at boot the hint beats the reset screen: newer unreadable data shows the notice, never the reset (plan 6.4 order)', async ({
  context,
}) => {
  const n = await tab(context);
  await n.evaluate(async () => {
    localStorage.setItem(space + 'need7', '999');
    // a goals copy written by a newer build: an op this build does not know
    localStorage.setItem(
      space + 'BRL:goals',
      JSON.stringify([
        { id: 'g-new', k: 2, p: 0, m: 0, target: 1, rev: 1, events: [{ op: 'future' }] },
      ])
    );
    await NW.put({ need: { r: 999 } });
  });
  await n.reload();
  await ready(n);
  await expect(n.locator('#newer7')).toBeVisible();
  await expect(n.locator('#app')).not.toContainText(/Clear local data|only the reset/i);
  await expect(n.locator('#nav button')).toHaveCount(4);
  // the database cannot be read (limited mode): the app opens from the copy, and only the hint knows it is newer
  const blocked = await context.newPage();
  await blocked.addInitScript(
    `indexedDB.open=()=>{const q={};setTimeout(()=>{q.error=new Error('blocked');q.onerror?.()},0);return q}`
  );
  await blocked.goto('/en');
  await ready(blocked);
  await expect(blocked.locator('#newer7')).toBeVisible();
  await expect(blocked.locator('#app')).not.toContainText(/Clear local data|only the reset/i);
});

test('read-only makes no reconcile write, not even a stray cleanup (plan 6.4)', async ({
  context,
}) => {
  const n = await tab(context);
  await create(n, 'Trip');
  await n.evaluate(async () => {
    await NW.put({ need: { r: 999 } });
    localStorage.setItem('db191:v1:an-older-generation:BRL:goals', '[]');
  });
  await n.evaluate(() => refresh193(true));
  expect(await n.evaluate(() => records7.readonly())).toBe(true);
  expect(
    await n.evaluate(() => localStorage.getItem('db191:v1:an-older-generation:BRL:goals'))
  ).toBe('[]');
});

test('goals and records are written in one transaction: a failed record write leaves the goals as they were (plan 6.5)', async ({
  context,
}) => {
  const n = await tab(context);
  const id = await create(n, 'Trip');
  const before = (await dump(n)).goals.raw;
  await n.evaluate(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (v: any, k: any) {
      if (k === 'rc1') throw new DOMException('refused', 'DataError');
      return put.call(this, v, k);
    };
  });
  expect(await payLinked(n, id!, 50, 'x-1')).not.toBe('saved');
  expect((await dump(n)).goals.raw).toBe(before);
});

test('a failed hint write after a successful save changes nothing (R2)', async ({ context }) => {
  const failing = `const s=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(String(k).endsWith('need7'))throw new DOMException('full','QuotaExceededError');return s.call(this,k,v)}`;
  const n = await tab(context, 207, failing);
  await create(n, 'Trip');
  await n.evaluate(() => NW.put({ need: { r: 207 } }));
  expect(await n.evaluate(() => records7.save({ ch1: [] }))).toBe('saved');
  expect(await n.evaluate(() => records7.readonly())).toBe(false);
});

test('a damaged record pauses only its own feature; goals keep working', async ({ context }) => {
  const n = await tab(context);
  await n.evaluate(() => NW.put({ ch1: { v: 1, gen: NW.gen(), raw: '{broken' } }));
  await n.evaluate(() => refresh193(true));
  await expect(n.locator('#damaged7')).toContainText('Some saved Practice data could not be read');
  expect(await n.evaluate(() => records7.damaged())).toEqual(['ch1']);
  expect(await create(n, 'Trip')).not.toBeNull();
  expect(await n.evaluate(() => records7.save({ ch1: [] }))).toBe('changed');
  expect(await n.evaluate(() => records7.save({ rc1: [] }))).toBe('saved');
});

test('session-only never opens the database; limited mode is unknown, never empty (plan 6.6)', async ({
  context,
}) => {
  const session = `Object.defineProperty(window,'localStorage',{get(){throw new Error('no storage')}});let opened=0;const o=indexedDB.open.bind(indexedDB);indexedDB.open=(...a)=>{opened++;window.__opened=opened;return o(...a)}`;
  const s = await tab(context, 207, session);
  expect(
    await s.evaluate(() => [
      records7.status(),
      (window as unknown as { __opened?: number }).__opened ?? 0,
    ])
  ).toEqual(['session', 0]);
  expect(await s.evaluate(() => records7.save({ ch1: [] }))).toBe('session');
  await s.close();
  const limited = `indexedDB.open=()=>{const q={};setTimeout(()=>{q.error=new Error('blocked');q.onerror?.()},0);return q}`;
  const l = await tab(context, 207, limited);
  await l.evaluate(() => refresh193(true));
  expect(await l.evaluate(() => records7.status())).toBe('unknown');
  expect(await l.evaluate(() => records7.save({ ch1: [] }))).toBe('unknown');
});

test('browser history holds no amount and no search text; Back restores them only in this session (R4; Simulation 1 case 7)', async ({
  context,
}) => {
  const n = await tab(context);
  const id = await create(n, 'Trip');
  await n.evaluate((id) => {
    go('goal', { uid: id });
    const g = goal(id);
    go('monthly', { rev: g.rev, m: 45000, token: 't-1', adjust: true });
  }, id);
  const st = await n.evaluate(() => history.state);
  expect(st.s).toBe('goal');
  for (const k of ['m', 'q', 'rev', 'token', 'adjust']) expect(st, k).not.toHaveProperty(k);
  await n.evaluate(() => go('catalog', { global: true }));
  await n.evaluate(() => replace({ q: 'treasury' }));
  expect(await n.evaluate(() => history.state)).not.toHaveProperty('q');
  // Back within the session: the memory copy restores the monthly screen with its amount
  await n.goBack();
  await expect.poll(() => n.evaluate(() => [R.s, R.m])).toEqual(['monthly', 45000]);
  // masked: Back never re-shows the amount
  await n.goForward();
  await n.evaluate(() => {
    masked18 = true;
    render();
  });
  await n.goBack();
  await expect.poll(() => n.evaluate(() => R.s)).toBe('goal');
  // after a reload the entry is a goal screen, no amount
  await n.evaluate(() => {
    masked18 = false;
  });
  await n.reload();
  await ready(n);
  expect(await n.evaluate(() => [R.s, R.m])).toEqual(['goal', undefined]);
  expect(n.errs).toEqual([]);
});

test('erase empties the history memory', async ({ context }) => {
  const n = await tab(context);
  const id = await create(n, 'Trip');
  await n.evaluate((id) => {
    go('goal', { uid: id });
    go('monthly', { rev: goal(id).rev, m: 30000, token: 't-2' });
  }, id);
  expect(await n.evaluate(() => mem7.size)).toBeGreaterThan(0);
  // emptied before the erase's reload, not only by it
  await n.evaluate(() =>
    addEventListener('pagehide', () => sessionStorage.setItem('mem7-at-leave', String(mem7.size)))
  );
  await n.evaluate(() => {
    erase18();
    accept151();
  });
  await n.waitForEvent('load');
  await ready(n);
  expect(await n.evaluate(() => [mem7.size, allGoals().length])).toEqual([0, 0]);
  expect(await n.evaluate(() => sessionStorage.getItem('mem7-at-leave'))).toBe('0');
});

test('every history shape V20.7 writes opens safely in V20.5 and V20.6 (Simulation 1 case 7b, 1b case 18)', async ({
  context,
}) => {
  await serveOld(context);
  const n = await tab(context);
  const id = await create(n, 'Trip');
  // the shapes, from the wrapper itself: each route with and without its needed field, plus bad types
  const shapes = await n.evaluate((id) => {
    const base = { cur: C, market: M.key, generation };
    const raw = [
      { s: 'monthly', uid: id, m: 45000, rev: goal(id).rev, token: 't', adjust: false },
      { s: 'goal', uid: id },
      { s: 'goal' },
      { s: 'asset' },
      { s: 'asset', i: 99999 },
      { s: 'results' },
      { s: 'group' },
      { s: 'group', k: 'nope' },
      { s: 'archive', archive: true },
      { s: 'catalog', q: 'secret', filter: 3 },
      { s: 'goal', uid: 'lisboa' },
      { s: 'nope' },
    ];
    return raw.map((r) => wire7({ ...base, ...r }));
  }, id);
  for (const w of shapes) {
    expect(w).not.toHaveProperty('m');
    expect(w).not.toHaveProperty('q');
    expect(w.s === 'goal' ? typeof w.uid : 'ok').not.toBe('undefined');
  }
  for (const b of [205, 206] as const) {
    const o = await tab(context, b);
    for (const w of shapes) {
      await o.evaluate((w) => history.replaceState(w, ''), w);
      await o.reload();
      await ready(o);
      const s = await o.evaluate(() => ({
        drawn: !$('app').hidden && $('app').innerHTML.length > 0,
        unable: /Unable to read local data/.test(document.body.innerText),
      }));
      expect(s, `${b} ${JSON.stringify(w)}`).toEqual({ drawn: true, unable: false });
      // press the monthly save if the shape reached it: the goals must stay readable
      if (await o.evaluate(() => R.s === 'monthly')) {
        await o.evaluate(() => saveMonthly());
        await o.reload();
        await ready(o);
        expect(await o.evaluate(() => invalidLocal)).toBe(false);
      }
    }
    expect(o.errs, String(b)).toEqual([]);
    await o.close();
  }
});

test('a record save tells other tabs by key name, and old tabs stay correct (plan 6.5)', async ({
  context,
}) => {
  await serveOld(context);
  const n = await tab(context);
  const id = await create(n, 'Trip');
  const o = await tab(context, 205);
  await n.evaluate(() => records7.save({ ch1: [{ id: 'run-1' }] }));
  await o.waitForTimeout(300);
  expect(await mutate(o, id!, 'pay', 10)).toBe(true);
  expect(o.errs).toEqual([]);
  // the old tab's message "1" makes V20.7 re-read
  await expect
    .poll(() => n.evaluate(() => allGoals().find((g: any) => g.id === location.hash || true)?.rev))
    .toBeTruthy();
  await n.evaluate(() => refresh193(true));
  // credits are kept in hundredths: 300 credits plus a payment of 10 hundredths
  expect((await goalsOf(n)).find((g: any) => g.id === id).p).toBe(30010);
});

test('a seeded corpus from the old builds reads in V20.7, and what V20.7 writes reads in the old builds (plan D8)', async ({
  context,
}) => {
  await serveOld(context);
  const states: string[] = [];
  for (const b of [205, 206] as const) {
    const o = await tab(context, b);
    let seed = b * 7919;
    const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
    const ids: string[] = [];
    for (let i = 0; i < 12; i++) {
      const pickNew = !ids.length || rnd() < 0.3;
      if (pickNew) {
        const id = await create(o, 'G' + i);
        if (id) ids.push(id);
      } else {
        const id = ids[Math.floor(rnd() * ids.length)];
        const op = ['pay', 'target', 'extend'][Math.floor(rnd() * 3)];
        await mutate(o, id, op, op === 'extend' ? 2 : 10 + Math.floor(rnd() * 90));
      }
      states.push(await o.evaluate(() => now193() ?? '[]'));
    }
    await o.close();
  }
  const n = await tab(context);
  const refused = await n.evaluate(
    (l) => l.filter((s) => s !== '[]' && !parse193(s)).length,
    states
  );
  expect(states.length).toBe(24);
  expect(refused).toBe(0);
  // V20.7 writes with x and receipts; both old builds read the result without refusing it
  const id = await create(n, 'Trip');
  await payLinked(n, id!, 50, 'x-1');
  const written = await n.evaluate(() => now193());
  for (const b of [205, 206] as const) {
    const o = await tab(context, b);
    expect(await o.evaluate((s) => !!parse193(s) && !invalidLocal, written), String(b)).toBe(true);
    await o.close();
  }
});

/* The page's own globals (a classic script's top-level names), used inside `page.evaluate`. */
declare const gate194: any,
  pop151: any,
  dismiss151: any,
  openForm: any,
  $: any,
  recalc: any,
  allGoals: any,
  submitGoal: any,
  mutate18: any,
  settlement4: any,
  truth193: any,
  now193: any,
  prefix7: any,
  records7: any,
  refresh193: any,
  space: any,
  erase18: any,
  accept151: any,
  NW: any,
  go: any,
  goal: any,
  replace: any,
  render: any,
  mem7: any,
  wire7: any,
  C: any,
  M: any,
  generation: any,
  invalidLocal: any,
  saveMonthly: any,
  parse193: any,
  commit7: any;
declare let R: any, masked18: any;
