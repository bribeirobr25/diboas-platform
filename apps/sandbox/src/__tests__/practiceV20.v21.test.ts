import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';

/**
 * V21 (step 19) on the released V20.10: delete fails closed (Dot's del10 finding, #1206 8229066741), the free resource
 * links of O1 (the founder, 31 Dec 2026: the app's titles need not match the PDF titles), build 211. Browser checks of the
 * links are in e2e/practice-v21.spec.ts; every older-build suite undoes this step first.
 */
const DIR = join(__dirname, '../../public/practice-v20');
const APP = readdirSync(DIR).find((f) => /^app\.[0-9a-f]{16}\.js$/.test(f)) ?? '';
const program = readFileSync(join(DIR, APP), 'utf8');
const page = readFileSync(join(DIR, 'index.html'), 'utf8');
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
const lines = (p: string) =>
  p
    .split('\n')
    .filter((l) => l.length < 50_000)
    .join('\n');
/** V21's own code (V22 undone): the V21 pins below hold for the program V21 published. */
const code = lines(
  undo(program, [...V24.program, ...V231.program, ...V23.program, ...V221.program, ...V22.program])
);
const code2010 = lines(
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
);
const CODES = [
  ...new Set([...program.matchAll(/"localReferenceCurrency":"([A-Z]{3})"/g)].map((m) => m[1])),
];

