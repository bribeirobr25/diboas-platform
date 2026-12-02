/**
 * ⛑ LEDGER-CHAR-1 · the recording config and the comparison (plan P12a J4–J6; register 5.1029).
 *
 * Lives OUTSIDE `characterization/`, so it never runs inside a recording and the harness's no-write
 * control is untouched. The workflow's shape is pinned with the other workflow guards
 * (`apps/web/src/lib/__tests__/ledgerCharBaseWorkflow.test.ts`). This file pins:
 * 1. the recording config imports no other config and runs tests exactly as the main config does,
 *    apart from a named list of intended differences;
 * 2. the comparison (in memory) fails on everything that must fail and passes what must pass;
 * 3. a case may change only by name (plan P12b B7, B8): the frozen hashes in the suite, the PR's
 *    manifest in CI, and what the update script refuses before it writes.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import mainConfig from '../../../../../vitest.config.mjs';
import charConfig from '../../../../../vitest.char-update.config.mjs';
import { compareRecordings } from '../../../../../scripts/characterization/compareRecordings.mjs';
import {
  frozenProblem,
  permitRegenerations,
  updateProblem,
} from '../../../../../scripts/characterization/regenerations.mjs';

const APP = join(__dirname, '../../../../..');

/** What the recording run sets differently from the main config, on purpose (P12a J4). */
const INTENDED_TEST_DIFFERENCES = [
  'include',
  'setupFiles',
  'globalSetup',
  'fileParallelism',
  'coverage',
  'maxWorkers',
];

describe('LEDGER-CHAR-1 · the recording config stands alone', () => {
  const source = readFileSync(join(APP, 'vitest.char-update.config.mts'), 'utf8');

  it('should import no other config when the base restores it into a PR', () => {
    const imports = [...source.matchAll(/^import .* from '([^']+)';$/gm)].map((m) => m[1]);
    expect(imports).toEqual(['vitest/config', '@vitejs/plugin-react', 'node:path']);
  });

  it('should set every test option the main config sets when the option is not an intended difference', () => {
    const omit = (test: Record<string, unknown> = {}) =>
      Object.fromEntries(
        Object.entries(test).filter(([key]) => !INTENDED_TEST_DIFFERENCES.includes(key))
      );
    expect(omit(charConfig.test as Record<string, unknown>)).toEqual(
      omit(mainConfig.test as Record<string, unknown>)
    );
  });

  it('should match the main config outside `test` when both declare plugins, aliases and the rest', () => {
    const outside = (config: Record<string, unknown>) => {
      const { test: _test, plugins, ...rest } = config;
      return {
        ...rest,
        plugins: (plugins as unknown[]).flat().map((p) => (p as { name?: string } | null)?.name),
      };
    };
    expect(outside(charConfig as Record<string, unknown>)).toEqual(
      outside(mainConfig as Record<string, unknown>)
    );
  });

  it('should keep the main setup file when it adds its own', () => {
    expect(charConfig.test?.setupFiles).toEqual(
      expect.arrayContaining(mainConfig.test?.setupFiles as string[])
    );
  });
});

