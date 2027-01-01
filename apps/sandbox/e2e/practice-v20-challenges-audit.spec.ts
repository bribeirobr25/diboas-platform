import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { BrowserContext, Page } from '@playwright/test';
import { expect, test } from './harness';

/**
 * The independent audit A of #1199 (head f6324730), kept as permanent tests: A1 (remove while a record is
 * damaged), A2 (an uncounted step in a closed summary), A6 (a save that meets the store gate says so), A7 (the
 * revision cap) failed on that head and pass after the fixes; A3 (rollback mid-run), A4 (seeded random walk on
 * the real builds) and A5 (a real unknown, landed or lost) passed and stay. Setup as in the challenges spec:
 * plan P38 v2 with its §21 (increment 5): CH-01 "Save a little at a time", standalone and linked to a
 * goal; the fifth tab; the Challenges home, setup, detail and history; history without goal or run
 * ids; receipts that outlive a removed summary. Gate row `CHALLENGE-1`. The builds that can still be
 * open or redeployed (V20.7, V20.6, V20.5) run beside it on the same origin, rebuilt here from the
 * published program by undoing step 14's, 13's and 12's pairs (byte for byte, checked first).
 */
const DIR = join(__dirname, '../public/practice-v20');
const APP = readdirSync(DIR).find((f) => /^app\.[0-9a-f]{16}\.js$/.test(f)) ?? '';
const PROGRAM = readFileSync(join(DIR, APP), 'utf8');
const PAGE = readFileSync(join(DIR, 'index.html'), 'utf8');
type Pairs = { page: [string, string][]; program: [string, string][] };
type Fixture = Pairs &
  Record<'v207' | 'v206' | 'v205', { program: string; page: string } | undefined>;
const fixture = (name: string) =>
  JSON.parse(readFileSync(join(__dirname, '../src/__tests__', name), 'utf8')) as Fixture;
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
const N = {
  207: 'app.769d84643d8ed7cf.js',
  206: 'app.f0a1d1622459010a.js',
  205: 'app.ae178ab17d65c56e.js',
};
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
  process.env.P38_PRISTINE_PROGRAM
    ? readFileSync(process.env.P38_PRISTINE_PROGRAM, 'utf8')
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
const JS = {
  207: undo(undo(undo(undo(PRISTINE, P391.program), P39.program), P381.program), P38.program),
} as Record<205 | 206 | 207, string>;
JS[206] = undo(JS[207], P37.program);
JS[205] = undo(JS[206], P35.program);
const HTML = {
  207: undo(
    undo(
      undo(PAGE0.replace(`/practice-v20/${APP}`, `/practice-v20/${N[207]}`), P39.page),
      P381.page
    ),
    P38.page
  ),
} as Record<205 | 206 | 207, string>;
HTML[206] = undo(HTML[207].replace(N[207], N[206]), P37.page);
HTML[205] = undo(HTML[206].replace(N[206], N[205]), P35.page);
const sha = (t: string) => createHash('sha256').update(t).digest('hex');

async function serveOld(ctx: BrowserContext) {
  for (const b of [205, 206, 207] as const)
    await ctx.route(new RegExp(`/practice-v20/${N[b].replace(/\./g, '\\.')}$`), (r) =>
      r.fulfill({ body: JS[b], contentType: 'text/javascript' })
    );
  await ctx.route(/\/(en|pt-BR|es|de)\?b=20[567]$/, (r) =>
    r.fulfill({
      body: HTML[+r.request().url().slice(-3) as 205 | 206 | 207],
      contentType: 'text/html',
    })
  );
}

const NW_SRC = `window.NW=(()=>{const NAME='diboas-practice-v191';
const open=()=>new Promise((ok,no)=>{const q=indexedDB.open(NAME,1);q.onupgradeneeded=()=>q.result.createObjectStore('kv');q.onsuccess=()=>ok(q.result);q.onerror=()=>no(q.error)});
const tx=async(mode,fn)=>{const d=await open();return new Promise((ok,no)=>{let out;const x=d.transaction('kv',mode);x.oncomplete=()=>{d.close();ok(out)};x.onabort=()=>{d.close();no(x.error)};fn(x.objectStore('kv'),v=>out=v)})};
const dump=()=>tx('readonly',(s,out)=>{const r={};s.openCursor().onsuccess=e=>{const c=e.target.result;if(c){r[c.key]=c.value;c.continue()}else out(r)}});
return {dump}})();`;
const ready = (p: Page) =>
  p.waitForFunction(() => typeof gate194 === 'undefined' || gate194 !== 'opening', null, {
    timeout: 15_000,
  });

