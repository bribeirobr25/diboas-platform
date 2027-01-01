import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';

/**
 * Plan P40 (increment 7, V20.10, step 18): Saving opportunities. The record key `op1`, its checks, the
 * arithmetic, the draft parser and the builders, run outside the page; the fixture that gives V20.9.1 back.
 * Browser behaviour (storage tail, panels, history, masking, old builds) is in e2e/practice-v20-opportunities.spec.ts.
 */
const DIR = join(__dirname, '../../public/practice-v20');
const APP = readdirSync(DIR).find((f) => /^app\.[0-9a-f]{16}\.js$/.test(f)) ?? '';
const program = readFileSync(join(DIR, APP), 'utf8');
const page = readFileSync(join(DIR, 'index.html'), 'utf8');
const P40 = JSON.parse(readFileSync(join(__dirname, 'practiceV20.p40.json'), 'utf8')) as {
  v2091: { program: string; page: string };
  page: [string, string][];
  program: [string, string][];
};
/** V21 step 19: each pair is [published text, V20.10 text]; undone first, so the V20.10 pairs below apply to V20.10. */
const V21 = JSON.parse(readFileSync(join(__dirname, 'practiceV20.v21.json'), 'utf8')) as {
  v2010: { program: string; page: string };
  page: [string, string][];
  program: [string, string][];
};
/** V22 step 20: each pair is [published text, V21 text]; undone first, so the V21 pairs below apply to V21. */
const V22 = JSON.parse(readFileSync(join(__dirname, 'practiceV20.v22.json'), 'utf8')) as {
  page: [string, string][];
  program: [string, string][];
};
/** V22.1 step 21: each pair is [published text, V22 text]; undone first, so the V22 pairs below apply to V22. */
const V221 = JSON.parse(readFileSync(join(__dirname, 'practiceV20.v221.json'), 'utf8')) as {
  page: [string, string][];
  program: [string, string][];
};
/** V23 step 22: each pair is [published text, V22.1 text]; undone first, so the V22.1 pairs below apply to V22.1. */
const V23 = JSON.parse(readFileSync(join(__dirname, 'practiceV20.v23.json'), 'utf8')) as {
  page: [string, string][];
  program: [string, string][];
};
/** V23.1 step 23 (plan P44): each pair is [published text, V23 text]; undone before V23's own pairs. */
const V24 = JSON.parse(readFileSync(join(__dirname, 'practiceV20.v24.json'), 'utf8')) as {
  page: [string, string][];
  program: [string, string][];
};
const V231 = JSON.parse(readFileSync(join(__dirname, 'practiceV20.v231.json'), 'utf8')) as {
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
const fnText = (name: string) => {
  const i = code.indexOf(`function ${name}(`);
  expect(i, name).toBeGreaterThan(-1);
  return code.slice(i, code.indexOf('\n}\n', i) + 2);
};
const between = (a: string, z: string) => {
  const i = code.indexOf(a);
  const j = code.indexOf(z, i);
  expect(i, a).toBeGreaterThan(-1);
  expect(j, z).toBeGreaterThan(i);
  return code.slice(i, j);
};
const CODES = [
  ...new Set([...program.matchAll(/"localReferenceCurrency":"([A-Z]{3})"/g)].map((m) => m[1])),
];

/** The V20.10 opportunity core outside the page, with the program's own parse18 and amount18. */
function core(o: { L?: string; masked?: boolean; dur?: string; vals?: unknown[] } = {}) {
  const src = [
    `var L=${JSON.stringify(o.L ?? 'en')},masked18=${!!o.masked},volatile=${o.dur === 'session'},ro7=${o.dur === 'readonly'},generation='g1';`,
    `const codes=${JSON.stringify(CODES)},local=()=>'BRL',limited194=()=>${o.dur === 'limited'},hash193=s=>String(s.length);`,
    `var rec7={vals:{${o.vals ? 'op1:' + JSON.stringify(o.vals) : ''}},bad10:${o.dur === 'damaged'},st10:${JSON.stringify(o.dur && !['session', 'readonly', 'limited', 'damaged'].includes(o.dur) ? o.dur : 'durable')}};`,
    "var warned=[],cleared=0,R={s:'goals'},msg193={still:'|still',readonly:'|readonly',limited:'|limited',busy:'|busy',nosave:'|nosave'};const $=()=>null,document={querySelectorAll:()=>({forEach:()=>{cleared++}})},say192=()=>{},warn161=m=>warned.push(m),t=s=>s.split('|')[1]??s,profileLabel=()=>'Profile';",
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
      'function read7(r){'
    ),
  ].join('\n');
  const scope: Record<string, any> = { crypto: globalThis.crypto, console };
  runInNewContext(
    src +
      ';globalThis.API={setWhy:w=>{why10=w},msg10:r=>msg10(r),setAtt:a=>{att10=a},att:()=>att10,want:()=>want10,od:()=>od10,setOd:d=>{od10=d},warned:()=>warned,op10shape,op10rec,calc10,side10,dur10,blank10,parse10,relang10,calcD10,scen10,fromRec10,new10,edit10,st10,del10,save10,settle10,ops10,known10,why:()=>why10,saved:()=>saved,rec:()=>rec7,setL:l=>{L=l},setMasked:m=>{masked18=m}}',
    scope
  );
  return scope.API as Record<string, any>;
}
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
  now: { t: 4500 },
  alt: { t: 1200 },
  ...x,
});