describe('LEDGER-CHAR-1 · the comparison', () => {
  const base = { journey: { a: { r: 1 }, b: { r: 2 } }, credits: { c: { r: 3 } } };
  const frozen = { journey: { a: 'h', b: 'h' }, credits: { c: 'h' } };

  it.each([
    ['the base is empty', {}, base, frozen, /no family/],
    ['the base has a family with no case', { journey: {} }, { journey: {} }, {}, /no case/],
    [
      'a frozen family is missing from the base',
      { journey: base.journey },
      base,
      frozen,
      /credits: a frozen family/,
    ],
    [
      'a frozen case is missing from the base',
      { journey: { a: { r: 1 } }, credits: base.credits },
      base,
      frozen,
      /journey · b: a frozen case/,
    ],
    [
      'a frozen case named like a built-in is missing',
      base,
      base,
      { ...frozen, journey: { toString: 'h' } },
      /journey · toString: a frozen case/,
    ],
    [
      'a case is lost',
      base,
      { journey: { a: { r: 1 } }, credits: base.credits },
      frozen,
      /journey · b: lost/,
    ],
    [
      'a case named like a built-in is lost',
      { journey: { constructor: { r: 1 } } },
      { journey: {} },
      {},
      /journey · constructor: lost/,
    ],
    [
      'a case changed',
      base,
      { journey: { a: { r: 1 }, b: { r: 9 } }, credits: base.credits },
      frozen,
      /journey · b: changed/,
    ],
    [
      'a family is missing from the PR',
      base,
      { journey: base.journey },
      frozen,
      /credits: missing from the PR/,
    ],
    [
      'the PR has a case the base lacks',
      base,
      { journey: { ...base.journey, z: {} }, credits: base.credits },
      frozen,
      /journey · z: only in the PR/,
    ],
    [
      'the PR has a family the base lacks',
      base,
      { ...base, extra: { y: {} } },
      frozen,
      /extra: a family only in the PR/,
    ],
  ] as const)('should fail when %s', (_name, b, h, f, problem) => {
    const result = compareRecordings(b, h, f);
    expect(result.ok).toBe(false);
    expect(result.problems.join('\n')).toMatch(problem);
  });

  it('should pass and count every case when the recordings are identical', () => {
    expect(compareRecordings(base, structuredClone(base), frozen)).toEqual({
      ok: true,
      problems: [],
      compared: 3,
      families: 2,
    });
  });
});

/** The hash the update script stores for a recording. */
const exactOf = (recording: unknown) =>
  createHash('sha256')
    .update(JSON.stringify(recording, null, 2))
    .digest('hex');

describe('LEDGER-CHAR-1 · a frozen case changes only by name (the suite)', () => {
  it.each([
    ['has no manifest entry', 'h', undefined, /no manifest entry/],
    ['is not the frozen one and names no id', 'h', { exact: 'x' }, /names no register id/],
    [
      'names something that is not a register id',
      'h',
      { exact: 'x', regenerationRegisterId: 'later' },
      /not a register id/,
    ],
    [
      'names a malformed id though its hash is frozen',
      'h',
      { exact: 'h', regenerationRegisterId: '5.x' },
      /not a register id/,
    ],
    [
      'names a malformed id though nothing is frozen for it',
      undefined,
      { exact: 'x', regenerationRegisterId: '' },
      /not a register id/,
    ],
    ...(['5.1 x', 'x5.1', '5x1', '5.1\nx', '5.1\n', '6.1', '5.', 5.1] as unknown[]).map(
      (id) =>
        [
          `names ${JSON.stringify(id)}`,
          'h',
          { exact: 'x', regenerationRegisterId: id as string },
          /not a register id/,
        ] as const
    ),
    ['has only the start of the frozen hash', 'hash', { exact: 'has' }, /names no register id/],
  ] as const)('should refuse a case when it %s', (_name, frozenHash, entry, problem) => {
    expect(frozenProblem(frozenHash, entry)).toMatch(problem);
  });

  it.each([
    ['it is the frozen one', 'h', { exact: 'h' }],
    ['it changed and names an id', 'h', { exact: 'x', regenerationRegisterId: '5.1234' }],
    [
      'it is the frozen one again and names the revert',
      'h',
      { exact: 'h', regenerationRegisterId: '5.9' },
    ],
    ['it is new and nothing is frozen for it', undefined, { exact: 'x' }],
  ] as const)('should accept a case when %s', (_name, frozenHash, entry) => {
    expect(frozenProblem(frozenHash, entry)).toBeNull();
  });
});