type Tab = Page & { errs: string[] };
async function tab(
  ctx: BrowserContext,
  build: 205 | 206 | 207 | 208 = 208,
  opts: { init?: string; lang?: string } = {}
) {
  const p = await ctx.newPage();
  const errs: string[] = [];
  p.on('pageerror', (e) => errs.push(e.message));
  if (opts.init) await p.addInitScript(opts.init);
  await p.addInitScript(NW_SRC);
  const lang = opts.lang ?? 'en';
  await p.goto(build === 208 ? `/${lang}` : `/${lang}?b=${build}`);
  await ready(p);
  await p.waitForTimeout(150);
  expect(await p.evaluate(() => typeof ch5), String(build)).toBe(
    build === 208 ? 'function' : 'undefined'
  );
  return Object.assign(p, { errs }) as Tab;
}
const create = (p: Page, name: string, amount = '2000', p0 = '300') =>
  p.evaluate(
    async ([name, amount, p0]) => {
      if (pop151.open) dismiss151();
      openForm(2);
      await new Promise((r) => setTimeout(r, 30));
      $('label').value = name;
      $('amount').value = amount;
      $('p').value = p0;
      if ($('yr')) {
        $('yr').value = '2028';
        $('mo').value = '12';
      }
      recalc();
      const before = allGoals().length;
      await submitGoal();
      await new Promise((r) => setTimeout(r, 30));
      const a = allGoals();
      return a.length > before ? (a[a.length - 1].id as string) : '';
    },
    [name, amount, p0] as const
  );
const goalOf = (p: Page, id: string) =>
  p.evaluate((id) => allGoals().find((g: any) => g.id === id), id);
const run = (p: Page) =>
  p.evaluate(
    () =>
      runs5(ch5d()).find((r: any) => r.st === 'active' || r.st === 'paused') ??
      runs5(ch5d()).at(-1) ??
      null
  );
const settle = (p: Page) => p.waitForFunction(() => !ch5busy && !busy, null, { timeout: 10_000 });
const dump = (p: Page) => p.evaluate(() => NW.dump());
const rc1 = async (p: Page) => JSON.parse((await dump(p)).rc1?.raw ?? '[]');
const links = (p: Page) =>
  p.evaluate(() => (records7.read('rc1') ?? []).map((c: any) => records7.link(c, allGoals())));
const accept = async (p: Page) => {
  await expect(p.locator('#dialog151')).toBeVisible();
  await p.locator('#dialog151 .primary').click();
  await settle(p);
};
/** Setup through the screen: target, then step (or count), optional goal. */
async function setup(
  p: Page,
  o: { target?: string; step?: string; count?: string; goal?: string } = {}
) {
  await p.locator('#nav22-challenges').click();
  await p.locator('#c5-start').click();
  if (o.goal) {
    await p.locator('summary', { hasText: 'Link to a goal' }).click();
    await p.locator(`.c5l button[data-click*="${o.goal}"]`).click();
  }
  if (o.target != null) await p.locator('#c5t').fill(o.target);
  if (o.step != null) await p.locator('#c5s').fill(o.step);
  if (o.count != null) await p.locator('#c5n').fill(o.count);
}
async function start(p: Page, o: Parameters<typeof setup>[1] = {}) {
  await setup(p, o);
  await p.locator('#c5-go').click();
  await settle(p);
  await expect.poll(() => p.evaluate(() => R.s)).toBe('chrun');
}

test.beforeAll(async ({ server }) => {
  await server.stop();
  await server.start({ PRACTICE_V20: '' });
});
test.afterAll(async ({ server }) => {
  await server.stop();
  await server.start();
});

