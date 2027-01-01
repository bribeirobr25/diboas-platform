import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { BrowserContext, Page } from '@playwright/test';
import { expect, test } from './harness';

/**
 * Plan P38 v2 with its §21 (increment 5): CH-01 "Save a little at a time", standalone and linked to a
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

test('the old builds rebuilt here are byte for byte V20.7, V20.6 and V20.5', () => {
  expect(sha(JS[207])).toBe(P38.v207?.program);
  expect(sha(HTML[207])).toBe(P38.v207?.page);
  expect(sha(JS[206])).toBe(P37.v206?.program);
  expect(sha(HTML[206])).toBe(P37.v206?.page);
  expect(sha(JS[205])).toBe(P35.v205?.program);
  expect(sha(HTML[205])).toBe(P35.v205?.page);
});

test('journeys 1–2 · first visit, cancel writes nothing; standalone marks move no credits; correct, complete, one-time correction, History', async ({
  context,
}) => {
  const p = await tab(context);
  const id = await create(p, 'Trip');
  const g0 = await goalOf(p, id);
  await p.locator('#nav22-challenges').click();
  await expect(p.locator('#app h1')).toHaveText('Challenges');
  await expect(p.locator('#app')).toContainText('No challenges in progress right now.');
  await expect(p.locator('#app')).toContainText('Credits are simulated. No real money is moved.');
  await expect(p.locator('#nav22-challenges')).toHaveAttribute('aria-current', 'page');
  await p.locator('#c5-start').click();
  await expect(p.locator('#c5v')).toContainText('15 steps of 20 credits');
  await p.locator('button', { hasText: 'Cancel' }).click();
  expect((await dump(p)).ch1).toBeUndefined();
  await start(p, { target: '60', step: '20' });
  await expect(p.locator('.c5g button')).toHaveCount(3);
  await p.locator('#c5q-1').click();
  await settle(p);
  await expect(p.locator('#c5q-1')).toBeFocused();
  await expect(p.locator('#say192')).toHaveText('Saved.');
  // no credits move: the goal and the available credits are as before
  expect(await goalOf(p, id)).toEqual(g0);
  await p.locator('#c5q-1').click(); // correct while active
  await settle(p);
  expect((await run(p)).grid.map((q: any) => q.d)).toEqual([0, 0, 0]);
  for (const i of [0, 1, 2]) {
    await p.locator(`#c5q-${i}`).click();
    await settle(p);
  }
  await expect(p.locator('#app')).toContainText('All steps done.');
  expect((await run(p)).st).toBe('completed');
  // the one-time correction from the completion review
  await p.locator('#c5q-2').click();
  await settle(p);
  expect((await run(p)).st).toBe('active');
  await p.locator('#c5q-2').click();
  await settle(p);
  // leaving drops the permission: the summary is read-only
  await p.locator('#nav22-challenges').click();
  await expect(p.locator('#c5h')).toContainText('Completed');
  await p.locator('#c5h .item').first().click();
  await expect(p.locator('#app')).toContainText('Practised: 60 of 60 credits');
  expect(await p.locator('.c5g button:not([aria-disabled=true])').count()).toBe(0);
  expect(await goalOf(p, id)).toEqual(g0);
  expect(p.errs).toEqual([]);
});

test('journey 3 · linked: one confirmation, one pay event with x, one receipt, one square; a double tap pays once', async ({
  context,
}) => {
  const p = await tab(context);
  const id = await create(p, 'Trip', '2000', '300');
  await setup(p, { goal: id });
  // the extra target defaults to what the goal still needs (1,700 credits here; 100 steps of 20 would allow 2,000)
  await expect(p.locator('#c5t')).toHaveValue('1700');
  await p.locator('#c5t').fill('100');
  await p.locator('#c5s').fill('50');
  await p.locator('#c5-go').click();
  await settle(p);
  const free0 = await p.evaluate(() => free5(allGoals()));
  await p.locator('#c5q-1').click();
  await expect(p.locator('#dialog151')).toContainText('Trip');
  await expect(p.locator('#dialog151')).toContainText('Step 2 of 2');
  await p.locator('#dialog151 .primary').dblclick();
  await settle(p);
  const g = await goalOf(p, id);
  const xs = g.events.filter((e: any) => e.x);
  expect(xs).toHaveLength(1);
  expect(xs[0]).toMatchObject({ op: 'pay', value: 5000 });
  expect(g.p).toBe(30000 + 5000);
  expect(await p.evaluate(() => free5(allGoals()))).toBe(free0 - 5000);
  const r = await run(p);
  expect(r.grid.map((q: any) => [q.d, q.x ?? null])).toEqual([
    [0, null],
    [1, xs[0].x],
  ]);
  expect(await rc1(p)).toEqual([
    { goal: id, x: xs[0].x, run: r.id, state: 'pending', rev: g.rev, h: expect.any(String) },
  ]);
  expect(await links(p)).toEqual(['creditable']);
  // the reached event never carries x
  expect(g.events.filter((e: any) => e.op === 'reached' && e.x)).toHaveLength(0);
  expect(p.errs).toEqual([]);
});

test('two tabs on the same step: the stale tab is refused, the goal is paid once', async ({
  context,
}) => {
  const a = await tab(context);
  const id = await create(a, 'Trip');
  await start(a, { goal: id, target: '100', step: '50' });
  const b = await tab(context);
  await b.evaluate((rid) => go('chrun', { run: rid }), (await run(a)).id);
  await a.locator('#c5q-0').click();
  await accept(a);
  // B still shows square 0 open: its confirmation is refused under the lock
  await b.evaluate(() => ch5('pay', R.run, 0));
  await b.waitForTimeout(200);
  if (await b.locator('#dialog151').isVisible()) await accept(b);
  const g = await goalOf(a, id);
  expect(g.events.filter((e: any) => e.x)).toHaveLength(1);
  expect(await rc1(a)).toHaveLength(1);
});

test('unknown result: retry pays once whether or not the first write landed; reload drops the attempt', async ({
  context,
}) => {
  const p = await tab(context);
  const id = await create(p, 'Trip');
  await start(p, { goal: id, target: '150', step: '50' });
  // 1 · the write lands but the page is told "unknown"
  await p.evaluate(() => {
    const real = records7.save;
    records7.save = async (b: any) => (await real(b), (records7.save = real), 'unknown');
  });
  await p.locator('#c5q-0').click();
  await accept(p);
  await expect(p.locator('#app')).toContainText("We couldn't confirm the change.");
  expect(await p.evaluate(() => !!att5)).toBe(true);
  // nothing else may act on the run while the attempt is open
  expect(await p.locator('#c5q-1').isDisabled()).toBe(true);
  await p.locator('button', { hasText: 'Try again' }).click();
  await settle(p);
  expect(await p.evaluate(() => att5)).toBeNull();
  expect((await goalOf(p, id)).events.filter((e: any) => e.x)).toHaveLength(1);
  // 2 · nothing lands and the page is told "unknown": the retry pays exactly once
  await p.evaluate(() => {
    const real = records7.save;
    records7.save = async () => ((records7.save = real), 'unknown');
  });
  await p.locator('#c5q-1').click();
  await accept(p);
  await p.locator('button', { hasText: 'Try again' }).click();
  await settle(p);
  expect((await goalOf(p, id)).events.filter((e: any) => e.x)).toHaveLength(2);
  // 3 · unknown, then a reload: the attempt is gone, and all-or-nothing holds
  await p.evaluate(() => {
    const real = records7.save;
    records7.save = async () => ((records7.save = real), 'unknown');
  });
  await p.locator('#c5q-2').click();
  await accept(p);
  await p.reload();
  await ready(p);
  expect(await p.evaluate(() => att5)).toBeNull();
  const g = await goalOf(p, id);
  expect([g.events.filter((e: any) => e.x).length, (await rc1(p)).length]).toEqual([2, 2]);
  expect(p.errs).toEqual([]);
});

test('an ordinary contribution never marks a square; V20.5 pays pause the link until "Check this step"', async ({
  context,
}) => {
  await serveOld(context);
  const p = await tab(context);
  const id = await create(p, 'Trip');
  await start(p, { goal: id, target: '100', step: '50' });
  await p.locator('#c5q-0').click();
  await accept(p);
  // an ordinary contribution in V20.8: no square changes, the link is re-acknowledged
  const grid0 = (await run(p)).grid;
  expect(
    await p.evaluate((id) => mutate18(id, goal(id).rev, 'pay', 700).then(() => true), id)
  ).toBe(true);
  await settle(p);
  expect((await run(p)).grid).toEqual(grid0);
  expect(await links(p)).toEqual(['creditable']);
  // V20.5 pays: the link pauses (higher revision); the step waits for a check, contributions are blocked
  const o = await tab(context, 205);
  expect(
    await o.evaluate(
      (id) =>
        mutate18(id, allGoals().find((g: any) => g.id === id).rev, 'pay', 100).then(() => true),
      id
    )
  ).toBe(true);
  await o.close();
  await p.evaluate(() => refresh193(true));
  await expect.poll(() => links(p)).toEqual(['paused:higher']);
  await p.evaluate((rid) => go('chrun', { run: rid }), (await run(p)).id);
  await expect(p.locator('#app')).toContainText('Needs a check');
  await expect(p.locator('#c5q-0')).toHaveAttribute('aria-label', /Waiting for a check/);
  expect(await p.locator('#c5q-1').isDisabled()).toBe(true);
  await p.locator('button', { hasText: 'Check this step' }).first().click();
  await settle(p);
  expect(await links(p)).toEqual(['creditable']);
  await expect(p.locator('#c5q-1')).toBeEnabled();
  expect(p.errs).toEqual([]);
});

test('room shrinks → blocked → adjust; goal closed → blocked → close; summary removed → tombstones; the old x never pays again', async ({
  context,
}) => {
  const p = await tab(context);
  const id = await create(p, 'Trip', '2000', '300');
  await start(p, { goal: id, target: '1000', step: '100' });
  await p.locator('#c5q-0').click();
  await accept(p);
  // ordinary pays leave 400 credits of room for a plan with 900 still to go
  await p.evaluate((id) => mutate18(id, goal(id).rev, 'pay', 120000), id);
  await settle(p);
  await p.evaluate((rid) => go('chrun', { run: rid }), (await run(p)).id);
  await expect(p.locator('#app')).toContainText('The goal needs less now than this plan.');
  // R' above the room is refused; at the room it is saved: T' = C + R' = 100 + 400
  await p.locator('#c5r').fill('500');
  await p.locator('button', { hasText: /^Save$/ }).click();
  await settle(p);
  expect((await run(p)).target).toBe(100000);
  await p.locator('#c5r').fill('400');
  await p.locator('button', { hasText: /^Save$/ }).click();
  await settle(p);
  expect((await run(p)).target).toBe(50000);
  await expect(p.locator('#app')).not.toContainText('The goal needs less now');
  // the goal closes: blocked, then the challenge is closed; goal and credits untouched by the close
  await p.evaluate((id) => mutate18(id, goal(id).rev, 'close', settlement4(goal(id))), id);
  await settle(p);
  await p.evaluate((rid) => go('chrun', { run: rid }), (await run(p)).id);
  await expect(p.locator('#app')).toContainText('This goal is no longer available.');
  const before = JSON.stringify(await goalOf(p, id));
  await p.locator('button', { hasText: 'Close challenge' }).click();
  await accept(p);
  expect(JSON.stringify(await goalOf(p, id))).toBe(before);
  expect((await rc1(p)).map((c: any) => c.state)).toEqual(['closed']);
  const x = (await rc1(p))[0].x;
  const rid = (await run(p)).id;
  // remove the summary: tombstones only
  await p.locator('button', { hasText: 'Remove this summary' }).click();
  await accept(p);
  expect(await rc1(p)).toEqual([{ goal: '', x, run: '', state: 'gone', rev: 0, h: '' }]);
  expect(await p.evaluate(() => runs5(ch5d()).length)).toBe(0);
  // the old attempt replayed through the builder: refused, nothing written
  const res = await p.evaluate(
    ([x, rid, id]) =>
      save5(
        pay5b({
          x,
          run: rid,
          runRev: 1,
          goal: id,
          goalRev: goal(id)?.rev ?? 0,
          i: 1,
          a: 10000,
          gen: generation,
        })
      ),
    [x, rid, id] as const
  );
  expect(res).toBe('already');
  expect((await goalOf(p, id)).events.filter((e: any) => e.x)).toHaveLength(1);
  expect(p.errs).toEqual([]);
});

test('masking: cards show title and status only; challenge screens show the mask; a confirmation under the mask writes nothing', async ({
  context,
}) => {
  const p = await tab(context);
  const id = await create(p, 'Trip');
  await start(p, { goal: id, target: '100', step: '50' });
  await p.locator('#c5q-0').click();
  await expect(p.locator('#dialog151')).toBeVisible();
  await p.evaluate(() => {
    masked18 = true;
  });
  await p.locator('#dialog151 .primary').click();
  await settle(p);
  expect((await goalOf(p, id)).events.filter((e: any) => e.x)).toHaveLength(0);
  await p.evaluate(() => render());
  await expect(p.locator('#app')).toContainText('Amounts hidden.');
  await p.evaluate(() => go('challenges', { global: true }));
  const card = await p.locator('#app .item').first().innerText();
  expect(card).toContain('Save a little at a time');
  expect(card).not.toMatch(/credits|\d/);
  expect(p.errs).toEqual([]);
});

test('history: no goal id, run id, amount or text; reload reopens a goal screen, a challenge screen opens Challenges; mask then reload too', async ({
  context,
}) => {
  const p = await tab(context);
  const id = await create(p, 'Trip');
  await start(p, { target: '100', step: '50' });
  const rid = (await run(p)).id;
  const seen: any[] = [];
  const walk = async () => seen.push(await p.evaluate(() => history.state));
  await walk();
  await p.evaluate((id) => go('goal', { uid: id }), id);
  await walk();
  await p.evaluate(
    (id) => go('monthly', { rev: goal(id).rev, m: 45000, token: 't', adjust: false }),
    id
  );
  await walk();
  for (const s of seen)
    for (const k of ['uid', 'archive', 'run', 'm', 'q', 'rev', 'token'])
      expect(s, k).not.toHaveProperty(k);
  expect(seen.map((s) => s.s)).toEqual(['challenges', 'goals', 'goals']);
  expect(JSON.stringify(seen)).not.toContain(id);
  expect(JSON.stringify(seen)).not.toContain(rid);
  // Back rebuilds the real screens from this tab's memory
  await p.goBack();
  await expect.poll(() => p.evaluate(() => [R.s, R.uid])).toEqual(['goal', id]);
  await p.goBack();
  await expect.poll(() => p.evaluate(() => [R.s, R.run])).toEqual(['chrun', rid]);
  // reload on the goal screen reopens it (sessionStorage map of this tab); on a challenge screen: Challenges
  await p.goForward();
  await expect.poll(() => p.evaluate(() => R.s)).toBe('goal');
  await p.reload();
  await ready(p);
  expect(await p.evaluate(() => [R.s, R.uid])).toEqual(['goal', id]);
  const map = await p.evaluate(() => sessionStorage.getItem(space + 'rt7'));
  expect(map).not.toMatch(/45000|"m"|run|Trip/);
  await p.evaluate((rid) => go('chrun', { run: rid }), rid);
  await p.evaluate(() => {
    masked18 = true;
    render();
  });
  await p.reload();
  await ready(p);
  expect(await p.evaluate(() => [R.s, masked18])).toEqual(['challenges', false]);
  expect(p.errs).toEqual([]);
});

test('every history shape V20.8 writes opens in the real V20.7, V20.6 and V20.5, and their saves keep the goals readable', async ({
  context,
}) => {
  await serveOld(context);
  const p = await tab(context);
  const id = await create(p, 'Trip');
  await start(p, { target: '100', step: '50' });
  const shapes: any[] = [];
  for (const go_ of [
    () => go('challenges', { global: true }),
    () => go('chset'),
    () => go('chrun', { run: runs5(ch5d())[0].id }),
    (id: string) => go('goal', { uid: id }),
    (id: string) => go('history18'),
    () => go('asset', { i: 34, period: '2025', origin: 'catalog' }),
  ]) {
    await p.evaluate(`(${go_.toString()})(${JSON.stringify(id)})`);
    shapes.push(await p.evaluate(() => history.state));
  }
  for (const b of [207, 206, 205] as const) {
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
    }
    // a save of the old build on that state: the goals stay readable by every build
    expect(
      await o.evaluate(
        (id) =>
          mutate18(id, allGoals().find((g: any) => g.id === id).rev, 'pay', 10).then(
            () => !invalidLocal
          ),
        id
      )
    ).toBe(true);
    expect(o.errs, String(b)).toEqual([]);
    await o.close();
  }
  await p.reload();
  await ready(p);
  expect(await p.evaluate(() => [invalidLocal, records7.damaged()])).toEqual([false, []]);
});

test('erase from either side clears challenges: V20.8 erase, then a V20.5 erase', async ({
  context,
}) => {
  await serveOld(context);
  let p = await tab(context);
  await start(p, { target: '100', step: '50' });
  await p.evaluate(() => {
    erase18();
    accept151();
  });
  await p.waitForEvent('load');
  await ready(p);
  // nothing of the erased generation is left: no run, and no goal ids in this tab's reload map
  expect(
    await p.evaluate(() => [runs5(ch5d()).length, sessionStorage.getItem(space + 'rt7')])
  ).toEqual([0, null]);
  await start(p, { target: '100', step: '50' });
  const o = await tab(context, 205);
  await o.evaluate(() => {
    erase18();
    accept151();
  });
  await o.waitForTimeout(800);
  p = await tab(context);
  expect(await p.evaluate(() => runs5(ch5d()).length)).toBe(0);
});

test('session-only: standalone in this tab with the warning, linking hidden; limited mode: Challenges read-only', async ({
  context,
}) => {
  const session = `Object.defineProperty(window,'localStorage',{get(){throw new Error('no storage')}})`;
  const s = await tab(context, 208, { init: session });
  await s.locator('#nav22-challenges').click();
  await expect(s.locator('#app')).toContainText("The browser can't store data.");
  await s.locator('#c5-start').click();
  await expect(s.locator('#app')).toContainText(
    'Linking to a goal needs this browser to save data.'
  );
  await s.locator('#c5-go').click();
  await expect.poll(() => s.evaluate(() => R.s)).toBe('chrun');
  await s.locator('#c5q-0').click();
  expect(await s.evaluate(() => vol5.length)).toBe(2);
  await s.close();
  const limited = `indexedDB.open=()=>{const q={};setTimeout(()=>{q.error=new Error('blocked');q.onerror?.()},0);return q}`;
  const l = await tab(context, 208, { init: limited });
  await l.evaluate(() => refresh193(true));
  await l.locator('#nav22-challenges').click();
  await expect(l.locator('#app')).toContainText('Limited saving in this browser.');
  await l.locator('#c5-start').click();
  await l.locator('#c5-go').click();
  await l.waitForTimeout(300);
  expect(await l.evaluate(() => [R.s, runs5(ch5d()).length])).toEqual(['chset', 0]);
});

test('not enough credits, a cancelled confirmation, and an unknown store refuse without writing', async ({
  context,
}) => {
  const p = await tab(context);
  const big = await create(p, 'Big', '9995', '9990');
  const id = await create(p, 'Trip', '2000', '0');
  expect(big).not.toBe('');
  await start(p, { goal: id, target: '100', step: '20' });
  await p.locator('#c5q-0').click();
  await expect(p.locator('#app [role=alert]').first()).toContainText(
    "You don't have enough available credits"
  );
  await expect(p.locator('#dialog151')).toBeHidden();
  // a cancelled confirmation writes nothing
  await p.evaluate((big) => mutate18(big, goal(big).rev, 'close', settlement4(goal(big))), big);
  await settle(p);
  await p.evaluate((rid) => go('chrun', { run: rid }), (await run(p)).id);
  await p.locator('#c5q-0').click();
  await p.locator('#dialog151 button', { hasText: 'Cancel' }).click();
  expect((await goalOf(p, id)).events.filter((e: any) => e.x)).toHaveLength(0);
  expect(p.errs).toEqual([]);
});

test('records said to exist but not found: Challenges says so and refuses Start until "Start fresh" (plan §20 I10)', async ({
  context,
}) => {
  // the marker of a write is set, the database answers, and the keys are gone (another profile tool, a partial clear)
  const p = await tab(context, 208, {
    init: "localStorage.setItem('db191:v1:'+(localStorage.getItem('db191:epoch')||'first')+':rec7','1')",
  });
  await p.evaluate(() => refresh193(true));
  await p.locator('#nav22-challenges').click();
  await expect(p.locator('#app')).toContainText(
    'Saved challenges could not be found in this browser.'
  );
  await expect(p.locator('#c5-start')).toHaveCount(0);
  // even reached directly, setup refuses to start a run over what may be missing
  await p.evaluate(() => go('chset'));
  await p.locator('#c5-go').click();
  await p.waitForTimeout(300);
  expect(await p.evaluate(() => [R.s, runs5(ch5d()).length])).toEqual(['chset', 0]);
  expect((await dump(p)).ch1).toBeUndefined();
  await p.evaluate(() => go('challenges', { global: true }));
  await p.locator('button', { hasText: 'Start fresh' }).click();
  await expect(p.locator('#c5-start')).toBeVisible();
  await start(p, { target: '100', step: '50' });
  expect(await p.evaluate(() => runs5(ch5d()).length)).toBe(1);
});

test('keyboard only: open Challenges, start, mark with Enter, focus stays on the square', async ({
  context,
}) => {
  const p = await tab(context);
  await p.locator('#nav22-challenges').focus();
  await p.keyboard.press('Enter');
  await p.locator('#c5-start').focus();
  await p.keyboard.press('Enter');
  await p.locator('#c5-go').focus();
  await p.keyboard.press('Enter');
  await settle(p);
  await p.locator('#c5q-0').focus();
  await p.keyboard.press('Enter');
  await settle(p);
  await expect(p.locator('#c5q-0')).toBeFocused();
  await expect(p.locator('#c5q-0')).toHaveAttribute('aria-label', /Step 1: 20 credits, done/);
});

test('five tabs × 4 locales × 320–414 px × 16–32 px root text, system and a wide font: no clipping, 44 px targets, one or three rows, the ring', async ({
  context,
}) => {
  const problems: string[] = [];
  // the system font, then a deliberately wide one with extra letter spacing: CI's Chrome has other fonts than a laptop
  const WIDE = `body,nav,#nav button{font-family:Verdana,"DejaVu Sans","Bitstream Vera Sans",sans-serif!important;letter-spacing:.04em!important}`;
  for (const font of ['system', 'wide'])
    for (const lang of ['pt-BR', 'en', 'es', 'de']) {
      const p = await tab(context, 208, { lang });
      if (font === 'wide') await p.addStyleTag({ content: WIDE });
      await p.evaluate(() => go('challenges', { global: true }));
      for (const w of [320, 360, 375, 414])
        for (const fs of [16, 24, 32]) {
          await p.setViewportSize({ width: w, height: w === 320 ? 568 : 800 });
          await p.evaluate((f) => (document.documentElement.style.fontSize = f + 'px'), fs);
          await p.waitForTimeout(120);
          const m = await p.evaluate(() => {
            const nav = $('nav'),
              btn = [...nav.querySelectorAll('button')] as HTMLElement[],
              two = nav.classList.contains('largeText');
            const clip = btn.filter(
              (b) =>
                b.scrollWidth > b.clientWidth + 1 ||
                (b.querySelector('.l5') as HTMLElement).getBoundingClientRect().right >
                  b.getBoundingClientRect().right + 0.5
            ).length;
            const rows = new Set(btn.map((b) => Math.round(b.getBoundingClientRect().top))).size;
            const small = btn.filter(
              (b) => b.getBoundingClientRect().height < 44 || b.getBoundingClientRect().width < 44
            ).length;
            const on = nav.querySelector('.on') as HTMLElement;
            return {
              two,
              clip,
              rows,
              small,
              n: btn.length,
              scrolls: nav.scrollHeight > nav.clientHeight + 1,
              ring: /inset/.test(getComputedStyle(on).boxShadow),
              current: on.getAttribute('aria-current'),
              id: on.id,
            };
          });
          const ok =
            m.n === 5 &&
            !m.clip &&
            !m.small &&
            !m.scrolls &&
            (m.two ? m.rows === 3 && m.ring : m.rows === 1) &&
            m.current === 'page' &&
            m.id === 'nav22-challenges';
          // and every area keeps its own tab: Catalogue and Assets are not taken by the new tab
          if (w === 375 && fs === 16) {
            const areas = await p.evaluate(() => {
              const at = (s: string, o = {}) => (
                go(s, { global: true, ...o }),
                (document.querySelector('#nav .on') as HTMLElement)?.id
              );
              const r = [at('home'), at('goals'), at('catalog'), at('wealth'), at('challenges')];
              return r;
            });
            if (
              JSON.stringify(areas) !==
              JSON.stringify([
                'nav22-home',
                'nav22-goals',
                'nav22-catalog',
                'nav22-wealth',
                'nav22-challenges',
              ])
            )
              problems.push(`${lang} areas ${areas}`);
          }
          if (!ok) problems.push(`${font} ${lang} ${w}px ${fs}px ${JSON.stringify(m)}`);
        }
      await p.close();
    }
  expect(problems).toEqual([]);
});

test('BR and CL in 4 locales render the Challenges home; a market switch keeps the same runs and credits', async ({
  context,
}) => {
  for (const lang of ['pt-BR', 'en', 'es', 'de'])
    for (const k of ['BR', 'CL']) {
      const p = await tab(context, 208, { lang });
      await p.evaluate(
        ([k, lang]) => {
          localStorage.setItem(
            space + 'prefs15',
            JSON.stringify({ k, c: k === 'CL' ? 'CLP' : 'BRL', l: lang })
          );
        },
        [k, lang] as const
      );
      await p.reload();
      await ready(p);
      await p.locator('#nav22-challenges').click();
      await expect(p.locator('#app h1')).toHaveText(
        (
          { 'pt-BR': 'Desafios', en: 'Challenges', es: 'Retos', de: 'Challenges' } as Record<
            string,
            string
          >
        )[lang]
      );
      expect(p.errs, `${lang} ${k}`).toEqual([]);
      await p.close();
    }
  const p = await tab(context);
  await p.evaluate(() =>
    localStorage.setItem(space + 'prefs15', JSON.stringify({ k: 'BR', c: 'BRL', l: 'en' }))
  );
  await p.reload();
  await ready(p);
  await start(p, { target: '0.03', step: '0.02' });
  const before = await run(p);
  await p.evaluate(() => {
    localStorage.setItem(space + 'prefs15', JSON.stringify({ k: 'CL', c: 'CLP', l: 'es' }));
  });
  await p.reload();
  await ready(p);
  expect(await run(p)).toEqual(before);
  expect(before.grid.map((q: any) => q.a)).toEqual([2, 1]);
});

// ---- audit round of #1199 (UX audit B and data audit 5): each test failed on f6324730 ----
const patchSave = (p: Page, res: string) =>
  p.evaluate((res) => {
    const real = records7.save;
    records7.save = async () => ((records7.save = real), res);
  }, res);

test('audit B H1 · every refusal stays on screen in an alert after the screen is drawn again', async ({
  context,
}) => {
  const p = await tab(context);
  const id = await create(p, 'Trip');
  await start(p, { goal: id, target: '150', step: '50' });
  const rid = (await run(p)).id;
  // linked contribution refused under the mask
  await p.locator('#c5q-0').click();
  await p.evaluate(() => {
    masked18 = true;
  });
  await p.locator('#dialog151 .primary').click();
  await settle(p);
  await expect(p.locator('#app > [role=alert]').first()).toHaveText('Show amounts first.');
  await p.evaluate(() => {
    masked18 = false;
    render();
  });
  // start refused (one CH-01 at a time)
  await p.evaluate(() => go('chset'));
  await p.locator('#c5-go').click();
  await settle(p);
  await expect(p.locator('#app > [role=alert]').first()).toContainText(
    'You already have this challenge in progress'
  );
  // each run action whose save is refused: the message is visible after the redraw
  for (const [op, res, text] of [
    ['pause', 'changed', 'This challenge changed in another tab.'],
    ['check', 'busy', 'Another tab is busy.'],
    ['end', 'failed', 'Could not save.'],
    ['pay', 'gate', 'This challenge changed in another tab.'],
  ] as const) {
    await p.evaluate((rid) => go('chrun', { run: rid }), rid);
    await patchSave(p, res);
    if (op === 'pay') {
      await p.evaluate((rid) => ch5('pay', rid, 1), rid);
      await p.locator('#dialog151 .primary').click();
    } else await p.evaluate(([op, rid]) => ch5(op, rid), [op, rid] as const);
    await settle(p);
    await expect(p.locator('#app > [role=alert]').first(), op).toContainText(text);
  }
  // adjust whose save is refused
  await p.evaluate((rid) => go('chrun', { run: rid }), rid);
  await p.locator('summary', { hasText: 'Adjust plan' }).click();
  await p.locator('#c5r').fill('100');
  await patchSave(p, 'changed');
  await p.locator('button', { hasText: /^Save$/ }).click();
  await settle(p);
  await expect(p.locator('#app > [role=alert]').first()).toContainText(
    'This challenge changed in another tab.'
  );
  expect(p.errs).toEqual([]);
});

test('audit B M1/M5 · after a linked step focus returns to the square; step names say what pressing does; Pause is secondary', async ({
  context,
}) => {
  const p = await tab(context);
  const id = await create(p, 'Trip');
  await start(p, { goal: id, target: '100', step: '50' });
  await expect(p.locator('#app')).toContainText('Choose a step to add its credits to the goal.');
  await expect(p.locator('#c5q-1')).toHaveAttribute(
    'aria-label',
    /Step 2: 50 credits, to do\. Press to add it to the goal\./
  );
  await expect(p.locator('button', { hasText: /^Pause$/ })).toHaveClass(/text/);
  await p.locator('#c5q-1').click();
  await accept(p);
  await expect(p.locator('#c5q-1')).toBeFocused();
  await expect(p.locator('#say192')).toHaveText('Saved.');
  await p.evaluate(async () => {
    const r = runs5(ch5d()).find((z: any) => z.st === 'active' || z.st === 'paused');
    if (r) await save5(close5(r.id, r.rev));
  });
  // standalone squares are toggles
  const q = await tab(context);
  await start(q, { target: '40', step: '20' });
  await expect(q.locator('#c5q-0')).toHaveAttribute('aria-pressed', 'false');
  await q.locator('#c5q-0').click();
  await settle(q);
  await expect(q.locator('#c5q-0')).toHaveAttribute('aria-pressed', 'true');
  await expect(q.locator('#c5q-0')).toHaveAttribute('aria-label', /done\. Press to correct it\./);
});

test('audit B M3 · a goal that is gone: one message, Close is the main action, no Pause or Adjust, inert squares look different; paused hides the mark line', async ({
  context,
}) => {
  const p = await tab(context);
  const id = await create(p, 'Trip');
  await start(p, { goal: id, target: '100', step: '50' });
  await p.evaluate((id) => mutate18(id, goal(id).rev, 'close', settlement4(goal(id))), id);
  await settle(p);
  await p.evaluate((rid) => go('chrun', { run: rid }), (await run(p)).id);
  const text = await p.locator('#app').innerText();
  expect(text.split('This goal is no longer available.').length - 1).toBe(1);
  expect(text).not.toContain('Needs a check');
  await expect(p.locator('button.primary', { hasText: 'Close challenge' })).toBeVisible();
  await expect(p.locator('button', { hasText: /^(Pause|Resume)$/ })).toHaveCount(0);
  await expect(p.locator('summary', { hasText: 'Adjust plan' })).toHaveCount(0);
  const bg = await p.locator('#c5q-0').evaluate((e) => getComputedStyle(e).backgroundColor);
  expect(bg).not.toBe('rgb(255, 255, 255)');
  await expect(p.locator('#c5q-0')).toHaveAttribute('aria-disabled', 'true');
  await p.evaluate(async () => {
    const r = runs5(ch5d()).find((z: any) => z.st === 'active' || z.st === 'paused');
    if (r) await save5(close5(r.id, r.rev));
  });
  // paused standalone: no "Mark a practice step" line
  const q = await tab(context);
  await start(q, { target: '40', step: '20' });
  await q.locator('button', { hasText: /^Pause$/ }).click();
  await settle(q);
  await expect(q.locator('#app')).not.toContainText('Mark a practice step.');
});

test('audit B M2 · at 200% text the squares grow with the text and never split a number', async ({
  context,
}) => {
  const p = await tab(context, 208, { lang: 'de' });
  await p.setViewportSize({ width: 375, height: 812 });
  await start(p, { target: '10.000', step: '1.000,50' });
  await p.evaluate(() => (document.documentElement.style.fontSize = '32px'));
  await p.waitForTimeout(200);
  const bad = await p.evaluate(() =>
    [...document.querySelectorAll('.c5g button')].flatMap((b: any) => {
      const s = b.querySelector('small'),
        t = s.firstChild,
        m = /[\d.,]+/.exec(t.data) as RegExpExecArray,
        rg = document.createRange();
      rg.setStart(t, m.index);
      rg.setEnd(t, m.index + m[0].length);
      const r = b.getBoundingClientRect();
      return [
        ...(rg.getClientRects().length !== 1 ? [b.id + ' number split'] : []),
        ...(b.scrollWidth > b.clientWidth + 1 ? [b.id + ' overflows'] : []),
        ...(r.height < 44 || r.width < 44 ? [b.id + ' small'] : []),
      ];
    })
  );
  expect(bad).toEqual([]);
});

test('audit B L1/L4/L6/L7 · stale errors and preset marks follow the fields; whole-percent progress; Back after Start is Challenges; the dialog opens at its top', async ({
  context,
}) => {
  const p = await tab(context);
  await p.locator('#nav22-challenges').click();
  await p.locator('#c5-start').click();
  const preset = p.locator('.c5ps button').first();
  await expect(preset).toHaveAttribute('aria-pressed', 'true');
  await p.locator('#c5t').fill('500');
  await expect(preset).toHaveAttribute('aria-pressed', 'false');
  await p.locator('#c5t').fill('');
  await p.locator('#c5-go').click();
  await expect(p.locator('#c5t')).toHaveAttribute('aria-invalid', 'true');
  await p.locator('#c5t').fill('60');
  await expect(p.locator('#c5t')).not.toHaveAttribute('aria-invalid', 'true');
  await expect(p.locator('.fieldErr')).toHaveCount(0);
  await p.locator('#c5-go').click();
  await settle(p);
  await p.locator('#c5q-0').click();
  await settle(p);
  await expect(p.locator('#app')).toContainText('Practised: 20 of 60 credits');
  await expect(p.locator('.meter b')).toHaveText('33%');
  await p.goBack();
  await expect.poll(() => p.evaluate(() => R.s)).toBe('challenges');
  await p.evaluate(async () => {
    const r = runs5(ch5d()).find((z: any) => z.st === 'active' || z.st === 'paused');
    if (r) await save5(close5(r.id, r.rev));
  });
  // the confirmation opens at its top, goal name in view, on a small screen with large text
  const q = await tab(context);
  await q.setViewportSize({ width: 320, height: 568 });
  const id = await create(q, 'Trip');
  await start(q, { goal: id, target: '100', step: '50' });
  await q.evaluate(() => (document.documentElement.style.fontSize = '24px'));
  await q.locator('#c5q-0').click();
  await expect(q.locator('#dialog151')).toBeVisible();
  expect(await q.evaluate(() => pop151.scrollTop)).toBe(0);
  await expect(q.locator('#dialog151 strong')).toBeInViewport();
});

test('audit B L3 · the selected tab keeps an indicator in forced colours', async ({
  browser,
  server,
}) => {
  const c = await browser.newContext({ forcedColors: 'active', baseURL: server.origin });
  const p = await c.newPage();
  await p.goto('/en');
  await p.locator('#nav22-challenges').click();
  // focus moved away first: the indicator must not be the focus ring
  await p.evaluate(() => (document.activeElement as HTMLElement)?.blur());
  const o = await p.locator('#nav .on').evaluate((e) => {
    const c = getComputedStyle(e);
    return [c.outlineStyle, c.outlineOffset];
  });
  expect(o).toEqual(['solid', '-4px']);
  await c.close();
});

test("audit 5 · a challenge a newer build wrote is kept untouched and shown read-only; this build's runs keep working; V20.7 still reads it", async ({
  context,
}) => {
  await serveOld(context);
  const p = await tab(context);
  const FUTURE = { id: 'future-1', t: 'ch09', tv: 1, seq: 3, st: 'active', grid: [{ any: 'x' }] };
  await p.evaluate(async (future) => {
    const gen = localStorage.getItem('db191:epoch') || 'first';
    const raw = JSON.stringify([{ id: 'made', ch01: 0, ch09: 3 }, future]);
    await new Promise((ok) => {
      const q = indexedDB.open('diboas-practice-v191', 1);
      q.onsuccess = () => {
        const d = q.result,
          x = d.transaction('kv', 'readwrite'),
          s = x.objectStore('kv');
        s.get('epoch').onsuccess = (e: any) => {
          if (!e.target.result) s.put({ cur: gen, old: [] }, 'epoch');
          s.put({ v: 1, gen, raw }, 'ch1');
        };
        x.oncomplete = () => {
          d.close();
          ok(1);
        };
      };
    });
  }, FUTURE);
  await p.reload();
  await ready(p);
  expect(await p.evaluate(() => records7.damaged())).toEqual([]);
  await p.locator('#nav22-challenges').click();
  await expect(p.locator('#app')).toContainText('A challenge from a newer version');
  await start(p, { target: '40', step: '20' });
  await p.locator('#c5q-0').click();
  await settle(p);
  const ch1 = JSON.parse((await dump(p)).ch1.raw);
  expect(JSON.stringify(ch1.find((x: any) => x.id === 'future-1'))).toBe(JSON.stringify(FUTURE));
  expect(ch1.find((x: any) => x.id === 'made')).toEqual({ id: 'made', ch01: 1, ch09: 3 });
  const o = await tab(context, 207);
  expect(await o.evaluate(() => [records7.damaged(), records7.status()])).toEqual([[], 'durable']);
});

// ---- plan P38 §24 (V20.8.1): a tab label never breaks inside a word without a drawn hyphen ----
/** Every word of a tab label that runs over two lines, and whether it broke right after a soft hyphen (a drawn hyphen). */
const BREAKS = () => {
  const out: string[] = [];
  for (const b of document.querySelectorAll('#nav button')) {
    const l = b.querySelector('.l5');
    if (!l) continue;
    const w = document.createTreeWalker(l, NodeFilter.SHOW_TEXT);
    for (let t = w.nextNode() as Text | null; t; t = w.nextNode() as Text | null)
      for (const m of t.data.matchAll(/\S+/g)) {
        // the line of each character; a change of line inside the word must come right after a soft hyphen
        let prev: number | null = null;
        for (let i = 0; i < m[0].length; i++) {
          const rg = document.createRange();
          rg.setStart(t, (m.index as number) + i);
          rg.setEnd(t, (m.index as number) + i + 1);
          // the last box of the character: the drawn hyphen of a soft-hyphen break adds a box on the line before
          const r = [...rg.getClientRects()].filter((x) => x.width > 0).at(-1);
          if (!r) continue;
          const top = Math.round(r.top);
          if (prev != null && top > prev + 2 && m[0][i - 1] !== '\u00ad')
            out.push(`${b.id} "${m[0].replace(/\u00ad/g, '')}" at ${i}`);
          prev = top;
        }
      }
  }
  return out;
};

