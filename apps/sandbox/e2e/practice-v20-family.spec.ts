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
const [P391, P39, P381, P38, P37, P35] = ['p391', 'p39', 'p381', 'p38', 'p37', 'p35'].map((n) =>
  fixture(`practiceV20.${n}.json`)
);
const undo = (text: string, pairs: [string, string][]) =>
  pairs.reduce((p, [now, was]) => {
    if (p.split(now).length !== 2) throw new Error('pair not found once: ' + was.slice(0, 60));
    return p.replace(now, () => was);
  }, text);
type B = 2090 | 2081 | 208 | 207 | 206 | 205;
const N: Record<B, string> = {
  2090: 'app.72035f294712ae56.js',
  2081: 'app.2eb85b1a0bfc2d21.js',
  208: 'app.ddc98d81a4bc05de.js',
  207: 'app.769d84643d8ed7cf.js',
  206: 'app.f0a1d1622459010a.js',
  205: 'app.ae178ab17d65c56e.js',
};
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
  process.env.P39_PRISTINE_PROGRAM
    ? readFileSync(process.env.P39_PRISTINE_PROGRAM, 'utf8')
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
const JS = {} as Record<B, string>;
const HTML = {} as Record<B, string>;
// V20.9 (the released build before step 17); its page differs from V20.9.1's only in the program's name
JS[2090] = undo(PRISTINE, P391.program);
HTML[2090] = undo(PAGE0.replace(`/practice-v20/${APP}`, `/practice-v20/${N[2090]}`), P391.page);
JS[2081] = undo(JS[2090], P39.program);
HTML[2081] = undo(HTML[2090].replace(N[2090], N[2081]), P39.page);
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
  for (const b of [2090, 2081, 208, 207, 206, 205] as B[])
    await ctx.route(new RegExp(`/practice-v20/${N[b].replace(/\./g, '\\.')}$`), (r) =>
      r.fulfill({ body: JS[b], contentType: 'text/javascript' })
    );
  await ctx.route(/\/(en|pt-BR|es|de)\?b=(2090|2081|20[5678])$/, (r) =>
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

test('the old builds rebuilt here are byte for byte V20.9, V20.8.1, V20.8, V20.7, V20.6 and V20.5', () => {
  expect(sha(JS[2090])).toBe(P391.v209.program);
  expect(sha(HTML[2090])).toBe(P391.v209.page);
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
  // the live region holds only the one-line summary; the breakdown and the full list sit beside it (audit B4)
  await expect(p.locator('#c6v')).toHaveText('25 steps from 10 credits to 30 credits');
  await expect(p.locator('#c6w')).toContainText(
    '5 × 10 credits · 5 × 15 credits · 5 × 20 credits · 5 × 25 credits · 5 × 30 credits'
  );
  expect(await p.locator('#c6v ol').count()).toBe(0);
  await expect(p.locator('#c6x ol li')).toHaveCount(25);
  await p.locator('#c6-go').click();
  await settle(p);
  await expect(p.locator('#app')).toContainText('Mark any step, in any order. No credits move.');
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

/* ---- audit fixes of #1202 (plan P39 §25): each test failed on V20.9 at b88df2bd before its fix ---- */

// the four-locale literal of the program whose English part is `en`, split by locale
const IX: Record<string, number> = { 'pt-BR': 0, en: 1, es: 2, de: 3 };
const LITS = [...PROGRAM.matchAll(/'((?:[^'\\\n]|\\.)*)'/g)]
  .map((m) => m[1].replace(/\\'/g, "'"))
  .filter((x) => x.split('|').length === 4);
const lit = (en: string) => {
  const m = LITS.find((x) => x.split('|')[1] === en);
  if (!m) throw new Error('no four-locale literal for: ' + en);
  return m.split('|');
};
const LANGS = ['en', 'pt-BR', 'es', 'de'] as const;
const noObject = async (p: Page) =>
  expect(await p.evaluate(() => document.body.innerText)).not.toContain('[object');

// B1 · every cause of a setup or review error shows its own message (it was "[object Object]")
test('audit B1 · every setup and review error renders its own words in all four languages: preview, Start, Review; never "[object"', async ({
  browser,
  baseURL,
}) => {
  test.setTimeout(300_000);
  for (const lang of LANGS) {
    // a fresh browser profile per language (the runs of the last one are kept in its storage)
    const ctx = await browser.newContext({ baseURL });
    const p = await tab(ctx, 209, { lang });
    await p.clock.install({ time: new Date(2027, 0, 10, 12) });
    await p.reload();
    await ready(p);
    const gid = await create(p, 'Trip', '2000', '300', '2028', '12');
    const i = IX[lang];
    // amounts are read in the page language: a decimal comma outside English
    const dec = (v: string) => (lang === 'en' ? v : v.replace('.', ','));
    const say = (en: string, n?: string) => lit(en)[i].replace('{n}', n ?? '{n}');
    const zero = () => p.evaluate(() => badAmount21(0)) as Promise<string>;
    const cap = () => p.evaluate(() => cap5()) as Promise<string>;
    type Case = [string, string, Record<string, string>, () => Promise<string>, string?];
    const cases: Case[] = [
      ['ch02', 'total', { t: '0' }, zero],
      ['ch02', 'cap', { t: '99999999' }, cap],
      ['ch02', 'max', { t: '500', m: '0' }, zero],
      [
        'ch02',
        'range',
        { t: '500', m: '30', n: '1' },
        async () => say('Choose between 2 and 100 steps.'),
      ],
      [
        'ch02',
        'few',
        { t: '500', m: '30', n: '5' },
        async () =>
          say(
            'With {n} steps some amounts would be above your maximum. Try more steps or a higher maximum.',
            '5'
          ),
      ],
      [
        'ch02',
        'many',
        { t: '500', m: '1', n: '' },
        async () =>
          say(
            'Even with 100 steps some amounts would be above your maximum. Try a higher maximum or a smaller total.'
          ),
      ],
      [
        'ch02',
        'novary',
        { t: '500', m: dec('0.01'), n: '' },
        async () =>
          say(
            'With these amounts every step would be the same. Try a higher maximum, fewer steps, or "Save a little at a time".'
          ),
      ],
      [
        'ch03',
        'past',
        { t: '100', r: 'm', e: '2027-01-05' },
        async () => say('Choose today or a later date.'),
      ],
      [
        'ch03',
        'none',
        { t: '100', r: 'm', e: '2027-01-10' },
        async () => say('Choose a later date, or count today as its own period.'),
      ],
      [
        'ch03',
        'small',
        { t: dec('0.1'), r: 'w', e: '2027-12-31' },
        async () =>
          say(
            'The amount is too small for this many periods. Try a larger amount, monthly or an earlier date.'
          ),
      ],
      [
        'ch03',
        'manyp',
        { t: '100', r: 'w', e: '2029-12-31' },
        async () => say('That makes more than 100 periods. Try monthly or an earlier date.'),
      ],
      ['ch03', 'total', { t: '0', r: 'm', e: '2027-03-31' }, zero],
      ['ch03', 'cap', { t: '99999999', r: 'm', e: '2027-03-31' }, cap],
      ['ch03', 'room', { t: '1800' }, () => p.evaluate(() => upTo5(170000)), gid],
      [
        'ch03',
        'goalmonth',
        { t: '100', e: '2029-06-30' },
        async () =>
          say("This goal's date is {month}. Choose that month or an earlier one.").replace(
            '{month}',
            await p.evaluate(() => month6('2028-12-31'))
          ),
        gid,
      ],
    ];
    for (const [ty, why, fields, want, link] of cases) {
      await p.evaluate(() => go('challenges'));
      await p.locator(`#c6-start-${ty}`).click();
      await p.evaluate(([ty, link]) => ch5('link6', ty, link || ''), [ty, link ?? ''] as const);
      for (const [k, v] of Object.entries(fields))
        await p.evaluate(([ty, k, v]) => ch5('draft6', ty, k, v), [ty, k, v] as const);
      const text = await want();
      expect(typeof text, `${lang} ${ty} ${why}`).toBe('string');
      await expect(p.locator('#c6v'), `${lang} ${ty} ${why} · preview`).toHaveText(text);
      await p.locator('#c6-go').click();
      await expect(p.locator('#fieldMessage'), `${lang} ${ty} ${why} · Start`).toHaveText(text);
      await noObject(p);
      await p.evaluate((ty) => ch5('cancel6', ty), ty);
    }
    // Review my plan on a running CH-03 (standalone), one entry practised
    await p.evaluate(() => go('challenges'));
    await p.locator('#c6-start-ch03').click();
    await p.evaluate(() => ch5('link6', 'ch03', ''));
    for (const [k, v] of Object.entries({ t: '100', r: 'm', e: '2027-03-31' }))
      await p.evaluate(([k, v]) => ch5('draft6', 'ch03', k, v), [k, v] as const);
    await p.locator('#c6-go').click();
    await settle(p);
    await p.locator('#c6a').fill('10');
    await p.locator('#c6-rec').click();
    await settle(p);
    const review: [string, Record<string, string>, () => Promise<string>][] = [
      [
        'past',
        { e: '2027-01-05', r: 'm', v: '50' },
        async () => say('Choose today or a later date.'),
      ],
      [
        'none',
        { e: '2027-01-10', r: 'm', v: '50' },
        async () => say('Choose a later date, or count today as its own period.'),
      ],
      [
        'small',
        { e: '2027-12-31', r: 'w', v: dec('0.1') },
        async () =>
          say(
            'The amount is too small for this many periods. Try a larger amount, monthly or an earlier date.'
          ),
      ],
      [
        'manyp',
        { e: '2029-12-31', r: 'w', v: '50' },
        async () => say('That makes more than 100 periods. Try monthly or an earlier date.'),
      ],
      [
        'zero',
        { e: '2027-03-31', r: 'm', v: '0' },
        async () => say("Enter more than 0, or end with what you've practised."),
      ],
    ];
    for (const [why, f, want] of review) {
      if (!(await p.locator('#c6rf').evaluate((d: any) => d.open)))
        await p.locator('#c6rf summary').click();
      await p.locator('#c6re').fill(f.e);
      await p.locator(`#c6rr-${f.r}`).check();
      await p.locator('#c6rv').fill(f.v);
      await p.locator('#c6rf button[data-click^="ch5(\'review\'"]').click();
      await expect(p.locator('#fieldMessage'), `${lang} review ${why}`).toHaveText(await want());
      await noObject(p);
    }
    expect(p.errs).toEqual([]);
    await ctx.close();
  }
});

// B2 · typing a date with the keyboard keeps the field, its value and the focus (en stored 0002-01-31; de/es lost focus)
for (const locale of ['en-US', 'de-DE', 'es-ES', 'pt-BR'] as const)
  test.describe(`audit B2 · ${locale}`, () => {
    test.use({ locale });
    test(`audit B2 · ${locale} · the "By when?" date typed digit by digit stays one field with its focus; a picked date too`, async ({
      context,
    }) => {
      const p = await tab(context, 209, {
        lang: locale === 'en-US' ? 'en' : locale === 'pt-BR' ? 'pt-BR' : locale.slice(0, 2),
      });
      await p.clock.install({ time: new Date(2027, 0, 10, 12) });
      await p.reload();
      await ready(p);
      await toChallenges(p);
      await p.locator('#c6-start-ch03').click();
      await p.evaluate(() => (($('c6e') as any).__mark = 1));
      await p.locator('#c6e').click({ position: { x: 12, y: 20 } });
      // the field's own segment order (the browser's, not always the page language's): ArrowUp on the first segment
      const before = await p.locator('#c6e').inputValue();
      await p.keyboard.press('ArrowUp');
      const after = await p.locator('#c6e').inputValue();
      const keys = after.slice(5, 7) !== before.slice(5, 7) ? '03312027' : '31032027';
      for (const k of keys) {
        await p.keyboard.press(k);
        // never redrawn: the same element, still focused
        expect(
          await p.evaluate(() => [($('c6e') as any).__mark, document.activeElement?.id])
        ).toEqual([1, 'c6e']);
      }
      await expect(p.locator('#c6e')).toHaveValue('2027-03-31');
      expect(await p.evaluate(() => dr6.ch03.e)).toBe('2027-03-31');
      await expect(p.locator('#c6v')).not.toHaveText('');
      // a date picked (the picker sets the value and fires input and change at once): same field, "Count today" follows
      await p.locator('#c6e').evaluate((e: any) => {
        e.value = '2027-01-10';
        e.dispatchEvent(new Event('input', { bubbles: true }));
        e.dispatchEvent(new Event('change', { bubbles: true }));
      });
      expect(await p.evaluate(() => ($('c6e') as any).__mark)).toBe(1);
      await expect(p.locator('#c6s')).toHaveCount(1);
      await p.locator('#c6e').evaluate((e: any) => {
        e.value = '2027-03-31';
        e.dispatchEvent(new Event('change', { bubbles: true }));
      });
      await expect(p.locator('#c6s')).toHaveCount(0);
      await p.locator('#c6-go').click();
      await settle(p);
      expect((await runOf(p, 'ch03')).plans[0].to).toBe('2027-03-31');
      expect(p.errs).toEqual([]);
    });
  });

// B3 · the open review fold belongs to the run screen: leaving it closes it; Continue stays reachable
test('audit B3 · date passed: leaving the run screen resets Review my plan; "Continue without a new date" is always there', async ({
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
  const r = await runOf(p, 'ch03');
  await p.clock.setFixedTime(new Date(2027, 2, 5, 12));
  await p.evaluate(() => render());
  const primary = p.locator('#app button.primary', { hasText: /^Review my plan$/ });
  const cont = p.locator('#app button', { hasText: /^Continue without a new date$/ });
  await expect(primary).toHaveCount(1);
  await primary.click();
  await expect(p.locator('#c6rf')).toHaveAttribute('open', '');
  await expect(cont).toHaveCount(1);
  // the fold folded by hand: Continue is still there
  await p.locator('#c6rf summary').click();
  await expect(cont).toHaveCount(1);
  // leave and come back: the choice starts again
  await toChallenges(p);
  await p.locator(`#c5c-${r.id}`).click();
  await expect(primary).toHaveCount(1);
  await expect(p.locator('#c6rf')).toHaveCount(0);
  await expect(cont).toHaveCount(1);
  expect(await p.evaluate(() => rv6)).toBe('');
  expect(p.errs).toEqual([]);
});

// A2 · Review my plan offers "Count today" the way setup does, and saves it
test('audit A2 · Review my plan on a period\'s last day: "Count today" follows the rhythm, and a ticked box plans today', async ({
  context,
}) => {
  const p = await tab(context);
  await p.clock.install({ time: new Date(2027, 0, 10, 12) });
  await p.reload();
  await ready(p);
  await toChallenges(p);
  await p.locator('#c6-start-ch03').click();
  await p.locator('#c6t').fill('300');
  await p.locator('#c6e').fill('2027-03-31');
  await p.locator('#c6e').dispatchEvent('change');
  await p.locator('#c6-go').click();
  await settle(p);
  // Friday 29 January 2027: neither a month's nor a week's last day
  await p.clock.setFixedTime(new Date(2027, 0, 29, 12));
  await p.evaluate(() => render());
  await p.locator('#c6rf summary').click();
  await expect(p.locator('#c6rs')).toHaveCount(0);
  await p.locator('#c6rr-w').check();
  await expect(p.locator('#c6rs')).toHaveCount(0);
  // Sunday 31 January 2027: the month's and the week's last day
  await p.clock.setFixedTime(new Date(2027, 0, 31, 12));
  await p.evaluate(() => render());
  if (!(await p.locator('#c6rf').evaluate((d: any) => d.open)))
    await p.locator('#c6rf summary').click();
  await expect(p.locator('#c6rs')).toHaveCount(1);
  await p.locator('#c6rr-w').check();
  await expect(p.locator('#c6rs')).toHaveCount(1);
  await expect(p.locator('#c6ro')).toContainText('Today is the last day of this week.');
  await p.locator('#c6rr-m').check();
  await expect(p.locator('#c6ro')).toContainText('Today is the last day of this month.');
  await p.locator('#c6rs').check();
  await p.locator('#c6rv').fill('200');
  await p.locator('#c6rf button[data-click^="ch5(\'review\'"]').click();
  await settle(p);
  const r = await runOf(p, 'ch03');
  expect(r.plans.at(-1)).toMatchObject({ from: '2027-01-31', same: 1, r: 'm' });
  expect(p.errs).toEqual([]);
});

// B4 · the live region holds one short line, changed only when its words change
test('audit B4 · the live region is one line, kept in place, rewritten only when its words change', async ({
  context,
}) => {
  const p = await tab(context);
  await toChallenges(p);
  await p.locator('#c6-start-ch02').click();
  await p.evaluate(() => {
    (window as any).__n = 0;
    (window as any).__el = $('c6v');
    new MutationObserver((m) => ((window as any).__n += m.length)).observe($('c6v'), {
      childList: true,
      characterData: true,
      subtree: true,
    });
  });
  expect(await p.locator('#c6v').evaluate((e) => [e.tagName, e.children.length])).toEqual(['P', 0]);
  // a purpose typed: the plan's words do not change, so the region is not touched
  await p.locator('#app summary', { hasText: 'See optional adjustments' }).click();
  await p.locator('#c6p').pressSequentially('Bike');
  expect(await p.evaluate(() => (window as any).__n)).toBe(0);
  // a total typed digit by digit: rewritten, the same element, one line, no list
  await p.locator('#c6t').fill('');
  await p.locator('#c6t').pressSequentially('600');
  expect(await p.evaluate(() => (window as any).__n)).toBeGreaterThan(0);
  expect(await p.evaluate(() => (window as any).__el === $('c6v'))).toBe(true);
  expect(await p.locator('#c6v').evaluate((e) => e.children.length)).toBe(0);
  await expect(p.locator('#c6w')).toContainText('Total');
  expect(p.errs).toEqual([]);
});

// accessible names · every control drawn with a soft hyphen is named with the plain words (CDP accessibility tree)
test('audit · accessible names: no name in the accessibility tree carries a soft hyphen (linked CH-03, German)', async ({
  context,
}) => {
  const p = await tab(context, 209, { lang: 'de' });
  const gid = await create(p, 'Reise');
  await toChallenges(p);
  await p.locator('#c6-start-ch03').click();
  await p.evaluate((g) => ch5('link6', 'ch03', g), gid);
  await p.locator('#c6-go').click();
  await settle(p);
  await expect(p.locator('#c6-rec')).toHaveText(/Übungs\u00adcredits/);
  await expect(p.locator('#c6-rec')).toHaveAttribute(
    'aria-label',
    'Einzahlung in Übungscredits bestätigen'
  );
  const cdp = await context.newCDPSession(p);
  const { nodes } = await cdp.send('Accessibility.getFullAXTree');
  // the names of the page's objects (a control's text runs, StaticText, still show the soft hyphen on screen)
  const named = (list: any[]) =>
    list
      .filter((n) => !['StaticText', 'InlineTextBox'].includes(n.role?.value))
      .map((n) => String(n.name?.value ?? ''))
      .filter(Boolean);
  const names = named(nodes);
  expect(names).toContain('Einzahlung in Übungscredits bestätigen');
  expect(names.filter((n: string) => n.includes('\u00ad'))).toEqual([]);
  await p.locator('#c6a').fill('10');
  await p.locator('#c6-rec').click();
  await expect(p.locator('#dialog151')).toBeVisible();
  const t2 = await cdp.send('Accessibility.getFullAXTree');
  expect(named(t2.nodes)).toContain('Einzahlung in Übungscredits bestätigen');
  expect(named(t2.nodes).filter((n: string) => n.includes('\u00ad'))).toEqual([]);
  expect(p.errs).toEqual([]);
});

// B lows · presets follow the fields; list numbers inside the margin; paused keeps Resume; focus after the last removal;
// copy; no empty boxes
test('audit B-lows · preset chips follow the fields (pressed only while they match)', async ({
  context,
}) => {
  const p = await tab(context);
  await toChallenges(p);
  await p.locator('#c6-start-ch03').click();
  const chip = p.locator('.c6ps button').first();
  await chip.click();
  await expect(chip).toHaveClass(/selected/);
  await p.locator('#c6t').fill('601');
  await expect(chip).not.toHaveClass(/selected/);
  await expect(chip).toHaveAttribute('aria-pressed', 'false');
  await p.locator('#c6t').fill('600');
  await expect(chip).toHaveClass(/selected/);
  await expect(chip).toHaveAttribute('aria-pressed', 'true');
  await p.evaluate(() => go('challenges'));
  await p.locator('#c6-start-ch02').click();
  const c2 = p.locator('.c6ps button').first();
  await expect(c2).toHaveClass(/selected/);
  await p.locator('#c6m').fill('31');
  await expect(c2).not.toHaveClass(/selected/);
  await expect(c2).toHaveAttribute('aria-pressed', 'false');
  expect(p.errs).toEqual([]);
});

test('audit B-lows · at 320 px and 32 px text the numbered lists keep their numbers inside the screen', async ({
  context,
}) => {
  const p = await tab(context, 209, { lang: 'de' });
  await p.setViewportSize({ width: 320, height: 568 });
  await p.addStyleTag({ content: 'html{font-size:32px}' });
  await toChallenges(p);
  await p.locator('#c6-start-ch02').click();
  await p.evaluate(() => {
    ch5('draft6', 'ch02', 't', '5050');
    ch5('draft6', 'ch02', 'm', '100');
    ch5('draft6', 'ch02', 'n', '100');
  });
  await p.locator('#c6x summary').click();
  const out = await p.evaluate(() => {
    const ol = document.querySelector('#c6x ol') as HTMLElement;
    const li = [...ol.querySelectorAll('li')];
    return {
      pos: getComputedStyle(ol).listStylePosition,
      n: li.length,
      minLeft: Math.min(...li.map((x) => x.getBoundingClientRect().left)),
      scroll: document.documentElement.scrollWidth <= innerWidth,
    };
  });
  expect(out).toMatchObject({ pos: 'inside', n: 100, scroll: true });
  expect(out.minLeft).toBeGreaterThanOrEqual(0);
});

test('audit B-lows · paused with the date passed keeps Resume as the primary action', async ({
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
  await p.locator('#app button', { hasText: /^Pause$/ }).click();
  await settle(p);
  await p.clock.setFixedTime(new Date(2027, 2, 5, 12));
  await p.evaluate(() => render());
  await expect(p.locator('#app')).toContainText(
    "The date has passed, but you haven't lost what you've practised."
  );
  await expect(p.locator('#app button.primary', { hasText: /^Resume$/ })).toHaveCount(1);
  expect(p.errs).toEqual([]);
});

test('audit B-lows · removing the last entry puts the focus on the amount field; the copy fixes', async ({
  context,
}) => {
  const p = await tab(context);
  await p.clock.install({ time: new Date(2027, 0, 10, 12) });
  await p.reload();
  await ready(p);
  await toChallenges(p);
  // CH-02 standalone: one hint, said once
  await p.locator('#c6-start-ch02').click();
  await p.locator('#c6-go').click();
  await settle(p);
  await expect(p.locator('#app')).toContainText('Mark any step, in any order. No credits move.');
  await expect(p.locator('#app')).not.toContainText('Mark a practice step. No credits move.');
  // CH-03: the last entry removed → focus on the amount field (never <main> or the page)
  await toChallenges(p);
  await p.locator('#c6-start-ch03').click();
  await p.locator('#c6t').fill('100');
  await p.locator('#c6e').fill('2027-03-31');
  await p.locator('#c6e').dispatchEvent('change');
  await p.locator('#c6-go').click();
  await settle(p);
  await expect(
    p.locator('.c6h', { hasText: 'This period: Jan 10, 2027 – Jan 31, 2027' })
  ).toHaveCount(1);
  await p.locator('#c6a').fill('40');
  await p.locator('#c6-rec').click();
  await settle(p);
  let r = await runOf(p, 'ch03');
  await p.locator(`#c6d-${r.got[0].e}`).click();
  await accept(p);
  expect(await p.evaluate(() => document.activeElement?.id)).toBe('c6a');
  // completed: no "still to practise", and the correction note names its button
  await p.locator('#c6a').fill('100');
  await p.locator('#c6-rec').click();
  await settle(p);
  r = await runOf(p, 'ch03');
  expect(r.st).toBe('completed');
  await expect(p.locator('#app')).not.toContainText('still to practise');
  await expect(p.locator('#app')).toContainText('Remove this entry: ');
  await expect(p.locator('#app')).not.toContainText('Correct practice step');
  expect(p.errs).toEqual([]);
});

test('audit B-lows · CH-04: the counts are a line, never an empty pair; the ended card hides its date without a dangling "·" (C2)', async ({
  context,
}) => {
  const p = await tab(context);
  await toChallenges(p);
  await p.locator('#c6-start-ch04').click();
  await p.locator('#c6-go').click();
  await settle(p);
  await expect(p.locator('.c6h', { hasText: /Explored: 0/ })).toHaveCount(1);
  expect(await p.locator('#app .pair b:empty, #app .pair strong:empty').count()).toBe(0);
  for (const i of [0, 1, 2, 3]) {
    await p.locator(`#c6x-${i}`).click();
    await settle(p);
  }
  await toChallenges(p);
  const r = await runOf(p, 'ch04');
  await p.evaluate(() => {
    masked18 = true;
    render();
  });
  const line = (await p.locator(`#c5c-${r.id}`).innerText()).replace(/\s+/g, ' ').trim();
  expect(line).toContain('Explored: 4');
  expect(line).not.toMatch(/·\s*›?$/);
  expect(p.errs).toEqual([]);
});

test('audit native · German names the challenge date "Datum der Challenge", apart from the goal\'s "Zieldatum"', async ({
  context,
}) => {
  const p = await tab(context, 209, { lang: 'de' });
  await p.clock.install({ time: new Date(2027, 0, 10, 12) });
  await p.reload();
  await ready(p);
  await toChallenges(p);
  await p.locator('#c6-start-ch03').click();
  await p.locator('#c6t').fill('100');
  await p.locator('#c6e').fill('2027-03-31');
  await p.locator('#c6e').dispatchEvent('change');
  await p.locator('#c6-go').click();
  await settle(p);
  await expect(p.locator('#app')).toContainText('Datum der Challenge: ');
  await expect(p.locator('#app')).not.toContainText('Zieldatum: ');
  expect(p.errs).toEqual([]);
});

/* ---- P39-L1 (step 17, V20.9.1): a linked challenge pay reads the clock once (plan P39 §26) ---- */

// A clock that moves one minute on every read while a pay is being saved, started k minutes before local midnight: for
// some k, midnight falls between two reads of the same pay. Every pay must still date its goal history event, its
// entry (CH-03) or square (CH-01/02) and the goal's monthly accounting on one moment.
const TICK = `(()=>{const real=Date.now.bind(Date);window.__base=null;window.__tick=0;
Date.now=()=>{if(window.__base==null)return real();const t=window.__base;window.__base+=window.__tick;return t}})()`;
for (const tz of ['Europe/Berlin', 'America/New_York'] as const)
  test.describe(`P39-L1 · ${tz}`, () => {
    test.use({ timezoneId: tz });
    test(`P39-L1 · ${tz} · CH-01, CH-02 and CH-03 linked pays across local midnight: one day for the goal event, the entry and the month; old builds still read it`, async ({
      context,
    }) => {
      test.setTimeout(180_000);
      const p = await tab(context);
      await p.clock.install({ time: new Date(2027, 0, 31, 12) });
      await p.reload();
      await ready(p);
      await p.evaluate(TICK);
      const ids = [
        await create(p, 'One', '2000', '0', '2028', '12'),
        await create(p, 'Two', '2000', '0', '2028', '12'),
        await create(p, 'Three', '2000', '0', '2028', '12'),
      ];
      // CH-01 (9 squares of 10), CH-02 (100 up to 20), CH-03 (100 by the end of 2027), each linked to its own goal
      await toChallenges(p);
      await p.locator('#c5-start').click();
      await p.locator('summary', { hasText: 'Link to a goal' }).click();
      await p.locator(`.c5l button[data-click*="${ids[0]}"]`).click();
      await p.locator('#c5t').fill('90');
      await p.locator('#c5s').fill('10');
      await p.locator('#c5-go').click();
      await settle(p);
      await toChallenges(p);
      await p.locator('#c6-start-ch02').click();
      await p.locator('summary', { hasText: 'Link to a goal' }).click();
      await p.locator(`.c5l button[data-click*="${ids[1]}"]`).click();
      await p.locator('#c6t').fill('100');
      await p.locator('#c6m').fill('20');
      await p.locator('#c6-go').click();
      await settle(p);
      await toChallenges(p);
      await p.locator('#c6-start-ch03').click();
      await p.locator('summary', { hasText: 'Link to a goal' }).click();
      await p.locator(`.c5l button[data-click*="${ids[2]}"]`).click();
      await p.locator('#c6t').fill('100');
      await p.locator('#c6-go').click();
      await settle(p);
      const runs: Record<string, string> = {};
      for (const t of ['ch01', 'ch02', 'ch03']) runs[t] = (await runOf(p, t)).id;
      const midnight = await p.evaluate(() => new Date(2027, 1, 1).getTime());
      const seen: string[] = [];
      let split = 0;
      for (let k = 0; k <= 6; k++)
        for (const [t, gi] of [
          ['ch01', 0],
          ['ch02', 1],
          ['ch03', 2],
        ] as const) {
          await p.evaluate(() => ((window as any).__base = null));
          await p.evaluate((id) => go('chrun', { run: id }), runs[t]);
          if (t === 'ch03') {
            await p.locator('#c6a').fill('1');
            await p.locator('#c6-rec').click();
          } else await p.locator(`#c5q-${k}`).click();
          await expect(p.locator('#dialog151')).toBeVisible();
          await p.evaluate(
            (b) => {
              (window as any).__base = b;
              (window as any).__tick = 60_000;
            },
            midnight - k * 60_000
          );
          await p.locator('#dialog151 .primary').click();
          await settle(p);
          await p.evaluate(() => ((window as any).__base = null));
          const d = await dump(p);
          const g = d.goals.find((x: any) => x.id === ids[gi]);
          const r = d.ch1.find((x: any) => x.id === runs[t]);
          const pay = g.events.filter((e: any) => e.op === 'pay' && e.x).at(-1);
          const got = await p.evaluate(
            ([pay, g, r, t, k]) => {
              const day = (ms: number) => {
                const x = new Date(ms);
                return (
                  x.getFullYear() +
                  '-' +
                  String(x.getMonth() + 1).padStart(2, '0') +
                  '-' +
                  String(x.getDate()).padStart(2, '0')
                );
              };
              const month = (ms: number) =>
                new Date(ms).getFullYear() * 12 + new Date(ms).getMonth();
              const entry = t === 'ch03' ? r.got.at(-1).day : day(r.grid[k].at);
              return {
                event: day(pay.at),
                entry,
                month: month(pay.at),
                paid: g.paid,
                sq: t === 'ch03' ? null : r.grid[k].at === pay.at,
              };
            },
            [pay, g, r, t, k] as const
          );
          seen.push(`${t} k=${k} ${got.event}`);
          if (got.event === '2027-02-01' && k > 0) split++;
          expect([got.event, got.month], `${tz} ${t} k=${k}`).toEqual([got.entry, got.paid]);
          if (t !== 'ch03')
            expect(got.sq, `${tz} ${t} k=${k}: the square's time is the pay's`).toBe(true);
          // the receipt as before: one per pay, pending or closed with its run
          expect(d.rc1.filter((c: any) => c.x === pay.x)).toHaveLength(1);
        }
      // the starts reached both sides of midnight (not vacuous)
      expect(seen.some((x) => x.endsWith('2027-01-31')) && split > 0, seen.join(' | ')).toBe(true);
      expect(p.errs).toEqual([]);
      // the older builds read these records: no damaged data, each goal and run shown
      await serveOld(context);
      for (const b of [2090, 2081, 208, 207] as const) {
        const o = await tab(context, b);
        expect(
          await o.evaluate(() => (typeof rec7 === 'undefined' ? [] : rec7.damaged)),
          `${b}`
        ).toEqual([]);
        await o.evaluate(() => go('goals', { global: true }));
        for (const n of ['One', 'Two', 'Three'])
          await expect(o.locator('#app'), `${b}`).toContainText(n);
        expect(o.errs, `${b}`).toEqual([]);
        await o.close();
      }
    });
  });

// Audit of #1203 (adopted): pays that FILL their goal and COMPLETE their run, across local midnight. "Goal reached", the
// pay event, the entry or square, the month and the run's end ("Ended" on the summary and the card) are one moment.
for (const tz of ['Europe/Berlin', 'America/New_York'] as const)
  test.describe(`P39-L1 filling · ${tz}`, () => {
    test.use({ timezoneId: tz });
    test(`P39-L1 · ${tz} · linked pays that fill the goal and complete the run: goal reached = pay = entry = month = the run's end; old builds read it`, async ({
      context,
    }) => {
      test.setTimeout(300_000);
      const p = await tab(context);
      await p.clock.install({ time: new Date(2027, 0, 31, 12) });
      await p.reload();
      await ready(p);
      await p.evaluate(TICK);
      const midnight = await p.evaluate(() => new Date(2027, 1, 1).getTime());
      const day = (ms: number) =>
        p.evaluate((ms) => {
          const x = new Date(ms);
          return (
            x.getFullYear() +
            '-' +
            String(x.getMonth() + 1).padStart(2, '0') +
            '-' +
            String(x.getDate()).padStart(2, '0')
          );
        }, ms);
      const cal: Record<string, number> = {};
      const names: string[] = [];
      let crossed = 0;
      for (let k = 0; k <= 4; k++) {
        const ids = [] as string[];
        for (const n of ['A', 'B', 'C']) {
          names.push(`${n}${k}`);
          // 200 credits, 100 already in: the run's 100 fills it
          ids.push(await create(p, `${n}${k}`, '200', '100', '2028', '12'));
        }
        expect(ids.every(Boolean), 'goals created').toBe(true);
        await toChallenges(p);
        await p.locator('#c5-start').click();
        await p.locator('summary', { hasText: 'Link to a goal' }).click();
        await p.locator(`.c5l button[data-click*="${ids[0]}"]`).click();
        await p.locator('#c5t').fill('100');
        await p.locator('#c5s').fill('100');
        await p.locator('#c5-go').click();
        await settle(p);
        await toChallenges(p);
        await p.locator('#c6-start-ch02').click();
        await p.locator('summary', { hasText: 'Link to a goal' }).click();
        await p.locator(`.c5l button[data-click*="${ids[1]}"]`).click();
        await p.locator('#c6t').fill('100');
        await p.locator('#c6m').fill('100');
        await p.locator('#c6-go').click();
        await settle(p);
        await toChallenges(p);
        await p.locator('#c6-start-ch03').click();
        await p.locator('summary', { hasText: 'Link to a goal' }).click();
        await p.locator(`.c5l button[data-click*="${ids[2]}"]`).click();
        await p.locator('#c6t').fill('100');
        await p.locator('#c6-go').click();
        await settle(p);
        for (const [t, gi] of [
          ['ch01', 0],
          ['ch02', 1],
          ['ch03', 2],
        ] as const) {
          const run = await runOf(p, t);
          await p.evaluate(() => ((window as any).__base = null));
          await p.evaluate((id) => go('chrun', { run: id }), run.id);
          if (t === 'ch03') {
            await p.locator('#c6a').fill('100');
            await p.locator('#c6-rec').click();
          } else {
            const sq = run.grid.length - 1;
            for (let i = 0; i < sq; i++) {
              await p.locator(`#c5q-${i}`).click();
              await accept(p);
              await p.evaluate((id) => go('chrun', { run: id }), run.id);
            }
            await p.locator(`#c5q-${sq}`).click();
          }
          await expect(p.locator('#dialog151')).toBeVisible();
          // the first round finds where the pay's moment lands; later rounds put it on the minutes before midnight
          const m = k === 0 ? 0 : (cal[t] ?? 0) + k - 1;
          await p.evaluate(
            (b) => {
              (window as any).__base = b;
              (window as any).__tick = 60_000;
            },
            midnight - m * 60_000
          );
          await p.locator('#dialog151 .primary').click();
          await settle(p);
          const last = await p.evaluate(() => {
            const b = (window as any).__base;
            (window as any).__base = null;
            return b - 60_000;
          });
          const d = await dump(p);
          const g = d.goals.find((x: any) => x.id === ids[gi]);
          const r = d.ch1.find((x: any) => x.id === run.id);
          const pays = g.events.filter((e: any) => e.op === 'pay' && e.x);
          const P = pays.at(-1);
          const reached = g.events.filter((e: any) => e.op === 'reached');
          const got = {
            pay: await day(P.at),
            reached: reached.map((e: any) => e.at === P.at),
            entry: t === 'ch03' ? r.got.at(-1).day : await day(r.grid.at(-1).at),
            // the page's own calendar (its time zone), never the test runner's
            month: await p.evaluate(
              (ms) => new Date(ms).getFullYear() * 12 + new Date(ms).getMonth(),
              P.at
            ),
            st: r.st,
            end: r.at1 === P.at,
          };
          if (k === 0) cal[t] = Math.round((P.at - midnight) / 60_000);
          if (got.pay !== (await day(last))) crossed++;
          expect(g.p, `${tz} ${t} k=${k} filled`).toBe(g.target);
          expect(
            [got.reached, got.entry, g.paid, got.st, got.end],
            `${tz} ${t} k=${k} (pay ${got.pay})`
          ).toEqual([[true], got.pay, got.month, 'completed', true]);
          // the summary and the card say the same "Ended" day as the pay
          expect(await day(r.at1)).toBe(got.pay);
          expect(d.rc1.filter((c: any) => c.goal === ids[gi])).toHaveLength(pays.length);
        }
      }
      // midnight fell between the pay's moment and a later read in some rounds (not vacuous)
      expect(crossed).toBeGreaterThan(0);
      expect(p.errs).toEqual([]);
      await serveOld(context);
      for (const b of [2090, 2081, 208, 207] as const) {
        const o = await tab(context, b);
        expect(
          await o.evaluate(() => (typeof rec7 === 'undefined' ? [] : rec7.damaged)),
          `${b}`
        ).toEqual([]);
        await o.evaluate(() => go('goals', { global: true }));
        for (const n of names) await expect(o.locator('#app'), `${b} ${n}`).toContainText(n);
        expect(o.errs, `${b}`).toEqual([]);
        await o.close();
      }
    });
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
  cont6: any,
  badAmount21: any,
  cap5: any,
  upTo5: any,
  month6: any,
  rv6: any,
  rec7: any;
declare let R: any, masked18: any, once5: any;