// ---------------- audit A (data safety, old-build compatibility) ----------------
const W_SRC = `window.NW2={put:(k,fn)=>new Promise((ok,no)=>{const q=indexedDB.open('diboas-practice-v191',1);q.onsuccess=()=>{const d=q.result;const x=d.transaction('kv','readwrite');const s=x.objectStore('kv');const g=s.get(k);g.onsuccess=()=>{const v=fn(g.result);if(v===undefined)s.delete(k);else s.put(v,k)};x.oncomplete=()=>{d.close();ok(true)};x.onabort=()=>{d.close();no(x.error)}};q.onerror=()=>no(q.error)})};`;
const tamper = (p: Page, k: string, fnSrc: string) =>
  p.evaluate(
    ([W, k, fnSrc]) => {
      if (!(window as any).NW2) (0, eval)(W);
      return (window as any).NW2.put(k, (0, eval)('(' + fnSrc + ')'));
    },
    [W_SRC, k, fnSrc] as const
  );
const pay = (p: Page, i: number) =>
  p.evaluate(async (i) => {
    const r = runs5(ch5d()).find((z: any) => z.st === 'active');
    const g = allGoals().find((x: any) => x.id === r.goal);
    const at = {
      x: crypto.randomUUID(),
      run: r.id,
      runRev: r.rev,
      goal: g.id,
      goalRev: g.rev,
      i,
      a: r.grid[i].a,
      gen: generation,
    };
    const res = await save5(pay5b(at));
    return [res, why5];
  }, i);

test('A1 · damaged rc1: removing a linked summary must be refused (plan §9), not drop the run and leave its receipts', async ({
  context,
}) => {
  const p = await tab(context);
  const id = await create(p, 'Trip');
  await start(p, { goal: id, target: '100', step: '50' });
  expect(await pay(p, 0)).toEqual(['saved', '']);
  expect(await pay(p, 1)).toEqual(['saved', '']);
  const r = await run(p);
  expect(r.st).toBe('completed');
  const before = await rc1(p);
  expect(before.map((c: any) => [c.run, c.state])).toEqual([
    [r.id, 'closed'],
    [r.id, 'closed'],
  ]);
  // a receipt this build cannot read (h missing): rc1 is damaged, ch1 is fine
  await tamper(
    p,
    'rc1',
    `v=>({...v,raw:JSON.stringify([...JSON.parse(v.raw),{goal:'',x:'zz',run:'',state:'gone',rev:0}])})`
  );
  await p.evaluate(() => refresh193(true));
  await expect.poll(() => p.evaluate(() => records7.damaged())).toEqual(['rc1']);
  await p.evaluate((rid) => go('chsum', { run: rid }), r.id);
  const shown = await p.locator('button', { hasText: 'Remove this summary' }).count();
  console.log('AUDIT A1 remove button shown while rc1 damaged:', shown);
  if (shown) {
    await p.locator('button', { hasText: 'Remove this summary' }).click();
    await accept(p);
  }
  const d = await dump(p);
  const ch1 = JSON.parse(d.ch1.raw);
  const rcRaw = JSON.parse(d.rc1.raw);
  console.log('AUDIT A1 ch1 after:', JSON.stringify(ch1.map((x: any) => x.id)));
  console.log('AUDIT A1 rc1 after:', JSON.stringify(rcRaw.map((c: any) => [c.run, c.state])));
  // expected (plan §9): blocked while a record is damaged, so the run is still listed
  expect(ch1.some((x: any) => x.id === r.id)).toBe(true);
});

test('A2 · a step that does not count stays out of the closed summary (close vs end)', async ({
  context,
}) => {
  const p = await tab(context);
  const id = await create(p, 'Trip');
  const other = await create(p, 'Other');
  await start(p, { goal: id, target: '100', step: '50' });
  expect(await pay(p, 0)).toEqual(['saved', '']);
  // the receipt names another goal: conflict, the step is "Not counted"
  await tamper(
    p,
    'rc1',
    `v=>({...v,raw:JSON.stringify(JSON.parse(v.raw).map(c=>({...c,goal:${JSON.stringify(other)}})))})`
  );
  await p.evaluate(() => refresh193(true));
  await expect.poll(() => links(p)).toEqual(['conflict']);
  const r = await run(p);
  const v0 = await p.evaluate((rid) => {
    const v = view5n(runOf5(rid));
    return [v.C, v.D, v.lost];
  }, r.id);
  console.log('AUDIT A2 open run C,D,lost:', JSON.stringify(v0));
  expect(v0).toEqual([0, 5000, [0]]);
  await p.evaluate((rid) => go('chrun', { run: rid }), r.id);
  await p.locator('button', { hasText: 'Close challenge' }).click();
  await accept(p);
  const v1 = await p.evaluate((rid) => {
    const v = view5n(runOf5(rid));
    return [v.C, v.D, runOf5(rid).st];
  }, r.id);
  const text = await p.locator('#app').innerText();
  console.log(
    'AUDIT A2 closed run C,D,st:',
    JSON.stringify(v1),
    '| summary line:',
    (text.match(/Practised:[^\n]*/) || [''])[0]
  );
  expect(v1[0]).toBe(0);
});

