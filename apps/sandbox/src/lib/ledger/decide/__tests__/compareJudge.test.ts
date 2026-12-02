/**
 * ⛑ LEDGER-CHAR-1 · the comparison itself, one defect at a time (S1a PR-3b review; register 5.1008).
 *
 * `compare.ts` decides whether every recorded case still holds, and it is restored from the base in CI,
 * so a weakened one would pass its own PR. Here the real `characterize` gets made-up cases and a runner
 * that returns exactly what each test says, its tests are collected instead of run by Vitest, and each
 * planted defect must fail exactly the test that owns it.
 */
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { stripComments } from '@diboas/test-support';
import {
  characterize,
  hashes,
  labelOf,
  type Golden,
  type ManifestEntry,
} from './characterization/compare';
import type { CaseDef, Observation } from './characterization/harness';
import {
  canonicalize,
  CLOCK_START_MS,
  encode,
  installClock,
  normalizeLog,
  recorder,
  uninstallClock,
} from './characterization/recorder';

const sha = (text: string) => createHash('sha256').update(text).digest('hex');
const T1 = '2026-10-31T23:59:59.998Z';
const T2 = '2026-10-31T23:59:59.999Z';

/** One observation with two ids and, when the clock advances, two distinct instants. */
const observation = (mode: 'fixed' | 'advancing'): Observation => {
  const second = mode === 'fixed' ? T1 : T2;
  return {
    args: [['grant', 100]],
    timeline: [
      ['id', 'char-id-1'],
      ['clock', T1],
      ['id', 'char-id-2'],
      ['clock', second],
      ['append', { eventId: 'char-id-1', at: T1, next: 'char-id-2', then: second }],
    ],
    result: { return: { ok: true, id: 'char-id-1' } },
    stateAfter: { cash: '100.00', at: second },
    storage: { 'diboas-ledger': `[{"eventId":"char-id-2","at":"${T1}"}]` },
    ids: 2,
    clockReads: 2,
    stateMutated: false,
    inputsMutated: false,
    sharedReferences: [],
  };
};
type Both = { fixed: Observation; advancing: Observation };
const both = (): Both => ({ fixed: observation('fixed'), advancing: observation('advancing') });

const caseDef = (id: string, over: Partial<CaseDef> = {}): CaseDef => ({
  id,
  row: 1,
  label: { expected: 'emitted' },
  run: () => undefined,
  ...over,
});
const entryFor = (o: Both, over: Partial<ManifestEntry> = {}): ManifestEntry => ({
  row: 1,
  ...hashes(o.fixed, o.advancing),
  ...over,
});

interface Setup {
  cases?: CaseDef[];
  golden?: Golden;
  entries?: Record<string, ManifestEntry>;
  frozen?: Record<string, string>;
  /** What the command does now. */
  now?: (def: CaseDef) => Observation;
}
/** Collects what `characterize` would run; returns the names of the tests that fail. */
async function failures({ cases, golden, entries, frozen, now }: Setup = {}) {
  const recorded = both();
  const tests: [string, () => unknown][] = [];
  characterize(
    'fam',
    cases ?? [caseDef('a'), caseDef('b')],
    golden ?? { a: recorded, b: recorded },
    { fam: entries ?? { a: entryFor(recorded), b: entryFor(recorded) } },
    {
      seams: {
        run: async (def) =>
          structuredClone(now ? now(def) : observation(def.clockMode as 'fixed' | 'advancing')),
        api: {
          describe: (_name, body) => body(),
          it: (name, body) => void tests.push([name, body]),
          afterAll: () => undefined,
        },
        frozen: { fam: frozen ?? { a: entryFor(recorded).exact } },
      },
    }
  );
  const failed: string[] = [];
  for (const [name, body] of tests) {
    try {
      await body();
    } catch {
      failed.push(name);
    }
  }
  return { failed, ran: tests.length };
}
const CASE = (id: string) => `should behave as recorded when fam case ${id} runs`;
const HOLDS = 'should hold exactly one golden and one manifest entry per case when fam is read';
const KEEPS = 'should keep every frozen case when fam is compared';
const NAMES = 'should name a register id for every case that is not the frozen one in fam';

/** `a` as usual; `b` as `change` makes it. */
const onlyB =
  (change: (o: Observation, def: CaseDef) => void) =>
  (def: CaseDef): Observation => {
    const o = observation(def.clockMode as 'fixed' | 'advancing');
    if (def.id === 'b') change(o, def);
    return o;
  };