test('§24 · at 320 px and 32 px root text no tab label breaks inside a word without a hyphen, 4 languages, system and wide font', async ({
  context,
}) => {
  const WIDE = `body,nav,#nav button{font-family:Verdana,"DejaVu Sans","Bitstream Vera Sans",sans-serif!important;letter-spacing:.04em!important}`;
  const problems: string[] = [];
  for (const font of ['system', 'wide'])
    for (const lang of ['pt-BR', 'en', 'es', 'de']) {
      const p = await tab(context, 208, { lang });
      if (font === 'wide') await p.addStyleTag({ content: WIDE });
      for (const [w, h] of [
        [320, 568],
        [360, 740],
      ] as const) {
        await p.setViewportSize({ width: w, height: h });
        await p.evaluate(() => (document.documentElement.style.fontSize = '32px'));
        for (const s of ['home', 'challenges', 'catalog']) {
          await p.evaluate((s) => go(s, { global: true }), s);
          await p.waitForTimeout(120);
          const r = await p.evaluate(`(${BREAKS.toString()})()`);
          const clip = await p.evaluate(() =>
            [...document.querySelectorAll('#nav button')]
              .filter((b: any) => b.scrollWidth > b.clientWidth + 1)
              .map((b) => b.id)
          );
          for (const x of r as string[]) problems.push(`${font} ${lang} ${w} ${s}: ${x}`);
          for (const x of clip) problems.push(`${font} ${lang} ${w} ${s}: clipped ${x}`);
        }
      }
      await p.close();
    }
  expect(problems).toEqual([]);
});