const ord = (p: Page, id: string, op: string, v: number) =>
  p.evaluate(
    async ([id, op, v]) => {
      const g = allGoals().find((x: any) => x.id === id);
      if (!g) return 'nogoal';
      await mutate18(id, g.rev, op, op === 'target' ? g.target + v : v);
      await new Promise((r) => setTimeout(r, 150));
      return 'ok';
    },
    [id, op, v] as const
  );

test('A3 · rollback to V20.7 and V20.6 mid-run, then forward: one credit per step, links re-acked or checked, nothing damaged', async ({
  context,
}) => {
  await serveOld(context);
  const p = await tab(context);
  const id = await create(p, 'Trip', '3000', '300');
  await start(p, { goal: id, target: '200', step: '50' });
  expect(await pay(p, 0)).toEqual(['saved', '']);
  const o7 = await tab(context, 207);
  await ord(o7, id, 'pay', 7000);
  await ord(o7, id, 'target', 10000);
  expect(await o7.evaluate(() => [records7.damaged(), records7.status()])).toEqual([[], 'durable']);
  await o7.close();
  await p.evaluate(() => refresh193(true));
  await expect.poll(() => links(p)).toEqual(['creditable']);
  expect(await pay(p, 1)).toEqual(['saved', '']);
  const o6 = await tab(context, 206);
  await ord(o6, id, 'pay', 1000);
  await o6.close();
  await p.evaluate(() => refresh193(true));
  await expect.poll(() => links(p)).toEqual(['paused:higher', 'paused:higher']);
  expect(await pay(p, 2)).toEqual(['already', 'goal']);
  const res = await p.evaluate(async () => {
    const r = runs5(ch5d()).find((z: any) => z.st === 'active');
    return [await save5(check5(r.id)), why5];
  });
  expect(res).toEqual(['saved', '']);
  expect(await links(p)).toEqual(['creditable', 'creditable']);
  expect(await pay(p, 2)).toEqual(['saved', '']);
  await p.close();
  // rollback: only V20.7 open; its pays re-ack
  const r7 = await tab(context, 207);
  expect(
    await r7.evaluate(() => [records7.damaged(), records7.residue(), records7.status()])
  ).toEqual([[], [], 'durable']);
  await ord(r7, id, 'pay', 500);
  expect(
    await r7.evaluate(() =>
      (records7.read('rc1') ?? []).map((c: any) => records7.link(c, allGoals()))
    )
  ).toEqual(['creditable', 'creditable', 'creditable']);
  await r7.close();
  // forward again
  const f = await tab(context);
  await expect.poll(() => links(f)).toEqual(['creditable', 'creditable', 'creditable']);
  expect(await pay(f, 3)).toEqual(['saved', '']);
  const r = await run(f);
  expect(r.st).toBe('completed');
  const g = await goalOf(f, id);
  const xs = g.events.filter((e: any) => e.x).map((e: any) => e.x);
  expect(new Set(xs).size).toBe(4);
  expect(r.grid.map((q: any) => q.x).sort()).toEqual([...xs].sort());
  expect(g.p).toBe(30000 + 7000 + 1000 + 500 + 20000);
  expect((await rc1(f)).map((c: any) => c.state)).toEqual(['closed', 'closed', 'closed', 'closed']);
  expect(f.errs).toEqual([]);
});

