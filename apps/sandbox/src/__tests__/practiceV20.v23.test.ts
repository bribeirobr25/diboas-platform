import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';

/**
 * V23 (step 22, plan P42 v2, increment 9, #470): the ex1 record, the arithmetic and the builders, run outside the page;
 * the fixture that gives V22.1 back. Browser behaviour (journey, list, Goals note, guard, masking, old builds, Dot's
 * D1–D4) is in e2e/practice-v23.spec.ts.
 */
const DIR = join(__dirname, '../../public/practice-v20');
const APP = readdirSync(DIR).find((f) => /^app\.[0-9a-f]{16}\.js$/.test(f)) ?? '';
const program = readFileSync(join(DIR, APP), 'utf8');
const page = readFileSync(join(DIR, 'index.html'), 'utf8');
const V23 = JSON.parse(readFileSync(join(__dirname, 'practiceV20.v23.json'), 'utf8')) as {
  v221: { program: string; page: string };
  page: [string, string][];
  program: [string, string][];
};
/** V23.1 step 23 (plan P44): each pair is [published text, V23 text]; undone before V23's own pairs. */
const V24 = JSON.parse(readFileSync(join(__dirname, 'practiceV20.v24.json'), 'utf8')) as {
  page: [string, string][];
  program: [string, string][];
};
const V231 = JSON.parse(readFileSync(join(__dirname, 'practiceV20.v231.json'), 'utf8')) as {
  v23: { program: string; page: string };
  page: [string, string][];
  program: [string, string][];
};
const sha = (t: string) => createHash('sha256').update(t).digest('hex');
const undo = (text: string, pairs: [string, string][]) =>
  pairs.reduce((p, [now, was]) => {
    expect(p.split(now).length - 1, was.slice(0, 60)).toBe(1);
    return p.replace(now, () => was);
  }, text);
const code = program
  .split('\n')
  .filter((l) => l.length < 50_000)
  .join('\n');
const between = (a: string, z: string) => {
  const i = code.indexOf(a);
  const j = code.indexOf(z, i);
  expect(i, a).toBeGreaterThan(-1);
  expect(j, z).toBeGreaterThan(i);
  return code.slice(i, j);
};
const fnText = (name: string) => {
  const i = code.indexOf(`function ${name}(`);
  expect(i, name).toBeGreaterThan(-1);
  return code.slice(i, code.indexOf('\n}\n', i) + 2);
};
const CODES = [
  ...new Set([...program.matchAll(/"localReferenceCurrency":"([A-Z]{3})"/g)].map((m) => m[1])),
];

/** The V23 core outside the page, with the program's own parse18, amount18, fmt10, int10, MAX10 and op10shape. */
function core(
  vals: unknown[] | undefined = [],
  o: { masked?: boolean; dur?: string; bad?: boolean } = {}
) {
  const src = [
    `var L='en',masked18=${!!o.masked},volatile=${o.dur === 'session'},ro7=${o.dur === 'readonly'},generation='g1',busy=false;`,
    `const codes=${JSON.stringify(CODES)},local=()=>'BRL',pref={c:'BRL'},limited194=()=>${o.dur === 'limited'},hash193=s=>String(s.length),render=()=>{},db=()=>[],unknown5=()=>'unknown',R={s:'home'};`,
    `var rec7={vals:{${vals ? 'ex1:' + JSON.stringify(vals) : ''}},bad22:${!!o.bad},st22:'durable',bad10:false,st10:'durable'};`,
    "var msg193={still:'|still',readonly:'|readonly',limited:'|limited',busy:'|busy',nosave:'|nosave'};const t=s=>s.split('|')[1]??s,esc=s=>String(s),$=()=>null,go=()=>{},say192=()=>{},warn161=()=>{};",
    'var saved=[];const records7={save:async b=>{const out=b([],JSON.parse(JSON.stringify(rec7.vals)));if(!out)return "already";saved.push(out);rec7.vals={...rec7.vals,...out.changes};return "saved"}};',
    fnText('parse18'),
    'const ' +
      (/amount=n=>n\?\(n\/100\)\.toLocaleString\(L,\{useGrouping:false\}\):''/.exec(code)?.[0] ??
        'amount=null') +
      ';',
    /amount18=n=>[^,]*,/
      .exec(code)?.[0]
      .replace('amount18=', 'const amount18=')
      .replace(/,$/, ';') ?? '',
    between(
      '// ---- V20.10 saving opportunities: records, arithmetic and builders',
      '// ---- V23 explorations (P42)'
    ),
    between('// ---- V23 explorations (P42)', 'function read7(r){'),
  ].join('\n');
  const scope: Record<string, any> = { crypto: globalThis.crypto, console };
  runInNewContext(
    src +
      ';globalThis.API={settle22,setX:v=>{x22=v},getX:()=>x22,setAtt:v=>{att22=v},msg:()=>msg22v,ex22rec,calc22,add22,edit22,st22,del22,save22,toRec22,check22,blank22,fromRec22,note22ok,same22,why:()=>why22,saved:()=>saved,rec:()=>rec7,setMasked:m=>{masked18=m}}',
    scope
  );
  return scope.API as Record<string, any>;
}
const rec = (x: Record<string, unknown> = {}) => ({
  id: 'x-1',
  t: 'ex',
  tv: 1,
  rev: 1,
  st: 's',
  at0: 1,
  at1: 1,
  rc: 'got',
  cur: 'BRL',
  a: { q: 'known', v: 2_000_000 },
  mo: { q: 'yes', m: 100_000, n: 12 },
  rs: { q: 'some', tg: 500_000, held: 200_000, al: { q: 'yes', v: 300_000 } },
  ...x,
});