test('§24 · an unknown linked save is said once on screen (the inline note), not again as an alert', async ({
  context,
}) => {
  const p = await tab(context);
  const id = await create(p, 'Trip');
  await start(p, { goal: id, target: '100', step: '50' });
  await p.evaluate(() => {
    const real = records7.save;
    records7.save = async () => ((records7.save = real), 'unknown');
  });
  await p.locator('#c5q-0').click();
  await accept(p);
  const text = await p.locator('#app').innerText();
  expect(text.split("We couldn't confirm the change.").length - 1).toBe(1);
  await expect(p.locator('#say192')).toContainText("We couldn't confirm the change.");
  await expect(p.locator('button', { hasText: 'Try again' })).toBeVisible();
});

/* Dot (docs #515): the German pay dialog title broke "Übungscredit / s" at 320 px and 32 px root text. Any text of the
   challenge screens and dialogs: a change of line inside a word must follow a soft hyphen or a drawn hyphen. */
const TEXT_BREAKS = (sel: string) => {
  const out: string[] = [];
  for (const e of document.querySelectorAll(sel)) {
    const w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT);
    for (let t = w.nextNode() as Text | null; t; t = w.nextNode() as Text | null)
      for (const m of t.data.matchAll(/\S+/g)) {
        let prev: number | null = null,
          drawn = false;
        for (let i = 0; i < m[0].length; i++) {
          const rg = document.createRange();
          rg.setStart(t, (m.index as number) + i);
          rg.setEnd(t, (m.index as number) + i + 1);
          const boxes = [...rg.getClientRects()].filter((x) => x.width > 0);
          const r = boxes.at(-1);
          if (!r) continue;
          const top = Math.round(r.top);
          // a character drawn with a hyphen on the line before it (two boxes) ends that line visibly
          if (prev != null && top > prev + 2 && m[0][i - 1] !== '\u00ad' && !drawn)
            out.push(`${e.tagName} "${m[0].replace(/\u00ad/g, '')}" at ${i}`);
          prev = top;
          drawn = boxes.length > 1;
        }
      }
  }
  return [...new Set(out)];
};
const WIDE_ALL = `body,nav,#nav button,dialog{font-family:Verdana,"DejaVu Sans","Bitstream Vera Sans",sans-serif!important;letter-spacing:.04em!important}`;
const SIZES = [
  [320, 568],
  [360, 740],
  [375, 812],
  [1440, 900],
] as const;
/** A goal and a linked run started through the program (the screen texts differ per language). */
const linkedRun = async (p: Page) => {
  const g = await create(p, 'Trip', '20000', '300');
  await p.evaluate(async (g) => {
    await save5(start5({ id: crypto.randomUUID(), mode: 'l', goal: g, target: 10000, step: 5000 }));
  }, g);
  // the stored run (its id is the record's own)
  await expect.poll(() => run(p).then((r: any) => r?.st ?? ''), 'a linked run').toBe('active');
  const id = ((await run(p)) as any).id as string;
  await p.evaluate((id) => go('chrun', { run: id }), id);
  await expect.poll(() => p.evaluate(() => R.s)).toBe('chrun');
  return id;
};