describe('LEDGER-CHAR-1 · the comparison fails when a case is not as recorded', () => {
  it('should run one test per case and three per family, and pass, when nothing changed', async () => {
    expect(await failures()).toEqual({ failed: [], ran: 5 });
  });

  const fields = Object.keys(observation('fixed')) as (keyof Observation)[];
  it('should know every field of an observation when the fields are listed', () => {
    expect(fields).toHaveLength(10);
  });

  it.each(
    fields.flatMap((field) =>
      (['fixed', 'advancing'] as const).map((mode) => [field, mode] as const)
    )
  )('should fail when %s changed on the %s clock only', async (field, mode) => {
    const now = onlyB((o, def) => {
      if (def.clockMode !== mode) return;
      // One more timeline entry, so the label itself does not change.
      if (field === 'timeline') o.timeline.push(['notify']);
      else (o as unknown as Record<string, unknown>)[field] = 'changed';
    });
    expect((await failures({ now })).failed).toEqual([CASE('b')]);
  });

  it.each([
    ['UTC', 'fixed'],
    ['America/Sao_Paulo', 'fixed'],
    ['Europe/Berlin', 'fixed'],
    ['UTC', 'advancing'],
    ['America/Sao_Paulo', 'advancing'],
    ['Europe/Berlin', 'advancing'],
  ])('should fail when only %s differs on the %s clock', async (zone, mode) => {
    const now = onlyB((o, def) => {
      if (process.env.TZ === zone && def.clockMode === mode) o.stateAfter = { cash: '99.00' };
    });
    expect((await failures({ now })).failed).toEqual([CASE('b')]);
  });

  it('should fail when two ids are swapped', async () => {
    const now = onlyB((o) => {
      o.result = { return: { ok: true, id: 'char-id-2' } };
    });
    expect((await failures({ now })).failed).toEqual([CASE('b')]);
  });

  it('should fail when two instants collapse into one', async () => {
    const now = onlyB((o, def) => {
      if (def.clockMode === 'advancing') o.stateAfter = { cash: '100.00', at: T1 };
    });
    expect((await failures({ now })).failed).toEqual([CASE('b')]);
  });

  const renamed = (o: Observation) =>
    JSON.parse(
      JSON.stringify(o).replaceAll('char-id-1', 'char-id-7').replaceAll('char-id-2', 'char-id-8')
    ) as Observation;
  const renamedNow = (def: CaseDef) => renamed(observation(def.clockMode as 'fixed' | 'advancing'));

  it('should pass when only the names of the ids differ, in the same order', async () => {
    expect((await failures({ now: renamedNow })).failed).toEqual([]);
  });

  it('should fail when the names of the ids differ in a case compared exactly', async () => {
    const cases = [caseDef('a'), caseDef('b', { compact: true })];
    expect((await failures({ cases, now: renamedNow })).failed).toEqual([CASE('b')]);
  });

  it.each([
    ['the label is another one', { label: { expected: 'noop:refused' } }],
    ['the row is another one', { row: 2 }],
    ['the pinned defect is not in the manifest', { pinnedDefect: '5.543' }],
  ] as const)('should fail when %s', async (_name, over) => {
    const cases = [caseDef('a'), caseDef('b', over)];
    expect((await failures({ cases })).failed).toEqual([CASE('b')]);
  });

  it.each([
    ['the exact hash is not the golden’s', { exact: 'x', regenerationRegisterId: '5.1' }],
    ['the canonical hash is not the golden’s', { canonical: 'x' }],
  ])('should fail when %s', async (_name, over) => {
    const o = both();
    const entries = { a: entryFor(o), b: entryFor(o, over) };
    expect((await failures({ entries })).failed).toEqual([CASE('b')]);
  });

  it('should fail when the golden and the code were changed together', async () => {
    const o = both();
    const edited = { fixed: { ...o.fixed, ids: 9 }, advancing: { ...o.advancing, ids: 9 } };
    const now = onlyB((x) => void (x.ids = 9));
    expect((await failures({ golden: { a: o, b: edited }, now })).failed).toEqual([CASE('b')]);
  });

  it('should fail when a case has no golden', async () => {
    expect((await failures({ golden: { a: both() } })).failed).toEqual([HOLDS, CASE('b')]);
  });

  it('should fail when a golden has no case', async () => {
    const o = both();
    expect((await failures({ golden: { a: o, b: o, c: o } })).failed).toEqual([HOLDS]);
  });

  it('should fail when a manifest entry has no case', async () => {
    const e = entryFor(both());
    expect((await failures({ entries: { a: e, b: e, c: e } })).failed).toEqual([HOLDS]);
  });

  it('should fail when one case id is used twice', async () => {
    const cases = [caseDef('a'), caseDef('a')];
    const o = both();
    expect(
      (await failures({ cases, golden: { a: o }, entries: { a: entryFor(o) } })).failed
    ).toEqual([HOLDS]);
  });

  it('should fail when a frozen case is gone', async () => {
    const o = both();
    const lone = { cases: [caseDef('b')], golden: { b: o }, entries: { b: entryFor(o) } };
    expect((await failures(lone)).failed).toEqual([KEEPS, NAMES]);
  });

  it('should fail when a hash is not the frozen one and no register id says why', async () => {
    expect((await failures({ frozen: { a: 'x', b: entryFor(both()).exact } })).failed).toEqual([
      NAMES,
    ]);
  });

  it('should pass when the register id says why', async () => {
    const o = both();
    const entries = { a: entryFor(o, { regenerationRegisterId: '5.1' }), b: entryFor(o) };
    expect((await failures({ entries, frozen: { a: 'x' } })).failed).toEqual([]);
  });

  it.each([['Asia/Tokyo'], [undefined]])(
    'should leave the time zone as it was when it was %s',
    async (zone) => {
      vi.stubEnv('TZ', zone);
      await failures();
      expect(process.env.TZ).toBe(zone);
      vi.unstubAllEnvs();
    }
  );

  it('should use the real runner, tests and anchors when a family is characterized', () => {
    const dir = join(__dirname, 'characterization');
    const users = readdirSync(dir)
      .filter((f) => f.endsWith('.test.ts'))
      .filter((f) => /seams/.test(stripComments(readFileSync(join(dir, f), 'utf8'), f)));
    expect(users).toEqual([]);
  });
});