/** The opportunity core outside the page (as in practiceV20.p40.test.ts), cut from the given program's code. */
function core(
  code: string,
  o: { L?: string; masked?: boolean; dur?: string; vals?: unknown[] } = {}
) {
  const fnText = (name: string) =>
    code.slice(
      code.indexOf(`function ${name}(`),
      code.indexOf('\n}\n', code.indexOf(`function ${name}(`)) + 2
    );
  const between = (x: string, z: string) =>
    code.slice(code.indexOf(x), code.indexOf(z, code.indexOf(x)));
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

const FUTURE = {
  id: 'a1',
  rev: 1,
  t: 'op',
  tv: 2,
  st: 'a',
  at0: 1,
  at1: 1,
  note: 'written by a newer build',
};
const MALFORMED = rec({ cur: 'XXX' });

describe('V21 (step 19) on V20.10', () => {
  it('step 19 undoes to the released V20.10 byte for byte (program and page)', () => {
    expect(
      sha(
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
      )
    ).toBe(V21.v2010.program);
    expect(
      sha(
        undo(page, [...V24.page, ...V231.page, ...V23.page, ...V221.page, ...V21.page]).replace(
          `/practice-v20/${APP}`,
          '/practice-v20/app.cdbd371b2a0b6fc5.js'
        )
      )
    ).toBe(V21.v2010.page);
    expect(V21.page).toEqual([]);
    expect(readFileSync(join(__dirname, 'practiceV20.v21.json'), 'utf8')).toBe(
      JSON.stringify(V21, null, 2) + '\n'
    );
  });

  it('should carry build 211 and never raise the newer-build marker', () => {
    expect(code).toContain("const build7=211,need7k=space+'need7'");
    expect(code).not.toMatch(/put\([^)]*,\s*'need'\)/);
  });

  describe('del10 fails closed on a row it cannot read (same id and revision)', () => {
    for (const [name, row] of [
      ['a future row (another type version)', FUTURE],
      ['a malformed row (unknown currency)', MALFORMED],
      ['a row with no type', { id: 'a1', rev: 1 }],
    ] as const) {
      it(`should keep ${name}, write nothing and report "changed"; V20.10 erased it`, async () => {
        const A = core(code, { vals: [row] });
        expect(await A.save10(A.del10('a1', 1))).toBe('already');
        expect(A.why()).toBe('changed');
        expect(A.saved()).toEqual([]);
        expect(A.rec().vals.op1).toEqual([row]);
        // failing before: the released V20.10 builder removes it
        const B = core(code2010, { vals: [row] });
        expect(await B.save10(B.del10('a1', 1))).toBe('saved');
        expect(B.rec().vals.op1).toEqual([]);
      });
    }

    it("defence in depth: given two rows with one id (read7 never loads such a list: op10shape fails and the key is held as damaged), the builder keeps both; V20.10's builder removed both", async () => {
      const two = [rec(), FUTURE];
      const A = core(code, { vals: two });
      expect(await A.save10(A.del10('a1', 1))).toBe('already');
      expect(A.why()).toBe('changed');
      expect(A.rec().vals.op1).toEqual(two);
      const B = core(code2010, { vals: two });
      expect(await B.save10(B.del10('a1', 1))).toBe('saved');
      expect(B.rec().vals.op1).toEqual([]);
    });

    it('should still delete a valid active, paused or archived row, leave the other rows and an empty list after the last', async () => {
      for (const st of ['a', 'p', 'r']) {
        const other = rec({ id: 'b2', st: 'a' });
        const A = core(code, { vals: [rec({ st }), other, { ...FUTURE, id: 'f3' }] });
        expect(await A.save10(A.del10('a1', 1)), st).toBe('saved');
        expect(
          A.rec().vals.op1.map((x: { id: string }) => x.id),
          st
        ).toEqual(['b2', 'f3']);
        expect(await A.save10(A.del10('b2', 1)), st).toBe('saved');
        expect(
          A.rec().vals.op1.map((x: { id: string }) => x.id),
          st
        ).toEqual(['f3']);
      }
      const L = core(code, { vals: [rec()] });
      expect(await L.save10(L.del10('a1', 1))).toBe('saved');
      expect(L.rec().vals.op1).toEqual([]);
    });

    it('should keep the revision, gone and masked refusals as V20.10 had them', async () => {
      const A = core(code, { vals: [rec({ rev: 2 })] });
      expect(await A.save10(A.del10('a1', 1))).toBe('already');
      expect(A.why()).toBe('changed');
      expect(await A.save10(A.del10('nope', 2))).toBe('already');
      expect(A.why()).toBe('gone');
      const M = core(code, { vals: [rec()], masked: true });
      expect(await M.save10(M.del10('a1', 1))).toBe('already');
      expect(M.why()).toBe('masked');
      expect(M.rec().vals.op1).toHaveLength(1);
    });
  });

  it('should say "changed in another tab" for a refused pause, archive, restore or edit (why10 ro), silent in V20.10', () => {
    const A = core(code, { vals: [rec()] });
    A.setWhy('ro');
    A.msg10('already');
    expect(A.warned()).toEqual([
      'This possibility was changed in another tab. Reopen it before making another change.',
    ]);
    const B = core(code2010, { vals: [rec()] });
    B.setWhy('ro');
    B.msg10('already');
    expect(B.warned()).toEqual([]);
  });

  describe('free resource links (O1)', () => {
    const fn = (name: string) => {
      const i = code.indexOf(`function ${name}(`);
      expect(i, name).toBeGreaterThan(-1);
      return code.slice(i, code.indexOf('\n', i));
    };
    const res = (L: string, p: string, id: string) => {
      const scope: Record<string, any> = {};
      runInNewContext(
        `var L=${JSON.stringify(L)};const t=s=>s.split('|')[{'pt-BR':0,en:1,es:2,de:3}[L]??1],t10=()=>t('(abre em uma nova aba)|(opens in a new tab)|(se abre en una pestaña nueva)|(öffnet sich in einem neuen Tab)'),esc=s=>String(s).replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;');` +
          fn('res19') +
          `;globalThis.out=res19(${JSON.stringify(p)},${JSON.stringify(id)})`,
        scope
      );
      return scope.out as string;
    };
    const WORDS: Record<string, string> = {
      'pt-BR': 'Ver material gratuito',
      en: 'See free resource',
      es: 'Ver material gratuito',
      de: 'Kostenloses Material ansehen',
    };

    it('should link each challenge to its own page and the opportunities home to the #460 page', () => {
      expect(code).toContain(
        "const RES19={ch01:'a-little-at-a-time',ch02:'at-my-own-pace',ch03:'a-plan-to-get-there',ch04:'four-weeks-to-get-started'};"
      );
      expect(code).toContain("+'<p>'+ch01I5()+'</p>'+res19(RES19.ch01,'c5-res')+note(sim5());");
      expect(code).toContain("+'<p>'+tI6(ty)+'</p>'+res19(RES19[ty],'c6-res');");
      expect(code).toContain("talk10()+res19('where-could-this-money-come-from','o10-free')");
      expect(code.split('res19(').length - 1).toBe(4);
    });

    for (const L of ['pt-BR', 'en', 'es', 'de']) {
      it(`should open the ${L} page in a new tab, with the new-tab note in its accessible name`, () => {
        const a = res(L, 'at-my-own-pace', 'c6-res');
        expect(a).toBe(
          `<p><a id="c6-res" href="https://diboas.com/${L}/tools/resources/at-my-own-pace" target="_blank" rel="noopener noreferrer" aria-label="${WORDS[L]} ${
            {
              'pt-BR': '(abre em uma nova aba)',
              en: '(opens in a new tab)',
              es: '(se abre en una pestaña nueva)',
              de: '(öffnet sich in einem neuen Tab)',
            }[L]
          }">${WORDS[L]}\u00a0↗</a></p>`
        );
      });
    }

    it('should fall back to the English page for any other language and never carry state in the address', () => {
      expect(res('fr', 'a-little-at-a-time', 'c5-res')).toContain(
        'href="https://diboas.com/en/tools/resources/a-little-at-a-time"'
      );
      expect(fn('res19')).not.toMatch(/[?#]|R\.|rec7|db\(/);
    });
  });
});