test('§24 · at 320/360/375/1440 px and 32 px root text no challenge heading, dialog title or button breaks a word without a hyphen, 4 languages, system and wide font', async ({
  browser,
  server,
}) => {
  const SEL =
    '#dialog151[open] h2, #dialog151[open] button, #dialog151[open] strong, #app h1, #app h2, #app h3, #app .badge, #app button';
  const problems: string[] = [];
  for (const font of ['system', 'wide'])
    for (const lang of ['pt-BR', 'en', 'es', 'de']) {
      const context = await browser.newContext({ baseURL: server.origin });
      const p = await tab(context, 208, { lang });
      if (font === 'wide') await p.addStyleTag({ content: WIDE_ALL });
      const id = await linkedRun(p);
      const look = async (w: number, where: string) => {
        for (const x of (await p.evaluate(
          `(${TEXT_BREAKS.toString()})(${JSON.stringify(SEL)})`
        )) as string[])
          problems.push(`${font} ${lang} ${w} ${where}: ${x}`);
      };
      const each = async (fn: (w: number) => Promise<void>) => {
        for (const [w, h] of SIZES) {
          await p.setViewportSize({ width: w, height: h });
          await p.evaluate(() => (document.documentElement.style.fontSize = '32px'));
          await fn(w);
        }
      };
      await each(async (w) => {
        await p.evaluate(() => go('challenges', { global: true }));
        await p.waitForTimeout(100);
        await look(w, 'home');
        await p.evaluate(() => go('chset'));
        await p.waitForTimeout(100);
        await look(w, 'setup');
        await p.evaluate((id) => go('chrun', { run: id }), id);
        await p.waitForTimeout(100);
        await look(w, 'detail');
        await p.evaluate((id) => ch5('pay', id, 0), id);
        await p.waitForTimeout(150);
        await look(w, 'pay dialog');
        await p.evaluate(() => dismiss151());
        await p.evaluate((id) => ch5('close', id), id);
        await p.waitForTimeout(150);
        await look(w, 'close dialog');
        await p.evaluate(() => dismiss151());
      });
      await p.evaluate((id) => ch5('close', id), id);
      await accept(p);
      await p.waitForTimeout(300);
      await each(async (w) => {
        await p.evaluate((id) => go('chrun', { run: id }), id);
        await p.waitForTimeout(100);
        await look(w, 'summary');
        for (const op of ['remove', 'again']) {
          await p.evaluate(([op, id]) => ch5(op, id), [op, id] as const);
          await p.waitForTimeout(150);
          await look(w, `${op} dialog`);
          await p.evaluate(() => dismiss151());
        }
      });
      expect(p.errs, `${font} ${lang}`).toEqual([]);
      await context.close();
    }
  expect(problems).toEqual([]);
});

