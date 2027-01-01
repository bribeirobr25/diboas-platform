import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { BrowserContext, Page } from '@playwright/test';
import { expect, test } from './harness';

/**
 * Plan P40 v2 with its §22 and §22a (increment 7, V20.10, step 18): Saving opportunities. The home in Profile, the
 * thin panel on five screens, the op1 record key with its own status and its own unreadable flag, beside the builds
 * that can still be open or redeployed (V20.9.1, V20.9, V20.8.1, V20.7, V20.5), rebuilt here from the published
 * program by undoing steps 18, 17, 16, 15, 14, 13 and 12 (byte for byte, checked first). Gate row `OPPORTUNITY-1`.
 */
const DIR = join(__dirname, '../public/practice-v20');
const APP = readdirSync(DIR).find((f) => /^app\.[0-9a-f]{16}\.js$/.test(f)) ?? '';
const PROGRAM = readFileSync(join(DIR, APP), 'utf8');
const PAGE = readFileSync(join(DIR, 'index.html'), 'utf8');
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
async function tab(ctx: BrowserContext, build: 210 | B = 210, lang = 'en') {
  const p = await ctx.newPage();
  const errs: string[] = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.addInitScript(NW_SRC);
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

test('the old builds rebuilt here are byte for byte V20.9.1, V20.9, V20.8.1, V20.7 and V20.5', () => {
  expect(sha(JS[2091])).toBe(P40.v2091.program);
  expect(sha(HTML[2091])).toBe(P40.v2091.page);
  expect(sha(JS[2090])).toBe(P391.v209.program);
  expect(sha(JS[2081])).toBe(P39.v2081.program);
  expect(sha(JS[207])).toBe(P38.v207.program);
  expect(sha(JS[205])).toBe(P35.v205.program);
});

const WORDS: Record<string, Record<string, string>> = {
  en: {
    pos: 'Possible difference',
    rh: 'Possibility (example, not balance)',
    saved: 'Possibility saved in this browser.',
    zero: "There's no difference in this example.",
    neg: 'The other way costs more in this example.',
    fill: 'Enter both amounts to compare. Zero counts as an amount.',
    restT: 'Restore as paused?',
    dirty: 'Discard changes?',
    keep: 'Keep editing',
    exist: "You have a comparison that isn't saved yet.",
    cont: 'Continue',
    discard: 'Discard',
    changed: 'This possibility was changed in another tab. Reopen it before making another change.',
    masked: 'Amounts are hidden, so nothing was saved. Show them to save.',
    sep: "This is a separate example. It doesn't change your goals, challenges or practice credits, and no real money is moved.",
  },
  'pt-BR': {
    pos: 'Diferença possível',
    rh: 'Possibilidade (exemplo, não saldo)',
    saved: 'Possibilidade salva neste navegador.',
    zero: 'Não há diferença neste exemplo.',
    neg: 'O outro jeito custa mais neste exemplo.',
    fill: 'Informe os dois valores para comparar. Zero também vale.',
    restT: 'Restaurar como pausada?',
    dirty: 'Descartar alterações?',
    keep: 'Continuar editando',
    exist: 'Você tem uma comparação que ainda não foi salva.',
    cont: 'Continuar',
    discard: 'Descartar',
    changed:
      'Esta possibilidade foi alterada em outra aba. Abra de novo antes de fazer outra alteração.',
    masked: 'Os valores estão ocultos, então nada foi salvo. Mostre-os para salvar.',
    sep: 'Este é um exemplo separado. Ele não altera suas metas, desafios nem créditos de prática, e nenhum dinheiro de verdade é movimentado.',
  },
  es: {
    pos: 'Diferencia posible',
    rh: 'Posibilidad (ejemplo, no saldo)',
    saved: 'Posibilidad guardada en este navegador.',
    zero: 'No hay diferencia en este ejemplo.',
    neg: 'La otra forma cuesta más en este ejemplo.',
    fill: 'Introduce los dos importes para comparar. El cero también cuenta.',
    restT: '¿Restaurar en pausa?',
    dirty: '¿Descartar cambios?',
    keep: 'Seguir editando',
    exist: 'Tienes una comparación que aún no se ha guardado.',
    cont: 'Continuar',
    discard: 'Descartar',
    changed:
      'Esta posibilidad se cambió en otra pestaña. Vuelve a abrirla antes de hacer otro cambio.',
    masked: 'Los importes están ocultos, así que no se guardó nada. Muéstralos para guardar.',
    sep: 'Este es un ejemplo aparte. No cambia tus metas, retos ni créditos de práctica, y no se mueve dinero real.',
  },
  de: {
    pos: 'Möglicher Unterschied',
    rh: 'Möglichkeit (Beispiel, kein Guthaben)',
    saved: 'Möglichkeit in diesem Browser gespeichert.',
    zero: 'In diesem Beispiel gibt es keinen Unterschied.',
    neg: 'Die andere Variante kostet in diesem Beispiel mehr.',
    fill: 'Gib beide Beträge ein, um zu vergleichen. Null zählt auch.',
    restT: 'Pausiert wiederherstellen\u2060?',
    dirty: 'Änderungen verwerfen?',
    keep: 'Weiter bearbeiten',
    exist: 'Du hast einen Vergleich, der noch nicht gespeichert ist.',
    cont: 'Weitermachen',
    discard: 'Verwerfen',
    changed:
      'Diese Möglichkeit wurde in einem anderen Tab geändert. Öffne sie erneut, bevor du etwas änderst.',
    masked:
      'Die Beträge sind ausgeblendet, deshalb wurde nichts gespeichert. Blende sie ein, um zu speichern.',
    sep: 'Das ist ein separates Beispiel. Es ändert weder deine Ziele noch Challenges oder Übungscredits. Es wird kein echtes Geld bewegt.',
  },
};

for (const lang of ['en', 'pt-BR', 'es', 'de']) {
  test(`home · ${lang} · compare, save, lifecycle and every message in its exact words (never "[object", never a placeholder)`, async ({
    context,
  }) => {
    const w = WORDS[lang];
    const p = await tab(context, 210, lang);
    await home(p);
    await clean(p);
    // defaults: one time, local currency, visible chips
    await p.evaluate(() => op10('new'));
    await expect(p.locator('#o10-r .filters button[aria-pressed="true"]')).toHaveCount(1);
    expect(await p.evaluate(() => od10.k + ':' + od10.cur)).toBe(
      'single:' + (await p.evaluate(() => local()))
    );
    await expect(p.locator('#o10-res')).toHaveText(w.fill);
    // zero and negative, typed in the page's own number format
    await p.locator('#o10-nt').fill('0');
    await p.locator('#o10-at').fill('0');
    await expect(p.locator('#o10-res')).toContainText(w.zero);
    await p.locator('#o10-nt').fill('10');
    await p.locator('#o10-at').fill('20');
    await expect(p.locator('#o10-res')).toContainText(w.neg);
    // Return without saving on a dirty draft asks first, Keep editing keeps it
    await p.evaluate(() => op10('nosave'));
    await expect(p.locator('#dialog151 h2')).toHaveText(w.dirty);
    await expect(p.locator('#dialog151 button').first()).toHaveText(w.keep);
    await p.locator('#dialog151 button').first().click();
    expect(await p.evaluate(() => od10.f.nt.v)).toBe(1000);
    // an example over typed amounts asks first (audit B16); using it: Repeatedly preselects Month, the result and the save
    await p.evaluate(() => op10('example', 'coffee'));
    await expect(p.locator('#dialog151')).toBeVisible();
    await p.locator('#dialog151 button:not(.primary)').click();
    expect(await p.evaluate(() => [od10.k, od10.per, od10.md])).toEqual(['rep', 'm', 'tot']);
    await expect(p.locator('#o10-res')).toContainText(w.rh);
    await expect(p.locator('#o10-res')).toContainText(w.pos);
    // one primary on the route compare view: Save
    await expect(p.locator('#o10-r button.primary')).toHaveCount(1);
    await p.locator('#o10-r button.primary').click();
    await settle(p);
    await expect(p.locator('#say192')).toHaveText(w.saved);
    const list = (await op1(p))!.list;
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({
      t: 'op',
      tv: 1,
      rev: 1,
      st: 'a',
      k: 'rep',
      per: 'm',
      md: 'tot',
    });
    expect(await p.evaluate(() => document.activeElement?.id)).toBe('o10-row-' + list[0].id);
    await clean(p);
    // the existing-draft prompt (Continue / Discard) when another comparison starts while a draft is open
    await p.evaluate((id) => op10('edit', id), list[0].id);
    await p.locator('#o10-nt').fill('1');
    await p.evaluate(() => op10('list'));
    await p.evaluate(() => op10('new'));
    await expect(p.locator('#dialog151 h2')).toHaveText(w.exist);
    // Continue is the primary (safe) choice, Discard the other (audit B15)
    await expect(p.locator('#dialog151 .primary')).toHaveText(w.cont);
    await expect(p.locator('#dialog151 button:not(.primary)')).toHaveText(w.discard);
    await p.locator('#dialog151 .primary').click();
    expect(await p.evaluate(() => [v10.view, od10.base])).toEqual(['cmp', 1]);
    await p.evaluate(() => {
      od10 = null;
      op10('view', known10()[0].id);
    });
    // archive does not confirm; restore asks with its own title; delete leaves an empty list, never removes the key
    await p.evaluate((id) => op10('st', id, 'r'), list[0].id);
    await settle(p);
    expect((await op1(p))!.list[0].st).toBe('r');
    await p.evaluate((id) => op10('restore', id), list[0].id);
    await expect(p.locator('#dialog151 h2')).toHaveText(w.restT);
    await accept(p);
    expect((await op1(p))!.list[0].st).toBe('p');
    await p.evaluate((id) => op10('del', id), list[0].id);
    await accept(p);
    expect((await op1(p))!.list).toEqual([]);
    // masked: the route is behind the mask; a save while masked is refused with its own words
    await p.evaluate(() => {
      op10('new');
      op10('example', 'subs');
      masked18 = true;
    });
    await p.evaluate(() => op10('save'));
    await settle(p);
    await expect(p.locator('#app [role=alert]').first()).toContainText(w.masked);
    // the home itself is behind the mask
    await p.evaluate(() => render(false));
    await expect(p.locator('#o10-r')).toHaveCount(0);
    expect((await op1(p))!.list).toEqual([]);
    await p.evaluate(() => {
      masked18 = false;
      render(false);
    });
    expect(p.errs).toEqual([]);
  });
}

test('changed elsewhere · an edit on a stale revision is refused with words that name the possibility', async ({
  context,
}) => {
  const a = await tab(context);
  await seed(a, [rec()]);
  const b = await tab(context);
  await home(a);
  await a.evaluate(() => op10('edit', 'a1'));
  await b.evaluate(async () => {
    const x = known10()[0];
    const d = fromRec10(x);
    d.nm = 'Other';
    await save10(edit10(x.id, x.rev, d));
  });
  await a.waitForTimeout(400);
  await a.locator('#o10-nt').fill('5');
  await a.evaluate(() => op10('save'));
  await settle(a);
  const alert = a.locator('#app [role=alert]').first();
  await expect(alert).toHaveText(WORDS.en.changed);
  await expect(alert).not.toContainText(/challenge/i);
  expect((await op1(a))!.list[0]).toMatchObject({ rev: 2, nm: 'Other' });
});

test('status per feature · an op1 save never clears a lost challenge state, and a ch1 save never clears lost opportunities', async ({
  context,
}) => {
  const p = await tab(context);
  // challenges lost: marker set, no ch1/rc1 key
  await p.evaluate(() => records7.save(() => ({ changes: { ch1: [] } })));
  await p.evaluate(() => records7.save(() => ({ changes: { ch1: null } })));
  await p.evaluate(() => localStorage.setItem(rec7k, '1'));
  await p.reload();
  await ready(p);
  expect(await p.evaluate(() => [rec7.lost, dur5()])).toEqual([true, 'unknown']);
  await seed(p, [rec()]);
  expect(await p.evaluate(() => [rec7.lost, rec7.status, dur5()])).toEqual([
    true,
    'unknown',
    'unknown',
  ]);
  await p.reload();
  await ready(p);
  expect(await p.evaluate(() => rec7.lost)).toBe(true);
});

test('status per feature · a ch1 save never clears lost opportunities; save10 refuses; Start fresh clears the marker only', async ({
  context,
}) => {
  const q = await tab(context);
  await q.evaluate(() => localStorage.setItem(opk10, '1'));
  await q.reload();
  await ready(q);
  expect(await q.evaluate(() => dur10())).toBe('lost');
  await q.evaluate(() => records7.save(() => ({ changes: { ch1: [] } })));
  expect(await q.evaluate(() => [dur10(), localStorage.getItem(opk10)])).toEqual(['lost', '1']);
  expect(await q.evaluate(() => save10(() => ({ changes: { op1: [] } })))).toBe('lost');
  await home(q);
  await expect(q.locator('#o10-r')).toContainText(
    "Your saved possibilities can't be found in this browser any more."
  );
  await q.evaluate(() => op10('fresh'));
  await q.waitForTimeout(300);
  expect(
    await q.evaluate(() => [dur10(), localStorage.getItem(opk10), JSON.stringify(rec7.vals.ch1)])
  ).toEqual(['durable', null, '[]']);
});

test('old builds · op1 alone never turns V20.9.1/V20.9 Challenges "unknown"; their writes keep op1 byte for byte; their erase clears it', async ({
  context,
}) => {
  await serveOld(context);
  const p = await tab(context);
  await seed(p, [rec(), rec({ id: 'n1', t: 'op', tv: 9 })]);
  const before = JSON.stringify(await op1(p));
  expect(await p.evaluate(() => localStorage.getItem(rec7k))).toBe(null);
  for (const b of [2091, 2090, 2081, 207, 205] as B[]) {
    const o = await tab(context, b);
    if (b >= 2081) expect(await o.evaluate(() => dur5()), String(b)).toBe('durable');
    await create(o, 'Old ' + b);
    if (b >= 207)
      await o.evaluate(() =>
        records7.save(() => ({ changes: { ch1: [{ id: 'made', ch01: 0 }] } }))
      );
    expect(JSON.stringify(await op1(o)), String(b)).toBe(before);
    expect(o.errs).toEqual([]);
    await o.close();
  }
  const o = await tab(context, 2091);
  await o
    .evaluate(() => serialize161(() => (job193.reset = crypto.randomUUID()), 'erase'))
    .catch(() => {});
  await o.waitForTimeout(2500);
  const d = await o.evaluate(() => NW.dump());
  expect(Object.keys(d)).toEqual(['epoch']);
});

test('isolation · a broken op1 (duplicate ids) never pauses a linked challenge payment; op1 writes are refused', async ({
  context,
}) => {
  const p = await tab(context);
  const goal = await create(p, 'Trip');
  const gen = await p.evaluate(() => generation);
  await p.evaluate(([gen, raw]) => NW.put('op1', { v: 1, gen, raw }), [
    gen,
    JSON.stringify([rec(), rec()]),
  ] as const);
  await p.evaluate(() => localStorage.setItem(opk10, '1'));
  await p.reload();
  await ready(p);
  expect(await p.evaluate(() => [rec7.bad10, rec7.damaged])).toEqual([true, []]);
  await p.locator('#nav22-challenges').click();
  await p.locator('#c5-start').click();
  await p.locator('summary', { hasText: 'Link to a goal' }).click();
  await p.locator(`.c5l button[data-click*="${goal}"]`).click();
  await p.locator('#c5t').fill('100');
  await p.locator('#c5s').fill('50');
  await p.locator('#c5-go').click();
  await settle(p);
  await p.locator('#c5q-0').click();
  await accept(p);
  expect(
    await p.evaluate(() =>
      (records7.read('rc1') ?? []).map((c: any) => records7.link(c, allGoals()))
    )
  ).toEqual(['creditable']);
  expect(await p.evaluate(() => allGoals()[0].events.filter((e: any) => e.x).length)).toBe(1);
  expect(await p.evaluate(() => records7.save(() => ({ changes: { op1: [] } })))).toBe('damaged10');
  expect(await p.evaluate(() => commit7(null, { op1: [] }))).toBe(false);
  await home(p);
  await expect(p.locator('#o10-r')).toContainText("Your saved possibilities couldn't be read.");
  await expect(p.locator('#o10-r')).toContainText('Compare a possibility');
});

test('panel · goal form: typing never touches the goal preview or its error; Back closes the panel, the form stays byte for byte; "← Saving opportunities" changes the panel only', async ({
  context,
}) => {
  const p = await tab(context);
  await seed(p, [rec()]);
  await p.evaluate(() => openForm(2));
  await p.locator('#label').fill('Lisbon');
  await p.locator('#amount').fill('3000');
  await p.evaluate(() => fieldError($('amount'), 'goal error'));
  const s0 = await formSnap(p);
  await p.evaluate(() => {
    (window as any).__m = 0;
    new MutationObserver((l) => ((window as any).__m += l.length)).observe($('preview'), {
      childList: true,
      subtree: true,
      characterData: true,
    });
  });
  const h0 = await p.evaluate(() => history.length);
  await p.locator('#o10-t').click();
  expect(await p.evaluate(() => history.length)).toBe(h0 + 1);
  await expect(p.locator('#o10-p')).toContainText(WORDS.en.sep);
  // the goal's Save stays the only primary on the screen (§22a)
  await expect(p.locator('#app button.primary')).toHaveCount(1);
  await expect(p.locator('#o10-p button.primary')).toHaveCount(0);
  await p.evaluate(() => op10('new'));
  // only the workspace repaints: the separation line and the return button stay; still no primary in the panel
  await expect(p.locator('#o10-p')).toContainText(WORDS.en.sep);
  await expect(p.locator('#o10-p > button')).toHaveText('Back to goal');
  await expect(p.locator('#o10-p button.primary')).toHaveCount(0);
  await p.locator('#o10-nt').pressSequentially('12x');
  await p.locator('#o10-at').pressSequentially('5');
  expect(await p.evaluate(() => (window as any).__m)).toBe(0);
  expect(await p.evaluate(() => $('o10-nt').getAttribute('aria-invalid'))).toBe('true');
  expect(await formSnap(p)).toBe(s0);
  // the workspace link changes the panel's view only (§22a)
  await p.locator('#o10-up').click();
  await expect(p.locator('#o10-w')).toContainText('Zebra Cafe');
  expect(await formSnap(p)).toBe(s0);
  // no lifecycle actions in the panel
  await p.evaluate(() => op10('view', 'a1'));
  await expect(p.locator('#o10-w')).not.toContainText(/Pause|Archive|Delete/);
  await p.goBack();
  await p.waitForTimeout(300);
  expect(await p.evaluate(() => [R.s, open10])).toEqual(['form', '']);
  expect(await formSnap(p)).toBe(s0);
  expect(await p.evaluate(() => od10?.f.nt.s)).toBe('12x');
  await p.goForward();
  await p.waitForTimeout(300);
  expect(await formSnap(p)).toBe(s0);
  // the emergency fund's edit form: the same panel, the same guarantees
  await p.evaluate(() => openForm(0));
  await p.locator('#amount').fill('1500');
  await p.evaluate(() => submitGoal());
  await p.waitForTimeout(300);
  const ef = await p.evaluate(() => allGoals().find((g: any) => g.k === 0)?.id);
  await p.evaluate((id) => openForm(0, id), ef);
  await expect(p.locator('#o10-a')).toBeVisible();
  const e0 = await formSnap(p);
  await p.locator('#o10-t').click();
  await p.evaluate(() => op10('new'));
  await p.locator('#o10-nt').pressSequentially('9');
  expect(await formSnap(p)).toBe(e0);
  await p.goBack();
  await p.waitForTimeout(300);
  expect(await p.evaluate(() => [R.s, open10])).toEqual(['form', '']);
  expect(await formSnap(p)).toBe(e0);
  // the 10% rule's forms carry no panel (its amount is decided on the decision screen)
  await p.evaluate(() => openForm(1));
  await expect(p.locator('#o10-a')).toHaveCount(0);
  expect(p.errs).toEqual([]);
});

for (const where of [
  'decision',
  'ch02 setup',
  'ch01 detail',
  'ch02 detail',
  'ch03 detail',
  'ch04 choose',
]) {
  test(`panel · ${where}: Back closes the panel and the screen stays byte for byte; a redraw keeps the panel and the draft`, async ({
    context,
  }) => {
    const p = await tab(context);
    const goal = await create(p, 'Trip');
    if (where === 'decision') await p.evaluate((g) => go('goal', { uid: g, change: true }), goal);
    if (where === 'ch02 setup') await p.evaluate(() => go('chset', { ty: 'ch02' }));
    if (where === 'ch01 detail') {
      await p.evaluate(() => go('chset', { ty: 'ch01' }));
      await p.locator('#c5-go').click();
      await settle(p);
    }
    if (where === 'ch02 detail' || where === 'ch03 detail') {
      await p.evaluate((ty) => go('chset', { ty }), where.slice(0, 4));
      await p.locator('#c6-go').click();
      await settle(p);
    }
    if (where === 'ch04 choose') {
      await p.evaluate(() => go('chset', { ty: 'ch04' }));
      await p.locator('#c6-go').click();
      await settle(p);
      await p.evaluate(() => ch5('mark6', R.run, 0, 1));
      await settle(p);
    }
    await p.waitForTimeout(150);
    await seed(p, [rec()]);
    await p.evaluate(() => render(false));
    const s0 = await screenSnap(p);
    expect(s0.length).toBeGreaterThan(2000);
    await p.locator('#o10-t').click();
    // the panel's headings sit one level below the screen's: h3 inside a CH-04 prompt, h2 elsewhere
    expect(await p.evaluate(() => $('o10-w').querySelector('h2,h3,h4')?.tagName)).toBe(
      where === 'ch04 choose' ? 'H3' : 'H2'
    );
    await p.evaluate(() => op10('new'));
    await p.locator('#o10-nt').fill('1234');
    await p.evaluate(() => render(false));
    await expect(p.locator('#o10-nt')).toHaveValue('1234');
    await p.goBack();
    await p.waitForTimeout(300);
    expect(await p.evaluate(() => open10)).toBe('');
    expect(await screenSnap(p)).toBe(s0);
    await p.goForward();
    await p.waitForTimeout(300);
    expect(await screenSnap(p)).toBe(s0);
    expect(p.errs).toEqual([]);
  });
}

test('panel · masked CH-04: only the mask message; no name or amount in the page or the accessibility tree', async ({
  context,
}) => {
  const p = await tab(context);
  await seed(p, [rec()]);
  await p.evaluate(() => go('chset', { ty: 'ch04' }));
  await p.locator('#c6-go').click();
  await settle(p);
  await p.evaluate(() => ch5('mark6', R.run, 0, 1));
  await settle(p);
  await p.locator('#o10-t').click();
  await p.evaluate(() => {
    masked18 = true;
    render(false);
  });
  const dom = await p.evaluate(() => document.body.innerHTML);
  const cdp = await context.newCDPSession(p);
  const ax = JSON.stringify(
    ((await cdp.send('Accessibility.getFullAXTree')) as any).nodes.map(
      (n: any) => n.name?.value || ''
    )
  );
  for (const leak of ['Zebra', '777', '111']) {
    expect(dom).not.toContain(leak);
    expect(ax).not.toContain(leak);
  }
});

test('panel · one aid open at a time with the calculator; history, sessionStorage and data-* hold no name or amount', async ({
  context,
}) => {
  const p = await tab(context);
  await seed(p, [rec()]);
  await p.evaluate(() => openForm(2));
  await p.locator('#open23').click();
  await p.waitForTimeout(450);
  await p.locator('#o10-t').click();
  expect(await p.evaluate(() => [$('panel23').hidden, !!open10])).toEqual([true, true]);
  await p.evaluate(() => toggle23('inflation-impact'));
  await p.waitForTimeout(150);
  expect(await p.evaluate(() => [$('panel23').hidden, !!open10])).toEqual([false, false]);
  await home(p);
  const scan = () =>
    p.evaluate(() =>
      JSON.stringify([
        history.state,
        Object.entries(sessionStorage),
        location.href,
        [...document.querySelectorAll('*')].flatMap((e) =>
          [...e.attributes].filter((a) => a.name.startsWith('data-')).map((a) => a.value)
        ),
      ])
    );
  // the list (rows) and the detail
  expect(await scan()).not.toMatch(/Zebra|777|111/);
  await p.evaluate(() => op10('view', 'a1'));
  const leak = await p.evaluate(() =>
    JSON.stringify([
      history.state,
      Object.entries(sessionStorage),
      location.href,
      [...document.querySelectorAll('*')].flatMap((e) =>
        [...e.attributes].filter((a) => a.name.startsWith('data-')).map((a) => a.value)
      ),
    ])
  );
  expect(leak).not.toMatch(/Zebra|777|111/);
  expect(JSON.stringify(await p.evaluate(() => history.state))).not.toContain('a1');
});

test('history · older builds land Home on an opps entry', async ({ context }) => {
  await serveOld(context);
  const p = await tab(context);
  await p.evaluate(() => go('opps'));
  const st = await p.evaluate(() => history.state);
  expect(st.s).toBe('opps');
  for (const b of [2091, 2090, 207, 205] as B[]) {
    const o = await tab(context, b);
    await o.evaluate((s) => history.replaceState(s, ''), st);
    await o.reload();
    await ready(o);
    expect(await o.evaluate(() => R.s), String(b)).toBe('home');
    expect(o.errs).toEqual([]);
    await o.close();
  }
});

test('accessible names · every button in the home and the panel has a plain name (CDP)', async ({
  context,
}) => {
  const p = await tab(context, 210, 'de');
  await seed(p, [rec()]);
  await home(p);
  await p.evaluate(() => {
    op10('new');
    op10('example', 'pizza');
  });
  const cdp = await context.newCDPSession(p);
  const nodes = ((await cdp.send('Accessibility.getFullAXTree')) as any).nodes.filter(
    (n: any) => n.role?.value === 'button' && !n.ignored
  );
  expect(nodes.length).toBeGreaterThan(8);
  for (const n of nodes) {
    expect(n.name?.value?.trim().length, JSON.stringify(n.name)).toBeGreaterThan(0);
    expect(n.name.value).not.toContain('\u00ad');
  }
});

test('session-only · compare works, Save is not offered, Compare is the primary, the volatile line is said', async ({
  context,
}) => {
  const p = await context.newPage();
  await p.addInitScript(() => {
    const no = () => {
      throw new Error('denied');
    };
    Storage.prototype.setItem = no;
    Storage.prototype.getItem = no;
  });
  await p.goto('/en');
  await p.waitForTimeout(1200);
  expect(await p.evaluate(() => volatile)).toBe(true);
  await p.evaluate(() => go('opps'));
  await p.evaluate(() => {
    op10('new');
    op10('example', 'pizza');
  });
  await expect(p.locator('#o10-res')).toContainText('Possible difference');
  await expect(p.locator('#o10-r button', { hasText: 'Save possibility' })).toHaveCount(0);
  await expect(p.locator('#o10-r button.primary')).toHaveText('Compare');
  await expect(p.locator('#o10-r')).toContainText("isn't allowing data to be stored");
});

// ---- Dot's plan review (docs #515 8225812871) ----
const UNKNOWN = (landed: boolean) =>
  `(()=>{const c0=commit7;window.__once=1;commit7=async function(raw,changes){if(window.__once&&Object.keys(changes).includes('op1')){window.__once=0;${landed ? 'await c0(raw,changes);' : ''}throw Object.assign(Error('slow'),{unknown:true})}return c0(raw,changes)}})()`;
for (const op of ['edit', 'status'] as const)
  for (const landed of [true, false])
    test(`unknown ${op} result · ${landed ? 'LANDED' : 'NOT LANDED'}, then another tab changes the same base revision: confirmed only by the exact stored record; the linked challenge is untouched`, async ({
      context,
    }) => {
      const a = await tab(context);
      const goal = await create(a, 'Trip');
      await seed(a, [rec()]);
      const goalsBefore = JSON.stringify(await a.evaluate(() => allGoals()));
      const b = await tab(context);
      await home(a);
      await a.evaluate((src) => eval(src), UNKNOWN(landed));
      if (op === 'edit') {
        await a.evaluate(() => op10('edit', 'a1'));
        await a.locator('#o10-nm').fill('Mine');
        await a.locator('#o10-nm').dispatchEvent('input');
        await a.evaluate(() => op10('save'));
      } else await a.evaluate(() => op10('st', 'a1', 'p'));
      await settle(a);
      expect(await a.evaluate(() => att10 && att10.id)).toBe('a1');
      if (op === 'edit') {
        // while it is unsettled, Save is not offered on that draft and the unknown line is said
        await expect(a.locator('#o10-r button', { hasText: 'Save possibility' })).toHaveCount(0);
        await expect(a.locator('#o10-r')).toContainText("We couldn't confirm the change.");
      }
      // the other tab writes at the same base revision (refused when our write landed)
      const res = await b.evaluate(async () => {
        await refresh193(true);
        const x = known10().find((z: any) => z.id === 'a1');
        const d = fromRec10(x);
        d.nm = 'Theirs';
        return save10(edit10('a1', 1, d));
      });
      expect(res).toBe(landed ? 'already' : 'saved');
      await a.evaluate(() => refresh193(true));
      await a.waitForTimeout(300);
      expect(await a.evaluate(() => att10)).toBe(null);
      const stored = (await op1(a))!.list[0];
      if (landed) {
        expect(stored).toMatchObject(op === 'edit' ? { rev: 2, nm: 'Mine' } : { rev: 2, st: 'p' });
        if (op === 'edit') expect(await a.evaluate(() => od10)).toBe(null);
        // once settled, the "couldn't confirm" message no longer stands beside the confirmation
        await expect(
          a.locator('#app [role=alert]', { hasText: "We couldn't confirm" })
        ).toHaveCount(0);
      } else {
        expect(stored).toMatchObject({ rev: 2, nm: 'Theirs', st: 'a' });
        await expect(a.locator('#app [role=alert]').first()).toHaveText(WORDS.en.changed);
        await expect(
          a.locator('#app [role=alert]', { hasText: "We couldn't confirm" })
        ).toHaveCount(0);
        if (op === 'edit') expect(await a.evaluate(() => od10?.nm)).toBe('Mine');
      }
      expect(JSON.stringify(await a.evaluate(() => allGoals()))).toBe(goalsBefore);
      expect(goal).not.toBe('');
    });

for (const kind of ['non-object entry', 'not a list'] as const)
  test(`isolation · op1 ${kind}: bad10, never rec7.damaged; a linked CH-03 contribution credits once`, async ({
    context,
  }) => {
    const p = await tab(context);
    await p.clock.install({ time: new Date(2027, 0, 10, 12) });
    await p.reload();
    await ready(p);
    const id = await create(p, 'Bike', '2000', '300');
    const gen = await p.evaluate(() => generation);
    await p.evaluate(([gen, raw]) => NW.put('op1', { v: 1, gen, raw }), [
      gen,
      kind === 'not a list' ? '{"a":1}' : '[1]',
    ] as const);
    await p.reload();
    await ready(p);
    expect(await p.evaluate(() => [rec7.bad10, rec7.damaged])).toEqual([true, []]);
    await p.locator('#nav22-challenges').click();
    await p.locator('#c6-start-ch03').click();
    await p.locator('summary', { hasText: 'Link to a goal' }).click();
    await p.locator(`.c5l button[data-click*="${id}"]`).click();
    await p.locator('#c6t').fill('300');
    await p.locator('#c6-go').click();
    await settle(p);
    await p.locator('#c6a').fill('25');
    await p.locator('#c6-rec').click();
    await accept(p);
    expect(
      await p.evaluate(() =>
        (records7.read('rc1') ?? []).map((c: any) => records7.link(c, allGoals()))
      )
    ).toEqual(['creditable']);
    expect(
      await p.evaluate(
        (id) =>
          allGoals()
            .find((g: any) => g.id === id)
            .events.filter((e: any) => e.x).length,
        id
      )
    ).toBe(1);
    expect(p.errs).toEqual([]);
  });

test('mask race · amounts hidden while a save waits for the lock: refused at commit, nothing written, the draft kept', async ({
  context,
}) => {
  const p = await tab(context);
  await home(p);
  await p.evaluate(() => {
    op10('new');
    op10('example', 'coffee');
  });
  await p.evaluate(() => {
    void op10('save');
    masked18 = true;
  });
  await settle(p);
  expect(await op1(p)).toBe(null);
  await expect(p.locator('#app [role=alert]').first()).toContainText(WORDS.en.masked);
  await p.evaluate(() => {
    masked18 = false;
    render(false);
  });
  expect(await p.evaluate(() => od10?.ex)).toBe('coffee');
});

test('stale erase · an old V20.9.1 tab erases while V20.10 holds a draft, an open panel and an unknown attempt; and the other way round', async ({
  context,
}) => {
  await serveOld(context);
  const n = await tab(context);
  await seed(n, [rec()]);
  await n.evaluate(() => go('chset', { ty: 'ch02' }));
  await n.locator('#o10-t').click();
  await n.evaluate(() => {
    op10('new');
    op10('field', 'nt', '42');
    att10 = { op: 'new', id: 'o-x', base: null, gen: generation, want: '{}' };
  });
  const o = await tab(context, 2091);
  await o.evaluate(() => erase18());
  await o.locator('#dialog151 .primary').click();
  await o.waitForTimeout(3000);
  await n.waitForTimeout(1500);
  expect(await n.evaluate(() => [od10, att10, open10])).toEqual([null, null, '']);
  expect(Object.keys(await n.evaluate(() => NW.dump()))).toEqual(['epoch']);
  // the other way round: V20.10 erases while V20.9.1 is open; nothing of the old generation is written afterwards
  await seed(n, [rec({ id: 'b2' })]);
  const o2 = await tab(context, 2091);
  await create(o2, 'Old');
  await n.evaluate(() => erase18());
  await n.locator('#dialog151 .primary').click();
  await n.waitForTimeout(3000);
  await o2.waitForTimeout(1500);
  const d = await n.evaluate(() => NW.dump());
  expect(d.op1).toBeUndefined();
  expect(await o2.evaluate(() => generation)).toBe(await n.evaluate(() => generation));
});

test('talk link · the live talk in the page language, a new tab, no query, a name that says so', async ({
  context,
}) => {
  for (const [lang, name] of [
    ['en', 'Talk: Where could this money come from? (opens in a new tab)'],
    ['pt-BR', 'Conversa: De onde pode vir esse dinheiro? (abre em uma nova aba)'],
    ['es', 'Charla: ¿De dónde podría salir ese dinero? (se abre en una pestaña nueva)'],
    ['de', 'Gespräch: Woher könnte das Geld kommen? (öffnet sich in einem neuen Tab)'],
  ]) {
    const p = await tab(context, 210, lang);
    await home(p);
    const a = p.locator('#o10-talk');
    await expect(a).toHaveAttribute(
      'href',
      `https://diboas.com/${lang}/learn/where-saving-can-come-from`
    );
    await expect(a).toHaveAttribute('target', '_blank');
    await expect(a).toHaveAttribute('rel', 'noopener noreferrer');
    await expect(a).toHaveAttribute('aria-label', name);
    await expect(a).toHaveText(/↗$/);
    await p.close();
  }
});

declare const volatile: any,
  refresh193: any,
  erase18: any,
  gate194: any,
  pop151: any,
  dismiss151: any,
  openForm: any,
  $: any,
  recalc: any,
  allGoals: any,
  submitGoal: any,
  records7: any,
  NW: any,
  go: any,
  render: any,
  generation: any,
  ch5: any,
  ch5busy: any,
  busy: any,
  op10busy: any,
  dr6: any,
  rec7: any,
  rec7k: any,
  opk10: any,
  dur5: any,
  dur10: any,
  save10: any,
  edit10: any,
  fromRec10: any,
  known10: any,
  local: any,
  op10: any,
  open10: any,
  v10: any,
  fieldError: any,
  form: any,
  toggle23: any,
  commit7: any,
  serialize161: any,
  job193: any;
declare let R: any, masked18: any, od10: any, att10: any;