describe('LEDGER-CHAR-1 · a recorded case changes only by name (CI)', () => {
  const base = { journey: { a: { r: 1 }, b: { r: 2 } } };
  const head = { journey: { a: { r: 1 }, b: { r: 9 } } };
  const frozen = { journey: { a: 'h', b: 'h' } };
  const baseManifest = {
    journey: { a: { exact: exactOf(base.journey.a) }, b: { exact: exactOf(base.journey.b) } },
  };
  const named = (id: string | undefined, exact = exactOf(head.journey.b)) => ({
    journey: {
      ...baseManifest.journey,
      b: { exact, ...(id === undefined ? {} : { regenerationRegisterId: id }) },
    },
  });
  /** The job's verdict: what is permitted, then the unchanged comparison over what is left. */
  const judge = (
    b: Record<string, Record<string, unknown>>,
    h: Record<string, Record<string, unknown>>,
    bm: Parameters<typeof permitRegenerations>[2],
    hm: Parameters<typeof permitRegenerations>[3]
  ) => {
    const { compared, permitted, problems } = permitRegenerations(b, h, bm, hm);
    const result = compareRecordings(b, compared, frozen);
    return { permitted, problems: [...problems, ...result.problems], compared: result.compared };
  };

  it.each([
    [
      'a recording changed and no case is named',
      base,
      head,
      baseManifest,
      baseManifest,
      /b: changed/,
    ],
    [
      'an old marker covers a hash that did not move',
      base,
      head,
      named('5.1', baseManifest.journey.b.exact),
      named('5.1', baseManifest.journey.b.exact),
      /b: changed/,
    ],
    [
      'the marker is there but the hash is another recording',
      base,
      head,
      baseManifest,
      named('5.1', exactOf({ r: 8 })),
      /not the one its manifest names/,
    ],
    [
      'a marker is used again with a hash that is not the recording',
      base,
      head,
      named('5.1', baseManifest.journey.b.exact),
      named('5.1', exactOf({ r: 8 })),
      /not the one its manifest names/,
    ],
    [
      "main's own recording is not the one its manifest names",
      { journey: { ...base.journey, b: { r: 5 } } },
      { journey: { ...base.journey, b: { r: 5 } } },
      baseManifest,
      baseManifest,
      /b: main's own recording is not the one/,
    ],
    [
      "main's own recording is not the one its manifest names, and the case is named",
      { journey: { ...base.journey, b: { r: 5 } } },
      head,
      baseManifest,
      named('5.1'),
      /b: main's own recording is not the one/,
    ],
    ['the marker is malformed', base, head, baseManifest, named('soon'), /names no register id/],
    [
      'the hash moved and there is no marker',
      base,
      head,
      baseManifest,
      named(undefined),
      /names no/,
    ],
    [
      'the hash moved without a marker though the recording is the same',
      base,
      base,
      baseManifest,
      named(undefined, 'moved'),
      /names no register id/,
    ],
    [
      'a manifest id is removed',
      base,
      base,
      baseManifest,
      { journey: { a: baseManifest.journey.a } },
      /b: missing from the PR's manifest/,
    ],
    ['a family is removed from the manifest', base, base, baseManifest, {}, /a: missing from/],
    [
      'a permitted case is lost from the recording',
      base,
      { journey: { a: { r: 1 } } },
      baseManifest,
      named('5.1'),
      /b: lost/,
    ],
    [
      'a permitted case comes with another that changed',
      base,
      { journey: { a: { r: 7 }, b: { r: 9 } } },
      baseManifest,
      named('5.1'),
      /a: changed/,
    ],
    [
      'an id named like a built-in is missing from the manifest',
      { journey: { ...base.journey, toString: { r: 3 } } },
      { journey: { ...base.journey, toString: { r: 3 } } },
      { journey: { ...baseManifest.journey, toString: { exact: 'x' } } },
      baseManifest,
      /toString: missing/,
    ],
  ] as const)('should fail when %s', (_name, b, h, bm, hm, problem) => {
    expect(judge(b, h, bm, hm as never).problems.join('\n')).toMatch(problem);
  });

  it('should pass and permit nothing when the recordings are identical', () => {
    expect(judge(base, structuredClone(base), baseManifest, baseManifest)).toEqual({
      permitted: [],
      problems: [],
      compared: 2,
    });
  });

  const first = { family: 'journey', id: 'b', walk: false, doubt: null };

  it('should pass and name the case when one regeneration is correct', () => {
    expect(judge(base, head, baseManifest, named('5.1234'))).toEqual({
      permitted: [{ ...first, kind: 'named', from: null, to: '5.1234' }],
      problems: [],
      compared: 2,
    });
  });

  it.each([
    ['the same id is used again', '5.1234', 'the SAME id as before'],
    ['an older id comes back', '5.999', 'an OLDER id than before'],
    ['a newer id is used', '5.1235', null],
  ])('should say what must be explained when %s', (_name, to, doubt) => {
    const before = named('5.1234', exactOf(base.journey.b));
    expect(judge(base, head, before, named(to)).permitted[0]).toEqual({
      ...first,
      kind: 'named',
      from: '5.1234',
      to,
      doubt,
    });
  });

  it('should pass and say so when a case comes back to what its manifest records', () => {
    // main drifted (base records something else); the manifest, unmoved, names the right recording.
    const drifted = { journey: { ...base.journey, b: { r: 99 } } };
    expect(judge(drifted, base, baseManifest, baseManifest)).toEqual({
      permitted: [{ ...first, kind: 'restored', from: null, to: null }],
      problems: [],
      compared: 2,
    });
  });

  it('should still fail when a drifted case changes to something else again', () => {
    const drifted = { journey: { ...base.journey, b: { r: 99 } } };
    expect(judge(drifted, head, baseManifest, baseManifest).problems.join()).toMatch(/b: changed/);
  });

  it('should mark the random walk when it is re-recorded', () => {
    const hm = named('5.1');
    const walk = { journey: { ...hm.journey, b: { ...hm.journey.b, row: 'walk' } } };
    expect(judge(base, head, baseManifest, walk).permitted[0]).toMatchObject({ walk: true });
  });

  it('should permit a case by its own family when two families share an id', () => {
    const two = (r: number) => ({ core: { b: { r: 3 } }, journey: { b: { r } } });
    const manifest = (r: number, id?: string) => ({
      core: { b: { exact: exactOf({ r: 3 }) } },
      journey: { b: { exact: exactOf({ r }), ...(id ? { regenerationRegisterId: id } : {}) } },
    });
    const { permitted, problems, compared } = permitRegenerations(
      two(2),
      two(9),
      manifest(2),
      manifest(9, '5.1')
    );
    expect(problems).toEqual([]);
    expect(permitted.map((p) => `${p.family} ${p.id}`)).toEqual(['journey b']);
    expect(compared).toEqual(two(2));
  });

  it.each([
    ['added', undefined, '5.1'],
    ['changed', '5.1', '5.2'],
    ['removed', '5.1', undefined],
  ])('should list a marker that was %s though nothing else changed', (_name, from, to) => {
    const same = exactOf(base.journey.b);
    expect(judge(base, structuredClone(base), named(from, same), named(to, same))).toEqual({
      permitted: [{ ...first, kind: 'marker', from: from ?? null, to: to ?? null }],
      problems: [],
      compared: 2,
    });
  });

  it('should pass when a new case arrives without a marker', () => {
    const hm = { journey: { ...baseManifest.journey, z: { exact: 'x' } } };
    expect(judge(base, structuredClone(base), baseManifest, hm).problems).toEqual([]);
  });

  it('should pass when a regeneration is reverted under its own id', () => {
    const regenerated = named('5.1');
    const reverted = named('5.2', exactOf(base.journey.b));
    expect(judge(head, base, regenerated, reverted).problems).toEqual([]);
  });

  it('should permit nothing when an old marker stays and nothing moved', () => {
    const kept = named('5.1', exactOf(base.journey.b));
    expect(judge(base, structuredClone(base), kept, kept)).toEqual({
      permitted: [],
      problems: [],
      compared: 2,
    });
  });

  it('should say so when a hash moved by name though the recording did not change', () => {
    expect(
      judge(base, structuredClone(base), baseManifest, named('5.1')).permitted[0]
    ).toMatchObject({
      kind: 'inputs',
    });
  });

  it("should leave the caller's recordings as they were when a case is permitted", () => {
    const h = structuredClone(head);
    permitRegenerations(base, h, baseManifest, named('5.1'));
    expect(h).toEqual(head);
  });
});