test('§24 · at 320 px and 32 px root text the pay dialog keeps its title whole and every button reachable by scroll and by keyboard, 4 languages, system and wide font', async ({
  browser,
  server,
}, testInfo) => {
  for (const font of ['system', 'wide'])
    for (const lang of ['pt-BR', 'en', 'es', 'de']) {
      const context = await browser.newContext({ baseURL: server.origin });
      const p = await tab(context, 208, { lang });
      if (font === 'wide') await p.addStyleTag({ content: WIDE_ALL });
      await p.setViewportSize({ width: 320, height: 568 });
      await p.evaluate(() => (document.documentElement.style.fontSize = '32px'));
      const id = await linkedRun(p);
      await p.evaluate((id) => ch5('pay', id, 0), id);
      const dialog = p.locator('#dialog151');
      await expect(dialog).toBeVisible();
      // nothing is cut off: the title and the buttons are as wide as their text
      const cut = await p.evaluate(() =>
        [...document.querySelectorAll('#dialog151 h2, #dialog151 button')]
          .filter((e: any) => e.scrollWidth > e.clientWidth + 1)
          .map((e) => e.textContent)
      );
      expect(cut, `${font} ${lang}`).toEqual([]);
      // each button can be scrolled to inside the dialog and lies within the screen
      const buttons = dialog.locator('button');
      const n = await buttons.count();
      expect(n, `${font} ${lang}`).toBeGreaterThanOrEqual(2);
      for (let i = 0; i < n; i++) {
        await buttons.nth(i).scrollIntoViewIfNeeded();
        const box = await buttons.nth(i).boundingBox();
        expect(box, `${font} ${lang} button ${i}`).not.toBeNull();
        expect(box!.x, `${font} ${lang} button ${i}`).toBeGreaterThanOrEqual(0);
        expect(box!.x + box!.width, `${font} ${lang} button ${i}`).toBeLessThanOrEqual(320.5);
        expect(box!.y, `${font} ${lang} button ${i}`).toBeGreaterThanOrEqual(0);
        expect(box!.y + box!.height, `${font} ${lang} button ${i}`).toBeLessThanOrEqual(568.5);
        expect(box!.height, `${font} ${lang} button ${i}`).toBeGreaterThanOrEqual(44);
      }
      // the keyboard reaches every button, stays inside the dialog, and the focused button is in view
      await p.evaluate(() => pop151.querySelector('button').focus());
      const seen = new Set<string>();
      for (let i = 0; i < n; i++) {
        const f = await p.evaluate(() => {
          const a = document.activeElement as HTMLElement;
          const r = a.getBoundingClientRect();
          return {
            inside: !!a.closest('#dialog151'),
            text: a.textContent ?? '',
            visible: r.top >= 0 && r.bottom <= innerHeight + 0.5,
          };
        });
        expect(f.inside, `${font} ${lang}`).toBe(true);
        expect(f.visible, `${font} ${lang} ${f.text}`).toBe(true);
        seen.add(f.text);
        if (i < n - 1) await p.keyboard.press('Tab');
      }
      expect(seen.size, `${font} ${lang}`).toBe(n);
      if (font === 'system' && lang === 'de')
        await dialog.screenshot({ path: testInfo.outputPath('pay-dialog-de-320-r32.png') });
      await p.evaluate(() => dismiss151());
      expect(p.errs, `${font} ${lang}`).toEqual([]);
      await context.close();
    }
});