describe('P40 saving opportunities (step 18, V20.10)', () => {
  it('step 18 undoes to the released V20.9.1 byte for byte (program and page)', () => {
    expect(
      sha(
        undo(program, [
          ...V24.program,
          ...V231.program,
          ...V23.program,
          ...V221.program,
          ...V22.program,
          ...V21.program,
          ...P40.program,
        ])
      )
    ).toBe(P40.v2091.program);
    expect(
      sha(
        undo(page, [...V24.page, ...V231.page, ...V23.page, ...V221.page, ...P40.page]).replace(
          `/practice-v20/${APP}`,
          '/practice-v20/app.84df6abdaa9f77e6.js'
        )
      )
    ).toBe(P40.v2091.page);
    expect(readFileSync(join(__dirname, 'practiceV20.p40.json'), 'utf8')).toBe(
      JSON.stringify(P40, null, 2) + '\n'
    );
  });

  it('should carry build 210 (in the released V20.10; V21 carries 211), add op1 to the record keys, keep pf1 reserved and never raise the newer-build marker', () => {
    expect(
      undo(
        undo(program, [
          ...V24.program,
          ...V231.program,
          ...V23.program,
          ...V221.program,
          ...V22.program,
        ]),
        V21.program
      )
    ).toContain(
      "const build7=210,need7k=space+'need7',rec7k=space+'rec7',opk10=space+'opk10',keys7=['ch1','rc1','op1']"
    );
    expect(code).not.toMatch(/'pf1'/);
    expect(code).not.toMatch(/put\([^)]*,\s*'need'\)/);
  });

  it('should keep op1 out of rec7.damaged and leave link7, pay5 and pay6b exactly as V20.9.1 has them', () => {
    const old = undo(program, [
      ...V24.program,
      ...V231.program,
      ...V23.program,
      ...V221.program,
      ...V22.program,
      ...V21.program,
      ...P40.program,
    ]);
    for (const name of ['link7', 'reack7', 'pay6b', 'check6', 'again6'])
      if (old.includes(`function ${name}(`))
        expect(fnText(name), name).toBe(
          old.slice(
            old.indexOf(`function ${name}(`),
            old.indexOf('\n}\n', old.indexOf(`function ${name}(`)) + 2
          )
        );
    expect(code).toContain("if(k==='op1'){if(!op10shape(d)){rec7.bad10=true;continue}}else if(");
    expect(code).not.toMatch(/damaged\.push\('op1'\)/);
  });

  it('should resolve each feature only from its own keys in the commit tail, and never while it is lost', () => {
    expect(code).toContain(
      "if(wc&&!rec7.lost){rec7.status='durable';if(['ch1','rc1'].some(k=>rec7.vals[k]!==undefined))set194(rec7k,'1');else drop194(rec7k)}"
    );
    expect(code).toContain(
      "if(wo&&!rec7.lost10){rec7.st10='durable';if(rec7.vals.op1!==undefined)set194(opk10,'1');else drop194(opk10)}"
    );
    expect(code).not.toContain("rec7.residue=[];rec7.epoch=true;rec7.status='durable';");
    expect(code).toContain(
      "rec7.lost=!['ch1','rc1'].some(k=>r.x?.[k]!==undefined)&&vault.getItem(rec7k)!=null;"
    );
  });

  it('should tell a broken key (bad10) from a record it cannot read (read-only row)', () => {
    const A = core();
    expect(A.op10shape([rec(), rec({ id: 'b2' })])).toBe(true);
    for (const bad of [
      null,
      {},
      'x',
      [1],
      [{}],
      [{ id: '' }],
      [{ id: 'a b' }],
      [rec(), rec()],
      [[rec()]],
    ])
      expect(A.op10shape(bad), JSON.stringify(bad)).toBe(false);
    expect(A.op10rec(rec())).toBe(true);
    // out of range or another version: kept, read-only, never key damage
    for (const x of [
      rec({ tv: 2 }),
      rec({ t: 'xx' }),
      rec({ now: { t: 1e15 } }),
      rec({ cur: 'CLP', now: { t: 150 } }),
      rec({ k: 'rep', per: 'm', md: 'occ', now: { u: 1, n: 367 }, alt: { u: 1, n: 1 } }),
      rec({ nm: ' x' }),
      rec({ nm: 'a'.repeat(61) }),
      rec({ cat: 'cars' }),
      rec({ st: 'z' }),
      rec({ k: 'single', per: 'm' }),
    ])
      expect(A.op10rec(x), JSON.stringify(x)).toBe(false);
    expect(A.op10shape([rec({ tv: 2 }), rec({ id: 'b', t: 'xx' })])).toBe(true);
    // clock skew or a later build: at0 > at1 stays readable (§20 I2)
    expect(A.op10rec(rec({ at0: 9, at1: 3 }))).toBe(true);
    // unknown keys on a known record are allowed
    expect(A.op10rec(rec({ future: { a: 1 } }))).toBe(true);
  });

  it('should compute the §6.3 results exactly, with extras once per period and no period arithmetic', () => {
    const A = core();
    const R = (k: string, md: string, now: object, alt: object, cur = 'BRL') =>
      A.calc10(
        rec({
          k,
          per: k === 'rep' ? 'm' : undefined,
          md: k === 'rep' ? md : undefined,
          now,
          alt,
          cur,
        })
      );
    expect(R('rep', 'tot', { t: 20000 }, { t: 13000 })).toBe(7000);
    expect(R('rep', 'tot', { t: 8000 }, { t: 5500 }, 'USD')).toBe(2500);
    expect(R('rep', 'occ', { u: 7500, n: 4 }, { u: 3500, n: 4 })).toBe(16000);
    expect(R('rep', 'occ', { u: 7500, n: 5 }, { u: 3500, n: 5 })).toBe(20000);
    expect(R('rep', 'occ', { u: 6000, n: 4 }, { u: 2500, n: 4 })).toBe(14000);
    expect(R('rep', 'occ', { u: 2400, n: 4 }, { u: 800, n: 4 })).toBe(6400);
    expect(R('rep', 'occ', { u: 300, n: 2 }, { u: 0, n: 0, x: 1000 })).toBe(-400);
    expect(R('rep', 'occ', { u: 300, n: 4 }, { u: 0, n: 0, x: 1000 })).toBe(200);
    expect(R('rep', 'occ', { u: 500, n: 3, x: 200 }, { u: 200, n: 3, x: 100 })).toBe(1000);
    expect(R('rep', 'occ', { u: 101, n: 3 }, { u: 2, n: 3 })).toBe(297);
    expect(R('single', 'tot', { t: 4500 }, { t: 1200 })).toBe(3300);
    expect(R('single', 'tot', { t: 1000 }, { t: 2000 })).toBe(-1000);
    expect(R('rep', 'occ', { u: 2500000, n: 20 }, { u: 2500000, n: 10, x: 8000000 }, 'IDR')).toBe(
      17000000
    );
    // the largest inputs stay exact integers
    expect(
      Number.isSafeInteger(
        R('rep', 'occ', { u: 99999999999, n: 366, x: 99999999999 }, { u: 0, n: 0 })
      )
    ).toBe(true);
  });

  it('should check blank before parse18, keep zero, refuse what is not a number, and never change a number on a language switch', () => {
    for (const l of ['pt-BR', 'en', 'es', 'de']) {
      const A = core({ L: l });
      const dec = l === 'en' ? '.' : ',';
      expect(A.parse10('nt', '', 'BRL')).toEqual({ s: '', v: null, bad: false });
      expect(A.parse10('nt', '   ', 'BRL').v).toBe(null);
      expect(A.parse10('nt', '0', 'BRL')).toEqual({ s: '0', v: 0, bad: false });
      expect(A.parse10('nt', '-5', 'BRL').bad).toBe(true);
      expect(A.parse10('nt', '1' + dec + '5', 'CLP').bad).toBe(true);
      expect(A.parse10('nt', '999999999', 'IDR').v).toBe(99999999900);
      expect(A.parse10('nt', '1000000000', 'IDR').bad).toBe(true);
      expect(A.parse10('nn', '366', 'BRL').v).toBe(366);
      for (const s of ['367', '1.5', '1e2', '-1'])
        expect(A.parse10('nn', s, 'BRL').bad, s).toBe(true);
    }
    const A = core({ L: 'en' });
    const d = A.blank10('USD');
    d.f.nt = A.parse10('nt', '1,234.56', 'USD');
    d.f.at = A.parse10('at', '12x', 'USD');
    for (const l of ['de', 'pt-BR', 'es', 'en']) {
      A.setL(l);
      A.relang10(d);
      expect(d.f.nt.v).toBe(123456);
      expect(d.f.at).toMatchObject({ s: '12x', bad: true });
    }
  });

  it('should write op1 only, create once per draft id, compare revisions, and refuse while masked or not durable', async () => {
    const A = core();
    const d = A.blank10('BRL');
    d.f.nt = A.parse10('nt', '9', 'BRL');
    d.f.at = A.parse10('at', '1', 'BRL');
    expect(await A.save10(A.new10(d))).toBe('saved');
    expect(await A.save10(A.new10(d))).toBe('already');
    expect(A.ops10()).toHaveLength(1);
    for (const out of A.saved()) {
      expect(Object.keys(out.changes)).toEqual(['op1']);
      expect(out.raw).toBeUndefined();
    }
    const x = A.ops10()[0];
    const e = A.fromRec10(x);
    e.nm = 'Coffee';
    expect(await A.save10(A.edit10(x.id, x.rev, e))).toBe('saved');
    expect(A.ops10()[0]).toMatchObject({ rev: 2, nm: 'Coffee' });
    expect(await A.save10(A.edit10(x.id, 1, e))).toBe('already');
    expect(A.why()).toBe('changed');
    expect(await A.save10(A.st10(x.id, 2, 'r'))).toBe('saved');
    expect(await A.save10(A.edit10(x.id, 3, e))).toBe('already');
    expect(A.why()).toBe('ro');
    expect(await A.save10(A.st10(x.id, 3, 'a'))).toBe('already');
    expect(await A.save10(A.st10(x.id, 3, 'p'))).toBe('saved');
    expect(await A.save10(A.del10(x.id, 4))).toBe('saved');
    // the last delete leaves an empty list, never removes the key
    expect(A.rec().vals.op1).toEqual([]);
    A.setMasked(true);
    expect(await A.save10(A.new10(A.blank10('BRL')))).toBe('already');
    expect(A.why()).toBe('masked');
    for (const dur of ['lost', 'unknown', 'damaged', 'readonly', 'limited', 'session']) {
      const B = core({ dur });
      expect(await B.save10(B.new10(d)), dur).not.toBe('saved');
      expect(B.saved(), dur).toHaveLength(0);
    }
  });

  it('should keep unknown keys and unknown entries through every builder, and count every entry toward the cap', async () => {
    const A = core({ vals: [rec({ future: 7 }), { id: 'n1', t: 'op', tv: 9 }] });
    const d = A.fromRec10(A.ops10()[0]);
    d.k = 'rep';
    d.md = 'occ';
    d.f.nu = A.parse10('nu', '3', 'BRL');
    d.f.nn = A.parse10('nn', '2', 'BRL');
    d.f.au = A.parse10('au', '1', 'BRL');
    d.f.an = A.parse10('an', '2', 'BRL');
    expect(await A.save10(A.edit10('a1', 1, d))).toBe('saved');
    const [x, n] = A.ops10();
    expect(x).toMatchObject({ future: 7, k: 'rep', md: 'occ', now: { u: 300, n: 2 } });
    expect(x.now.t).toBeUndefined();
    expect(n).toEqual({ id: 'n1', t: 'op', tv: 9 });
    const many = core({
      vals: [...Array.from({ length: 99 }, (_, i) => rec({ id: 'k' + i })), { id: 'n', t: 'xx' }],
    });
    const e = many.blank10('BRL');
    e.f.nt = many.parse10('nt', '1', 'BRL');
    e.f.at = many.parse10('at', '1', 'BRL');
    expect(await many.save10(many.new10(e))).toBe('already');
    expect(many.why()).toBe('cap');
  });
});