describe('V23 (step 22) on V22.1', () => {
  it('step 22 undoes to the released V22.1 byte for byte (program and page)', () => {
    expect(sha(undo(program, [...V24.program, ...V231.program, ...V23.program]))).toBe(
      V23.v221.program
    );
    expect(
      sha(
        undo(page, [...V24.page, ...V231.page, ...V23.page]).replace(
          `/practice-v20/${APP}`,
          '/practice-v20/app.7e7124ce26e49c7b.js'
        )
      )
    ).toBe(V23.v221.page);
    expect(readFileSync(join(__dirname, 'practiceV20.v23.json'), 'utf8')).toBe(
      JSON.stringify(V23, null, 2) + '\n'
    );
  });

  it('should carry build 213, add ex1 to the record keys with its own flags, add one action (ex22) and never raise need', () => {
    expect(code).toContain('const build7=213,');
    expect(code).toContain("keys7=['ch1','rc1','op1','ex1']");
    expect(code).toContain(
      "if(k==='ex1'){if(!op10shape(d)){rec7.bad22=true;continue}}else if(k==='op1')"
    );
    expect(code).toContain("||keys.includes('ex1')&&rec7.bad22)return false;");
    expect(code).toContain(
      "if(rec7.lost22&&Object.hasOwn(changes,'ex1'))return 'lost';if(rec7.bad22&&Object.hasOwn(changes,'ex1'))return 'damaged22';"
    );
    expect(code).not.toMatch(/put\([^)]*,\s*'need'\)/);
    const listed = (src: string) => {
      const start = src.lastIndexOf('// Buttons. The security policy');
      return [...src.slice(start).matchAll(/^ {4}(\w+): \(\.\.\.a\)/gm)].map((m) => m[1]);
    };
    const old = undo(program, [...V24.program, ...V231.program, ...V23.program]);
    expect(listed(program).filter((n) => !listed(old).includes(n))).toEqual(['ex22']);
  });

  it('should accept only exact field sets per answer (ex22rec)', () => {
    const A = core();
    expect(A.ex22rec(rec())).toBe(true);
    for (const [why, x] of [
      ['zero amount', rec({ a: { q: 'known', v: 0 } })],
      ['unknown with a value', rec({ a: { q: 'unk', v: 5 } })],
      ['months 0', rec({ mo: { q: 'yes', m: 100, n: 0 } })],
      ['months 121', rec({ mo: { q: 'yes', m: 100, n: 121 } })],
      ['stale monthly under no', rec({ mo: { q: 'no', m: 100 } })],
      ['held under none', rec({ rs: { q: 'none', held: 1, al: { q: 'no' } } })],
      ['target under enough', rec({ rs: { q: 'enough', tg: 1, al: { q: 'no' } } })],
      ['enough with an earmark', rec({ rs: { q: 'enough', al: { q: 'yes', v: 1 } } })],
      ['a date for just exploring', rec({ rc: 'try', dt: '2026-12-01' })],
      ['an impossible date', rec({ dt: '2026-02-30' })],
      ['CLP with cents', rec({ cur: 'CLP', a: { q: 'known', v: 150 } })],
      ['an unknown currency', rec({ cur: 'XXX' })],
      ['a future type version', rec({ tv: 2 })],
      ['a long name', rec({ nm: 'x'.repeat(61) })],
    ] as const)
      expect(A.ex22rec(x), why).toBe(false);
  });

  it('should compute U = A − M×N − R exactly, with unknown never becoming zero (#470 W6, review A4)', () => {
    const A = core();
    expect(A.calc22(rec())).toMatchObject({
      A: 2_000_000,
      B: 1_200_000,
      R: 300_000,
      U: 500_000,
      gap: 300_000,
      needs: false,
    });
    expect(A.calc22(rec({ rs: { q: 'some', al: { q: 'yes', v: 800_000 } } }))).toMatchObject({
      U: 0,
      gap: null,
      needs: false,
    });
    expect(A.calc22(rec({ a: { q: 'known', v: 1_000_000 } }))).toMatchObject({
      U: -500_000,
      needs: true,
    });
    expect(A.calc22(rec({ a: { q: 'unk' } }))).toMatchObject({ A: null, U: null, needs: true });
    expect(A.calc22(rec({ mo: { q: 'unk' } }))).toMatchObject({ B: null, U: null });
    expect(A.calc22(rec({ rs: { q: 'none', tg: 400_000, al: { q: 'no' } } }))).toMatchObject({
      gap: 400_000,
      R: 0,
      U: 800_000,
    });
    expect(A.calc22(rec({ rs: { q: 'some', tg: 400_000, al: { q: 'unk' } } }))).toMatchObject({
      gap: null,
      R: null,
      U: null,
    });
    expect(
      A.calc22(rec({ rs: { q: 'some', tg: 500_000, held: 200_000, al: { q: 'yes', v: 400_000 } } }))
    ).toMatchObject({ over: true, needs: true });
    // the bound: the largest monthly × 120 months stays a safe integer
    expect(Number.isSafeInteger(99_999_999_999 * 120)).toBe(true);
  });

  it('should save once, treat a content-equal replay as saved, and refuse a stale or vanished target (Dot D1)', async () => {
    const A = core([]);
    const x = {
      id: 'x-9',
      rc: 'exp',
      cur: 'BRL',
      a: { q: 'est', v: 100_000 },
      mo: { q: 'no' },
      rs: { q: 'unk', al: { q: 'unk' } },
    };
    expect(await A.save22(A.add22(x))).toBe('saved');
    expect(A.rec().vals.ex1).toHaveLength(1);
    expect(await A.save22(A.add22(x))).toBe('already');
    expect(A.why()).toBe('same');
    expect(await A.save22(A.add22({ ...x, a: { q: 'est', v: 5 } }))).toBe('already');
    expect(A.why()).toBe('changed');
    expect(A.rec().vals.ex1).toHaveLength(1);
    const r1 = A.rec().vals.ex1[0];
    expect(await A.save22(A.edit22(r1.id, 1, { ...x, a: { q: 'known', v: 200_000 } }))).toBe(
      'saved'
    );
    expect(await A.save22(A.edit22(r1.id, 1, { ...x, a: { q: 'known', v: 300_000 } }))).toBe(
      'already'
    );
    expect(A.why()).toBe('changed');
    expect(await A.save22(A.del22(r1.id, 2))).toBe('saved');
    expect(A.rec().vals.ex1).toEqual([]);
    // an edit or delete replayed after the delete never recreates it
    expect(await A.save22(A.edit22(r1.id, 2, x))).toBe('already');
    expect(A.why()).toBe('gone');
    expect(await A.save22(A.st22(r1.id, 2, 'r'))).toBe('already');
    expect(A.rec().vals.ex1).toEqual([]);
  });

  it('should keep unknown, future or duplicate rows untouched (fail-closed delete and edit)', async () => {
    const future = { id: 'x-1', t: 'ex', tv: 2, rev: 1, st: 's', at0: 1, at1: 1 };
    const A = core([future]);
    expect(await A.save22(A.del22('x-1', 1))).toBe('already');
    expect(A.why()).toBe('changed');
    expect(await A.save22(A.edit22('x-1', 1, rec()))).toBe('already');
    expect(A.rec().vals.ex1).toEqual([future]);
    const B = core([rec()], { bad: true });
    expect(await B.save22(B.del22('x-1', 1))).toBe('damaged22');
    const M = core([rec()], { masked: true });
    expect(await M.save22(M.del22('x-1', 1))).toBe('already');
    expect(M.why()).toBe('masked');
    for (const dur of ['session', 'readonly', 'limited'])
      expect(await core([rec()], { dur }).save22(core([rec()], { dur }).del22('x-1', 1)), dur).toBe(
        dur
      );
  });

  it('should close a landed draft, give an unconfirmed new draft a fresh id, and say "not saved" when untouched (audits A2, A4, B4)', () => {
    const A = core([rec()]);
    A.setX({ id: 'x-1', base: null, dirty: true });
    A.setAtt({ op: 'new', id: 'x-1', want: JSON.stringify(rec()), gen: 'g1' });
    expect(A.settle22()).toBe(true);
    expect(A.getX()).toBeNull();
    expect(A.msg()).toBe('Saved on this browser.');
    const B = core([]);
    B.setX({ id: 'x-2', base: null, dirty: true });
    B.setAtt({ op: 'new', id: 'x-2', want: '{}', gen: 'g1' });
    B.settle22();
    expect(B.getX().id).not.toBe('x-2');
    expect(B.msg()).toBe('Not saved. You can save again.');
    const C = core([rec({ rev: 3 })]);
    C.setX({ id: 'x-1', base: 3, dirty: true });
    C.setAtt({ op: 'edit', id: 'x-1', base: 3, want: '{}', gen: 'g1' });
    C.settle22();
    expect(C.getX()).not.toBeNull();
    expect(C.msg()).toBe('Not saved. You can save again.');
  });

  it('should show the Goals note only for a saved example with a resolved, non-negative remainder and a positive earmark', () => {
    const A = core();
    expect(A.note22ok(rec())).toBe(true);
    expect(A.note22ok(rec({ st: 'r' }))).toBe(false);
    expect(A.note22ok(rec({ rs: { q: 'some', al: { q: 'no' } } }))).toBe(false);
    expect(A.note22ok(rec({ a: { q: 'unk' } }))).toBe(false);
    expect(A.note22ok(rec({ a: { q: 'known', v: 1_000_000 } }))).toBe(false);
  });

  it('should turn a draft into its record with no hidden stale value after an answer changes (Dot D3)', () => {
    const A = core();
    const d = {
      ...A.blank22(),
      rc: 'got',
      aq: 'known',
      a: '20000',
      mq: 'no',
      m: '1000',
      n: '12',
      rq: 'enough',
      tg: '5000',
      held: '2000',
      lq: 'set',
      al: '3000',
    };
    const x = A.toRec22(d);
    expect(x.mo).toEqual({ q: 'no' });
    expect(x.rs).toEqual({ q: 'enough', al: { q: 'no' } });
    expect(A.check22({ ...d, aq: 'known', a: '0' }, 2).a).toBe(
      'Enter an amount greater than zero.'
    );
    expect(A.check22({ ...d, mq: 'yes', n: '0' }, 3).n).toBe('Enter between 1 and 120 months.');
    expect(
      A.check22(
        {
          ...d,
          mq: 'yes',
          m: '1000',
          n: '12',
          rq: 'some',
          tg: '',
          held: '',
          lq: 'set',
          al: '9000',
        },
        4,
        true
      ).al
    ).toMatch(/^That's more than is left in this example/);
  });
  it('Dot 8244215239 (1): an edit keeping its saved earmark may become over-allocated and is saved as Needs review; a new or changed earmark is refused at entry', () => {
    const A = core();
    const saved = rec({
      a: { q: 'known', v: 2_000_000 },
      rs: { q: 'none', al: { q: 'yes', v: 300_000 } },
    });
    const d = { ...A.fromRec22(saved), a: '13000' };
    expect(A.check22(d, 4, true).al).toBeUndefined();
    expect(Object.keys(A.check22(d, 5))).toEqual([]);
    expect(A.calc22(A.toRec22(d))).toMatchObject({ U: -200_000, needs: true });
    expect(A.note22ok({ ...saved, ...A.toRec22(d) })).toBe(false);
    expect(A.check22({ ...d, al: '3500' }, 4, true).al).toMatch(
      /^That's more than is left in this example/
    );
    expect(A.check22({ ...d, base: null }, 4, true).al).toMatch(
      /^That's more than is left in this example/
    );
  });

  it('Dot 8244215239 (2): a replayed first save never confirms an archived or edited row with the same content', async () => {
    const x = {
      id: 'x-1',
      rc: 'got',
      cur: 'BRL',
      a: { q: 'known', v: 2_000_000 },
      mo: { q: 'yes', m: 100_000, n: 12 },
      rs: { q: 'some', tg: 500_000, held: 200_000, al: { q: 'yes', v: 300_000 } },
    };
    for (const row of [rec({ st: 'r', rev: 2 }), rec({ rev: 2 })]) {
      const A = core([row]);
      expect(await A.save22(A.add22(x))).toBe('already');
      expect(A.why()).toBe('changed');
    }
    const B = core([rec()]);
    expect(await B.save22(B.add22(x))).toBe('already');
    expect(B.why()).toBe('same');
  });
});
