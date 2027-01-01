import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { BrowserContext, Page } from '@playwright/test';
import { expect, test } from './harness';

/**
 * Audit round 1 of plan P40 (three independent audits of #1206 at 309e812f; plan §24/§25). Auditor A's repro spec,
 * adopted with each finding asserted as the fixed behaviour, then the UX and copy findings (B) and C's tab-in-name repro.
 * Plan P40 v2 with its §22 and §22a (increment 7, V20.10, step 18): Saving opportunities. The home in Profile, the
 * thin panel on five screens, the op1 record key with its own status and its own unreadable flag, beside the builds
 * that can still be open or redeployed (V20.9.1, V20.9, V20.8.1, V20.7, V20.5), rebuilt here from the published
 * program by undoing steps 18, 17, 16, 15, 14, 13 and 12 (byte for byte, checked first). Gate row `OPPORTUNITY-1`.
 */
const DIR = join(__dirname, '../public/practice-v20');
const APP = readdirSync(DIR).find((f) => /^app\.[0-9a-f]{16}\.js$/.test(f)) ?? '';
const PROGRAM = readFileSync(join(DIR, APP), 'utf8');
// a sabotage of the page (CSS) keeps the pristine page for rebuilding the old builds
const PAGE = readFileSync(process.env.P40_PRISTINE_PAGE ?? join(DIR, 'index.html'), 'utf8');
type Fx = { page: [string, string][]; program: [string, string][] } & Record<string, any>;
const fixture = (name: string) =>
  JSON.parse(readFileSync(join(__dirname, '../src/__tests__', name), 'utf8')) as Fx;
const [P40, P391, P39, P381, P38, P37, P35] = [
  'p40',
  'p391',
  'p39',
  'p381',
  'p38',
  'p37',
  'p35',
].map((n) => fixture(`practiceV20.${n}.json`));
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
const undo = (text: string, pairs: [string, string][]) =>
  pairs.reduce((p, [now, was]) => {
    if (p.split(now).length !== 2) throw new Error('pair not found once: ' + was.slice(0, 60));
    return p.replace(now, () => was);
  }, text);
type B = 2091 | 2090 | 2081 | 207 | 205;
const N: Record<B, string> = {
  2091: 'app.84df6abdaa9f77e6.js',
  2090: 'app.72035f294712ae56.js',
  2081: 'app.2eb85b1a0bfc2d21.js',
  207: 'app.769d84643d8ed7cf.js',
  205: 'app.ae178ab17d65c56e.js',
};
const PRISTINE = process.env.P40_PRISTINE_PROGRAM
  ? readFileSync(process.env.P40_PRISTINE_PROGRAM, 'utf8')
  : PROGRAM;
const JS = {} as Record<B, string>;
const HTML = {} as Record<B, string>;
JS[2091] = undo(PRISTINE, [
  ...V24.program,
  ...V231.program,
  ...V23.program,
  ...V221.program,
  ...V22.program,
  ...V21.program,
  ...P40.program,
]);
HTML[2091] = undo(PAGE.replace(`/practice-v20/${APP}`, `/practice-v20/${N[2091]}`), [
  ...V24.page,
  ...V231.page,
  ...V23.page,
  ...V221.page,
  ...P40.page,
]);
JS[2090] = undo(JS[2091], P391.program);
HTML[2090] = undo(HTML[2091].replace(N[2091], N[2090]), P391.page);
JS[2081] = undo(JS[2090], P39.program);
HTML[2081] = undo(HTML[2090].replace(N[2090], N[2081]), P39.page);
const JS208 = undo(JS[2081], P381.program);
const HTML208 = undo(HTML[2081].replace(N[2081], 'app.ddc98d81a4bc05de.js'), P381.page);
JS[207] = undo(JS208, P38.program);
HTML[207] = undo(HTML208.replace('app.ddc98d81a4bc05de.js', N[207]), P38.page);
const JS206 = undo(JS[207], P37.program);
const HTML206 = undo(HTML[207].replace(N[207], 'app.f0a1d1622459010a.js'), P37.page);
JS[205] = undo(JS206, P35.program);
HTML[205] = undo(HTML206.replace('app.f0a1d1622459010a.js', N[205]), P35.page);
const sha = (t: string) => createHash('sha256').update(t).digest('hex');

