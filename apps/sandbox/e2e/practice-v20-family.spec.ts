import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { BrowserContext, Page } from '@playwright/test';
import { expect, test } from './harness';

/**
 * Plan P39 v2 with its §22 (increment 6): CH-02 "Save at my own pace", CH-03 "Save towards a date" and CH-04 "Four
 * small steps to get started", beside the builds that can still be open or redeployed: V20.8.1 (the released base),
 * V20.8, V20.7, V20.6 and V20.5, rebuilt here from the published program by undoing steps 16, 15, 14, 13 and 12 (byte
 * for byte, checked first). Gate row `CHALLENGE-1`.
 */
const DIR = join(__dirname, '../public/practice-v20');
const APP = readdirSync(DIR).find((f) => /^app\.[0-9a-f]{16}\.js$/.test(f)) ?? '';
const PROGRAM = readFileSync(join(DIR, APP), 'utf8');
const PAGE = readFileSync(join(DIR, 'index.html'), 'utf8');
type Fx = { page: [string, string][]; program: [string, string][] } & Record<string, any>;
const fixture = (name: string) =>
  JSON.parse(readFileSync(join(__dirname, '../src/__tests__', name), 'utf8')) as Fx;
const [P39, P381, P38, P37, P35] = ['p39', 'p381', 'p38', 'p37', 'p35'].map((n) =>
  fixture(`practiceV20.${n}.json`)
);
const undo = (text: string, pairs: [string, string][]) =>
  pairs.reduce((p, [now, was]) => {
    if (p.split(now).length !== 2) throw new Error('pair not found once: ' + was.slice(0, 60));
    return p.replace(now, () => was);
  }, text);
type B = 2081 | 208 | 207 | 206 | 205;
const N: Record<B, string> = {
  2081: 'app.2eb85b1a0bfc2d21.js',
  208: 'app.ddc98d81a4bc05de.js',
  207: 'app.769d84643d8ed7cf.js',
  206: 'app.f0a1d1622459010a.js',
  205: 'app.ae178ab17d65c56e.js',
};
const PRISTINE = process.env.P39_PRISTINE_PROGRAM
  ? readFileSync(process.env.P39_PRISTINE_PROGRAM, 'utf8')
  : PROGRAM;
const JS = {} as Record<B, string>;
const HTML = {} as Record<B, string>;
JS[2081] = undo(PRISTINE, P39.program);
HTML[2081] = undo(PAGE.replace(`/practice-v20/${APP}`, `/practice-v20/${N[2081]}`), P39.page);
JS[208] = undo(JS[2081], P381.program);
HTML[208] = undo(HTML[2081].replace(N[2081], N[208]), P381.page);
JS[207] = undo(JS[208], P38.program);
HTML[207] = undo(HTML[208].replace(N[208], N[207]), P38.page);
JS[206] = undo(JS[207], P37.program);
HTML[206] = undo(HTML[207].replace(N[207], N[206]), P37.page);
JS[205] = undo(JS[206], P35.program);
HTML[205] = undo(HTML[206].replace(N[206], N[205]), P35.page);
const sha = (t: string) => createHash('sha256').update(t).digest('hex');