describe('LEDGER-CHAR-1 · the comparator as CI runs it', () => {
  const dirs: string[] = [];
  afterEach(() => dirs.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true })));
  const SCRIPT = join(APP, 'scripts/characterization/compareOutputs.mjs');
  const b = { r: 2 };
  const h = { r: 9 };
  function files(manifest: object, recorded: object = h, extraId = '') {
    const dir = mkdtempSync(join(tmpdir(), 'char-'));
    dirs.push(dir);
    const write = (name: string, value: object) => {
      const file = join(dir, name);
      writeFileSync(file, JSON.stringify(value));
      return file;
    };
    for (const [sub, value] of [
      ['base', b],
      ['head', recorded],
    ] as const) {
      mkdirSync(join(dir, sub));
      const extra = sub === 'head' && extraId ? { [extraId]: 1 } : {};
      write(`${sub}/journey.json`, { b: value, ...extra });
    }
    return [
      join(dir, 'base'),
      join(dir, 'head'),
      write('frozen.json', { journey: { b: 'h' } }),
      write('base-manifest.json', { journey: { b: { exact: exactOf(b) } } }),
      write('head-manifest.json', manifest),
    ];
  }
  const run = (args: string[], summary = '') => {
    try {
      const out = execFileSync(process.execPath, [SCRIPT, ...args], {
        env: { ...process.env, GITHUB_STEP_SUMMARY: summary },
        encoding: 'utf8',
        stdio: 'pipe',
        timeout: 4000,
      });
      return { code: 0, out };
    } catch (error) {
      const failed = error as { status: number; stdout: string };
      return { code: failed.status, out: failed.stdout };
    }
  };

  it('should exit 2 when any argument is missing', () => {
    const args = files({});
    for (let n = 0; n < args.length; n += 1)
      expect(run(args.slice(0, n)).code, `${n} given`).toBe(2);
  });

  it('should exit 1 and name the case when it changed and nothing explains it', () => {
    const { code, out } = run(files({ journey: { b: { exact: exactOf(b) } } }));
    expect(code).toBe(1);
    expect(out).toContain('journey · b: changed');
  });

  it('should exit 0 and print the case when its change is named', () => {
    const { code, out } = run(
      files({ journey: { b: { exact: exactOf(h), regenerationRegisterId: '5.77' } } })
    );
    expect(code).toBe(0);
    expect(out).toContain('::notice::journey · b: behaviour changed on purpose, no id → 5.77');
    expect(out).toContain('Identical: 0 recorded cases in 1 families; 1 changed on purpose.');
  });

  it('should write the same lines to the run summary when a case is named, and nothing otherwise', () => {
    const entry = { exact: exactOf(h), regenerationRegisterId: '5.77', row: 'walk' };
    const args = files({ journey: { b: entry } });
    const summary = join(args[0]!, '../summary.md');
    expect(run(args, summary).code).toBe(0);
    const text = readFileSync(summary, 'utf8');
    expect(text).toContain("### Recorded cases that are not main's");
    expect(text).toContain('- journey · b: behaviour changed on purpose, no id → 5.77');
    expect(text).toContain('**The random walk was re-recorded.');
    const same = files({ journey: { b: { exact: exactOf(b) } } }, b);
    expect(run(same, join(same[0]!, '../none.md')).out).toContain(
      'Identical: 1 recorded cases in 1 families.'
    );
    expect(existsSync(join(same[0]!, '../none.md'))).toBe(false);
  });

  it('should say what to explain, and list every problem, when there is one', () => {
    const args = files({ journey: { b: { exact: exactOf(h), regenerationRegisterId: '5.77' } } });
    writeFileSync(
      args[3]!,
      JSON.stringify({ journey: { b: { exact: exactOf(b), regenerationRegisterId: '5.77' } } })
    );
    expect(run(args).out).toContain('5.77 → 5.77 — the SAME id as before: explain it');
    const broken = files({}, h, 'extra');
    const { code, out } = run(broken);
    expect(code).toBe(1);
    expect(out).toContain('::error::3 problem(s)');
    expect(out).toContain('b: missing from');
    expect(out).toContain('b: changed');
    expect(out).toContain("extra: only in the PR's recording");
  });

  it('should say a case came back when main had drifted', () => {
    const args = files({ journey: { b: { exact: exactOf(h) } } });
    writeFileSync(args[3]!, JSON.stringify({ journey: { b: { exact: exactOf(h) } } }));
    const { code, out } = run(args);
    expect(code).toBe(0);
    expect(out).toContain('restored to the recorded behaviour');
    expect(out).toContain('Identical: 0 recorded cases in 1 families; 1 restored.');
  });

  it('should exit 1 when a frozen case is in neither recording, and take no manifest for a family', () => {
    const args = files({ journey: { b: { exact: exactOf(b) } } }, b);
    for (const dir of args.slice(0, 2)) writeFileSync(join(dir, 'manifest.json'), '{"x":{}}');
    expect(run(args).out).toContain('1 recorded cases in 1 families');
    writeFileSync(args[2]!, JSON.stringify({ journey: { b: 'h', gone: 'h' } }));
    const { code, out } = run(args);
    expect(code).toBe(1);
    expect(out).toContain('gone: a frozen case is missing');
  });

  it('should exit 1 when a hash moved unnamed though the recordings are identical', () => {
    const { code, out } = run(files({ journey: { b: { exact: 'moved' } } }, b));
    expect(code).toBe(1);
    expect(out).toContain('names no register id');
  });

  it('should warn loudly when the random walk is re-recorded, and not for another case', () => {
    const entry = { exact: exactOf(h), regenerationRegisterId: '5.77' };
    expect(run(files({ journey: { b: { ...entry, row: 'walk' } } })).out).toMatch(
      /^::warning::The random walk was re-recorded/m
    );
    expect(run(files({ journey: { b: { ...entry, row: 2 } } })).out).not.toContain('::warning::');
  });

  it('should print no second workflow command when an id carries a line break', () => {
    const { code, out } = run(files({ journey: { b: { exact: exactOf(b) } } }, b, '\n::notice::X'));
    expect(code).toBe(1);
    expect(out).not.toMatch(/^::notice::X/m);
  });

  it('should fail when a manifest cannot be read', () => {
    const args = files({});
    writeFileSync(args[4]!, 'not json');
    expect(run(args).code).not.toBe(0);
  });
});

