/**
 * ⛑ LEDGER-CHAR-1 · the update run on throwaway folders (plan P12b B8; S1a PR-3b review).
 *
 * The real plan, sink and finish, each given a folder: what they refuse, what they mark, and that a
 * run which does not finish leaves the committed goldens untouched.
 */
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { hashes } from './characterization/compare';
import type { CaseDef, Observation } from './characterization/harness';
import {
  createSink,
  finishUpdate,
  planUpdate,
  type UpdatePlan,
} from '../../../../../scripts/characterization/updateRun';

const observation = (result: unknown): Observation => ({
  args: [],
  timeline: [],
  result,
  stateAfter: {},
  storage: {},
  ids: 0,
  clockReads: 0,
  stateMutated: false,
  inputsMutated: false,
  sharedReferences: [],
});
const def = (id: string, over: Partial<CaseDef> = {}): CaseDef => ({
  id,
  row: 1,
  label: { expected: 'noop' },
  run: () => undefined,
  ...over,
});
const readJson = (file: string) =>
  JSON.parse(readFileSync(file, 'utf8')) as Record<string, Record<string, unknown>>;

let root: string;
let committed: string;
const contents = () =>
  Object.fromEntries(
    readdirSync(committed).map((f) => [f, readFileSync(join(committed, f), 'utf8')])
  );
const old = { row: 1, exact: 'old', canonical: 'old' };

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'char-run-'));
  committed = join(root, 'goldens');
  mkdirSync(committed);
  vi.stubEnv('TMPDIR', root);
  writeFileSync(
    join(committed, 'journey.json'),
    JSON.stringify({ a: { fixed: 1, advancing: 1 }, z: { fixed: 2, advancing: 2 } })
  );
  writeFileSync(join(committed, 'core.json'), JSON.stringify({ c: { fixed: 3, advancing: 3 } }));
  writeFileSync(
    join(committed, 'manifest.json'),
    JSON.stringify({ journey: { a: old, z: old }, core: { c: old } })
  );
});
afterEach(() => {
  vi.unstubAllEnvs();
  rmSync(root, { recursive: true, force: true });
});
const staging = () => readdirSync(root).filter((f) => f.startsWith('char-update-'));
const plan = (env: Record<string, string>, major = 24) => planUpdate(env, committed, major);

describe('LEDGER-CHAR-1 · planning an update run', () => {
  it.each([
    ['Node is another major', { CHAR_CASES: 'n' }, 22, /Node 24 only/],
    [
      'another major is allowed than the one running',
      { CHAR_CASES: 'n', CHAR_ALLOW_NODE: '20' },
      22,
      /Node 24/,
    ],
    ['no case is named', {}, 24, /name the cases/],
    ['only blanks are named', { CHAR_CASES: ' , ' }, 24, /name the cases/],
    ['a case exists and no id says why', { CHAR_CASES: 'n, a' }, 24, /re-recording a needs/],
    ['it claims to be the first recording', { CHAR_INITIAL: '1' }, 24, /first recording only/],
  ])('should refuse, staging nothing, when %s', (_name, env, major, problem) => {
    expect(() => plan(env as Record<string, string>, major)).toThrow(problem);
    expect(staging()).toEqual([]);
  });

  it.each([
    ['a trailing slash', () => `${committed}/`],
    ['a relative path', () => relative(process.cwd(), committed)],
    [
      'a link',
      () => {
        symlinkSync(committed, join(root, 'link'));
        return join(root, 'link');
      },
    ],
  ])(
    'should treat the committed folder as committed when it is spelled with %s',
    (_name, spell) => {
      expect(() => plan({ CHAR_OUT: spell(), CHAR_CASES: 'a' })).toThrow(/needs CHAR_REGISTER_ID/);
    }
  );

  it('should record elsewhere, unmarked and unstaged, when another folder is asked for', () => {
    const out = join(root, 'out');
    expect(plan({ CHAR_OUT: out, CHAR_REGISTER_ID: '5.1' })).toEqual({
      names: [],
      committed: false,
      existing: ['a', 'z', 'c'],
      outDir: out,
      marker: '',
    });
    expect(staging()).toEqual([]);
  });

  it('should stage a copy of the committed folder when cases are named', () => {
    const p = plan({ CHAR_CASES: ' a , n ', CHAR_REGISTER_ID: '5.1' });
    expect(p).toMatchObject({ names: ['a', 'n'], committed: true, marker: '5.1' });
    expect(p.outDir).not.toBe(committed);
    expect(readdirSync(p.outDir).sort()).toEqual(readdirSync(committed).sort());
  });

  it('should allow another major when it names the one running', () => {
    expect(plan({ CHAR_CASES: 'n', CHAR_ALLOW_NODE: '22' }, 22).names).toEqual(['n']);
  });
});