// A seeded random walk on the real builds: two V20.8 tabs (sometimes stale), a V20.7 and a V20.5 page paying
// ordinarily, unknown results after a real write, retries; invariants read straight from the database.
function rng(seed: number) {
  let s = seed >>> 0;
  return () => ((s = (Math.imul(s ^ (s >>> 15), 2246822507) + 0x9e3779b9) >>> 0), s / 2 ** 32);
}
const OPS8 = `async function op8(kind, R, fresh){
  if(fresh) await refresh193(true);
  const pick=a=>a[Math.floor(R()*a.length)];
  const runs=runs5(ch5d()), open=runs.find(r=>r.st==='active'||r.st==='paused');
  let real=null;
  const wrapUnknown=()=>{const realSave=records7.save;records7.save=async b=>{const r=await realSave(b);records7.save=realSave;real=r;return r==='saved'?'unknown':r}};
  if(kind==='pay'||kind==='payU'){
    if(!open||open.st!=='active'||open.mode!=='l')return ['skip'];
    const idx=open.grid.map((q,i)=>!q.d&&!q.u?i:-1).filter(i=>i>=0);if(!idx.length)return ['skip'];
    const i=pick(idx),g=allGoals().find(x=>x.id===open.goal);if(!g)return ['skip'];
    const at={x:crypto.randomUUID(),run:open.id,runRev:open.rev,goal:g.id,goalRev:g.rev,i,a:open.grid[i].a,gen:generation};
    if(kind==='payU')wrapUnknown();
    const res=await save5(pay5b(at));
    if(res==='unknown')window.__att=at;
    return [res,why5,real];
  }
  if(kind==='retry'){const at=window.__att;if(!at)return ['skip'];const res=await save5(again5(at));if(res==='saved'||res==='already')window.__att=null;return [res,why5]}
  if(kind==='check'){if(!open||open.mode!=='l')return ['skip'];return [await save5(check5(open.id)),why5]}
  if(kind==='close'){if(!open)return ['skip'];return [await save5(close5(open.id,open.rev)),why5]}
  if(kind==='finish'){if(!open)return ['skip'];return [await save5(finish5(open.id,open.rev)),why5]}
  if(kind==='adjust'){if(!open)return ['skip'];const R2=(1+Math.floor(R()*30))*1000;return [await save5(adjust5(open.id,open.rev,R2)),why5]}
  if(kind==='pause'){if(!open)return ['skip'];return [await save5(pause5(open.id,open.rev,open.st==='active')),why5]}
  if(kind==='remove'){const e=runs.filter(r=>!(r.st==='active'||r.st==='paused'));if(!e.length)return ['skip'];return [await save5(unlist5(pick(e).id)),why5]}
  if(kind==='start'){
    if(open)return ['skip'];
    const gs=db().filter(g=>!elig5(g,ch5d())),linked=gs.length&&R()<0.8,g=linked?pick(gs):null;
    const step=(1+Math.floor(R()*5))*1000;let target=step*(1+Math.floor(R()*8));if(g)target=Math.min(target,room5(g));if(target<1)return ['skip'];
    return [await save5(start5({id:crypto.randomUUID(),mode:g?'l':'s',goal:g?g.id:null,target,step:Math.min(step,target)})),why5];
  }
  if(kind==='mark'){if(!open||open.mode!=='s'||open.st!=='active')return ['skip'];const idx=open.grid.map((q,i)=>!q.d?i:-1).filter(i=>i>=0);if(!idx.length)return ['skip'];return [await save5(mark5(open.id,open.rev,pick(idx))),why5]}
  return ['?'];
}`;
const OPSOLD = `async function opOld(kind,R){
  try{await refresh193(true)}catch{}
  const gs=allGoals().filter(g=>!g.closed&&g.k===2);if(!gs.length)return ['skip'];
  const g=gs[Math.floor(R()*gs.length)];
  const v=kind==='pay'?(1+Math.floor(R()*5))*1000:g.target+1000;
  if(kind==='pay'&&v>practiceTotal4()-balance())return ['skip'];
  await mutate18(g.id,g.rev,kind,v);await new Promise(r=>setTimeout(r,120));
  return ['done',kind,g.id,v];
}`;
const RSRC = (seed: number) =>
  `window.__R=(()=>{let s=${seed}>>>0;return()=>((s=(Math.imul(s^(s>>>15),2246822507)+0x9e3779b9)>>>0),s/2**32)})();`;