describe('P40 the home in Profile (step 18, batch 2)', () => {
  it('should add exactly one action to the closed list: op10', () => {
    const listed = (src: string) => {
      const start = src.lastIndexOf('// Buttons. The security policy');
      return [...src.slice(start).matchAll(/^ {4}(\w+): \(\.\.\.a\)/gm)].map((m) => m[1]);
    };
    // compared between V20.10 (V22 and V21 undone) and V20.9.1; V22 adds read20 on its own (practiceV20.v22.test.ts)
    const v2010 = undo(program, [
      ...V24.program,
      ...V231.program,
      ...V23.program,
      ...V221.program,
      ...V22.program,
      ...V21.program,
    ]);
    const old = undo(v2010, P40.program);
    expect(listed(v2010).filter((n) => !listed(old).includes(n))).toEqual(['op10']);
    expect(listed(old).filter((n) => !listed(v2010).includes(n))).toEqual([]);
  });

  it('should name saving opportunities in the erase dialog in four languages', () => {
    for (const w of [
      'planos, desafios, oportunidades de economia,',
      'plans, challenges, saving opportunities,',
      'planes, retos, oportunidades de ahorro,',
      'Pläne, Challenges, Möglichkeiten zum Sparen,',
    ])
      expect(code).toContain(w);
  });

  it('should keep the home behind the mask, outside the five tabs, and drop any goal id on the way in', () => {
    // V22.1's own code (V23 undone): V23 extends these lists with its own routes (practiceV20.v23.test.ts)
    const code = undo(program, [...V24.program, ...V231.program, ...V23.program])
      .split('\n')
      .filter((l) => l.length < 50_000)
      .join('\n');
    expect(code).toContain("['chset','chrun','chsum'].includes(R.s)&&!four5()||R.s==='opps')");
    expect(code).toContain('wealth:4,opps:-1})[R.s]');
    expect(code).toContain(
      "['home','goals','prefs','challenges','chset','chrun','chsum','opps'].includes(s)"
    );
    expect(code).toContain('chsum:chSum5,opps:opps10}');
  });

  it('should never show an opportunity amount in credits, and never write a name or an amount into a data-* attribute', () => {
    const block = between('// ---- V20.10 words', '// a fresh read settles an unknown attempt');
    expect(block).not.toMatch(/\bcash\(|credits4\(/);
    // actions carry ids and field keys only; values are read from the element at dispatch
    for (const m of block.matchAll(/data-(?:input|change)="'\+esc\("([^"]*)"\)/g))
      expect(m[1]).toMatch(/this\.value\)$/);
  });
});

describe('P40 copy (step 18)', () => {
  const block = between('// ---- V20.10 saving opportunities: records', 'function read7(r){');
  const literals = (c: string) => [
    ...new Set(
      [...c.matchAll(/'((?:[^'\\\n]|\\.)*)'/g)]
        .map((m) => m[1].replace(/\\'/g, "'"))
        .filter((x) => x.split('|').length === 4 && /[a-z]{3}/i.test(x))
    ),
  ];
  it("should carry no funding incentive in any four-locale literal of the opportunities (CI-N2's own patterns), and catch one planted", () => {
    const ts = readFileSync(join(__dirname, 'ciN2NoFundingIncentive.test.ts'), 'utf8');
    const src = ts
      .slice(ts.indexOf('const YOU_EARNED'), ts.indexOf('const RULES'))
      .replace(/const CATALOGUE[\s\S]*?\}\)\);/, '')
      .replace(/: ReadonlyArray<[^=]*=/, ' =');
    const mod = runInNewContext(`${src};({YOU_EARNED,INCENTIVE_FRAMING})`, {}) as {
      YOU_EARNED: RegExp;
      INCENTIVE_FRAMING: [string, RegExp, string][];
    };
    const pats = [
      ['earned', mod.YOU_EARNED] as const,
      ...mod.INCENTIVE_FRAMING.map(([n, rx]) => [n, rx] as const),
    ];
    const scan = (lits: string[]) =>
      lits.flatMap((x) =>
        x
          .split('|')
          .flatMap((s) =>
            pats.filter(([, rx]) => new RegExp(rx.source, 'i').test(s)).map(([n]) => n + ': ' + s)
          )
      );
    const lits = literals(block);
    expect(lits.length).toBeGreaterThan(80);
    expect(scan(lits)).toEqual([]);
    const planted = block.replace(
      'Possible difference|',
      'You earned a bonus! Invite your friends|'
    );
    expect(planted).not.toBe(block);
    expect(scan(literals(planted)).map((h) => h.split(':')[0])).toEqual(
      expect.arrayContaining(['earned', 'reward / bonus / prize framing', 'referral framing'])
    );
  });

  it('should use the approved title word for word in four languages, and give every other line its four languages', () => {
    expect(block).toContain(
      "title:'De onde pode vir esse dinheiro?|Where could this money come from?|¿De dónde podría salir ese dinero?|Woher könnte das Geld kommen?'"
    );
    for (const x of literals(block))
      for (const part of x.split('|')) expect(part.trim().length, x).toBeGreaterThan(0);
    // no stablecoin earning or yield wording anywhere in the new lines
    expect(block).not.toMatch(/stablecoin|yield|rendimento|rendimiento|Rendite/i);
  });
});