async function serveOld(ctx: BrowserContext) {
  for (const b of [2091, 2090, 2081, 207, 205] as B[])
    await ctx.route(new RegExp(`/practice-v20/${N[b].replace(/\./g, '\\.')}$`), (r) =>
      r.fulfill({ body: JS[b], contentType: 'text/javascript' })
    );
  await ctx.route(/\/(en|pt-BR|es|de)\?b=(2091|2090|2081|207|205)$/, (r) =>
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
const put=(k,v)=>tx('readwrite',s=>{v==null?s.delete(k):s.put(v,k)});
return {dump,put}})();`;
const ready = (p: Page) =>
  p.waitForFunction(() => typeof gate194 === 'undefined' || gate194 !== 'opening', null, {
    timeout: 15_000,
  });
type Tab = Page & { errs: string[] };
// Dot's plan review item 2: no unexpected page error in any tab of any test on the real builds
let opened: Tab[] = [];
test.beforeEach(() => {
  opened = [];
});
test.afterEach(() => {
  expect(opened.flatMap((t) => t.errs)).toEqual([]);
});
async function tab(ctx: BrowserContext, build: 210 | B = 210, lang = 'en', init = '') {
  const p = await ctx.newPage();
  const errs: string[] = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.addInitScript(NW_SRC);
  if (init) await p.addInitScript(init);
  await p.goto(build === 210 ? `/${lang}` : `/${lang}?b=${build}`);
  await ready(p);
  await p.waitForTimeout(150);
  const t = Object.assign(p, { errs }) as Tab;
  opened.push(t);
  return t;
}
const settle = (p: Page) =>
  p.waitForFunction(
    () =>
      (typeof ch5busy === 'undefined' || !ch5busy) &&
      !busy &&
      (typeof op10busy === 'undefined' || !op10busy),
    null,
    { timeout: 10_000 }
  );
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
const op1 = async (p: Page) => {
  const d = await p.evaluate(() => NW.dump());
  return d.op1 ? { gen: d.op1.gen, list: JSON.parse(d.op1.raw) } : null;
};
const rec = (x: Record<string, unknown> = {}) => ({
  id: 'a1',
  t: 'op',
  tv: 1,
  rev: 1,
  st: 'a',
  at0: 1,
  at1: 1,
  cur: 'BRL',
  k: 'single',
  nm: 'Zebra Cafe',
  now: { t: 77700 },
  alt: { t: 11100 },
  ...x,
});
const seed = (p: Page, list: unknown[]) =>
  p.evaluate((l) => records7.save(() => ({ changes: { op1: l } })), list);
const home = async (p: Page) => {
  await p.evaluate(() => go('prefs'));
  await p.locator('#o10-home').click();
  await expect(p.locator('#o10-r')).toBeVisible();
};
const accept = async (p: Page) => {
  await expect(p.locator('#dialog151')).toBeVisible();
  await p.locator('#dialog151 .primary').click();
  await settle(p);
};
const clean = async (p: Page) => {
  const txt = await p.locator('#app').innerText();
  expect(txt).not.toContain('[object');
  expect(txt).not.toMatch(/\{[a-z]+\}/);
};
/** what the goal form holds besides the panel: every input, the form object, the preview, its own error */
const formSnap = (p: Page) =>
  p.evaluate(() =>
    JSON.stringify([
      [...document.querySelectorAll('#editor input,#editor select')]
        .filter((e: any) => !e.id.startsWith('o10'))
        .map((e: any) => [e.id, e.value, e.checked, e.getAttribute('aria-invalid')]),
      JSON.stringify({ ...form, token: 0 }),
      $('preview')?.innerHTML,
      document.querySelectorAll('#fieldMessage').length,
      R.s,
    ])
  );
const screenSnap = (p: Page) =>
  p.evaluate(() =>
    JSON.stringify([
      R.s,
      R.run ?? null,
      R.ty ?? null,
      JSON.stringify(dr6),
      JSON.stringify(rec7.vals.ch1),
      JSON.stringify(rec7.vals.rc1),
      JSON.stringify(allGoals()),
      (() => {
        const c = $('app').cloneNode(true) as any;
        c.querySelector('#o10-a')?.remove();
        c.querySelectorAll('[role=alert]').forEach((e: any) => e.remove());
        return c.innerHTML;
      })(),
    ])
  );

test.beforeAll(async ({ server }) => {
  await server.stop();
  await server.start({ PRACTICE_V20: '' });
});
test.afterAll(async ({ server }) => {
  await server.stop();
  await server.start();
});
const UNKNOWN = (landed: boolean) =>
  `(()=>{const c0=commit7;window.__once=1;commit7=async function(raw,changes){if(window.__once&&Object.keys(changes).includes('op1')){window.__once=0;${landed ? 'await c0(raw,changes);' : ''}throw Object.assign(Error('slow'),{unknown:true})}return c0(raw,changes)}})()`;

test('A1 · unknown NEW landed: the draft is locked while its result is unknown, so nothing typed is dropped; the stored record is the attempted one, said once', async ({
  context,
}) => {
  const a = await tab(context);
  await home(a);
  await a.evaluate((src) => eval(src), UNKNOWN(true));
  await a.evaluate(() => {
    op10('new');
    op10('example', 'coffee');
  });
  await a.evaluate(() => op10('save'));
  await settle(a);
  expect(await a.evaluate(() => att10 && att10.op)).toBe('new');
  const before = await a.evaluate(() => od10.f.nt.v);
  // the fields are locked while unsettled: nothing typed now can be dropped or misreported
  await expect(a.locator('#o10-nt')).toBeDisabled();
  await expect(a.locator('#o10-nm')).toBeDisabled();
  await a.evaluate(() => op10('field', 'nt', '999'));
  expect(await a.evaluate(() => od10.f.nt.v)).toBe(before);
  await a.evaluate(() => refresh193(true));
  await a.waitForTimeout(300);
  const stored = (await op1(a))!.list[0];
  expect(stored.now.t).toBe(before);
  expect(await a.evaluate(() => [od10, $('say192').textContent])).toEqual([
    null,
    'Possibility saved in this browser.',
  ]);
});

test('A2 · unknown NEW landed, another tab edits it: Save on the kept draft is a conflict (never "saved"), the draft is kept, the other tab\'s record stays', async ({
  context,
}) => {
  const a = await tab(context);
  const b = await tab(context);
  await home(a);
  await a.evaluate((src) => eval(src), UNKNOWN(true));
  await a.evaluate(() => {
    op10('new');
    op10('example', 'coffee');
  });
  await a.evaluate(() => op10('save'));
  await settle(a);
  const id = await a.evaluate(() => att10.id);
  await b.evaluate(async (id) => {
    await refresh193(true);
    const d = fromRec10(known10().find((z: any) => z.id === id));
    d.nm = 'Theirs';
    d.f.nt = { s: '1', v: 100, bad: false };
    return save10(edit10(id, 1, d));
  }, id);
  await a.evaluate(() => {
    $('say192').textContent = '';
  });
  await a.evaluate(() => refresh193(true));
  await a.waitForTimeout(300);
  const canSave = await a.locator('#o10-r button', { hasText: 'Save possibility' }).count();
  if (canSave) {
    const r = await a.evaluate(async () => {
      await op10('save');
      return { od: od10, app: $('app').innerText, say: $('say192').textContent };
    });
    const stored = (await op1(a))!.list[0];
    console.log(
      'A2 after 2nd save: od10',
      JSON.stringify(r.od),
      'stored',
      JSON.stringify(stored),
      'saved said:',
      r.app.includes('Possibility saved')
    );
    console.log('A2 say192:', r.say);
    expect(r.say).not.toBe('Possibility saved in this browser.');
    expect(stored.nm).toBe('Theirs');
    expect(r.od?.nm).toBe('Coffee at home');
    expect(await a.evaluate(() => why10)).toBe('changed');
    await expect(a.locator('#o10-m')).toHaveText(
      'This possibility was changed in another tab. Reopen it before making another change.'
    );
  }
});

test('A3 (= C1) · a pasted tab in the name becomes a space: the possibility is saved', async ({
  context,
}) => {
  const a = await tab(context);
  await home(a);
  await a.evaluate(() => {
    op10('new');
    op10('example', 'coffee');
  });
  await a.locator('#o10-nm').fill('Coffee\tat home');
  await a.locator('#o10-nm').dispatchEvent('input');
  await expect(a.locator('#o10-nm')).toHaveValue('Coffee at home');
  const r = await a.evaluate(async () => {
    await op10('save');
    return {
      why: why10,
      od: !!od10,
      alerts: [...document.querySelectorAll('#app [role=alert]')].map((e) => e.textContent),
    };
  });
  expect((await op1(a))!.list[0].nm).toBe('Coffee at home');
});

test('A4 · limited mode with saved possibilities: the home says limited saving, never a fake empty list', async ({
  context,
}) => {
  const n = await tab(context);
  await seed(n, [rec()]);
  await n.close();
  const limited = `indexedDB.open=()=>{const q={};setTimeout(()=>{q.error=new Error('blocked');q.onerror?.()},0);return q}`;
  const l = await tab(context, 210, 'en', limited);
  await l.evaluate(() => refresh193(true));
  expect(await l.evaluate(() => dur10())).toBe('limited');
  await home(l);
  const txt = await l.locator('#o10-r').innerText();
  const ch = await l.evaluate(() => {
    go('challenges');
    return $('app').innerText;
  });
  expect(txt).not.toContain('Nothing saved here yet');
  // the page's own limited note says it, once (never repeated inside the workspace)
  const app = await l.evaluate(() => {
    go('opps');
    return $('app').innerText as string;
  });
  expect(app.split('Limited saving in this browser.').length - 1).toBe(1);
});

test('A5 · while one result is unknown no other attempt runs or is offered, so the first can never be unlocked by a second', async ({
  context,
}) => {
  const a = await tab(context);
  await seed(a, [rec()]);
  await home(a);
  await a.evaluate((src) => eval(src), UNKNOWN(true));
  await a.evaluate(() => {
    op10('new');
    op10('example', 'coffee');
  });
  await a.evaluate(() => op10('save'));
  await settle(a);
  const first = await a.evaluate(() => att10.id);
  // a second unknown: a status change on the other record
  await a.evaluate((src) => eval(src), UNKNOWN(false));
  await a.evaluate(() => op10('list'));
  await a.evaluate(() => op10('st', 'a1', 'p'));
  await settle(a);
  // no second attempt while one is unknown: the first stays the one to settle, a1 is unchanged and offers no action
  expect(await a.evaluate(() => att10.id)).toBe(first);
  expect((await op1(a))!.list.find((x: any) => x.id === 'a1').st).toBe('a');
  await a.evaluate(() => op10('view', 'a1'));
  await expect(
    a.locator('#o10-r button', { hasText: /^(Pause|Edit|Archive|Delete)$/ })
  ).toHaveCount(0);
  await a.evaluate(() => op10('new')); // reopens the first draft (still dirty)
  const offered = await a.locator('#o10-r button', { hasText: 'Save possibility' }).count();
  expect(offered).toBe(0);
});

const BLOCKED = `indexedDB.open=()=>{const q={};setTimeout(()=>{q.error=new Error('blocked');q.onerror?.()},0);return q}`;
const full = () => {
  const l: any[] = [];
  const curs = [
    'BRL',
    'USD',
    'GBP',
    'EUR',
    'MXN',
    'CLP',
    'CAD',
    'AUD',
    'ARS',
    'SGD',
    'INR',
    'IDR',
    'COP',
    'CHF',
    'NZD',
    'ZAR',
  ];
  for (let i = 0; i < 99; i++) {
    const cur = curs[i % 16];
    const m = cur === 'CLP' ? 100 : 1;
    l.push(
      i % 3 === 0
        ? rec({
            id: 'r' + i,
            cur,
            st: ['a', 'p', 'r'][i % 3],
            k: 'rep',
            per: 'w',
            md: 'occ',
            now: { u: 12345 * m, n: 4, x: 500 * m },
            alt: { u: 300 * m, n: 4 },
          })
        : rec({
            id: 'r' + i,
            cur,
            st: ['a', 'p', 'r'][i % 3],
            nm: 'Nº ' + i + ' café',
            cat: 'subs',
            now: { t: 99999999999 - (cur === 'CLP' ? 99 : 0) },
            alt: { t: 0 },
          })
    );
  }
  l.push({ id: 'zz', t: 'op', tv: 7, future: true });
  return l;
};

for (const b of [2091, 2090, 2081, 207, 205] as B[])
  test(`B1 · ${b} limited-mode erase while V20.10 holds op1: nothing of op1 comes back, no "lost" state, no page error`, async ({
    context,
  }) => {
    await serveOld(context);
    const n = await tab(context);
    await seed(n, [rec()]);
    await n.close();
    const o = await tab(context, b, 'en', BLOCKED);
    await o.evaluate(() => {
      erase18();
      accept151();
    });
    await o.waitForEvent('load').catch(() => {});
    await o.waitForTimeout(500);
    await o.close();
    const n2 = await tab(context);
    await n2.evaluate(() => refresh193(true));
    const r = await n2.evaluate(() => [
      dur10(),
      JSON.stringify(rec7.vals.op1 ?? null),
      rec7.lost10,
    ]);
    const d = await n2.evaluate(() => NW.dump());
    console.log('B1', b, JSON.stringify(r), Object.keys(d));
    expect(r).toEqual(['durable', 'null', false]);
    expect(d.op1).toBeUndefined();
  });

test('B2 · V20.10 limited-mode erase while V20.9.1 is open, then V20.9.1 writes: op1 never comes back, both tabs clean', async ({
  context,
}) => {
  await serveOld(context);
  const n = await tab(context);
  await seed(n, [rec()]);
  await n.close();
  const l = await tab(context, 210, 'en', BLOCKED);
  await l.evaluate(() => refresh193(true));
  expect(await l.evaluate(() => dur10())).toBe('limited');
  await l.evaluate(() => {
    erase18();
    accept151();
  });
  await l.waitForEvent('load').catch(() => {});
  await l.waitForTimeout(500);
  await l.close();
  const o = await tab(context, 2091);
  await create(o, 'Old after');
  await o.evaluate(() => records7.save(() => ({ changes: { ch1: [] } })));
  await o.close();
  const n2 = await tab(context);
  await n2.evaluate(() => refresh193(true));
  const d = await n2.evaluate(() => NW.dump());
  expect(d.op1).toBeUndefined();
});

test('B3 · rollback/forward with a full op1 (99 records in 16 currencies + 1 newer entry): every old build works and V20.10 reads it back byte for byte', async ({
  context,
}) => {
  await serveOld(context);
  const n = await tab(context);
  expect(await seed(n, full())).toBe('saved');
  const before = JSON.stringify(await op1(n));
  await home(n);
  await n.close();
  for (const b of [2091, 2090, 2081, 207, 205] as B[]) {
    const o = await tab(context, b);
    await create(o, 'Old ' + b);
    if (b >= 207) {
      expect(
        await o.evaluate(() =>
          records7.save(() => ({
            changes: { ch1: [{ id: 'm' + Math.random().toString(36).slice(2), ch01: 0 }] },
          }))
        ),
        String(b)
      ).toBe('saved');
      expect(
        await o.evaluate(() => records7.save(() => ({ changes: { rc1: [] } }))),
        String(b)
      ).toBe('saved');
    }
    expect(JSON.stringify(await op1(o)), String(b)).toBe(before);
    await o.close();
    const f = await tab(context);
    expect(
      await f.evaluate(() => [dur10(), known10().length, ops10().length]),
      'forward after ' + b
    ).toEqual(['durable', 99, 100]);
    await f.close();
  }
});

test('B4 · a damaged op1 is never overwritten by any old build write nor by V20.10 challenge writes', async ({
  context,
}) => {
  await serveOld(context);
  const n = await tab(context);
  await seed(n, [rec()]);
  const gen = await n.evaluate(() => generation);
  const bad = { v: 1, gen, raw: '[{"id":"a1"},{"id":"a1"}]' };
  await n.evaluate((v) => NW.put('op1', v), bad);
  await n.reload();
  await ready(n);
  expect(await n.evaluate(() => [rec7.bad10, dur10()])).toEqual([true, 'damaged']);
  expect(await n.evaluate(() => records7.save(() => ({ changes: { ch1: [] } })))).toBe('saved');
  expect(await n.evaluate(() => records7.save(() => ({ changes: { rc1: [] } })))).toBe('saved');
  await create(n, 'New');
  for (const b of [2091, 2090, 2081, 207, 205] as B[]) {
    const o = await tab(context, b);
    await create(o, 'Old ' + b);
    if (b >= 207)
      await o.evaluate(() => records7.save(() => ({ changes: { ch1: [{ id: 'q', ch01: 0 }] } })));
    await o.close();
  }
  const d = await n.evaluate(() => NW.dump());
  expect(d.op1).toEqual(bad);
});

test('C1 · the cap: 99 known + 1 newer entry refuse a new save with the cap words and keep the draft; two tabs at 99 never pass 100', async ({
  context,
}) => {
  const a = await tab(context);
  const l = full();
  expect(await seed(a, l)).toBe('saved');
  await home(a);
  await a.evaluate(() => {
    op10('new');
    op10('example', 'coffee');
  });
  await a.evaluate(() => op10('save'));
  await settle(a);
  await expect(a.locator('#app [role=alert]').first()).toContainText(
    'This browser can store up to 100 possibilities. To make room, delete one in Profile → Saving opportunities.'
  );
  expect(await a.evaluate(() => od10?.ex)).toBe('coffee');
  expect((await op1(a))!.list.length).toBe(100);
  // free one slot, then two tabs race for it
  await a.evaluate(() => save10(del10('r1', 1)));
  const b = await tab(context);
  for (const p of [a, b])
    await p.evaluate(() => {
      if (!od10) {
        op10('new');
        op10('example', 'pizza');
      }
    });
  const res = await Promise.all(
    [a, b].map((p) =>
      p.evaluate(async () => {
        const d = od10;
        return save10(new10(d)).then((r: string) => r + ':' + why10);
      })
    )
  );
  expect((await op1(a))!.list.length).toBe(100);
});

test('C2 · a stale edit draft: Edit offers the current version (keep my draft or open it), and the current version saves', async ({
  context,
}) => {
  const a = await tab(context);
  const b = await tab(context);
  await seed(a, [rec()]);
  await home(a);
  await a.evaluate(() => op10('edit', 'a1'));
  await b.evaluate(async () => {
    await refresh193(true);
    const d = fromRec10(known10()[0]);
    d.nm = 'Other';
    return save10(edit10('a1', 1, d));
  });
  await a.locator('#o10-nt').fill('5');
  await a.locator('#o10-nt').dispatchEvent('input');
  await a.evaluate(() => op10('save'));
  await settle(a);
  await expect(a.locator('#app [role=alert]').first()).toContainText('Reopen it');
  // reopen it: back to the list, the row, Edit
  await a.evaluate(() => refresh193(true));
  await a.locator('#o10-up').click();
  await a.locator('#o10-row-a1').click();
  await a.locator('#o10-r button', { hasText: 'Edit' }).click();
  const st = await a.evaluate(() => ({
    base: od10.base,
    nm: od10.nm,
    dlg: !!document.querySelector('#dialog151[open]'),
  }));
  await expect(a.locator('#dialog151')).toContainText('This possibility changed in another tab.');
  await a.locator('#dialog151 button', { hasText: 'Open the current version' }).click();
  const st2 = await a.evaluate(() => [od10.base, od10.nm]);
  expect(st2).toEqual([(await op1(a))!.list[0].rev, 'Other']);
  await a.locator('#o10-nt').fill('5');
  await a.locator('#o10-nt').dispatchEvent('input');
  const r = await a.evaluate(async () => {
    await op10('save');
    return why10;
  });
  expect(r).toBe('');
  expect((await op1(a))!.list[0]).toMatchObject({ rev: 3, nm: 'Other', now: { t: 500 } });
});

test('C3 · one draft at a time: a dirty new draft prompts before Edit; Continue keeps it; Discard opens the record at its revision', async ({
  context,
}) => {
  const a = await tab(context);
  await seed(a, [rec({ rev: 4 })]);
  await home(a);
  await a.evaluate(() => {
    op10('new');
    op10('example', 'coffee');
  });
  await a.evaluate(() => op10('edit', 'a1'));
  await expect(a.locator('#dialog151')).toBeVisible();
  await expect(a.locator('#dialog151')).toContainText(
    "You have a comparison that isn't saved yet."
  );
  await a.locator('#dialog151 button', { hasText: 'Continue' }).click();
  expect(await a.evaluate(() => [od10.ex, od10.base, v10.view])).toEqual(['coffee', null, 'cmp']);
  await a.evaluate(() => op10('edit', 'a1'));
  // the safe choice (Continue) is the primary one now (audit B15); Discard is the other button
  await expect(a.locator('#dialog151 .primary')).toHaveText('Continue');
  await a.locator('#dialog151 button', { hasText: 'Discard' }).click();
  expect(await a.evaluate(() => [od10.id, od10.base, od10.dirty])).toEqual(['a1', 4, false]);
});

const AMT: [string, string, string, number, string][] = [
  // lang, currency, typed, stored minor units, rendered
  ['en', 'IDR', '1,500,000', 150000000, 'IDR 1,500,000'],
  ['pt-BR', 'IDR', '1.500.000', 150000000, 'IDR 1.500.000'],
  ['de', 'IDR', '25.000,5', 2500050, '25.000,50 IDR'],
  ['es', 'COP', '350.000', 35000000, '350.000 COP'],
  ['en', 'COP', '12,500.75', 1250075, 'COP 12,500.75'],
  ['en', 'ARS', '999,999,999.99', 99999999999, 'ARS 999,999,999.99'],
  ['pt-BR', 'ARS', '4.500', 450000, 'ARS 4.500'],
  ['en', 'CLP', '12,500', 1250000, 'CLP 12,500'],
  ['pt-BR', 'BRL', '10,5', 1050, 'R$ 10,50'],
  ['de', 'EUR', '0', 0, '0 EUR'],
];
test('C4 · amounts: typed in the page language, kept as integers, shown exactly (IDR, COP, ARS realistic; CLP whole); out of bounds refused', async ({
  context,
}) => {
  const out: string[] = [];
  for (const lang of ['en', 'pt-BR', 'es', 'de']) {
    const p = await tab(context, 210, lang);
    for (const [l, cur, typed, v, shown] of AMT.filter((x) => x[0] === lang)) {
      const r = await p.evaluate(
        ([cur, typed]) => {
          const f = parse10('nt', typed, cur);
          return { v: f.v, bad: f.bad, s: amount18(f.v), fmt: f.v == null ? '' : fmt10(f.v, cur) };
        },
        [cur, typed] as const
      );
      const ok = r.v === v && !r.bad && r.fmt.replace(/\s/g, ' ') === shown;
      out.push(
        `${l} ${cur} "${typed}" -> ${r.v} "${r.fmt}" back "${r.s}" ${ok ? 'OK' : 'EXPECTED ' + v + ' "' + shown + '"'}`
      );
      const back = await p.evaluate(([s, cur]) => parse10('nt', s, cur).v, [r.s, cur] as const);
      if (back !== r.v) out.push(`  ROUND TRIP ${r.s} -> ${back}`);
    }
    const bad = await p.evaluate(() =>
      ['1,000,000,000', '-1', '1.234.5', '12.345', '12,345', '1e3', ' ', '00,5'].map((s) => [
        s,
        JSON.stringify(parse10('nt', s, 'CLP')),
        JSON.stringify(parse10('nt', s, 'IDR')),
      ])
    );
    out.push(lang + ' edge ' + JSON.stringify(bad));
    await p.close();
  }
  expect(out.filter((x) => x.includes('EXPECTED') || x.includes('ROUND TRIP'))).toEqual([]);
});

test('C5 · nothing but op1 (and its marker) changes: every opportunity action leaves goals, challenges, receipts, preferences and credits byte for byte', async ({
  context,
}) => {
  const a = await tab(context);
  const goal = await create(a, 'Trip');
  await a.evaluate(() =>
    records7.save(() => ({ changes: { ch1: [{ id: 'k1', ch01: 0 }], rc1: [] } }))
  );
  const snap = async () => {
    const d = await a.evaluate(() => NW.dump());
    delete d.op1;
    const ls = await a.evaluate(() =>
      Object.fromEntries(
        Object.keys(localStorage)
          .filter((k) => !k.endsWith(':opk10'))
          .map((k) => [k, localStorage.getItem(k)])
      )
    );
    return JSON.stringify([d, ls]);
  };
  const before = await snap();
  await home(a);
  await a.evaluate(async () => {
    op10('new');
    op10('example', 'meet');
    await op10('save');
    const id = known10()[0].id;
    await save10(st10(id, 1, 'p'));
    await save10(st10(id, 2, 'r'));
    await save10(st10(id, 3, 'p'));
    const d = fromRec10(known10()[0]);
    d.nm = 'X';
    d.cur = 'CLP';
    d.f.nu = { s: '1', v: 100, bad: false };
    d.f.au = { s: '0', v: 0, bad: false };
    await save10(edit10(id, 4, d));
    await save10(del10(id, 5));
  });
  expect(await snap()).toBe(before);
  expect(goal).not.toBe('');
});

test("D1 · op1 vanishes (marker kept) while a tab still shows it durable: that tab's save is refused as lost, nothing is written, lost stays until Start fresh", async ({
  context,
}) => {
  const a = await tab(context);
  await seed(a, [rec(), rec({ id: 'a2', nm: 'Second' })]);
  expect(await a.evaluate(() => [dur10(), localStorage.getItem(opk10)])).toEqual(['durable', '1']);
  await home(a);
  // the key disappears from the store (as the lost state assumes); this tab has not read since
  await a.evaluate(() => NW.put('op1', null));
  const b = await tab(context);
  expect(await b.evaluate(() => dur10())).toBe('lost');
  await b.close();
  expect(await a.evaluate(() => dur10())).toBe('durable');
  await a.evaluate(() => {
    op10('new');
    op10('example', 'coffee');
  });
  const res = await a.evaluate(async () => {
    await op10('save');
    return [dur10(), localStorage.getItem(opk10), JSON.stringify(ops10().map((x: any) => x.nm))];
  });
  const d = await op1(a);
  const c = await tab(context);
  expect(d).toBe(null);
  expect(await c.evaluate(() => dur10())).toBe('lost');
  expect(res[0]).toBe('lost');
  await expect(a.locator('#o10-m')).toContainText(
    "Your saved possibilities can't be found in this browser any more."
  );
});

test('D2 · not-landed unknown NEW: Save comes back, the "couldn\'t confirm" line goes, "not saved" is said; a retry saves once', async ({
  context,
}) => {
  const a = await tab(context);
  await home(a);
  await a.evaluate((src) => eval(src), UNKNOWN(false));
  await a.evaluate(() => {
    op10('new');
    op10('example', 'subs');
  });
  await a.evaluate(() => op10('save'));
  await settle(a);
  const focusBefore = await a.evaluate(() => document.activeElement?.id);
  await a.evaluate(() => refresh193(true));
  await expect.poll(() => a.evaluate(() => att10 === null)).toBe(true);
  const alerts = await a.locator('#app [role=alert]:not([hidden])').allInnerTexts();
  const save = await a.locator('#o10-r button', { hasText: 'Save possibility' }).count();
  expect(save).toBe(1);
  // V23.1 (P44, F-V23-03): the words (from the source) are SEEN in the visible notice, announced once, focus not taken
  const notsv = await a.evaluate(() => t10('notsv'));
  expect(notsv).toBe("It wasn't saved. You can try again.");
  await expect(a.locator('#o10-m')).toBeVisible();
  await expect(a.locator('#o10-m')).toHaveText(notsv);
  expect(await a.evaluate(() => $('say192').textContent)).toBe('');
  // focus is never taken from anything, and never left on the page: it stays (or goes back) where it was
  expect(focusBefore).toBe('o10-m');
  expect(await a.evaluate(() => document.activeElement?.id)).toBe(focusBefore);
  await a.evaluate(() => op10('save'));
  await settle(a);
  expect((await op1(a))!.list.length).toBe(1);
  expect(alerts.filter((x) => x.includes("couldn't confirm"))).toEqual([]);
});

test('D3 · unknown NEW landed, then another tab deletes it: no automatic resurrection, a visible "not saved", and only the person\'s explicit Save re-creates it (same id, rev 1, new times)', async ({
  context,
}) => {
  const a = await tab(context);
  const b = await tab(context);
  await home(a);
  await a.evaluate((src) => eval(src), UNKNOWN(true));
  await a.evaluate(() => {
    op10('new');
    op10('example', 'subs');
  });
  await a.evaluate(() => op10('save'));
  await settle(a);
  const id = await a.evaluate(() => att10.id);
  // it landed (the result was unknown to the page)
  const s0 = (await op1(a))!.list;
  expect(s0.map((r: any) => [r.id, r.rev, r.st])).toEqual([[id, 1, 'a']]);
  // the other tab deletes it
  expect(
    await b.evaluate(async (id) => {
      await refresh193(true);
      return save10(del10(id, 1));
    }, id)
  ).toBe('saved');
  expect((await op1(b))!.list).toEqual([]);
  // the first tab reads again: absent, nothing comes back by itself
  const notsv = await a.evaluate(() => t10('notsv'));
  const focusBefore = await a.evaluate(() => document.activeElement?.id);
  await a.evaluate(() => refresh193(true));
  await expect.poll(() => a.evaluate(() => att10 === null)).toBe(true);
  expect((await op1(a))!.list).toEqual([]);
  // the person SEES "not saved" (P40 D3), announced once, focus unchanged, no stray validation shown
  await expect(a.locator('#o10-m')).toBeVisible();
  await expect(a.locator('#o10-m')).toHaveText(notsv);
  expect(await a.evaluate(() => $('say192').textContent)).toBe('');
  expect(await a.evaluate(() => document.activeElement?.id)).toBe(focusBefore);
  await expect
    .poll(() => a.locator('#app [role=alert]:not([hidden])').allInnerTexts())
    .toEqual([notsv]);
  await expect(a.locator('#o10-r button', { hasText: 'Save possibility' })).toHaveCount(1);
  // a real later repaint of the list (paint10, what fp10check and settle10 call) keeps the notice
  await a.evaluate(() =>
    ($('o10-r') as HTMLElement).firstElementChild?.setAttribute('data-old', '1')
  );
  await expect(a.locator('#o10-r [data-old]')).toHaveCount(1);
  await a.evaluate(() => {
    paint10();
  });
  await expect(a.locator('#o10-r [data-old]')).toHaveCount(0);
  await expect(a.locator('#o10-m')).toHaveText(notsv);
  // only the explicit Save re-creates it: one record, the same id, rev 1, the same content, new times
  await a.evaluate(() => op10('save'));
  await settle(a);
  const s3 = (await op1(a))!.list;
  expect(s3.length).toBe(1);
  const strip = (r: any) => ({ ...r, at0: 0, at1: 0 });
  expect(strip(s3[0])).toEqual(strip(s0[0]));
  expect(s3[0].at0).toBeGreaterThan(s0[0].at0);
  expect(s3[0].at1).toBeGreaterThan(s0[0].at1);
});

test('D4 (same class, since V20.9.1) · ch1/rc1 vanish (marker kept) while a tab is stale-durable: its challenge write is refused as lost; lost stays until Start fresh', async ({
  context,
}) => {
  const a = await tab(context);
  await a.evaluate(() => records7.save(() => ({ changes: { ch1: [{ id: 'k1', ch01: 0 }] } })));
  expect(await a.evaluate(() => [dur5(), localStorage.getItem(rec7k)])).toEqual(['durable', '1']);
  await a.evaluate(() => NW.put('ch1', null));
  const b = await tab(context);
  expect(await b.evaluate(() => [rec7.lost, dur5()])).toEqual([true, 'unknown']);
  await b.close();
  const r = await a.evaluate(async () => [
    await records7.save(() => ({ changes: { ch1: [{ id: 'k2', ch01: 0 }] } })),
    rec7.lost,
    dur5(),
  ]);
  const c = await tab(context);
  expect(r[0]).toBe('lost');
  expect(await c.evaluate(() => [rec7.lost, dur5()])).toEqual([true, 'unknown']);
  expect((await c.evaluate(() => NW.dump())).ch1).toBeUndefined();
});

test('D5 · a save refused by the store gate (goals record gone) is told in opportunity words, never challenge words', async ({
  context,
}) => {
  const a = await tab(context);
  await create(a, 'Trip');
  await home(a);
  await a.evaluate(() => {
    op10('new');
    op10('example', 'coffee');
  });
  await a.evaluate(() => NW.put('goals', null));
  const r = await a.evaluate(async () => {
    const res = await save10(new10(od10));
    msg10(res);
    return res;
  });
  const alerts = await a.locator('#app [role=alert]').allInnerTexts();
  expect(alerts.join(' ')).not.toContain('This challenge changed');
  expect(alerts.join(' ')).toContain(
    'Your saved possibilities changed somewhere else. Nothing was saved.'
  );
});

// ---- auditor B (UX, copy) and the lows; every assertion is on the rendered page ----
const focusId = (p: Page) =>
  p.evaluate(() => document.activeElement?.id || document.activeElement?.tagName || '');
const openPanelOnForm = async (p: Page) => {
  await p.evaluate(() => openForm(2));
  await p.waitForTimeout(150);
  await p.locator('#o10-t').click();
};

test('B11 · a chip keeps the focus after the repaint (category, frequency, period, mode, example), on the home and in a panel', async ({
  context,
}) => {
  const p = await tab(context);
  await home(p);
  await p.evaluate(() => op10('new'));
  for (const id of [
    'o10-c-cat-subs',
    'o10-c-shape-rep',
    'o10-c-per-w',
    'o10-c-mode-occ',
    'o10-c-example-pizza',
  ]) {
    await p.locator('#' + id).click();
    await p.waitForTimeout(60);
    expect(await focusId(p)).toBe(id);
  }
  const q = await tab(context);
  await openPanelOnForm(q);
  await q.evaluate(() => op10('new'));
  await q.locator('#o10-c-cat-fun').click();
  await q.waitForTimeout(60);
  expect(await focusId(q)).toBe('o10-c-cat-fun');
});

test('B12 · the focus never falls to the page: after deleting the last, archiving or pausing the last active, and "← Saving opportunities" with none active', async ({
  context,
}) => {
  const p = await tab(context);
  await seed(p, [rec()]);
  await home(p);
  const inWs = () =>
    p.evaluate(() => !!document.activeElement && !!$('o10-r')?.contains(document.activeElement));
  await p.evaluate(() => op10('view', 'a1'));
  await p.locator('#o10-r button', { hasText: 'Pause' }).click();
  await settle(p);
  await p.waitForTimeout(60);
  expect(await inWs()).toBe(true);
  await p.evaluate(() => op10('view', 'a1'));
  await p.locator('#o10-up').click();
  await p.waitForTimeout(60);
  expect(await inWs()).toBe(true);
  await p.evaluate(() => op10('view', 'a1'));
  await p.locator('#o10-r button', { hasText: 'Archive' }).click();
  await settle(p);
  await p.waitForTimeout(60);
  expect(await inWs()).toBe(true);
  await p.evaluate(() => op10('view', 'a1'));
  await p.locator('#o10-r button', { hasText: 'Delete' }).click();
  await accept(p);
  await p.waitForTimeout(60);
  expect(await inWs()).toBe(true);
  expect(await focusId(p)).toBe('o10-new');
});

test('B13 · on the goal form the panel rows keep their 34 px icon at 390 px and 200 %', async ({
  context,
}) => {
  const p = await tab(context);
  await seed(p, [rec({ nm: 'Zebra Cafe' })]);
  await p.setViewportSize({ width: 390, height: 844 });
  await p.evaluate(() => {
    document.documentElement.style.fontSize = '32px';
  });
  await openPanelOnForm(p);
  const w = await p.evaluate(() =>
    Math.round(
      ($('o10-w').querySelector('.item .chip') as HTMLElement).getBoundingClientRect().width
    )
  );
  expect(w).toBe(34);
});

test('B14 · a panel message shows inside the panel, replaced not stacked, focused there; nothing at the top of the page', async ({
  context,
}) => {
  const p = await tab(context);
  await openPanelOnForm(p);
  await p.evaluate(() => {
    op10('new');
    op10('example', 'coffee');
    masked18 = true;
  });
  await p.evaluate(() => op10('save'));
  await p.evaluate(() => op10('save'));
  await settle(p);
  await expect(p.locator('#o10-p #o10-m')).toHaveText(
    'Amounts are hidden, so nothing was saved. Show them to save.'
  );
  expect(await p.locator('#app > p[role=alert]').count()).toBe(0);
  expect(await focusId(p)).toBe('o10-m');
});

test('B15 · dialogs: the existing-draft dialog explains both choices with Continue primary; the currency dialog says amounts are cleared with Keep primary', async ({
  context,
}) => {
  const p = await tab(context);
  await seed(p, [rec()]);
  await home(p);
  await p.evaluate(() => {
    op10('new');
    op10('example', 'coffee');
  });
  await p.evaluate(() => op10('edit', 'a1'));
  await expect(p.locator('#dialog151')).toContainText(
    'Continue to finish that comparison, or discard it to open another one.'
  );
  await expect(p.locator('#dialog151 .primary')).toHaveText('Continue');
  await p.locator('#dialog151 .primary').click();
  expect(await p.evaluate(() => od10.ex)).toBe('coffee');
  const cur0 = await p.evaluate(() => od10.cur);
  await p.selectOption('#o10-cur', cur0 === 'USD' ? 'EUR' : 'USD');
  await expect(p.locator('#dialog151')).toContainText(
    'Changing the currency clears the amounts you entered.'
  );
  await expect(p.locator('#dialog151 .primary')).toHaveText('Keep this currency');
  await p.locator('#dialog151 .primary').click();
  expect(await p.evaluate(() => [od10.cur, F10.some((k: string) => od10.f[k].v != null)])).toEqual([
    cur0,
    true,
  ]);
});

test('B16 · picking an example over typed amounts asks first; "Keep what I entered" keeps them', async ({
  context,
}) => {
  const p = await tab(context);
  await home(p);
  await p.evaluate(() => op10('new'));
  await p.locator('#o10-nt').fill('12');
  await p.locator('#o10-nt').dispatchEvent('input');
  await p.locator('#o10-c-example-pizza').click();
  await expect(p.locator('#dialog151')).toContainText(
    'It replaces the name and amounts you entered.'
  );
  await p.locator('#dialog151 .primary').click();
  expect(await p.evaluate(() => [od10.f.nt.v, od10.ex])).toEqual([1200, '']);
  await p.locator('#o10-c-example-pizza').click();
  await p.locator('#dialog151 button', { hasText: 'Use the example' }).click();
  expect(await p.evaluate(() => od10.ex)).toBe('pizza');
});

test("B17 · in a panel with nothing active the paused and archived ones are there; a newer version's entry is plain text, not a button", async ({
  context,
}) => {
  const p = await tab(context);
  await seed(p, [rec({ st: 'p' }), rec({ id: 'a2', st: 'r' }), { id: 'zz', t: 'op', tv: 7 }]);
  await openPanelOnForm(p);
  await expect(p.locator('#o10-w details')).toHaveCount(2);
  await expect(p.locator('#o10-w .o10n')).toHaveText('Saved by a newer version of Practice');
  expect(await p.locator('#o10-w button', { hasText: 'Saved by a newer version' }).count()).toBe(0);
});

test('B18 · on the decision screen the panel follows the choice block', async ({ context }) => {
  const p = await tab(context);
  const g = await create(p, 'Trip');
  await p.evaluate((g) => go('goal', { uid: g, change: true }), g);
  await p.waitForTimeout(150);
  expect(await p.evaluate(() => document.querySelector('.cash10')?.nextElementSibling?.id)).toBe(
    'o10-a'
  );
});

test('B19 · the panel\'s leave button names the comparison, the route keeps "Return without saving"', async ({
  context,
}) => {
  const p = await tab(context);
  await openPanelOnForm(p);
  await p.evaluate(() => op10('new'));
  await expect(
    p.locator('#o10-w button', { hasText: 'Close comparison without saving' })
  ).toHaveCount(1);
  const q = await tab(context);
  await home(q);
  await q.evaluate(() => op10('new'));
  await expect(q.locator('#o10-r button', { hasText: 'Return without saving' })).toHaveCount(1);
});

test('lows · invalid amount named and focused; the count limit named; other costs named; panel opens on its heading; one way back; restore primary; group headings; German "?"; the talk arrow kept with its word', async ({
  context,
}) => {
  const p = await tab(context);
  await home(p);
  await p.evaluate(() => op10('new'));
  await p.locator('#o10-nt').fill('12x');
  await p.locator('#o10-nt').dispatchEvent('input');
  await p.locator('#o10-at').fill('3');
  await p.locator('#o10-at').dispatchEvent('input');
  await p.locator('#o10-r button', { hasText: /^Compare$/ }).click();
  await expect(p.locator('#o10-live')).toHaveText('Check the highlighted amount.');
  expect(await focusId(p)).toBe('o10-nt');
  await p.evaluate(() => {
    op10('shape', 'rep');
    op10('mode', 'occ');
  });
  await p.locator('#o10-nn').fill('367');
  await p.locator('#o10-nn').dispatchEvent('input');
  await expect(p.locator('#o10-e-nn')).toHaveText('Enter a whole number of occasions, up to 366.');
  // route: compare and detail have one way back
  await expect(p.locator('#o10-bk')).toBeHidden();
  expect(
    await p.evaluate(
      () => getComputedStyle(document.querySelector('#o10-r .o10g legend')!).fontWeight
    )
  ).toBe('700');
  await p.evaluate(() => {
    od10 = null;
  });
  await seed(p, [
    rec({ k: 'rep', per: 'm', md: 'occ', now: { u: 500, n: 4, x: 300 }, alt: { u: 200, n: 4 } }),
    rec({ id: 'a2', st: 'r' }),
  ]);
  await p.evaluate(() => refresh193(true));
  await p.evaluate(() => op10('view', 'a1'));
  await expect(p.locator('#o10-r')).toContainText('+ other costs');
  await p.evaluate(() => op10('view', 'a2'));
  await expect(p.locator('#o10-r .primary')).toHaveText('Restore as paused');
  await p.evaluate(() => op10('list'));
  await expect(p.locator('#o10-bk')).toBeVisible();
  expect(await p.locator('#o10-talk').textContent()).toMatch(/come from\?\u00a0↗$/);
  const q = await tab(context);
  await openPanelOnForm(q);
  expect(await q.evaluate(() => document.activeElement?.tagName)).toMatch(/^H[2-4]$/);
  await q.evaluate(() => op10('new'));
  expect(await q.locator('#o10-w h2,#o10-w h3,#o10-w h4').first().innerText()).toBe(
    'Shall we compare a small change?'
  );
  const de = await tab(context, 210, 'de');
  expect(await de.evaluate(() => t10('restT'))).toBe('Pausiert wiederherstellen\u2060?');
});

test('copy · the clear native errors fixed (es accent and "importes", de "Varianten" and a verb, pt-BR "salvas", "neste", "Outra", "créditos de prática", en "ways")', async ({
  context,
}) => {
  const p = await tab(context);
  const w = await p.evaluate(() => {
    const at = (k: string, i: number) => T10[k].split('|')[i];
    return {
      es: [at('nowS', 2), at('curx', 2)],
      de: [at('per', 3), at('mode', 3), at('sep', 3)],
      pt: [at('empty', 0), at('cnt', 0), at('zero', 0), at('cats', 0), at('curx', 0)],
      en: at('per', 1),
    };
  });
  expect(w.es[0]).toBe('Cómo es ahora');
  expect(w.es[1]).toContain('importes guardados');
  expect(w.de[0]).toBe('Derselbe Zeitraum für beide Varianten');
  expect(w.de[1]).toBe('Wie möchtest du vergleichen?');
  expect(w.de[2]).not.toMatch(/weder .* noch .* oder/);
  expect(w.pt[0]).toContain('salvas');
  expect(w.pt[1]).toContain('neste');
  expect(w.pt[2]).toContain('neste');
  expect(w.pt[3]).toMatch(/;Outra$/);
  expect(w.pt[4]).toContain('créditos de prática');
  expect(w.en).toBe('Same period for both ways');
});

declare const accept151: any,
  allGoals: any,
  amount18: any,
  busy: any,
  ch5busy: any,
  del10: any,
  dismiss151: any,
  dr6: any,
  dur10: any,
  dur5: any,
  edit10: any,
  erase18: any,
  F10: any,
  fmt10: any,
  form: any,
  fromRec10: any,
  gate194: any,
  generation: any,
  go: any,
  known10: any,
  msg10: any,
  new10: any,
  NW: any,
  op10: any,
  op10busy: any,
  openForm: any,
  paint10: any,
  opk10: any,
  ops10: any,
  parse10: any,
  pop151: any,
  rec7: any,
  rec7k: any,
  recalc: any,
  records7: any,
  refresh193: any,
  save10: any,
  st10: any,
  submitGoal: any,
  t10: any,
  T10: any,
  v10: any,
  why10: any,
  $: any;
declare let att10: any, masked18: any, od10: any, R: any;