async function check(p: Page) {
  return p.evaluate(async () => {
    const d = await NW.dump();
    const goals = JSON.parse(d.goals.raw);
    const ch1 = d.ch1 ? JSON.parse(d.ch1.raw) : [];
    const rc = d.rc1 ? JSON.parse(d.rc1.raw) : [];
    const bad: string[] = [];
    const ev = goals.flatMap((g: any) =>
      (g.events || []).filter((e: any) => e && e.x).map((e: any) => [g, e])
    );
    const exs = ev.map(([, e]: any) => e.x);
    if (new Set(exs).size !== exs.length) bad.push('I1 x twice in goals');
    const rxs = rc.map((c: any) => c.x);
    if (new Set(rxs).size !== rxs.length) bad.push('I2 x twice in rc1');
    const runs = ch1.filter((r: any) => r.id !== 'made');
    const sq = runs.flatMap((r: any) => r.grid.filter((q: any) => q.x).map((q: any) => [r, q]));
    const sxs = sq.map(([, q]: any) => q.x);
    if (new Set(sxs).size !== sxs.length) bad.push('I3 x twice in squares');
    for (const [r, q] of sq) {
      const hit = ev.filter(([, e]: any) => e.x === q.x);
      if (
        hit.length !== 1 ||
        hit[0][0].id !== r.goal ||
        hit[0][1].value !== q.a ||
        hit[0][1].op !== 'pay'
      )
        bad.push('I4 square without its one pay ' + q.x);
      if (!rc.some((c: any) => c.x === q.x && c.run === r.id && c.state !== 'gone'))
        bad.push('I4b square without receipt ' + q.x);
    }
    for (const x of exs)
      if (!sxs.includes(x) && !rc.some((c: any) => c.x === x && c.state === 'gone'))
        bad.push('I5 untraced x event ' + x);
    const free =
      goals.reduce((s: number, g: any) => s + (g.closed ? (g.returned ?? g.p) - g.p : 0), 1000000) -
      goals.filter((g: any) => !g.closed).reduce((s: number, g: any) => s + g.p, 0);
    if (free < 0) bad.push('I6 free<0 ' + free);
    if (d.ch1 && !ch5ok(ch1)) bad.push('I7 ch1 fails ch5ok');
    for (const r of runs) {
      const sum = r.grid.filter((q: any) => q.d && !q.u).reduce((s: number, q: any) => s + q.a, 0);
      if (r.mode === 'l' && sum > r.cap) bad.push('I8 over cap ' + r.id);
      if (r.st === 'completed' && sum !== r.target) bad.push('I8b completed sum');
    }
    return { bad, xEvents: exs.length, runs: runs.length, rc: rc.length };
  });
}