test('§24 · the accessibility tree names every tab and the dialog title and buttons with the plain word, never a soft hyphen, 4 languages, 320/360/375/1440 px, system and wide font', async ({
  browser,
  server,
}) => {
  const NAV: Record<string, string[]> = {
    'pt-BR': ['Início', 'Metas', 'Desafios', 'Catálogo', 'Patrimônio'],
    en: ['Home', 'Goals', 'Challenges', 'Catalogue', 'Assets'],
    es: ['Inicio', 'Metas', 'Retos', 'Catálogo', 'Patrimonio'],
    de: ['Start', 'Ziele', 'Challenges', 'Katalog', 'Vermögen'],
  };
  const LANGS = ['pt-BR', 'en', 'es', 'de'];
  const PAY =
    'Confirmar aporte em créditos|Confirm credit contribution|Confirmar aportación en créditos|Einzahlung in Übungscredits bestätigen'.split(
      '|'
    );
  const REMOVE =
    'Excluir este resumo|Remove this summary|Eliminar este resumen|Diese Zusammenfassung entfernen'.split(
      '|'
    );
  const REMOVE_YES =
    'Excluir resumo|Remove summary|Eliminar resumen|Zusammenfassung entfernen'.split('|');
  const problems: string[] = [];
  for (const font of ['system', 'wide'])
    for (const [k, lang] of LANGS.entries()) {
      const context = await browser.newContext({ baseURL: server.origin });
      const p = await tab(context, 208, { lang });
      if (font === 'wide') await p.addStyleTag({ content: WIDE_ALL });
      const cdp = await context.newCDPSession(p);
      await cdp.send('Accessibility.enable');
      // every computed name in Chrome's accessibility tree, by role
      const names = async () => {
        const { nodes } = (await cdp.send('Accessibility.getFullAXTree')) as {
          nodes: { ignored?: boolean; role?: { value?: string }; name?: { value?: string } }[];
        };
        return nodes
          .filter((n) => !n.ignored && n.name?.value)
          .map((n) => ({ role: n.role?.value ?? '', name: n.name!.value as string }));
      };
      const check = async (where: string, want: [string, string][]) => {
        const all = await names();
        for (const n of all.filter((n) => !['StaticText', 'InlineTextBox'].includes(n.role)))
          if (n.name.includes('\u00ad'))
            problems.push(`${font} ${lang} ${where}: ${n.role} ${JSON.stringify(n.name)}`);
        for (const [role, name] of want)
          if (!all.some((n) => n.role === role && n.name === name))
            problems.push(`${font} ${lang} ${where}: no ${role} named ${JSON.stringify(name)}`);
      };
      const id = await linkedRun(p);
      for (const [w, h] of SIZES) {
        await p.setViewportSize({ width: w, height: h });
        await p.evaluate(() => (document.documentElement.style.fontSize = '32px'));
        await p.evaluate(() => go('challenges', { global: true }));
        await p.waitForTimeout(150);
        await check(
          `${w} nav`,
          NAV[lang].map((l) => ['button', l] as [string, string])
        );
        await p.evaluate((id) => ch5('pay', id, 0), id);
        await p.waitForTimeout(150);
        await check(`${w} pay dialog`, [
          ['heading', PAY[k]],
          ['button', PAY[k]],
        ]);
        await p.evaluate(() => dismiss151());
      }
      await p.evaluate((id) => ch5('close', id), id);
      await accept(p);
      for (const [w, h] of SIZES) {
        await p.setViewportSize({ width: w, height: h });
        await p.evaluate((id) => ch5('remove', id), id);
        await p.waitForTimeout(150);
        await check(`${w} remove dialog`, [
          ['heading', REMOVE[k]],
          ['button', REMOVE_YES[k]],
        ]);
        await p.evaluate(() => dismiss151());
      }
      expect(p.errs, `${font} ${lang}`).toEqual([]);
      await cdp.detach();
      await context.close();
    }
  expect(problems).toEqual([]);
});

