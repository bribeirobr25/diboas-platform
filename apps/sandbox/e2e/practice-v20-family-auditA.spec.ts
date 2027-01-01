import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { BrowserContext, Page } from '@playwright/test';
import { expect, test } from './harness';

/**
 * Audit A of PR #1202 (V20.9), kept as permanent guards (plan P39 §25, item A3): the sabotage cases no test turned red
 * (P10, P13, P14, P16, P17, P21, P27) and findings A-1 and A-2, beside the builds rebuilt by undoing steps 16 to 12 (byte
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
type B = 2081 | 208 | 207 | 206 | 205;
const N: Record<B, string> = {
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
JS[2081] = undo(undo(PRISTINE, P391.program), P39.program);
HTML[2081] = undo(PAGE0.replace(`/practice-v20/${APP}`, `/practice-v20/${N[2081]}`), P39.page);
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

const linkCh03 = async (p: Page, id: string, total: string, end?: string) => {
  await toChallenges(p);
  await p.locator('#c6-start-ch03').click();
  await p.locator('summary', { hasText: 'Link to a goal' }).click();
  await p.locator(`.c5l button[data-click*="${id}"]`).click();
  await p.locator('#c6t').fill(total);
  if (end) {
    await p.locator('#c6e').selectOption(end);
    await p.locator('#c6e').dispatchEvent('change');
  }
  await p.locator('#c6-go').click();
  await settle(p);
};
const payCh03 = async (p: Page, amount: string) => {
  await p.locator('#c6a').fill(amount);
  await p.locator('#c6-rec').click();
  await accept(p);
};

// P10 · CH-03 dates are the person's local calendar, never UTC's (Kiritimati is UTC+14, Los Angeles UTC-8)
for (const [tz, utc, day, from] of [
  ['Pacific/Kiritimati', '2027-01-30T18:00:00Z', '2027-01-31', '2027-02-01'],
  ['America/Los_Angeles', '2027-03-01T04:00:00Z', '2027-02-28', '2027-03-01'],
] as const)
  test(`audit A · P10 · CH-03 today, the first period and the entry day are local dates (${tz})`, async ({
    browser,
  }) => {
    const ctx = await browser.newContext({ timezoneId: tz });
    const p = await tab(ctx);
    await p.clock.install({ time: new Date(utc) });
    await p.reload();
    await ready(p);
    await toChallenges(p);
    await p.locator('#c6-start-ch03').click();
    expect(await p.locator('#c6e').getAttribute('min')).toBe(day);
    await p.locator('#c6t').fill('300');
    await p.locator('#c6e').fill('2027-06-30');
    await p.locator('#c6e').dispatchEvent('change');
    // today is the month's last day: "Count today" is offered and, unticked, the plan starts tomorrow
    await expect(p.locator('#c6s')).toHaveCount(1);
    await p.locator('#c6-go').click();
    await settle(p);
    await p.locator('#c6a').fill('10');
    await p.locator('#c6-rec').click();
    await settle(p);
    const r = await runOf(p, 'ch03');
    expect([r.plans[0].from, r.got[0].day]).toEqual([from, day]);
    await expect(p.locator('#app')).toContainText('Before the first period');
    await ctx.close();
  });

// P17 · the goal's monthly accounting follows the commit moment, never the plan: a linked run started on a month's last
// day without "Count today" plans from the 1st of next month; a contribution today is this month's, a later one its own
test("audit A · P17 · a linked CH-03 contribution counts in the goal's month of the commit, not the plan's", async ({
  context,
}) => {
  const p = await tab(context);
  await p.clock.install({ time: new Date(2027, 0, 31, 12) });
  await p.reload();
  await ready(p);
  const id = await create(p, 'Bike', '2000', '300', '2027', '12');
  await linkCh03(p, id, '300', '2027-04-30');
  const r0 = await runOf(p, 'ch03');
  expect(r0.plans[0].from).toBe('2027-02-01');
  await payCh03(p, '10');
  let g = (await dump(p)).goals.find((x: any) => x.id === id);
  expect([g.paid, g.monthlyPaid]).toEqual([2027 * 12 + 0, 1000]);
  expect((await runOf(p, 'ch03')).got[0].day).toBe('2027-01-31');
  // mid-March, inside the plan: March's accounting
  await p.clock.setFixedTime(new Date(2027, 2, 15, 12));
  await p.evaluate(() => render());
  await payCh03(p, '20');
  g = (await dump(p)).goals.find((x: any) => x.id === id);
  expect([g.paid, g.monthlyPaid]).toEqual([2027 * 12 + 2, 2000]);
  expect((await runOf(p, 'ch03')).got[1].day).toBe('2027-03-15');
});

// P13 · the contribution that fills the goal: x on the pay event only (never on "reached"), one event with x
test('audit A · P13 · a CH-03 contribution that reaches the goal carries x on its pay event only', async ({
  context,
}) => {
  const p = await tab(context);
  const id = await create(p, 'Bike', '1000', '700', '2028', '12');
  await linkCh03(p, id, '300');
  await payCh03(p, '300');
  const d = await dump(p);
  const ev = d.goals.find((x: any) => x.id === id).events;
  const withX = ev.filter((e: any) => e.x);
  expect(withX).toEqual([expect.objectContaining({ op: 'pay', value: 30000 })]);
  expect(ev.at(-1).op).not.toBe('pay'); // the goal was reached in the same write
  const r = await runOf(p, 'ch03');
  expect(r.st).toBe('completed');
  expect(r.got.map((q: any) => q.x)).toEqual([withX[0].x]);
  expect(d.rc1.filter((c: any) => c.x === withX[0].x)).toHaveLength(1);
});

// P14 · an ordinary contribution to the goal never adds a CH-03 entry or changes what the run counts
test('audit A · P14 · an ordinary contribution to a CH-03 linked goal changes nothing in the run', async ({
  context,
}) => {
  const p = await tab(context);
  const id = await create(p, 'Bike', '2000', '300', '2028', '12');
  await linkCh03(p, id, '300');
  await payCh03(p, '10');
  const before = await runOf(p, 'ch03');
  await p.evaluate((id) => mutate18(id, goal(id).rev, 'pay', 5000), id);
  await settle(p);
  await p.evaluate((rid) => go('chrun', { run: rid }), before.id);
  const after = await runOf(p, 'ch03');
  expect(after.got).toEqual(before.got);
  expect(
    await p.evaluate((rid) => {
      const v = view5n(runOf5(rid));
      return [v.C, v.left];
    }, before.id)
  ).toEqual([1000, 29000]);
  await expect(p.locator('#app')).toContainText('Practised: 10 of 300 credits');
});

// P16 · an entry belongs to the plan in force when it was made: after Review my plan it reads "From an earlier plan"
// and never counts in the new plan's period
test('audit A · P16 · after a replan, earlier entries say so and stay out of the current period', async ({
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
  await p.locator('#c6a').fill('40');
  await p.locator('#c6-rec').click();
  await settle(p);
  await p.locator('summary', { hasText: 'Review my plan' }).click();
  await p.locator('#c6re').fill('2027-06-30');
  await p.locator('#c6rv').fill('260');
  await p.locator('#c6rf button', { hasText: /^Save$/ }).click();
  await settle(p);
  await expect(p.locator('.c6e li').first()).toContainText('From an earlier plan');
  await expect(p.locator('#app')).toContainText('Practised: 0 credits');
});

// P21 · the goal's date passed: no Review my plan, also not through the builder
test('audit A · P21 · the goal block comes first, and Review my plan is refused by the builder too', async ({
  context,
}) => {
  const p = await tab(context);
  await p.clock.install({ time: new Date(2027, 0, 10, 12) });
  await p.reload();
  await ready(p);
  const id = await create(p, 'Bike', '2000', '300', '2027', '3');
  await linkCh03(p, id, '300', '2027-03-31');
  await payCh03(p, '25');
  await p.clock.setFixedTime(new Date(2027, 3, 1, 9));
  await p.evaluate(() => render());
  await expect(p.locator('#app .primary')).toHaveText(['View goal']);
  await expect(p.locator('#app')).not.toContainText('Review my plan');
  // the goal's own note decides first (plan §20 BL2), not the generic block line
  await expect(p.locator('#app')).toContainText(
    "This goal's date has passed. To keep practising here, extend the goal's date first."
  );
  const r = await runOf(p, 'ch03');
  // refused for the goal itself: a later end, so no date rule can be what refuses it
  const res = await p.evaluate(
    async ([rid, rev]) => [
      await save5(review6(rid, rev, { R2: 27500, end: '2027-06-30', r: 'm', same: false })),
      why5,
    ],
    [r.id, r.rev] as const
  );
  expect(res).toEqual(['already', 'goal']);
  expect((await runOf(p, 'ch03')).plans).toHaveLength(1);
});

// P27 · a passed date is not an end, linked too: after "Continue without a new date" a contribution is saved
test('audit A · P27 · linked CH-03 after its date: Continue, then a contribution is saved', async ({
  context,
}) => {
  const p = await tab(context);
  await p.clock.install({ time: new Date(2027, 0, 10, 12) });
  await p.reload();
  await ready(p);
  const id = await create(p, 'Bike', '2000', '300', '2027', '12');
  await linkCh03(p, id, '300', '2027-02-28');
  await p.clock.setFixedTime(new Date(2027, 2, 5, 12));
  await p.evaluate(() => render());
  await expect(p.locator('#app .badge')).toContainText(['In progress', 'Date passed']);
  await p.locator('button', { hasText: 'Continue without a new date' }).click();
  await payCh03(p, '10');
  const r = await runOf(p, 'ch03');
  expect(r.got.map((q: any) => [q.a, q.day])).toEqual([[1000, '2027-03-05']]);
  expect(
    (await dump(p)).goals.find((x: any) => x.id === id).events.filter((e: any) => e.x)
  ).toHaveLength(1);
});

// finding A-1 · date passed while the goal's room is below what is left: the screen says "Adjust the plan or close the
// challenge" (plan §7.6: Review my plan or Close), so Review my plan and End with what I've practised must be reachable
test("audit A · finding 1 · date passed + room block still offers Review my plan and End with what I've practised", async ({
  context,
}) => {
  const p = await tab(context);
  await p.clock.install({ time: new Date(2027, 0, 10, 12) });
  await p.reload();
  await ready(p);
  const id = await create(p, 'Bike', '2000', '300', '2027', '12');
  await linkCh03(p, id, '1000', '2027-03-31');
  await payCh03(p, '100');
  await p.evaluate((id) => mutate18(id, goal(id).rev, 'pay', 110000), id);
  await settle(p);
  await p.clock.setFixedTime(new Date(2027, 3, 5, 12));
  await p.evaluate(() => render());
  await expect(p.locator('#app')).toContainText('The goal needs less now than this plan.');
  await expect(
    p.locator('#app button, #app summary').filter({ hasText: /^Review my plan$/ })
  ).not.toHaveCount(0);
  await expect(p.locator('#app button').filter({ hasText: /End with what/ })).not.toHaveCount(0);
});

// finding A-2 · Review my plan on a period's last day offers "Count today", as setup does (plan §6.2, §20 I2)
test('audit A · finding 2 · Review my plan on a month\'s last day offers "Count today"', async ({
  context,
}) => {
  const p = await tab(context);
  await p.clock.install({ time: new Date(2027, 0, 10, 12) });
  await p.reload();
  await ready(p);
  await toChallenges(p);
  await p.locator('#c6-start-ch03').click();
  await p.locator('#c6t').fill('300');
  await p.locator('#c6e').fill('2027-02-28');
  await p.locator('#c6e').dispatchEvent('change');
  await p.locator('#c6-go').click();
  await settle(p);
  await p.clock.setFixedTime(new Date(2027, 0, 31, 12));
  await p.evaluate(() => render());
  await p.locator('summary', { hasText: 'Review my plan' }).click();
  await expect(p.locator('#c6rf input[type=checkbox]')).toHaveCount(1);
});

/* The page's own globals (a classic script's top-level names), used inside `page.evaluate`. */
declare const $: any,
  allGoals: any,
  busy: any,
  ch5busy: any,
  ch5d: any,
  dismiss151: any,
  gate194: any,
  go: any,
  goal: any,
  mutate18: any,
  NW: any,
  openForm: any,
  pop151: any,
  recalc: any,
  render: any,
  review6: any,
  runOf5: any,
  runs5: any,
  save5: any,
  submitGoal: any,
  view5n: any,
  why5: any;