for (const seed of [41001, 41002, 41003]) {
  test(`A4 · random walk on the real builds, seed ${seed}`, async ({ context }) => {
    test.setTimeout(600_000);
    await serveOld(context);
    const A = await tab(context, 208, { init: RSRC(seed) });
    const ids = [
      await create(A, 'G1', '3000', '300'),
      await create(A, 'G2', '2500', '100'),
      await create(A, 'G3', '4000', '0'),
    ];
    expect(ids.every(Boolean)).toBe(true);
    const B = await tab(context, 208, { init: RSRC(seed + 7) });
    const O7 = await tab(context, 207, { init: RSRC(seed + 13) });
    const O5 = await tab(context, 205, { init: RSRC(seed + 17) });
    for (const p of [A, B]) await p.evaluate((s) => (0, eval)(s), OPS8);
    for (const p of [O7, O5]) await p.evaluate((s) => (0, eval)(s), OPSOLD);
    const R = rng(seed);
    let confirmed = 0;
    const log: string[] = [];
    const kinds8 = [
      'pay',
      'pay',
      'pay',
      'payU',
      'retry',
      'check',
      'close',
      'finish',
      'adjust',
      'pause',
      'remove',
      'start',
      'start',
      'mark',
    ];
    for (let n = 0; n < 220; n++) {
      const who = R();
      let out: any;
      try {
        if (who < 0.75) {
          const p = R() < 0.6 ? A : B;
          const k = kinds8[Math.floor(R() * kinds8.length)];
          const fresh = R() < 0.7;
          out = [
            p === A ? 'A' : 'B',
            k,
            ...(await p.evaluate(([k, f]) => (window as any).op8(k, (window as any).__R, f), [
              k,
              fresh,
            ] as const)),
          ];
          if ((k === 'pay' || k === 'retry') && out[2] === 'saved') confirmed++;
          if (k === 'payU' && out[4] === 'saved') confirmed++;
          if (k === 'payU' && out[2] === 'saved') confirmed++;
        } else {
          const p = R() < 0.5 ? O7 : O5;
          const k = R() < 0.75 ? 'pay' : 'target';
          out = [
            p === O7 ? 'O7' : 'O5',
            k,
            ...(await p.evaluate((k) => (window as any).opOld(k, (window as any).__R), k)),
          ];
        }
      } catch (e: any) {
        out = ['ERR', String(e?.message).slice(0, 120)];
      }
      log.push(n + ' ' + JSON.stringify(out));
      const c = await check(A);
      if (c.bad.length || c.xEvents !== confirmed) {
        console.log(log.slice(-15).join('\n'));
        console.log('AUDIT A4 violation at', n, JSON.stringify(c), 'confirmed', confirmed);
        expect(c.bad).toEqual([]);
        expect(c.xEvents).toBe(confirmed);
      }
    }
    const fin = await check(A);
    const tally: Record<string, number> = {};
    for (const l of log) {
      const m = /"(A|B|O7|O5)","(\w+)","?([\w-]*)/.exec(l);
      if (m)
        tally[m[1] + ':' + m[2] + ':' + m[3]] = (tally[m[1] + ':' + m[2] + ':' + m[3]] || 0) + 1;
    }
    console.log(
      'AUDIT A4 seed',
      seed,
      'final',
      JSON.stringify(fin),
      'confirmed',
      confirmed,
      JSON.stringify(tally)
    );
    await O7.evaluate(() => refresh193(true));
    expect(await O7.evaluate(() => records7.damaged())).toEqual([]);
    expect(A.errs.concat(B.errs, O7.errs, O5.errs)).toEqual([]);
  });
}

// A real "unknown": the next readwrite transaction outlives tx193's 10 s timer, then either commits (land) or aborts (lost)
const SLOW = (
  mode: 'land' | 'abort'
) => `(()=>{const T=IDBDatabase.prototype.transaction;window.__slow=()=>{IDBDatabase.prototype.transaction=function(n,m,o){const x=T.call(this,n,m,o);if(m!=='readwrite')return x;IDBDatabase.prototype.transaction=T;
 if('${mode}'==='land'){let h=null;Object.defineProperty(x,'oncomplete',{set(f){h=f},get(){return h}});x.addEventListener('complete',e=>setTimeout(()=>h&&h.call(x,e),11000));}
 else{const s=x.objectStore(n);const t0=Date.now();const spin=()=>{if(Date.now()-t0>10500){try{x.abort()}catch{}return}s.get('epoch').onsuccess=spin};spin();}
 return x}}})()`;
for (const mode of ['land', 'abort'] as const) {
  test(`A5 · a real unknown (${mode}): the retry pays exactly once`, async ({ context }) => {
    test.setTimeout(120_000);
    const p = await tab(context, 208, { init: SLOW(mode) });
    const id = await create(p, 'Trip');
    await start(p, { goal: id, target: '100', step: '50' });
    await p.evaluate(() => (window as any).__slow());
    await p.locator('#c5q-0').click();
    await expect(p.locator('#dialog151')).toBeVisible();
    await p.locator('#dialog151 .primary').click();
    await expect(p.locator('#app')).toContainText("We couldn't confirm the change.", {
      timeout: 20_000,
    });
    expect(await p.evaluate(() => !!att5)).toBe(true);
    await p.waitForTimeout(2500);
    const before = await dump(p);
    const g0 = JSON.parse(before.goals.raw).find((g: any) => g.id === id);
    console.log(
      'AUDIT A5',
      mode,
      'x events in db before retry:',
      g0.events.filter((e: any) => e.x).length,
      'rc1:',
      before.rc1 ? JSON.parse(before.rc1.raw).length : 0
    );
    for (let k = 0; k < 4 && (await p.evaluate(() => !!att5)); k++) {
      await p.locator('button', { hasText: 'Try again' }).click();
      await p.waitForTimeout(1500);
    }
    const msgs = await p.locator('#app [role=alert], #say192').allInnerTexts();
    console.log(
      'AUDIT A5',
      mode,
      'att5 after retry:',
      await p.evaluate(() => !!att5),
      'messages:',
      JSON.stringify(msgs)
    );
    const d = await dump(p);
    const g = JSON.parse(d.goals.raw).find((g: any) => g.id === id);
    const rc = d.rc1 ? JSON.parse(d.rc1.raw) : [];
    console.log(
      'AUDIT A5',
      mode,
      'x events after:',
      g.events.filter((e: any) => e.x).length,
      'rc1',
      rc.length,
      'p',
      g.p
    );
    expect(g.events.filter((e: any) => e.x)).toHaveLength(1);
    expect(rc).toHaveLength(1);
    expect(g.p).toBe(35000);
    expect(p.errs).toEqual([]);
  });
}