describe('LEDGER-CHAR-1 · what an update run refuses before it writes', () => {
  const run = (over: Partial<Parameters<typeof updateProblem>[0]> = {}) =>
    updateProblem({
      committed: true,
      recorded: true,
      initial: false,
      names: ['a'],
      existing: ['a', 'b'],
      registerId: '5.1',
      ...over,
    });

  it.each([
    ['no case is named', { names: [] }, /name the cases/],
    ['it is a first recording and goldens exist', { initial: true }, /first recording only/],
    [
      'it is a first recording of everything and goldens exist',
      { initial: true, names: [] },
      /first recording only/,
    ],
    ['a case exists and no id is given', { registerId: undefined }, /needs CHAR_REGISTER_ID/],
    ['a case exists and the id is malformed', { registerId: 'later' }, /needs CHAR_REGISTER_ID/],
    [
      'one of two cases exists and no id is given',
      { names: ['n', 'b'], registerId: undefined },
      /re-recording b needs/,
    ],
    [
      'nothing is recorded yet and it is not called a first recording',
      { recorded: false, existing: [], names: [] },
      /needs CHAR_INITIAL=1/,
    ],
  ] as const)('should refuse when %s', (_name, over, problem) => {
    expect(run(over as never)).toMatch(problem);
  });

  it.each([
    ['an existing case names its id', {}],
    ['a new case names none', { names: ['n'], registerId: undefined }],
    ['it is the first recording', { recorded: false, initial: true, existing: [], names: [] }],
    [
      'it is a first recording of named cases',
      { recorded: false, existing: [], names: ['n'], registerId: undefined },
    ],
    ['it records elsewhere', { committed: false, names: [], initial: true }],
  ] as const)('should go ahead when %s', (_name, over) => {
    expect(run(over as never)).toBeNull();
  });

  it('should run the refusal once, before any test file, when the update config runs', () => {
    expect(charConfig.test?.globalSetup).toEqual(['./scripts/characterization/updateTeardown.ts']);
  });
});

describe('LEDGER-CHAR-1 · the anchors outside the judge', () => {
  const read = (file: string) =>
    JSON.parse(readFileSync(join(__dirname, 'characterization', file), 'utf8')) as Record<
      string,
      Record<string, unknown>
    >;
  const count = (all: Record<string, object>) =>
    Object.values(all).reduce((n, cases) => n + Object.keys(cases).length, 0);

  it('should hold every frozen case and a manifest entry for each when the anchors are read', () => {
    const frozen = read('frozen.json');
    const manifest = read('goldens/manifest.json');
    // 348 at PR-1 and 37 at PR-3·0; cases are added, never removed. Raise it when cases are added.
    expect(count(frozen)).toBeGreaterThanOrEqual(385);
    expect(count(manifest)).toBeGreaterThanOrEqual(385);
    const missing = Object.entries(frozen).flatMap(([family, cases]) =>
      Object.keys(cases).filter((id) => !manifest[family]?.[id])
    );
    expect(missing).toEqual([]);
  });
});