describe('P40 an unknown result is settled by what is stored, never by a revision alone (Dot, docs #515 8225812871 item 1)', () => {
  const setup = async (op: 'edit' | 'st') => {
    const A = core({ vals: [rec()] });
    const x = A.ops10()[0];
    const d = A.fromRec10(x);
    d.nm = 'Mine';
    // the write that came back "unknown": the builder ran and named the record it meant to write
    const out =
      op === 'edit'
        ? A.edit10(x.id, 1, d)([], { op1: [x] })
        : A.st10(x.id, 1, 'p')([], { op1: [x] });
    A.setAtt({ op, id: x.id, base: 1, gen: 'g1', want: A.want() });
    A.setOd(d);
    return { A, x, out };
  };
  for (const op of ['edit', 'st'] as const) {
    it(`${op} · LANDED: the exact record is stored → confirmed, the draft leaves`, async () => {
      const { A, out } = await setup(op);
      A.rec().vals.op1 = out.changes.op1;
      A.settle10();
      expect(A.att()).toBe(null);
      expect(A.warned()).toEqual([]);
      if (op === 'edit') expect(A.od()).toBe(null);
    });
    it(`${op} · NOT LANDED, another tab changed the same base revision → never confirmed, said as another tab's change, the draft stays`, async () => {
      const { A, x } = await setup(op);
      A.rec().vals.op1 = [{ ...x, rev: 2, nm: 'Theirs', at1: 5 }];
      A.settle10();
      expect(A.att()).toBe(null);
      expect(A.warned()).toEqual([
        'This possibility was changed in another tab. Reopen it before making another change.',
      ]);
      expect(A.od()?.nm).toBe('Mine');
    });
    it(`${op} · NOT LANDED, nobody changed it → no claim, the draft stays for another try`, async () => {
      const { A, x } = await setup(op);
      A.rec().vals.op1 = [x];
      A.settle10();
      expect([A.att(), A.warned(), A.od()?.nm]).toEqual([null, [], 'Mine']);
    });
  }
  it('new · landed only when the exact record is there; absent means try again', async () => {
    const A = core();
    const d = A.blank10('BRL');
    d.f.nt = A.parse10('nt', '9', 'BRL');
    d.f.at = A.parse10('at', '1', 'BRL');
    const out = A.new10(d)([], {});
    A.setAtt({ op: 'new', id: d.id, base: null, gen: 'g1', want: A.want() });
    A.setOd(d);
    A.settle10();
    expect([A.att(), A.warned(), A.od()?.id]).toEqual([null, [], d.id]);
    A.setAtt({ op: 'new', id: d.id, base: null, gen: 'g1', want: A.want() });
    A.rec().vals.op1 = out.changes.op1;
    A.settle10();
    expect([A.att(), A.od()]).toEqual([null, null]);
  });
});

describe('P40 audit round 1 · messages in opportunity words (never challenge words; a refused name is told)', () => {
  it('should name a refused record (bad), a store-gate refusal (gate/gone/changed) and lost in opportunity words', async () => {
    const A = core();
    const words = (why: string, res: string) => {
      A.setWhy(why);
      A.msg10(res);
      return A.warned().at(-1);
    };
    expect(words('bad', 'already')).toBe(
      "This possibility couldn't be saved as it is. Check the name and the amounts."
    );
    for (const r of ['gate', 'gone', 'changed'])
      expect(words('', r)).toBe(
        'Your saved possibilities changed somewhere else. Nothing was saved. Check the list and try again.'
      );
    expect(words('', 'lost')).toMatch(
      /^Your saved possibilities can't be found in this browser any more\./
    );
    expect(A.warned().join(' ')).not.toMatch(/challenge/i);
  });
});