test('A6 · a challenge save that meets the store gate says something (plan §7 item 4), as an ordinary save does', async ({
  context,
}) => {
  const p = await tab(context);
  const id = await create(p, 'Trip');
  await start(p, { goal: id, target: '100', step: '50' });
  await p.locator('#c5q-0').click();
  await expect(p.locator('#dialog151')).toBeVisible();
  // the database stops answering (slow mode): sync193 asks for the gate
  await p.evaluate(() => {
    off193 = 'slow';
    $('say192').textContent = '';
    document.querySelectorAll('#app [role=alert]').forEach((e) => e.remove());
  });
  await p.locator('#dialog151 .primary').click();
  await p.waitForTimeout(800);
  const alerts = await p
    .locator('#app [role=alert], #say192, #gate194:not([hidden])')
    .allInnerTexts();
  const res = await p.evaluate(async () => {
    const r = runs5(ch5d())[0];
    return save5(pause5(r.id, r.rev, true));
  });
  console.log(
    'AUDIT A6 x events after the confirmation:',
    (await goalOf(p, id)).events.filter((e: any) => e.x).length,
    'att5',
    await p.evaluate(() => !!att5)
  );
  console.log(
    'AUDIT A6 save result:',
    res,
    '| visible messages:',
    JSON.stringify(alerts.map((s) => s.slice(0, 120))),
    '| gate194:',
    await p.evaluate(() => gate194)
  );
  expect(alerts.join(' ').trim()).not.toBe('');
});

test('A7 · after 100 plan revisions "End with what I\'ve practised" and Adjust fail for good, with a storage hint', async ({
  context,
}) => {
  test.setTimeout(180_000);
  const p = await tab(context);
  await start(p, { target: '300', step: '20' });
  const out = await p.evaluate(async () => {
    const r0 = runs5(ch5d())[0];
    await save5(mark5(r0.id, r0.rev, 0));
    const res: string[] = [];
    for (let k = 0; k < 100; k++) {
      const r = runs5(ch5d())[0];
      res.push(await save5(adjust5(r.id, r.rev, 2000 + (k % 2) * 1000)));
    }
    const r = runs5(ch5d())[0];
    const fin = await save5(finish5(r.id, r.rev));
    return {
      firstFail: res.indexOf('failed'),
      last: res.slice(-2),
      revs: runs5(ch5d())[0].revs.length,
      fin,
      st: runs5(ch5d())[0].st,
    };
  });
  console.log('AUDIT A7', JSON.stringify(out));
  expect(out.fin).toBe('saved');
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
  records7: any,
  refresh193: any,
  go: any,
  goal: any,
  generation: any,
  ch5: any,
  runs5: any,
  ch5d: any,
  save5: any,
  pay5b: any,
  again5: any,
  check5: any,
  close5: any,
  finish5: any,
  adjust5: any,
  pause5: any,
  unlist5: any,
  start5: any,
  mark5: any,
  elig5: any,
  room5: any,
  db: any,
  practiceTotal4: any,
  balance: any,
  ch5ok: any,
  view5n: any,
  runOf5: any,
  why5: any,
  ch5busy: any,
  busy: any,
  att5: any,
  NW: any;
declare let R: any, off193: any;
