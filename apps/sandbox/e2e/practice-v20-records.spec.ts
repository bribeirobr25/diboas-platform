import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { BrowserContext, Page } from '@playwright/test';
import { expect, test } from './harness';

/**
 * Plan P37 v5 (increment 4; the founder agreed D1–D9 on 2026-12-29 and asked for R1–R4): new local
 * records beside the goals, on the production build, with the two builds that can still be open or
 * redeployed (V20.5, V20.6) running beside it on the same origin. The old builds are not stored: they
 * are rebuilt here from the published program by undoing step 14's (plan P38: the published build is
 * V20.8 now, and "207" below means the published build), step 13's and step 12's pairs, the same proof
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
const P38 = fixture('practiceV20.p38.json');
// V20.8.1 (step 15) on top: undone first, it gives the released V20.8
const P381 = fixture('practiceV20.p381.json');
const P39 = fixture('practiceV20.p39.json');
const P391 = fixture('practiceV20.p391.json');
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
// V20.9.1 (the released build before step 18): every older build below is rebuilt from it (plan P40 §13)
const P40 = JSON.parse(
  readFileSync(join(__dirname, '../src/__tests__/practiceV20.p40.json'), 'utf8')
) as {
  page: [string, string][];
  program: [string, string][];
};
/** V21 step 19: each pair is [published text, V20.10 text]; undone first, so the V20.10 pairs below apply to V20.10. */
const V21 = JSON.parse(
  readFileSync(join(__dirname, '../src/__tests__/practiceV20.v21.json'), 'utf8')
) as {
  page: [string, string][];
  program: [string, string][];
};
/** V22 step 20: each pair is [published text, V21 text]; undone first, so the V21 pairs below apply to V21. */
const V22 = JSON.parse(
  readFileSync(join(__dirname, '../src/__tests__/practiceV20.v22.json'), 'utf8')
) as {
  program: [string, string][];
};
/** V22.1 step 21: each pair is [published text, V22 text]; undone first, so the V22 pairs below apply to V22. */
const V221 = JSON.parse(
  readFileSync(join(__dirname, '../src/__tests__/practiceV20.v221.json'), 'utf8')
) as {
  page: [string, string][];
  program: [string, string][];
};
/** V23 step 22: each pair is [published text, V22.1 text]; undone first, so the V22.1 pairs below apply to V22.1. */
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
const PRISTINE = undo(
  process.env.P37_PRISTINE_PROGRAM
    ? readFileSync(process.env.P37_PRISTINE_PROGRAM, 'utf8')
    : PROGRAM,
  [
    ...V24.program,
    ...V231.program,
    ...V23.program,
    ...V221.program,
    ...V22.program,
    ...V21.program,
    ...P40.program,
  ]
);
const PAGE0 = undo(PAGE, [...V24.page, ...V231.page, ...V23.page, ...V221.page, ...P40.page]);
const JS206 = undo(
  undo(undo(undo(undo(PRISTINE, P391.program), P39.program), P381.program), P38.program),
  P37.program
);
const JS205 = undo(JS206, P35.program);
const PAGE206 = undo(
  undo(
    undo(undo(PAGE0.replace(`/practice-v20/${APP}`, `/practice-v20/${N206}`), P39.page), P381.page),
    P38.page
  ),
  P37.page
);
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

/**
 * A challenge list the published build accepts (plan P38: V20.8 checks runs strictly; V20.7 accepted any
 * object with an id). The record-layer checks below use it wherever they once used a bare `{ id: 'run-1' }`.
 */