describe('LEDGER-CHAR-1 · an update run', () => {
  const global = globalThis as Record<string, unknown>;
  const before = global.__charSink;
  afterEach(() => {
    if (before === undefined) delete global.__charSink;
    else global.__charSink = before;
  });

  it('should hand both clocks to the recording and compare nothing when the sink is there', async () => {
    const collect = vi.fn();
    global.__charSink = { collect, done: vi.fn() };
    expect((await failures({ golden: {}, entries: {} })).failed).toEqual([]);
    expect(collect.mock.calls.map(([family, def]) => [family, def.id])).toEqual([
      ['fam', 'a'],
      ['fam', 'b'],
    ]);
    expect(collect.mock.calls[0]!.slice(2)).toEqual([
      observation('fixed'),
      observation('advancing'),
    ]);
  });
});

describe('LEDGER-CHAR-1 · what is hashed and labelled', () => {
  it('should hash both clocks, exactly and canonically', () => {
    const o = both();
    const canonical = (x: Observation) => canonicalize(encode(x), x.timeline);
    expect(hashes(o.fixed, o.advancing)).toEqual({
      exact: sha(encode({ fixed: o.fixed, advancing: o.advancing })),
      canonical: sha(canonical(o.fixed) + canonical(o.advancing)),
    });
  });

  it.each([
    ['throw', { result: { throw: { name: 'Error' } } }],
    ['emitted', {}],
    ['emitted', { timeline: [['count', 'append']] }],
    ['effect', { timeline: [['storage.set', 'diboas.sandbox.x']] }],
    ['noop', { timeline: [['storage.set', 'diboas-ledger']] }],
    ['noop', { timeline: [] }],
  ])('should label it %s when the recording is %j', (label, over) => {
    expect(labelOf({ ...observation('fixed'), ...(over as Partial<Observation>) })).toBe(label);
  });
});

describe('LEDGER-CHAR-1 · the recorder', () => {
  it('should keep the values plain JSON loses', () => {
    const text = encode({ a: -0, b: NaN, c: Infinity, d: -Infinity, e: undefined, f: 1n });
    expect(JSON.parse(text)).toEqual({
      a: { $number: '-0' },
      b: { $number: 'NaN' },
      c: { $number: 'Infinity' },
      d: { $number: '-Infinity' },
      e: { $undefined: true },
      f: { $bigint: '1' },
    });
    expect(JSON.parse(encode([0, new Set([1]), new Map([[1, 2]])]))).toEqual([
      0,
      { $set: [1] },
      { $map: [[1, 2]] },
    ]);
  });

  it('should drop a stack and keep what the error says when a log is normalized', () => {
    expect(normalizeLog([{ stack: 'at file:1', why: 'x' }, new Error('boom')])).toEqual([
      { stack: '<stack>', why: 'x' },
      { name: 'Error', message: 'boom' },
    ]);
  });

  it('should rename only the ids and instants the command drew', () => {
    const text = 'char-id-2 char-id-9 2026-10-31T23:59:59.999Z 2020-01-01T00:00:00.000Z';
    const timeline = [
      ['id', 'char-id-2'],
      ['clock', T2],
    ] as const;
    expect(canonicalize(text, timeline)).toBe('id#1 char-id-9 t#1 2020-01-01T00:00:00.000Z');
  });

  it('should record a clock read however the code reads it, from the fixed start', () => {
    const r = recorder();
    const kept = { ...r, timeline: r.timeline };
    Object.assign(r, { armed: true, timeline: [], clockIndex: 0, clockMode: 'advancing' });
    installClock();
    try {
      const read = [new Date().toISOString(), new Date(Date.now()).toISOString()];
      expect(read).toEqual([T1, T2]);
      expect(r.timeline).toEqual([
        ['clock', T1],
        ['clock', T2],
      ]);
      expect(CLOCK_START_MS).toBe(Date.parse(T1));
    } finally {
      uninstallClock();
      Object.assign(r, kept);
    }
  });
});