describe('LEDGER-CHAR-1 · recording and finishing an update run', () => {
  const format = vi.fn();
  function record(p: UpdatePlan, ids: string[]) {
    const sink = createSink(p);
    for (const id of ids)
      sink.collect('journey', def(id, { pinnedDefect: '5.9' }), observation(id), observation([id]));
    sink.done('journey');
    sink.done('core');
  }

  it('should add the new case, mark the one that existed and touch no other', () => {
    const before = contents();
    const p = plan({ CHAR_CASES: 'a,n', CHAR_REGISTER_ID: '5.1' });
    record(p, ['n', 'b-not-named', 'a']);
    expect(contents(), 'nothing is committed while recording').toEqual(before);
    finishUpdate(p, committed, format);

    const golden = readJson(join(committed, 'journey.json'));
    expect(Object.keys(golden)).toEqual(['a', 'n', 'z']);
    expect(golden.a).toEqual({ fixed: observation('a'), advancing: observation(['a']) });
    expect(golden.z).toEqual({ fixed: 2, advancing: 2 });
    const manifest = readJson(join(committed, 'manifest.json'));
    const recorded = (id: string) => ({
      row: 1,
      ...hashes(observation(id), observation([id])),
      pinnedDefect: '5.9',
    });
    expect(manifest).toEqual({
      core: { c: old },
      journey: { a: { ...recorded('a'), regenerationRegisterId: '5.1' }, n: recorded('n'), z: old },
    });
    expect(Object.keys(manifest)).toEqual(['core', 'journey']);
    expect(Object.keys(manifest.journey!)).toEqual(['a', 'n', 'z']);
    expect(contents()['core.json']).toBe(before['core.json']);
    expect(readdirSync(committed).sort()).toEqual(['core.json', 'journey.json', 'manifest.json']);
    expect(format.mock.calls[0]![0].map((f: string) => f.split('/').pop()).sort()).toEqual([
      'core.json',
      'journey.json',
      'manifest.json',
    ]);
    expect(staging()).toEqual([]);
  });

  it('should change nothing when one named case was never recorded', () => {
    const before = contents();
    const p = plan({ CHAR_CASES: 'a,typo', CHAR_REGISTER_ID: '5.1' });
    record(p, ['a']);
    expect(() => finishUpdate(p, committed, format)).toThrow(/not recorded: typo/);
    expect(contents()).toEqual(before);
    expect(staging()).toEqual([]);
  });

  it('should change nothing when the formatting fails', () => {
    const before = contents();
    const p = plan({ CHAR_CASES: 'n' });
    record(p, ['n']);
    expect(() =>
      finishUpdate(p, committed, () => {
        throw new Error('no prettier');
      })
    ).toThrow('no prettier');
    expect(contents()).toEqual(before);
    expect(staging()).toEqual([]);
  });

  it('should keep a recording made elsewhere, and only that', () => {
    const before = contents();
    const p = plan({ CHAR_OUT: join(root, 'out') });
    record(p, ['a', 'q']);
    finishUpdate(p, committed, format);
    expect(Object.keys(readJson(join(root, 'out/journey.json')))).toEqual(['a', 'q']);
    expect(existsSync(join(root, 'out/.seen-case-ids'))).toBe(false);
    expect(contents()).toEqual(before);
  });
});