async function serveOld(ctx: BrowserContext) {
  for (const b of [2081, 208, 207, 206, 205] as B[])
    await ctx.route(new RegExp(`/practice-v20/${N[b].replace(/\./g, '\\.')}$`), (r) =>
      r.fulfill({ body: JS[b], contentType: 'text/javascript' })
    );
  await ctx.route(/\/(en|pt-BR|es|de)\?b=(2081|20[5678])$/, (r) =>
    r.fulfill({
      body: HTML[+(/b=(\d+)$/.exec(r.request().url())?.[1] ?? 0) as B],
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
  build: 209 | B = 209,
  opts: { init?: string; lang?: string } = {}
) {
  const p = await ctx.newPage();
  const errs: string[] = [];
  p.on('pageerror', (e) => errs.push(e.message));
  if (opts.init) await p.addInitScript(opts.init);
  await p.addInitScript(NW_SRC);
  const lang = opts.lang ?? 'en';
  await p.goto(build === 209 ? `/${lang}` : `/${lang}?b=${build}`);
  await ready(p);
  await p.waitForTimeout(150);
  return Object.assign(p, { errs }) as Tab;
}
const create = (p: Page, name: string, amount = '2000', p0 = '300', yr = '2028', mo = '12') =>
  p.evaluate(
    async ([name, amount, p0, yr, mo]) => {
      if (pop151.open) dismiss151();
      openForm(2);
      await new Promise((r) => setTimeout(r, 30));
      $('label').value = name;
      $('amount').value = amount;
      $('p').value = p0;
      if ($('yr')) {
        if (![...$('yr').options].some((o: any) => o.value === yr)) $('yr').add(new Option(yr, yr));
        $('yr').value = yr;
        $('mo').value = mo;
      }
      recalc();
      const before = allGoals().length;
      await submitGoal();
      await new Promise((r) => setTimeout(r, 30));
      const a = allGoals();
      return a.length > before ? (a[a.length - 1].id as string) : '';
    },
    [name, amount, p0, yr, mo] as const
  );
const settle = (p: Page) =>
  p.waitForFunction(() => (typeof ch5busy === 'undefined' || !ch5busy) && !busy, null, {
    timeout: 10_000,
  });
const dump = async (p: Page) => {
  const d = await p.evaluate(() => NW.dump());
  return {
    goals: JSON.parse(d.goals?.raw ?? '[]'),
    ch1: JSON.parse(d.ch1?.raw ?? '[]'),
    rc1: JSON.parse(d.rc1?.raw ?? '[]'),
  };
};
const runOf = (p: Page, t: string) =>
  p.evaluate(
    (t) =>
      runs5(ch5d())
        .filter((r: any) => r.t === t)
        .at(-1) ?? null,
    t
  );
const accept = async (p: Page) => {
  await expect(p.locator('#dialog151')).toBeVisible();
  await p.locator('#dialog151 .primary').click();
  await settle(p);
};
const toChallenges = async (p: Page) => {
  await p.locator('#nav22-challenges').click();
  await expect(p.locator('#app h1')).toHaveText(/Challenges|Desafios|Retos/);
};

test.beforeAll(async ({ server }) => {
  await server.stop();
  await server.start({ PRACTICE_V20: '' });
});
test.afterAll(async ({ server }) => {
  await server.stop();
  await server.start();
});

test('the old builds rebuilt here are byte for byte V20.8.1, V20.8, V20.7, V20.6 and V20.5', () => {
  expect(sha(JS[2081])).toBe(P39.v2081.program);
  expect(sha(HTML[2081])).toBe(P39.v2081.page);
  expect(sha(JS[208])).toBe(P381.v208.program);
  expect(sha(JS[207])).toBe(P38.v207.program);
  expect(sha(JS[206])).toBe(P37.v206.program);
  expect(sha(JS[205])).toBe(P35.v205.program);
});

test('home · four templates in two groups; each starts once; the "four" line only when all four run', async ({
  context,
}) => {
  const p = await tab(context);
  await toChallenges(p);
  await expect(p.locator('#c6a button')).toHaveCount(4);
  await expect(p.locator('#c6a h3')).toHaveText(['Start here', 'Reach a goal']);
  await expect(p.locator('#app')).not.toContainText("You've started all four challenges");
  await p.locator('#c6-start-ch04').click();
  await p.locator('#c6-go').click();
  await settle(p);
  await toChallenges(p);
  await expect(p.locator('#c6a button')).toHaveCount(3);
  for (const ty of ['ch02', 'ch03']) {
    await p.locator(`#c6-start-${ty}`).click();
    await p.locator('#c6-go').click();
    await settle(p);
    await toChallenges(p);
  }
  await p.locator('#c5-start').click();
  await p.locator('#c5-go').click();
  await settle(p);
  await toChallenges(p);
  await expect(p.locator('#c6a button')).toHaveCount(0);
  await expect(p.locator('#c6a')).toContainText(
    "You've started all four challenges. Continue whenever you like."
  );
  expect(p.errs).toEqual([]);
});

test('CH-04 · one prompt at a time, explored or skipped, change while unfinished, honest all-skipped summary, no goal or credit change', async ({
  context,
}) => {
  const p = await tab(context);
  const id = await create(p, 'Trip');
  const g0 = (await dump(p)).goals;
  await toChallenges(p);
  await p.locator('#c6-start-ch04').click();
  await expect(p.locator('#app')).toContainText(
    'Four small conversations to think about money more calmly'
  );
  await p.locator('#c6-go').click();
  await settle(p);
  await expect(p.locator('#c6p-0 h2')).toBeFocused();
  // equal weight for the two answers
  const cls = await p.locator('#c6p-0 .c6b button').evaluateAll((b) => b.map((x) => x.className));
  expect(new Set(cls).size).toBe(1);
  // Look offers the Money Jobs calculator; it never marks a prompt
  await expect(p.locator('#open23')).toBeVisible();
  await p.locator('#c6x-0').click();
  await settle(p);
  await expect(p.locator('#say192')).toHaveText('Saved.');
  await expect(p.locator('#c6p-1 h2')).toBeFocused();
  await p.locator('#c6g-0').click(); // Change: explored -> skipped
  await settle(p);
  await expect(p.locator('#c6g-0')).toBeFocused();
  for (const i of [1, 2, 3]) {
    await p.locator(`#c6k-${i}`).click();
    await settle(p);
  }
  expect(await p.evaluate(() => R.s)).toBe('chsum');
  await expect(p.locator('#c6sh')).toHaveText('Explored: 0 · Skipped: 4');
  await expect(p.locator('#app')).toContainText(
    "You reached the end of the four steps at your own pace. You didn't have to save money."
  );
  const r = await runOf(p, 'ch04');
  expect(r).toMatchObject({ st: 'completed', p: [2, 2, 2, 2] });
  expect((await dump(p)).goals).toEqual(g0);
  expect((await dump(p)).rc1).toEqual([]);
  expect(id).toBeTruthy();
});

test('CH-04 · stays usable when amounts are hidden; its summary hides only the dates (§12)', async ({
  context,
}) => {
  const p = await tab(context);
  await toChallenges(p);
  await p.locator('#c6-start-ch04').click();
  await p.locator('#c6-go').click();
  await settle(p);
  await p.evaluate(() => {
    masked18 = true;
    render();
  });
  await expect(p.locator('#c6x-0')).toBeVisible();
  await expect(p.locator('#app')).not.toContainText('Show amounts first');
  for (const i of [0, 1, 2, 3]) {
    await p.locator(`#c6x-${i}`).click();
    await settle(p);
  }
  await expect(p.locator('#c6sh')).toHaveText('Explored: 4 · Skipped: 0');
  await expect(p.locator('#app')).not.toContainText('Started ');
  // a CH-02 setup under the mask is still behind the mask screen
  await toChallenges(p);
  await p.locator('#c6-start-ch02').click();
  await expect(p.locator('#c6t')).toHaveCount(0);
});

test('CH-02 · the 500/30 preset, the breakdown and every step; any square in any order; adjust keeps done squares', async ({
  context,
}) => {
  const p = await tab(context);
  await toChallenges(p);
  await p.locator('#c6-start-ch02').click();
  await expect(p.locator('#c6v')).toContainText(
    '5 × 10 credits · 5 × 15 credits · 5 × 20 credits · 5 × 25 credits · 5 × 30 credits'
  );
  await expect(p.locator('#c6v')).toContainText('25 steps from 10 credits to 30 credits');
  // the full list sits outside the live region
  expect(await p.locator('#c6v ol').count()).toBe(0);
  await expect(p.locator('#c6x ol li')).toHaveCount(25);
  await p.locator('#c6-go').click();
  await settle(p);
  await expect(p.locator('#app')).toContainText(
    'Mark any step, in any order. Mark a practice step. No credits move.'
  );
  await p.locator('#c5q-20').click();
  await settle(p);
  await p.locator('#c5q-3').click();
  await settle(p);
  let r = await runOf(p, 'ch02');
  expect(r.grid.filter((q: any) => q.d).map((q: any) => q.a)).toEqual([1000, 3000]);
  // adjust: 100 credits left -> pending squares within 30 each; done squares kept
  await p.locator('summary', { hasText: 'Adjust plan' }).click();
  await p.locator('#c5r').fill('100');
  await p.locator('button', { hasText: 'Save' }).click();
  await settle(p);
  r = await runOf(p, 'ch02');
  expect(r.target).toBe(14000);
  expect(r.grid.filter((q: any) => q.d).map((q: any) => q.a)).toEqual([1000, 3000]);
  expect(r.grid.filter((q: any) => !q.d).every((q: any) => q.a <= 3000)).toBe(true);
  expect(r.grid.filter((q: any) => !q.d).reduce((s: number, q: any) => s + q.a, 0)).toBe(10000);
});

test('CH-02 linked · one contribution = one pay event with x + one receipt + one square; the chooser names linked goals', async ({
  context,
}) => {
  const p = await tab(context);
  const id = await create(p, 'Car');
  await toChallenges(p);
  await p.locator('#c6-start-ch02').click();
  await p.locator('summary', { hasText: 'Link to a goal' }).click();
  await p.locator(`.c5l button[data-click*="${id}"]`).click();
  await p.locator('#c6t').fill('100');
  await p.locator('#c6m').fill('30');
  await p.locator('#c6-go').click();
  await settle(p);
  await p.locator('#c5q-0').click();
  await accept(p);
  const d = await dump(p);
  const g = d.goals.find((x: any) => x.id === id);
  const xs = g.events.filter((e: any) => e.x);
  expect(xs).toHaveLength(1);
  expect(d.rc1).toEqual([expect.objectContaining({ goal: id, x: xs[0].x, state: 'pending' })]);
  // another type's chooser no longer lists that goal, and says why
  await toChallenges(p);
  await p.locator('#c6-start-ch03').click();
  await p.locator('summary', { hasText: 'Link to a goal' }).click();
  await expect(p.locator(`.c5l button[data-click*="${id}"]`)).toHaveCount(0);
  await expect(p.locator('#app')).toContainText(
    "Goals already linked to a challenge aren't listed."
  );
});

test('CH-03 · record, remove an entry, complete, the one-time correction; nothing moves credits', async ({
  context,
}) => {
  const p = await tab(context);
  await p.clock.install({ time: new Date(2027, 0, 10, 12) });
  await p.reload();
  await ready(p);
  await toChallenges(p);
  await p.locator('#c6-start-ch03').click();
  await p.locator('#c6t').fill('100');
  await p.locator('#c6e').fill('2027-03-31');
  await p.locator('#c6e').dispatchEvent('change');
  await expect(p.locator('#c6v')).toContainText('3 periods');
  await p.locator('#c6-go').click();
  await settle(p);
  await expect(p.locator('#app')).toContainText('This period: Jan 10, 2027 – Jan 31, 2027');
  await p.locator('#c6a').fill('40');
  await p.locator('#c6-rec').click();
  await settle(p);
  let r = await runOf(p, 'ch03');
  expect(r.got.map((q: any) => [q.a, q.day])).toEqual([[4000, '2027-01-10']]);
  await p.locator(`#c6d-${r.got[0].e}`).click();
  await accept(p);
  r = await runOf(p, 'ch03');
  expect(r.got).toEqual([]);
  await p.locator('#c6a').fill('100');
  await p.locator('#c6-rec').click();
  await settle(p);
  r = await runOf(p, 'ch03');
  expect(r.st).toBe('completed');
  await expect(p.locator('#app')).toContainText("You've reached the amount you planned.");
  await p.locator(`#c6d-${r.got[0].e}`).click();
  await accept(p);
  expect((await runOf(p, 'ch03')).st).toBe('active');
  expect((await dump(p)).goals.every((g: any) => !(g.events || []).some((e: any) => e.x))).toBe(
    true
  );
});

test('CH-03 · date passed is not an end: Review my plan is the one primary action; Continue writes nothing', async ({
  context,
}) => {
  const p = await tab(context);
  await p.clock.install({ time: new Date(2027, 0, 10, 12) });
  await p.reload();
  await ready(p);
  await toChallenges(p);
  await p.locator('#c6-start-ch03').click();
  await p.locator('#c6t').fill('100');
  await p.locator('#c6e').fill('2027-02-28');
  await p.locator('#c6e').dispatchEvent('change');
  await p.locator('#c6-go').click();
  await settle(p);
  await p.clock.setFixedTime(new Date(2027, 2, 5, 12));
  await p.evaluate(() => render());
  await expect(p.locator('#app .badge')).toContainText(['In progress', 'Date passed']);
  await expect(p.locator('#app')).toContainText(
    "The date has passed, but you haven't lost what you've practised."
  );
  await expect(p.locator('#app .primary')).toHaveText(['Review my plan']);
  // one control of that name on screen: the fold appears only once chosen
  await expect(
    p.locator('#app button, #app summary').filter({ hasText: /^Review my plan$/ })
  ).toHaveCount(1);
  const before = JSON.stringify(await runOf(p, 'ch03'));
  await p.locator('button', { hasText: 'Continue without a new date' }).click();
  expect(JSON.stringify(await runOf(p, 'ch03'))).toBe(before);
  await p.locator('#c6a').fill('10');
  await p.locator('#c6-rec').click();
  await settle(p);
  const r = await runOf(p, 'ch03');
  expect(r.got[0].day).toBe('2027-03-05');
  // paused and overdue: both badges
  await p.locator('button', { hasText: 'Pause' }).click();
  await settle(p);
  await expect(p.locator('#app .badge')).toContainText(['Paused', 'Date passed']);
});

test("CH-03 linked · partial contribution; the goal's date passing shows the goal block first (§20 BL2)", async ({
  context,
}) => {
  const p = await tab(context);
  await p.clock.install({ time: new Date(2027, 0, 10, 12) });
  await p.reload();
  await ready(p);
  const id = await create(p, 'Bike', '2000', '300', '2027', '3');
  await toChallenges(p);
  await p.locator('#c6-start-ch03').click();
  await p.locator('summary', { hasText: 'Link to a goal' }).click();
  await p.locator(`.c5l button[data-click*="${id}"]`).click();
  await p.locator('#c6t').fill('300');
  expect(await p.locator('#c6e option').evaluateAll((o) => o.map((x: any) => x.value))).toEqual([
    '2027-01-31',
    '2027-02-28',
    '2027-03-31',
  ]);
  await p.locator('#c6-go').click();
  await settle(p);
  await expect(p.locator('#app')).toContainText('How many credits do I add to the goal?');
  await p.locator('#c6a').fill('25');
  await p.locator('#c6-rec').click();
  await accept(p);
  const d = await dump(p);
  expect(d.goals.find((g: any) => g.id === id).events.filter((e: any) => e.x)).toEqual([
    expect.objectContaining({ op: 'pay', value: 2500 }),
  ]);
  // the day after the goal's last day: goal block, View goal primary, no Review my plan
  await p.clock.setFixedTime(new Date(2027, 3, 1, 9));
  await p.evaluate(() => render());
  await expect(p.locator('#app')).toContainText(
    "This goal's date has passed. To keep practising here, extend the goal's date first."
  );
  await expect(p.locator('#app .primary')).toHaveText(['View goal']);
  await expect(p.locator('#app')).not.toContainText('Review my plan');
});

test('rollback · V20.8.1 reads V20.9 records read-only, may link a taken goal; back in V20.9 only the later run waits, both say why', async ({
  context,
}) => {
  await serveOld(context);
  const p = await tab(context);
  const id = await create(p, 'Car');
  await toChallenges(p);
  await p.locator('#c6-start-ch03').click();
  await p.locator('summary', { hasText: 'Link to a goal' }).click();
  await p.locator(`.c5l button[data-click*="${id}"]`).click();
  await p.locator('#c6t').fill('300');
  await p.locator('#c6-go').click();
  await settle(p);
  const ch1 = (await dump(p)).ch1;
  const o = await tab(context, 2081);
  await o.locator('#nav22-challenges').click();
  await expect(o.locator('.c5n')).toHaveCount(1);
  await o.locator('#c5-start').click();
  await o.locator('summary', { hasText: 'Link to a goal' }).click();
  await o.locator(`.c5l button[data-click*="${id}"]`).click();
  await o.locator('#c5t').fill('40');
  await o.locator('#c5s').fill('20');
  await o.locator('#c5-go').click();
  await settle(o);
  const after = (await dump(o)).ch1;
  expect(after.find((r: any) => r.t === 'ch03')).toEqual(ch1.find((r: any) => r.t === 'ch03'));
  expect(o.errs).toEqual([]);
  await o.close();
  await p.reload();
  await ready(p);
  const runs = await p.evaluate(() => runs5(ch5d()).map((r: any) => [r.t, r.id]));
  const ch01 = runs.find((r: any) => r[0] === 'ch01')[1];
  const ch03 = runs.find((r: any) => r[0] === 'ch03')[1];
  await p.evaluate((id) => go('chrun', { run: id }), ch01);
  await expect(p.locator('#app')).toContainText(
    'This goal is also linked to "Save towards a date". Close one of the two to continue here.'
  );
  await expect(p.locator('#app .primary')).toHaveText(['Close challenge']);
  await p.evaluate((id) => go('chrun', { run: id }), ch03);
  await expect(p.locator('#app')).toContainText(
    'This goal is also linked to "Save a little at a time", which waits until one of the two is closed.'
  );
  await expect(p.locator('#c6a')).toBeVisible();
});

test('old builds · a V20.8.1 linked CH-01 pay and a V20.7 pay re-ack CH-03 (§20 I7 d); V20.6 and V20.5 pays pause it; "Check this entry" counts it again', async ({
  context,
}) => {
  await serveOld(context);
  const p = await tab(context);
  const id = await create(p, 'Car');
  await toChallenges(p);
  await p.locator('#c6-start-ch03').click();
  await p.locator('summary', { hasText: 'Link to a goal' }).click();
  await p.locator(`.c5l button[data-click*="${id}"]`).click();
  await p.locator('#c6t').fill('300');
  await p.locator('#c6-go').click();
  await settle(p);
  await p.locator('#c6a').fill('10');
  await p.locator('#c6-rec').click();
  await accept(p);
  // a rolled-back V20.8.1 links a CH-01 on the same goal and pays a step: CH-03's receipt follows the goal (creditable)
  const v = await tab(context, 2081);
  await v.locator('#nav22-challenges').click();
  await v.locator('#c5-start').click();
  await v.locator('summary', { hasText: 'Link to a goal' }).click();
  await v.locator(`.c5l button[data-click*="${id}"]`).click();
  await v.locator('#c5t').fill('40');
  await v.locator('#c5s').fill('20');
  await v.locator('#c5-go').click();
  await settle(v);
  await v.locator('#c5q-0').click();
  await accept(v);
  expect(
    await v.evaluate(() => records7.read('rc1').map((c: any) => records7.link(c, allGoals())))
  ).toEqual(['creditable', 'creditable']);
  expect(v.errs).toEqual([]);
  await v.close();
  for (const b of [207, 206, 205] as B[]) {
    const o = await tab(context, b);
    await o.evaluate(
      (id) => mutate18(id, allGoals().find((g: any) => g.id === id).rev, 'pay', 100),
      id
    );
    await o.waitForTimeout(200);
    expect(o.errs).toEqual([]);
    await o.close();
  }
  await p.reload();
  await ready(p);
  const run = await runOf(p, 'ch03');
  await p.evaluate((id) => go('chrun', { run: id }), run.id);
  await expect(p.locator('#app')).toContainText('Needs a check');
  await p.locator('button', { hasText: 'Check this entry' }).click();
  await settle(p);
  const x3 = run.got[0].x;
  expect(
    await p.evaluate(
      (x) =>
        records7
          .read('rc1')
          .filter((c: any) => c.x === x)
          .map((c: any) => records7.link(c, allGoals())),
      x3
    )
  ).toEqual(['creditable']);
});

test('§20 I7 (a) · a second linked CH-03 contribution is refused while one is unknown', async ({
  context,
}) => {
  const p = await tab(context);
  const id = await create(p, 'Car');
  await toChallenges(p);
  await p.locator('#c6-start-ch03').click();
  await p.locator('summary', { hasText: 'Link to a goal' }).click();
  await p.locator(`.c5l button[data-click*="${id}"]`).click();
  await p.locator('#c6t').fill('300');
  await p.locator('#c6-go').click();
  await settle(p);
  await p.evaluate(() => {
    const real = records7.save;
    records7.save = async () => ((records7.save = real), 'unknown');
  });
  await p.locator('#c6a').fill('10');
  await p.locator('#c6-rec').click();
  await accept(p);
  await expect(p.locator('#app')).toContainText("We couldn't confirm the change.");
  await expect(p.locator('#c6a')).toHaveCount(0);
  const run = await runOf(p, 'ch03');
  await p.evaluate((id) => ch5('rec', id), run.id);
  expect(
    (await dump(p)).goals.find((g: any) => g.id === id).events.filter((e: any) => e.x)
  ).toEqual([]);
  // the retry pays exactly once
  await p.locator('button', { hasText: 'Try again' }).click();
  await settle(p);
  expect(
    (await dump(p)).goals.find((g: any) => g.id === id).events.filter((e: any) => e.x)
  ).toHaveLength(1);
});

test('erase · the erasing tab and another tab keep nothing of the old generation (§20 I5)', async ({
  context,
}) => {
  const a = await tab(context);
  await toChallenges(a);
  await a.locator('#c6-start-ch02').click();
  await a.locator('#c6t').fill('700');
  await a.evaluate(() => {
    once5 = { run: 'r', rev: 1, gen: generation, e: 'e' };
    cont6.add('r');
    (window as any).mark = 1;
  });
  const b = await tab(context);
  await b.evaluate(() => {
    erase18();
    accept151();
  });
  await b.waitForEvent('load');
  await ready(b);
  await a.waitForTimeout(1500);
  expect(
    await a.evaluate(() => [typeof (window as any).mark, JSON.stringify(dr6), once5, cont6.size])
  ).toEqual(['undefined', '{}', null, 0]);
  expect(
    await b.evaluate(() => [JSON.stringify(dr6), once5, cont6.size, runs5(ch5d()).length])
  ).toEqual(['{}', null, 0, 0]);
});

test('session-only · CH-04 and CH-03 standalone work in this tab, linking hidden', async ({
  context,
}) => {
  const p = await tab(context, 209, {
    init: `Object.defineProperty(window,'localStorage',{get(){throw new Error('no storage')}})`,
  });
  await toChallenges(p);
  await expect(p.locator('#app')).toContainText("The browser can't store data.");
  await p.locator('#c6-start-ch04').click();
  await p.locator('#c6-go').click();
  await p.locator('#c6x-0').click();
  expect((await p.evaluate(() => vol5)).find((r: any) => r.t === 'ch04').p).toEqual([1, 0, 0, 0]);
  await toChallenges(p);
  await p.locator('#c6-start-ch03').click();
  await expect(p.locator('summary', { hasText: 'Link to a goal' })).toHaveCount(0);
});

test('no placeholder is ever shown: every new screen in four languages (no "{" in the text)', async ({
  context,
}) => {
  for (const lang of ['en', 'pt-BR', 'es', 'de']) {
    const p = await tab(context, 209, { lang });
    await p.evaluate(async () => {
      await records7.save(() => ({ changes: { ch1: [] } }));
    });
    const seen: string[] = [];
    const look = async () =>
      seen.push(
        (await p.locator('#app').innerText()) +
          (await p.locator('#c6x, #c5v').allInnerTexts()).join('')
      );
    await toChallenges(p);
    await look();
    for (const ty of ['ch02', 'ch03', 'ch04']) {
      await p.locator(`#c6-start-${ty}`).click();
      await look();
      await p.locator('#c6-go').click();
      await settle(p);
      await look();
      await toChallenges(p);
    }
    const r3 = await runOf(p, 'ch03');
    await p.evaluate((id) => go('chrun', { run: id }), r3.id);
    await p.locator('#c6a').fill('5');
    await p.locator('#c6-rec').click();
    await settle(p);
    await look();
    for (const s of seen) expect(s, lang).not.toContain('{');
    await p.close();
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
  records7: any,
  erase18: any,
  accept151: any,
  NW: any,
  go: any,
  render: any,
  generation: any,
  ch5: any,
  runs5: any,
  ch5d: any,
  ch5busy: any,
  busy: any,
  vol5: any,
  dr6: any,
  cont6: any;
declare let R: any, masked18: any, once5: any;
