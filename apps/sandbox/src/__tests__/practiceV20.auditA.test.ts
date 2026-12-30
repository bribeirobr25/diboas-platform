import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';
import { afterEach, describe, expect, it } from 'vitest';

/** Audit A of PR #1202 (V20.9): builder-level guards for P10, P13, P14, P17 and P27 (linked), which no test turned red. */
const DIR = join(__dirname, '../../public/practice-v20');
const APP = readdirSync(DIR).find((f) => /^app\.[0-9a-f]{16}\.js$/.test(f)) ?? '';
const code = readFileSync(join(DIR, APP), 'utf8')
  .split('\n')
  .filter((l) => l.length < 50_000)
  .join('\n');
const between = (a: string, z: string) =>
  code.slice(code.indexOf(a), code.indexOf(z, code.indexOf(a)));
const fnText = (n: string) => {
  const i = code.indexOf(`function ${n}(`);
  return code.slice(i, code.indexOf('\n}\n', i) + 2);
};
const line = (re: RegExp) => re.exec(code)?.[0] ?? '';
function core(now: number) {
  const src = [
    line(/const hash193=s=>\{[^\n]*\};/),
    line(/const prefix7=\(g,i\)=>[^\n]*;/),
    line(/const whole7=g=>[^\n]*;/),
    fnText('link7'),
    line(/function pay5\(g,v,x,now\)\{[^\n]*\}/),
    fnText('reached18'),
    `var rec7={damaged:[]},generation="first",masked18=false,clock=${now};Date.now=()=>clock;`,
    'const dayKey=(d=new Date(Date.now()))=>d.getFullYear()*12+d.getMonth(),expired4=g=>!!g.expired,settlement4=g=>g.pending||g.position?null:g.p;',
    'const event18=' +
      (/\nevent18=(\(g,op,value=0,x(?:,at=Date\.now\(\))?\)=>\{[^\n]*\}),\n/.exec(code)?.[1] ??
        'null') +
      ';',
    between('// ---- V20.8 challenges: CH-01 fixed steps.', '// ---- V20.8 challenge screens.'),
  ].join('\n');
  const scope: Record<string, any> = {};
  runInNewContext(
    src + ';globalThis.API={day6,view5,pay6b,rec6,start5,setClock:t=>{clock=t}}',
    scope
  );
  return scope.API;
}
const goal = (o: object = {}) => ({
  id: 'g1',
  k: 2,
  p: 0,
  target: 100000,
  rev: 0,
  events: [{ op: 'create', value: 0, plan: null, at: 1, label: 'G' }],
  name: 'G',
  ...o,
});
const run3 = (o: object = {}) => ({
  id: 'r3',
  t: 'ch03',
  tv: 1,
  seq: 1,
  st: 'active',
  rev: 0,
  mode: 'l',
  goal: 'g1',
  cap: 30000,
  target: 30000,
  plans: [{ at: 10, from: '2027-02-01', to: '2027-04-30', r: 'm', same: 0, T: 30000 }],
  got: [],
  revs: [{ at: 10, target: 30000 }],
  at0: 10,
  ...o,
});
const at = (o: object = {}) => ({
  kind: '3',
  x: 'x1',
  e: 'e1',
  run: 'r3',
  runRev: 0,
  goal: 'g1',
  goalRev: 0,
  a: 1000,
  gen: 'first',
  ...o,
});
const TZ0 = process.env.TZ;
afterEach(() => {
  process.env.TZ = TZ0;
});

describe('audit A · V20.9 CH-03 builders', () => {
  for (const [tz, utc, day, month] of [
    ['Pacific/Kiritimati', Date.UTC(2027, 0, 30, 18), '2027-01-31', 2027 * 12],
    ['America/Los_Angeles', Date.UTC(2027, 2, 1, 4), '2027-02-28', 2027 * 12 + 1],
  ] as const)
    it(`P10/P17 · should date an entry and the goal's month by the local commit moment (${tz})`, () => {
      process.env.TZ = tz;
      const api = core(utc);
      expect(api.day6(utc)).toBe(day);
      const out = api.pay6b(at())([goal()], {
        ch1: [{ id: 'made', ch01: 0, ch03: 1 }, run3()],
        rc1: [],
      });
      const g = JSON.parse(out.raw)[0];
      expect(out.changes.ch1[1].got[0].day).toBe(day);
      // the plan starts on 1 February; the goal's accounting is the commit's month, never the plan's
      expect([g.paid, g.monthlyPaid]).toEqual([month, 1000]);
    });

  it('P13 · should put x on the pay event only when the contribution reaches the goal', () => {
    const api = core(Date.UTC(2027, 1, 10, 12));
    const out = api.pay6b(at({ a: 30000 }))([goal({ p: 70000 })], {
      ch1: [{ id: 'made', ch01: 0, ch03: 1 }, run3()],
      rc1: [],
    });
    const ev = JSON.parse(out.raw)[0].events;
    expect(ev.filter((e: any) => e.x)).toEqual([
      expect.objectContaining({ op: 'pay', value: 30000, x: 'x1' }),
    ]);
    expect(ev.filter((e: any) => e.op === 'pay')).toHaveLength(1);
    expect(out.changes.ch1[1].st).toBe('completed');
  });

  it('P14 · should never count an ordinary pay into the goal as CH-03 progress', () => {
    const api = core(Date.UTC(2027, 1, 10, 12));
    const g = goal({
      p: 5000,
      events: [
        { op: 'create', value: 0, plan: null, at: 1 },
        { op: 'pay', value: 5000, plan: null, at: 20 },
      ],
    });
    const v = api.view5(run3(), [g], [], 'durable', [run3()]);
    expect([v.C, v.left]).toEqual([0, 30000]);
  });

  it('P27 · should take a linked contribution after the date has passed (date passed is not an end)', () => {
    const api = core(Date.UTC(2027, 5, 10, 12));
    const out = api.pay6b(at())([goal()], {
      ch1: [{ id: 'made', ch01: 0, ch03: 1 }, run3()],
      rc1: [],
    });
    expect(out).toBeTruthy();
    expect(out.changes.ch1[1].got).toHaveLength(1);
  });
});