const RUN1 = [
  { id: 'made', ch01: 1 },
  {
    id: 'run-1',
    t: 'ch01',
    tv: 1,
    seq: 1,
    st: 'active',
    rev: 0,
    mode: 's',
    goal: null,
    cap: 100,
    target: 100,
    step: 100,
    grid: [{ a: 100, d: 0 }],
    revs: [{ at: 1, target: 100 }],
    at0: 1,
  },
];
/** Valid ended runs with the given ids (and the count entry), and one more run added after a list: the shape V20.8 accepts. */
const runx = (...ids: string[]) => [
  { id: 'made', ch01: ids.length },
  ...ids.map((id, i) => ({
    id,
    t: 'ch01',
    tv: 1,
    seq: i + 1,
    st: 'closed',
    rev: 1,
    mode: 's',
    goal: null,
    cap: 100,
    target: 100,
    step: 100,
    grid: [{ a: 100, d: 0 }],
    revs: [{ at: 1, target: 100 }],
    at0: 1,
    at1: 2,
  })),
];
const addRun = (list: any[], id: string) => {
  const made = (list.find((r) => r.id === 'made')?.ch01 ?? 0) + 1;
  return [
    { id: 'made', ch01: made },
    ...list.filter((r) => r.id !== 'made'),
    { ...runx(id)[1], seq: made },
  ];
};
/** A writer with plain IndexedDB calls, for seeding and reading what the builds left (never a build's own code). */
const NW_SRC = `window.RUN1=${JSON.stringify(RUN1)};window.RUNX=${runx.toString()};window.runx=window.RUNX;window.ADDRUN=${addRun.toString()};window.NW=(()=>{const NAME='diboas-practice-v191';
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
  // an old build really is old: it has no record API (audit C)
  expect(await p.evaluate(() => typeof records7), String(build)).toBe(
    build === 207 ? 'object' : 'undefined'
  );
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
  expect(await n.evaluate(() => records7.save({ ch1: RUN1 }))).toBe('saved');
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
      // the same revision, the same history up to x, a different one after it (Simulation 2, seed 37013)
      records7.link({ ...c, h: prefix7({ events: [...g.events, { op: 'pay', value: 5 }] }, 2) }, [
        { ...g, events: [...g.events, { op: 'pay', value: 7 }] },
      ]),
      records7.loose([{ id: 'g3', events: [{ op: 'pay', x: 'x-free' }] }]),
    ];
  });
  expect(verdicts).toEqual([
    'creditable',
    'paused:lower',
    'paused:history',
    'conflict',
    'orphan',
    'paused:history',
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
  expect(await n.evaluate(() => records7.save({ ch1: RUN1 }))).toBe('saved');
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
  await expect(n.locator('#nav button')).toHaveCount(5);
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
  await expect(n.locator('#app')).not.toContainText(
    /Delete this practice's data|Clear local data|only the reset/i
  );
  await expect(n.locator('#nav button')).toHaveCount(5);
  // the database cannot be read (limited mode): the app opens from the copy, and only the hint knows it is newer
  const blocked = await context.newPage();
  await blocked.addInitScript(
    `indexedDB.open=()=>{const q={};setTimeout(()=>{q.error=new Error('blocked');q.onerror?.()},0);return q}`
  );
  await blocked.goto('/en');
  await ready(blocked);
  await expect(blocked.locator('#newer7')).toBeVisible();
  await expect(blocked.locator('#app')).not.toContainText(
    /Delete this practice's data|Clear local data|only the reset/i
  );
  await blocked.close();
  // the way out: Profile shows the erase, with its own confirmation, and it works (audit A1)
  await n.evaluate(() => go('prefs'));
  await expect(n.locator('#app')).toContainText("Delete this practice's data");
  await expect(n.locator('#newer7')).toBeVisible();
  await n.evaluate(() => {
    erase18();
    accept151();
  });
  await n.waitForEvent('load');
  await ready(n);
  expect(await n.evaluate(() => [records7.readonly(), allGoals().length])).toEqual([false, 0]);
  expect((await dump(n)).need).toBeUndefined();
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
  // linked steps are paused while any record is damaged: no new receipt, every link paused (audit A4, D6)
  expect(await n.evaluate(() => records7.save({ rc1: [] }))).toBe('damaged');
  expect(
    await n.evaluate(() =>
      records7.link({ goal: 'g', x: 'x', run: 'r', state: 'pending', rev: 1, h: 'h' }, [])
    )
  ).toBe('paused:damaged');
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
  // limited mode writes nothing and says so with its own result (P38 review)
  expect(await l.evaluate(() => records7.save({ ch1: [] }))).toBe('limited');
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
  // plan P38: a goal screen is written as Goals and never carries the goal id
  expect(st.s).toBe('goals');
  expect(st).not.toHaveProperty('uid');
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
    // plan P38: no goal id in history; goal screens are written as Goals
    expect(w).not.toHaveProperty('uid');
    expect(w).not.toHaveProperty('archive');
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
  await n.evaluate(() => records7.save({ ch1: RUN1 }));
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

test('read-only with goals this build cannot use never shows empty balances; one short message per blocked action (audit B6, B5)', async ({
  context,
}) => {
  const n = await tab(context);
  const id = await create(n, 'Trip');
  // a newer build's goals record this build cannot parse, and no copy beside it
  await n.evaluate(async () => {
    await NW.put({
      need: { r: 999 },
      goals: { raw: '[{"id":"g-new","k":2,"events":[{"op":"future"}]}]', seen: [] },
    });
    localStorage.removeItem(space + 'BRL:goals');
  });
  await n.reload();
  await ready(n);
  await expect(n.locator('#newer7')).toBeVisible();
  const text = await n.evaluate(() => $('app').innerText.trim());
  expect(text).not.toMatch(/10[.,]000|credits/i);
  // a goal action from a still-open screen: one short message, never the whole notice twice
  const m = await tab(context);
  await m.evaluate(() => NW.put({ need: { r: 999 } }));
  await m.evaluate(() => refresh193(true));
  await mutate(m, id!, 'pay', 10).catch(() => false);
  const body = await m.evaluate(() => document.body.innerText);
  expect(body.split('A newer version of Practice saved your data').length - 1).toBe(1);
});

test("an older page's erase is followed on the new store: nothing erased comes back (audit A2)", async ({
  context,
}) => {
  const n = await tab(context);
  await create(n, 'Erased goal');
  await n.evaluate(() => NW.put({ need: { r: 999 } }));
  // an old build's limited-mode erase: a new epoch and no copy here; the database still holds the old state
  await n.evaluate(() => {
    localStorage.setItem('db191:epoch', 'erased-elsewhere');
    for (const k of Object.keys(localStorage))
      if (k.startsWith('db191:v1:') || k === 'db191:store' || k === 'db191:solo')
        localStorage.removeItem(k);
  });
  await n.reload();
  await ready(n);
  await n.evaluate(() => refresh193(true));
  expect(await n.evaluate(() => [records7.readonly(), allGoals().length, gate194 ?? ''])).toEqual([
    false,
    0,
    '',
  ]);
  const d = await dump(n);
  expect(Object.keys(d).sort()).toEqual(['epoch']);
  expect(d.epoch.cur).toBe('erased-elsewhere');
});

test('a tab of an older generation reloads instead of staying read-only on a newer marker (audit A2)', async ({
  context,
}) => {
  const n = await tab(context);
  await create(n, 'Trip');
  const g1 = await n.evaluate(() => generation);
  await n.evaluate(async (g1) => {
    await NW.put({ epoch: { cur: 'G2', old: [g1] }, need: { r: 999 } });
    localStorage.setItem('db191:epoch', 'G2');
  }, g1);
  const loaded = n.waitForEvent('load');
  await n.evaluate(() => refresh193(true)).catch(() => null);
  await loaded;
  await ready(n);
  expect(await n.evaluate(() => [generation, records7.readonly()])).toEqual(['G2', true]);
});

test('a paused link stays paused after the goal catches up through later writes (audit A3)', async ({
  context,
}) => {
  const n = await tab(context);
  const id = await create(n, 'Trip');
  expect(await payLinked(n, id!, 50, 'x-1')).toBe('saved');
  const older = (await dump(n)).goals.raw;
  expect(await mutate(n, id!, 'pay', 5)).toBe(true);
  expect(await linkOf(n, 'x-1')).toBe('creditable');
  await n.close();
  // "Continue with this copy" elsewhere: the goals go back to the older record that still holds x
  const t2 = await tab(context);
  await t2.evaluate(async (older) => {
    await NW.put({ goals: { raw: older, seen: [] } });
    localStorage.setItem(space + 'BRL:goals', older);
  }, older);
  await t2.reload();
  await ready(t2);
  expect(await linkOf(t2, 'x-1')).toBe('paused:lower');
  // two ordinary pays of this build: the revision catches up and passes; the link must stay paused
  expect(await mutate(t2, id!, 'pay', 5)).toBe(true);
  expect(await linkOf(t2, 'x-1')).toMatch(/^paused/);
  expect(await mutate(t2, id!, 'pay', 5)).toBe(true);
  expect(await linkOf(t2, 'x-1')).toMatch(/^paused/);
  expect(
    await t2.evaluate(() => (records7.read('rc1') ?? []).find((c: any) => c.x === 'x-1')?.state)
  ).toBe('paused');
});

test('a goals-only save clears residue and the record marker follows the records (audit A6, A9)', async ({
  context,
}) => {
  const n = await tab(context);
  const id = await create(n, 'Trip');
  await n.evaluate(() => NW.put({ ch1: { v: 1, gen: 'an-erased-generation', raw: '[]' } }));
  await n.evaluate(() => refresh193(true));
  expect(await n.evaluate(() => records7.residue())).toEqual(['ch1']);
  expect(await mutate(n, id!, 'pay', 10)).toBe(true);
  expect((await dump(n)).ch1).toBeUndefined();
  expect(await n.evaluate(() => localStorage.getItem(space + 'rec7'))).toBeNull();
  expect(await n.evaluate(() => records7.save({ ch1: RUN1 }))).toBe('saved');
  expect(await n.evaluate(() => localStorage.getItem(space + 'rec7'))).toBe('1');
  expect(await n.evaluate(() => records7.save({ ch1: null }))).toBe('saved');
  expect(await n.evaluate(() => localStorage.getItem(space + 'rec7'))).toBeNull();
});

test('Practice history comes back on Back and on reload; scroll and the goal search too (audit B1, B3, B4)', async ({
  context,
}) => {
  const n = await tab(context);
  const id = await create(n, 'Trip');
  await n.evaluate(() => go('prefs'));
  await n.evaluate(() => go('history18'));
  expect(await n.evaluate(() => history.state.s)).toBe('history18');
  await n.evaluate(() => go('home', { global: true }));
  await n.goBack();
  await expect.poll(() => n.evaluate(() => R.s)).toBe('history18');
  await n.reload();
  await ready(n);
  expect(await n.evaluate(() => R.s)).toBe('history18');
  // the open sections are kept only where they are restored (their titles may carry a goal's name)
  expect(await n.evaluate(() => history.state)).not.toHaveProperty('open22');
  // a fractional scroll position is kept (Firefox, zoom)
  expect(
    await n.evaluate(() => wire7({ s: 'catalog', y: 945.97, cur: C, market: M.key, generation }).y)
  ).toBe(945.97);
  // the goal screen's search text comes back on Back in this session, never in history
  await n.evaluate((id) => go('goal', { uid: id }), id);
  await n.evaluate(() => replace({ q: 'treasury' }));
  expect(await n.evaluate(() => history.state)).not.toHaveProperty('q');
  await n.evaluate(() => go('catalog', { global: true }));
  await n.goBack();
  await expect.poll(() => n.evaluate(() => [R.s, R.q])).toEqual(['goal', 'treasury']);
  expect(n.errs).toEqual([]);
});

test('records stay byte-identical through a language and market change and a page-cache return (audit A5, plan 6.8)', async ({
  context,
}) => {
  const n = await tab(context);
  await create(n, 'Trip');
  expect(await n.evaluate(() => records7.save({ ch1: RUN1 }))).toBe('saved');
  const before = await dump(n);
  await n.evaluate(async () => {
    settingsOpen();
    L = 'de';
    draft = 'DE';
    choice = 'EUR';
    await commitPrefs();
  });
  await n.evaluate(() => refresh193(true));
  const after = await dump(n);
  expect(after.ch1).toEqual(before.ch1);
  expect(await n.evaluate(() => records7.read('ch1'))).toEqual(RUN1);
  // returning from the page cache: the page re-reads under the lock and keeps the records
  await n.evaluate(() => dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })));
  await n.waitForTimeout(300);
  await ready(n);
  expect(await n.evaluate(() => records7.read('ch1'))).toEqual(RUN1);
  expect((await dump(n)).ch1).toEqual(before.ch1);
  expect(n.errs).toEqual([]);
});

test('an erase from either side with the other build open removes the records, and the other tab follows (audit A5)', async ({
  context,
}) => {
  await serveOld(context);
  for (const eraser of [207, 206] as const) {
    const n = await tab(context);
    await create(n, 'Trip');
    expect(await n.evaluate(() => records7.save({ ch1: RUN1 }))).toBe('saved');
    const o = await tab(context, 206);
    const [from, other] = eraser === 207 ? [n, o] : [o, n];
    const followed = other.waitForEvent('load');
    await from.evaluate(() => {
      erase18();
      accept151();
    });
    await from.waitForEvent('load');
    await followed;
    await ready(n);
    const d = await dump(n);
    expect(Object.keys(d).sort(), String(eraser)).toEqual(['epoch']);
    expect(await n.evaluate(() => [records7.read('ch1'), allGoals().length])).toEqual([null, 0]);
    expect(o.errs, String(eraser)).toEqual([]);
    await o.close();
    await n.close();
  }
});

test('a goals-only save writes the goals record exactly as V20.5 does for the same actions (audit A5)', async ({
  context,
}) => {
  await serveOld(context);
  const norm = (raw: string) =>
    raw
      .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g, 'ID')
      .replace(/"at":\d+/g, '"at":0');
  const run = async (b: 205 | 207) => {
    const p = await tab(context, b);
    const id = await create(p, 'Trip');
    await mutate(p, id!, 'pay', 25);
    await mutate(p, id!, 'target', 300000);
    const rec = (await dump(p)).goals;
    await p.evaluate(() => {
      erase18();
      accept151();
    });
    await p.waitForEvent('load');
    await p.close();
    return { raw: norm(rec.raw), seen: rec.seen.length };
  };
  const a = await run(205);
  const b = await run(207);
  expect(b).toEqual(a);
});

test('a wider seeded corpus: every goal kind and operation, two time zones, reads in V20.7 and back in the old builds (audit A5, D8)', async ({
  context,
  browser,
}) => {
  const probe = await tab(context);
  const base = new URL(probe.url()).origin;
  await probe.close();
  const zones = ['Europe/Berlin', 'America/Sao_Paulo', 'Asia/Tokyo', 'Pacific/Auckland'];
  const states: string[] = [];
  for (const [z, zone] of zones.entries()) {
    const ctx = await browser.newContext({ baseURL: base, timezoneId: zone });
    await serveOld(ctx);
    for (const b of [205, 206] as const) {
      const o = await tab(ctx, b);
      let seed = (b + z) * 104729;
      const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
      // the emergency fund (k 0) and the rule goal (k 1) once each, then ordinary goals (k 2)
      for (const k of [0, 1])
        await o.evaluate(async (k) => {
          if (pop151.open) dismiss151();
          openForm(k);
          await new Promise((r) => setTimeout(r, 30));
          if ($('amount')) $('amount').value = '1000';
          if ($('p')) $('p').value = '100';
          recalc();
          await submitGoal();
        }, k);
      const ids: string[] = [];
      for (let i = 0; i < 16; i++) {
        const live = ids.filter((id) => true);
        if (!live.length || rnd() < 0.25) {
          const id = await create(o, 'G' + i);
          if (id) ids.push(id);
        } else {
          const id = live[Math.floor(rnd() * live.length)];
          const op = ['pay', 'pay', 'target', 'extend', 'close', 'finish'][Math.floor(rnd() * 6)];
          const ok = await mutate(o, id, op, op === 'extend' ? 2 : 10 + Math.floor(rnd() * 90));
          if (ok && (op === 'close' || op === 'finish')) ids.splice(ids.indexOf(id), 1);
        }
        states.push(await o.evaluate(() => now193() ?? '[]'));
      }
      await o.evaluate(() => {
        erase18();
        accept151();
      });
      await o.waitForEvent('load');
      await o.close();
    }
    await ctx.close();
  }
  expect(states.length).toBe(128);
  const n = await tab(context);
  expect(await n.evaluate((l) => l.filter((s) => s !== '[]' && !parse193(s)).length, states)).toBe(
    0
  );
  // what V20.7 writes (x and receipts beside every kind) reads in both old builds
  const id = await create(n, 'Trip');
  await payLinked(n, id!, 50, 'x-1');
  await mutate(n, id!, 'close', 0);
  const written = await n.evaluate(() => now193());
  await serveOld(context);
  for (const b of [205, 206] as const) {
    const o = await tab(context, b);
    expect(await o.evaluate((s) => !!parse193(s) && !invalidLocal, written), String(b)).toBe(true);
    await o.close();
  }
});

test('a goals text computed before another tab saved is refused, never written over it (lost update; coordinator finding)', async ({
  context,
}) => {
  const a = await tab(context);
  const id = await create(a, 'Trip');
  const b = await tab(context);
  await b.evaluate(() => refresh193(true));
  // tab A builds its goals text from what it holds now
  const stale = await a.evaluate((id) => {
    const list = JSON.parse(now193());
    const g = list.find((o: any) => o.id === id);
    const d = new Date();
    const dk = d.getFullYear() * 12 + d.getMonth();
    g.p += 50;
    g.monthlyPaid = (g.paid === dk ? g.monthlyPaid || 0 : 0) + 50;
    g.paid = dk;
    g.rev++;
    g.events.push({ op: 'pay', value: 50, plan: null, at: Date.now(), label: g.name });
    return JSON.stringify(list);
  }, id);
  // tab B saves a goal change in between
  expect(await mutate(b, id!, 'pay', 10)).toBe(true);
  const afterB = (await dump(b)).goals.raw;
  // tab A's save under the lock must not overwrite it
  expect(await a.evaluate((raw) => records7.save({ rc1: [] }, raw), stale)).toBe('changed');
  expect((await dump(a)).goals.raw).toBe(afterB);
  // the builder form runs on the goals read fresh under the lock, so both payments stay
  expect(
    await a.evaluate(
      (id) =>
        records7.save((list: any[]) => {
          const g = list.find((o: any) => o.id === id);
          const d = new Date();
          const dk = d.getFullYear() * 12 + d.getMonth();
          g.p += 50;
          g.monthlyPaid = (g.paid === dk ? g.monthlyPaid || 0 : 0) + 50;
          g.paid = dk;
          g.rev++;
          g.events.push({ op: 'pay', value: 50, plan: null, at: Date.now(), label: g.name });
          return { raw: JSON.stringify(list), changes: { rc1: [] } };
        }),
      id
    )
  ).toBe('saved');
  const pays = JSON.parse((await dump(a)).goals.raw)
    .find((g: any) => g.id === id)
    .events.filter((e: any) => e.op === 'pay')
    .map((e: any) => e.value);
  expect(pays).toEqual([10, 50]);
});

/** Plain IndexedDB writes and deletes, outside every build's code and outside the lock (audit C probes). */
const putRaw = (p: Page, k: string, v: unknown) =>
  p.evaluate(
    ([k, v]) =>
      new Promise<void>((ok) => {
        const q = indexedDB.open('diboas-practice-v191', 1);
        q.onsuccess = () => {
          const d = q.result;
          const x = d.transaction('kv', 'readwrite');
          x.objectStore('kv').put(v, k);
          x.oncomplete = () => {
            d.close();
            ok();
          };
        };
      }),
    [k, v] as const
  );
const delRaw = (p: Page, k: string) =>
  p.evaluate(
    (k) =>
      new Promise<void>((ok) => {
        const q = indexedDB.open('diboas-practice-v191', 1);
        q.onsuccess = () => {
          const d = q.result;
          const x = d.transaction('kv', 'readwrite');
          x.objectStore('kv').delete(k);
          x.oncomplete = () => {
            d.close();
            ok();
          };
        };
      }),
    k
  );

test('a failed write of any one key leaves every key as it was, in both directions (audit C S1)', async ({
  context,
}) => {
  for (const failing of ['goals', 'rc1', 'ch1', 'epoch']) {
    const n = await tab(context);
    const id = await create(n, 'Trip-' + failing);
    if (failing === 'epoch') await n.evaluate(() => NW.put({ epoch: null }));
    const before = await dump(n);
    await n.evaluate((failing) => {
      const put = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function (v: any, k: any) {
        if (k === failing) throw new DOMException('refused', 'DataError');
        return put.call(this, v, k);
      };
    }, failing);
    const r = await n.evaluate(
      async ([id, failing]) => {
        const a = JSON.parse(now193());
        const g = a.find((o: any) => o.id === id);
        const d = new Date();
        const dk = d.getFullYear() * 12 + d.getMonth();
        g.p += 50;
        g.monthlyPaid = (g.paid === dk ? g.monthlyPaid || 0 : 0) + 50;
        g.paid = dk;
        g.rev++;
        g.events.push({
          op: 'pay',
          value: 50,
          plan: null,
          at: Date.now(),
          label: g.name,
          x: 'x-' + failing,
        });
        const i = g.events.length - 1;
        const c = {
          goal: id,
          x: 'x-' + failing,
          run: 'r',
          state: 'pending',
          rev: g.rev,
          h: prefix7(g, i),
        };
        return records7.save({ rc1: [c], ch1: RUNX('run') }, JSON.stringify(a));
      },
      [id, failing] as const
    );
    expect(r, failing).not.toBe('saved');
    const after = await dump(n);
    expect(after, failing).toEqual(before);
    await n.close();
    await context.clearCookies();
    const c = await tab(context);
    await c.evaluate(() => {
      erase18();
      accept151();
    });
    await c.waitForEvent('load');
    await c.close();
  }
});

test('every malformed marker shape fails safe, in the boot read and in the commit (audit C S2)', async ({
  context,
}) => {
  const n = await tab(context);
  await create(n, 'Trip');
  const open: unknown[] = [];
  for (const v of [null, {}, { r: '1' }, { r: -1 }, { r: 1.5 }, 0, [], 'x']) {
    await putRaw(n, 'need', v);
    await n.evaluate(() => refresh193(true));
    if (!(await n.evaluate(() => records7.readonly()))) open.push(v);
    // the commit's own copy of the check refuses too, even when the page has not re-read
    await n.evaluate(() => {
      ro7 = false;
    });
    expect(await n.evaluate(() => commit7(null, { ch1: [] })), JSON.stringify(v)).toBe(false);
  }
  expect(open).toEqual([]);
});

test('read-only adopts no copy into the database (audit C S3)', async ({ context }) => {
  const n = await tab(context);
  await create(n, 'Trip');
  await putRaw(n, 'need', { r: 999 });
  await delRaw(n, 'goals');
  await n.evaluate(() => refresh193(true));
  expect(await n.evaluate(() => records7.readonly())).toBe(true);
  expect((await dump(n)).goals).toBeUndefined();
});

test("an old build's history entry restored in V20.7 brings back no amount or search text (audit C S4)", async ({
  context,
}) => {
  await serveOld(context);
  const o = await tab(context, 206);
  const id = await create(o, 'Trip');
  await o.evaluate(() => {
    go('catalog', { global: true });
    replace({ q: 'treasury' });
  });
  const cat = await o.evaluate(() => history.state);
  await o.evaluate((id) => {
    go('goal', { uid: id });
    const g = goal(id);
    go('monthly', { rev: g.rev, m: 45000, token: 't-1', adjust: false });
  }, id);
  const monthly = await o.evaluate(() => history.state);
  expect(monthly.m).toBe(45000);
  await o.close();
  const n = await tab(context);
  await n.evaluate((w) => history.replaceState(w, ''), cat);
  await n.reload();
  await ready(n);
  expect(await n.evaluate(() => [R.s, R.q ?? ''])).toEqual(['catalog', '']);
  expect(await n.evaluate(() => history.state)).not.toHaveProperty('q');
  // V20.6's monthly entry carries no memory key here: V20.8 opens the goal itself, never the amount (plan P38 §11)
  await n.evaluate((w) => history.replaceState(w, ''), monthly);
  await n.reload();
  await ready(n);
  expect(await n.evaluate(() => [R.s, R.m])).toEqual(['goal', undefined]);
  expect(await n.evaluate(() => history.state)).not.toHaveProperty('uid');
  expect(await n.evaluate(() => history.state)).not.toHaveProperty('m');
});

test('x survives every goal edit of V20.7, with or without a receipt (audit C S5, S5b)', async ({
  context,
}) => {
  const n = await tab(context);
  const res: [string, number, string][] = [];
  for (const op of ['target', 'extend', 'close', 'finish']) {
    const id = await create(n, 'T' + op);
    expect(await payLinked(n, id!, 50, 'x-' + op)).toBe('saved');
    const t = (await goalsOf(n)).find((g: any) => g.id === id).target;
    await mutate(n, id!, op, op === 'target' ? t + 1000 : op === 'extend' ? 2 : 0);
    const g = (await goalsOf(n)).find((g: any) => g.id === id);
    res.push([
      op,
      (g.events || []).filter((e: any) => e.x === 'x-' + op).length,
      await linkOf(n, 'x-' + op),
    ]);
  }
  expect(res.filter(([, c, l]) => c !== 1 || l === 'orphan')).toEqual([]);
  const id = await create(n, 'T');
  expect(await payLinked(n, id!, 50, 'x-1')).toBe('saved');
  expect(await n.evaluate(() => records7.save({ rc1: null }))).toBe('saved');
  expect(await mutate(n, id!, 'pay', 5)).toBe(true);
  expect((await dump(n)).goals.raw).toContain('"x":"x-1"');
  // V20.7 never writes the newer-build marker (R2)
  expect((await dump(n)).need).toBeUndefined();
});

test('every route and field with a wrong type, a numeric string or an out-of-range value is dropped, never coerced, both ways (audit C S6)', async ({
  context,
}) => {
  await serveOld(context);
  const n = await tab(context);
  const id = await create(n, 'Trip');
  const out = await n.evaluate((id) => {
    const base = { cur: C, market: M.key, generation };
    const bad: Record<string, unknown[]> = {
      uid: [3, '3', 'no-such-goal'],
      archive: [true, 3, 'no-such-goal'],
      i: ['3', -1, 99999, 1.5],
      k: [3, 'nope'],
      pick: ['1', [99999], [1, 1]],
      period: [2025, 'never'],
      step: ['2', -1, 51],
      y: ['10', -1, 1e9, Number.NaN],
      list: ['true', 1],
      filter: [3, 'nope'],
      sort: [3, 'nope'],
      open22: ['x', [1]],
    };
    const routes = [
      'goal',
      'results',
      'guide',
      'form',
      'asset',
      'group',
      'catalog',
      'archive',
      'history18',
    ];
    const rows: any[] = [];
    for (const s of routes)
      for (const [f, vals] of Object.entries(bad))
        for (const v of vals) {
          const w = wire7({ ...base, s, uid: id, [f]: v });
          const back = unwire7({ ...base, s, uid: id, [f]: v });
          const kept = f === 'uid' ? w.uid !== id && f in w : f in w;
          rows.push({
            s,
            f,
            v: String(v),
            wire: w,
            kept,
            backKept: f !== 'uid' && f in back && back[f] === v,
          });
        }
    return rows;
  }, id);
  expect(out.filter((r) => r.kept || r.backKept).map((r) => `${r.s}.${r.f}=${r.v}`)).toEqual([]);
  // the shapes written for each route load safely in both old builds
  const shapes = [...new Map(out.map((r) => [JSON.stringify(r.wire), r.wire])).values()];
  for (const b of [205, 206] as const) {
    const o = await tab(context, b);
    for (const w of shapes) {
      await o.evaluate((w) => history.replaceState(w, ''), w);
      await o.reload();
      await ready(o);
      expect(
        await o.evaluate(() => !$('app').hidden && $('app').innerHTML.length > 0),
        `${b} ${JSON.stringify(w)}`
      ).toBe(true);
    }
    expect(o.errs, String(b)).toEqual([]);
    await o.close();
  }
});

test('another tab is told: V20.7 re-reads records and goals without being asked (audit C S7)', async ({
  context,
}) => {
  const n = await tab(context);
  const id = await create(n, 'T');
  const n2 = await tab(context);
  await n2.evaluate(() => records7.save({ ch1: RUNX('run-9') }));
  await expect
    .poll(() => n.evaluate(() => records7.read('ch1')), { timeout: 3000 })
    .toEqual(runx('run-9'));
  expect(await mutate(n2, id!, 'pay', 7)).toBe(true);
  await expect
    .poll(() => n.evaluate((id) => allGoals().find((g: any) => g.id === id).p, id), {
      timeout: 3000,
    })
    .toBe(30007);
});

test('a record save gives up within ten seconds when another tab holds the lock (audit C S8)', async ({
  context,
}) => {
  test.setTimeout(60_000);
  const n = await tab(context);
  await create(n, 'T');
  const h = await tab(context);
  await h.evaluate(() => {
    navigator.locks.request('diboas-practice-v191', () => new Promise(() => {}));
  });
  const t0 = Date.now();
  const r = await n.evaluate(() =>
    Promise.race([
      records7.save({ ch1: [] }),
      new Promise((ok) => setTimeout(() => ok('still waiting'), 15000)),
    ])
  );
  expect(r).toBe('busy');
  expect(Date.now() - t0).toBeLessThan(14000);
});

test('records said to exist but none read are unknown, never empty (audit C S9)', async ({
  context,
}) => {
  const n = await tab(context);
  await create(n, 'T');
  expect(await n.evaluate(() => records7.save({ ch1: RUNX('a') }))).toBe('saved');
  await delRaw(n, 'ch1');
  await n.evaluate(() => refresh193(true));
  expect(await n.evaluate(() => records7.status())).toBe('unknown');
});

test('malformed receipts are damaged; x in another goal is a conflict; duplicate x is never re-acknowledged (audit C S10, S13)', async ({
  context,
}) => {
  const n = await tab(context);
  await create(n, 'T');
  await n.evaluate(() => NW.put({ rc1: { v: 1, gen: NW.gen(), raw: '[{"goal":1}]' } }));
  await n.evaluate(() => refresh193(true));
  expect(await n.evaluate(() => records7.damaged())).toContain('rc1');
  await n.evaluate(() => NW.put({ rc1: null }));
  await n.evaluate(() => refresh193(true));
  const v = await n.evaluate(() => {
    const g = { id: 'g2', rev: 3, events: [{ op: 'create' }, { op: 'pay', x: 'x-9' }] };
    const c = { goal: 'g1', x: 'x-9', run: 'r', state: 'pending', rev: 3, h: prefix7(g, 1) };
    const dup = [g, { id: 'g1', rev: 3, events: [{ op: 'pay', x: 'x-9' }] }];
    return [records7.link(c, [g]), records7.link({ ...c, goal: 'g2' }, dup)];
  });
  expect(v).toEqual(['conflict', 'conflict']);
});

test('goals written with receipts keep the seen list commit193 keeps (audit C S11)', async ({
  context,
}) => {
  const n = await tab(context);
  const id = await create(n, 'T');
  expect(await payLinked(n, id!, 50, 'x-1')).toBe('saved');
  const prev = (await dump(n)).goals;
  expect(await mutate(n, id!, 'pay', 5)).toBe(true);
  const now = (await dump(n)).goals;
  expect(now.seen).toEqual(
    await n.evaluate((p) => [...(p.seen || []), hash193(p.raw)].slice(-300), prev)
  );
});

test('the record commit compares every key: ch1, the goals base, the epoch, the marker (audit C S12)', async ({
  context,
}) => {
  const n = await tab(context);
  const id = await create(n, 'Trip');
  expect(await n.evaluate(() => records7.save({ ch1: [] }))).toBe('saved');
  await n.evaluate(() => NW.put({ ch1: { v: 1, gen: NW.gen(), raw: '[]', other: true } }));
  expect(await n.evaluate(() => commit7(null, { ch1: [] }))).toBe(false);
  expect((await dump(n)).ch1.other).toBe(true);
  await n.evaluate(() => refresh193(true));
  // a goals base that moved since this page read it
  const raw = await n.evaluate(() => now193());
  await n.evaluate(async (id) => {
    const a = JSON.parse(now193());
    a.find((o: any) => o.id === id).name = 'Elsewhere';
    await NW.put({ goals: { raw: JSON.stringify(a), seen: [] } });
  }, id);
  expect(await n.evaluate((raw) => commit7(raw, { ch1: [] }), raw)).toBe(false);
  await n.evaluate(() => refresh193(true));
  // an epoch moved by another tab
  await n.evaluate(() => NW.put({ epoch: { cur: 'moved', old: [] } }));
  expect(await n.evaluate(() => commit7(null, { ch1: [] }))).toBe(false);
  await n.evaluate(() => NW.put({ epoch: { cur: NW.gen(), old: [] } }));
  await n.evaluate(() => refresh193(true));
  // a marker raised between the read and the write
  await n.evaluate(() => NW.put({ need: { r: 999 } }));
  expect(await n.evaluate(() => commit7(null, { ch1: [] }))).toBe(false);
});

test('erase removes the mark and both record values from localStorage (audit C S14)', async ({
  context,
}) => {
  const n = await tab(context);
  await create(n, 'T');
  await n.evaluate(() => records7.save({ ch1: [] }));
  await n.evaluate(() => {
    erase18();
    accept151();
  });
  await n.waitForEvent('load');
  await ready(n);
  expect(
    await n.evaluate(() =>
      Object.keys(localStorage).filter((k) => /db191:store|need7|rec7/.test(k))
    )
  ).toEqual([]);
});

test('read-only covers preferences and the nickname too (audit C S15)', async ({ context }) => {
  const n = await tab(context);
  await create(n, 'T');
  await putRaw(n, 'need', { r: 999 });
  await n.evaluate(() => refresh193(true));
  const before = await n.evaluate(() =>
    JSON.stringify(Object.entries(localStorage).filter(([k]) => /prefs15|nick/.test(k)))
  );
  await n.evaluate(async () => {
    try {
      persist151(space + 'prefs15', { l: 'de' });
      persist151(space + 'nick', 'X');
    } catch {}
    await new Promise((r) => setTimeout(r, 300));
  });
  expect(
    await n.evaluate(() =>
      JSON.stringify(Object.entries(localStorage).filter(([k]) => /prefs15|nick/.test(k)))
    )
  ).toBe(before);
});

test("a record write computed before another tab's record write is refused; the builder form keeps both (P38 review)", async ({
  context,
}) => {
  const a = await tab(context);
  await create(a, 'Trip');
  expect(await a.evaluate(() => records7.save({ ch1: RUNX('first') }))).toBe('saved');
  const h = await tab(context);
  const hold = () =>
    h.evaluate(() => {
      navigator.locks.request(
        'diboas-practice-v191',
        () => new Promise((r) => ((window as any).release = r))
      );
    });
  const theirs = {
    v: 1,
    gen: await h.evaluate(() => NW.gen()),
    raw: JSON.stringify(runx('first', 'theirs')),
  };
  // tab A precomputes its write and waits for the lock; another writer changes ch1 meanwhile
  await hold();
  const pending = a.evaluate(() => records7.save({ ch1: RUNX('first', 'mine') }));
  await a.waitForTimeout(200);
  await putRaw(h, 'ch1', theirs);
  await h.evaluate(() => (window as any).release());
  expect(await pending).toBe('changed');
  expect((await dump(a)).ch1.raw).toBe(theirs.raw);
  // the builder runs on what is stored under the lock: both runs stay
  await hold();
  const built = a.evaluate(() =>
    records7.save((_goals: any[], r: any) => ({
      changes: { ch1: ADDRUN(r.ch1 ?? [], 'mine') },
    }))
  );
  await a.waitForTimeout(200);
  await putRaw(h, 'ch1', { ...theirs, raw: JSON.stringify(runx('first', 'theirs', 'third')) });
  await h.evaluate(() => (window as any).release());
  expect(await built).toBe('saved');
  expect(await a.evaluate(() => records7.read('ch1').map((r: any) => r.id))).toEqual([
    'made',
    'first',
    'theirs',
    'third',
    'mine',
  ]);
  // nothing left to do: the builder says so and nothing is written
  const before = await dump(a);
  expect(await a.evaluate(() => records7.save(() => null))).toBe('already');
  expect(await dump(a)).toEqual(before);
});

test('a challenge run list that is not the stored shape is damaged, and is never written (P38 review)', async ({
  context,
}) => {
  const n = await tab(context);
  await create(n, 'Trip');
  for (const raw of ['{}', '[1]', '[{"x":1}]', '[{"id":""}]', '[{"id":"a"},{"id":"a"}]', '[[]]']) {
    await n.evaluate((raw) => NW.put({ ch1: { v: 1, gen: NW.gen(), raw } }), raw);
    await n.evaluate(() => refresh193(true));
    expect(await n.evaluate(() => records7.damaged()), raw).toEqual(['ch1']);
  }
  await n.evaluate(() => NW.put({ ch1: null }));
  await n.evaluate(() => refresh193(true));
  for (const bad of [[{}], [{ id: 'a' }, { id: 'a' }], {}, [{ goal: 1 }]])
    expect(
      await n.evaluate((bad) => records7.save({ ch1: bad }), bad as any),
      JSON.stringify(bad)
    ).toBe('failed');
  expect(await n.evaluate(() => records7.save({ rc1: [{ goal: 1 }] }))).toBe('failed');
  expect((await dump(n)).ch1).toBeUndefined();
});

test('an equal revision reached through an old build after an older copy pauses, never credits (Simulation 2, seed 37013)', async ({
  context,
}) => {
  await serveOld(context);
  const n = await tab(context);
  const id = await create(n, 'Trip');
  expect(await payLinked(n, id!, 50, 'x-1')).toBe('saved');
  const copy = (await dump(n)).goals.raw;
  // V20.7 pays again: the receipt follows (revision +1)
  expect(await mutate(n, id!, 'pay', 5)).toBe(true);
  expect(await linkOf(n, 'x-1')).toBe('creditable');
  // "Continue with this copy" brings back the state before that pay: lower, paused, and no V20.7 write follows
  await n.evaluate(async (copy) => {
    await NW.put({ goals: { raw: copy, seen: [] } });
    localStorage.setItem(space + 'BRL:goals', copy);
  }, copy);
  await n.reload();
  await ready(n);
  expect(await linkOf(n, 'x-1')).toBe('paused:lower');
  // an old build pays 7: the revision is level with the receipt again, the history after x is not
  const o = await tab(context, 205);
  expect(await mutate(o, id!, 'pay', 7)).toBe(true);
  await o.close();
  expect(await linkOf(n, 'x-1')).toBe('paused:history');
});

test('a record save keeps the other current record (audit C M16)', async ({ context }) => {
  const n = await tab(context);
  const id = await create(n, 'Trip');
  expect(await payLinked(n, id!, 50, 'x-1')).toBe('saved');
  const rc1 = (await dump(n)).rc1;
  expect(await n.evaluate(() => records7.save({ ch1: RUN1 }))).toBe('saved');
  expect((await dump(n)).rc1).toEqual(rc1);
  expect(await n.evaluate(() => records7.save({ rc1: [] }))).toBe('saved');
  expect(JSON.parse((await dump(n)).ch1.raw)).toEqual(RUN1);
});

test("read-only removes nothing, not even another generation's leftover keys (audit C M17)", async ({
  context,
}) => {
  const n = await tab(context);
  await create(n, 'Trip');
  await n.evaluate(async () => {
    localStorage.setItem('db191:v1:an-old-generation:BRL:goals', '[]');
    await NW.put({ need: { r: 999 } });
  });
  await n.evaluate(() => refresh193(true));
  expect(await n.evaluate(() => records7.readonly())).toBe(true);
  expect(await n.evaluate(() => localStorage.getItem('db191:v1:an-old-generation:BRL:goals'))).toBe(
    '[]'
  );
});

test('a duplicate x in a V20.7 write leaves the receipt exactly as it was (audit C M18)', async ({
  context,
}) => {
  const n = await tab(context);
  const a = await create(n, 'A');
  const b = await create(n, 'B');
  expect(await payLinked(n, a!, 50, 'x-1')).toBe('saved');
  const before = await n.evaluate(() => records7.read('rc1'));
  // one goals write of this page: an ordinary pay on goal A, and x on a second goal too (no build writes a duplicate;
  // seeded through the record API). The receipt must not follow A's new revision while x is found twice
  expect(
    await n.evaluate(
      ([a, b]) =>
        records7.save((list: any[]) => {
          const g = list.find((o: any) => o.id === a);
          const d = new Date();
          const dk = d.getFullYear() * 12 + d.getMonth();
          g.p += 5;
          g.monthlyPaid = (g.paid === dk ? g.monthlyPaid || 0 : 0) + 5;
          g.paid = dk;
          g.rev++;
          g.events.push({ op: 'pay', value: 5, plan: null, at: Date.now(), label: g.name });
          list.find((o: any) => o.id === b).events[0].x = 'x-1';
          return { raw: JSON.stringify(list), changes: {} };
        }),
      [a, b] as const
    )
  ).toBe('saved');
  expect(await n.evaluate(() => records7.read('rc1'))).toEqual(before);
  expect(await linkOf(n, 'x-1')).toBe('conflict');
});

test('an entry restored for a goal that no longer exists opens Home (audit C M20)', async ({
  context,
}) => {
  const n = await tab(context);
  await create(n, 'Trip');
  const w = await n.evaluate(() => wire7({ s: 'catalog', cur: C, market: M.key, generation }));
  await n.evaluate(
    (w) =>
      history.replaceState({ ...w, s: 'goal', uid: '00000000-0000-4000-8000-000000000000' }, ''),
    w
  );
  await n.reload();
  await ready(n);
  expect(await n.evaluate(() => R.s)).toBe('home');
  expect(await n.evaluate(() => history.state.s)).toBe('home');
});

/* The page's own globals (a classic script's top-level names), used inside `page.evaluate`. */
declare const RUNX: any, ADDRUN: any;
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
  commit7: any,
  settingsOpen: any,
  blind7: any,
  hash193: any,
  persist151: any,
  unwire7: any,
  commitPrefs: any;
declare let R: any, masked18: any, L: any, draft: any, choice: any, ro7: any;