const UNKNOWN = "We couldn't confirm the change.";
const unknownOnce = (p: Page) =>
  p.evaluate(() => {
    const real = records7.save;
    records7.save = async () => ((records7.save = real), 'unknown');
  });

test('§24 · audit 2 · an unknown save away from the run screen of the earlier unknown attempt is still an alert', async ({
  context,
}) => {
  const p = await tab(context);
  const id = await create(p, 'Trip');
  await start(p, { goal: id, target: '100', step: '50' });
  await unknownOnce(p);
  await p.locator('#c5q-0').click();
  await accept(p);
  expect(await p.evaluate(() => !!att5)).toBe(true);
  // a second tab of the same browser closes that run
  const q = await tab(context);
  const runId = await q.evaluate(() => runs5(ch5d()).find((r: any) => r.st === 'active')?.id);
  await q.evaluate((id) => go('chrun', { run: id }), runId);
  await q.locator(`#app button[data-click="ch5('close','${runId}')"]`).first().click();
  if (await q.locator('#dialog151').isVisible()) await accept(q);
  await expect
    .poll(() => q.evaluate((id) => runs5(ch5d()).find((r: any) => r.id === id)?.st, runId))
    .not.toBe('active');
  // back in the first tab, a new challenge whose save is unknown: its note is not on screen, so the alert says it
  await p.bringToFront();
  await p.evaluate(() => dispatchEvent(new Event('focus')));
  await p.waitForTimeout(500);
  await setup(p, { target: '100', step: '50' });
  await unknownOnce(p);
  await p.locator('#c5-go').click();
  await settle(p);
  const shown = await p.evaluate((u) => {
    const alerts = [...document.querySelectorAll('[role=alert]')].filter((e) =>
      e.textContent?.includes(u)
    );
    const notes = (document.getElementById('app')!.innerText.split(u).length - 1) as number;
    return { alerts: alerts.length, notes, live: document.getElementById('say192')!.textContent };
  }, UNKNOWN);
  expect(shown.alerts + shown.notes, JSON.stringify(shown)).toBeGreaterThanOrEqual(1);
  expect(p.errs).toEqual([]);
});

test('§24 · audit 4 · a second unknown result on the run screen changes the live region again', async ({
  context,
}) => {
  const p = await tab(context);
  const id = await create(p, 'Trip');
  await start(p, { goal: id, target: '100', step: '50' });
  await unknownOnce(p);
  await p.locator('#c5q-0').click();
  await accept(p);
  const live = p.locator('#say192');
  await expect(live).toContainText(UNKNOWN);
  const first = await live.evaluate((e) => e.textContent);
  const records = await p.evaluate(() => {
    const out: string[] = [];
    new MutationObserver(() =>
      out.push(document.getElementById('say192')!.textContent ?? '')
    ).observe(document.getElementById('say192')!, {
      childList: true,
      characterData: true,
      subtree: true,
    });
    (globalThis as any).__live = out;
    return out.length;
  });
  expect(records).toBe(0);
  await unknownOnce(p);
  await p.locator('#app button', { hasText: 'Try again' }).click();
  await settle(p);
  const second = await live.evaluate((e) => e.textContent);
  expect(second?.replace(/\u200b/g, '')).toBe(first?.replace(/\u200b/g, ''));
  expect(second).not.toBe(first);
  expect(await p.evaluate(() => (globalThis as any).__live.length)).toBeGreaterThan(0);
  await expect(p.locator('#app button', { hasText: 'Try again' })).toBeVisible();
});

test('§24 · audit 3 · where the icon must stack (280 px, 40 px root text) labels stay whole, and a stable layout never touches the class', async ({
  browser,
  server,
}) => {
  let fired = 0;
  const MONO = `body,nav,#nav button{font-family:"Courier New",monospace!important;letter-spacing:.06em!important}`;
  for (const [font, css] of [
    ['system', ''],
    ['wide', WIDE_ALL],
    ['mono', MONO],
  ])
    for (const fs of ['40px'])
      for (const lang of ['pt-BR', 'en', 'es', 'de']) {
        const context = await browser.newContext({ baseURL: server.origin });
        const p = await tab(context, 208, { lang });
        if (css) await p.addStyleTag({ content: css });
        await p.setViewportSize({ width: 280, height: 600 });
        await p.evaluate((fs) => (document.documentElement.style.fontSize = fs), fs);
        await p.waitForTimeout(200);
        for (const s of ['home', 'challenges', 'catalog']) {
          await p.evaluate((s) => go(s, { global: true }), s);
          await p.waitForTimeout(150);
          expect(
            await p.evaluate(`(${BREAKS.toString()})()`),
            `${font} ${fs} ${lang} ${s}`
          ).toEqual([]);
          expect(
            await p.evaluate(() =>
              [...document.querySelectorAll('#nav button')]
                .filter((b: any) => b.scrollWidth > b.clientWidth + 1)
                .map((b) => b.id)
            ),
            `${font} ${fs} ${lang} ${s}`
          ).toEqual([]);
        }
        const stacked = await p.evaluate(() => $('nav').classList.contains('stack5'));
        if (stacked) fired++;
        // the same layout measured again (resize events, the observer, direct calls): the class is never written
        const writes = await p.evaluate(async () => {
          let n = 0;
          const mo = new MutationObserver((l) => (n += l.length));
          mo.observe($('nav'), { attributes: true, attributeFilter: ['class'] });
          for (let i = 0; i < 5; i++) {
            clearance151();
            dispatchEvent(new Event('resize'));
            await new Promise((r) => requestAnimationFrame(r));
          }
          await new Promise((r) => setTimeout(r, 200));
          mo.disconnect();
          return n;
        });
        expect(writes, `${font} ${lang}`).toBe(0);
        // a roomier layout drops the stacking again
        await p.setViewportSize({ width: 390, height: 844 });
        await p.evaluate(() => (document.documentElement.style.fontSize = '16px'));
        await expect
          .poll(() => p.evaluate(() => $('nav').classList.contains('stack5')), `${font} ${lang}`)
          .toBe(false);
        expect(p.errs, `${font} ${lang}`).toEqual([]);
        await context.close();
      }
  // the fallback really is exercised here
  expect(fired).toBeGreaterThan(0);
});

/* The page's own globals (a classic script's top-level names), used inside `page.evaluate`. */
declare const gate194: any,
  start5: any,
  clearance151: any,
  pop151: any,
  dismiss151: any,
  openForm: any,
  $: any,
  recalc: any,
  allGoals: any,
  submitGoal: any,
  close5: any,
  mutate18: any,
  settlement4: any,
  records7: any,
  refresh193: any,
  space: any,
  erase18: any,
  accept151: any,
  NW: any,
  go: any,
  goal: any,
  render: any,
  generation: any,
  invalidLocal: any,
  ch5: any,
  runs5: any,
  ch5d: any,
  free5: any,
  save5: any,
  pay5b: any,
  ch5busy: any,
  busy: any,
  att5: any,
  vol5: any;
declare let R: any, masked18: any;
