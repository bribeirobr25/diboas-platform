/**
 * ⛑ LEDGER-CHAR-1 · the parts of an update run that touch files (plan P12b B8), each given the folders
 * it works on, so `updateRun.test.ts` runs the real ones on throwaway folders. The Vitest wiring is in
 * `updateTeardown.ts` (once per run) and `updateSetup.ts` (per test file).
 */
import {
  appendFileSync,
  copyFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import type {
  CaseDef,
  Observation,
} from '../../src/lib/ledger/decide/__tests__/characterization/harness';
import { encode } from '../../src/lib/ledger/decide/__tests__/characterization/recorder';
import {
  hashes,
  type Golden,
  type Manifest,
} from '../../src/lib/ledger/decide/__tests__/characterization/compare';
import { updateProblem } from './regenerations.mjs';

/** CI's Node; goldens recorded on 22 and 24 were byte-identical at PR-1 (`CHAR_ALLOW_NODE`). */
const REQUIRED_NODE_MAJOR = 24;

/** The ids a run recorded, so a mistyped or never-run name fails. */
const SEEN = '.seen-case-ids';

const read = <T>(file: string, fallback: T): T =>
  existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as T) : fallback;

/** The same folder, however it is spelled (relative, trailing slash, through a link). */
const samePlace = (a: string, b: string) =>
  resolve(a) === resolve(b) ||
  (existsSync(a) && existsSync(b) && realpathSync(a) === realpathSync(b));

export interface UpdatePlan {
  names: string[];
  committed: boolean;
  existing: string[];
  /** Where to record: the folder asked for, or a staging copy of the committed one. */
  outDir: string;
  marker: string;
}

/** Refuses what the run may not do, then says where it records. Throws before anything is written. */
export function planUpdate(
  env: Record<string, string | undefined>,
  committedDir: string,
  nodeMajor: number
): UpdatePlan {
  if (nodeMajor !== REQUIRED_NODE_MAJOR && env.CHAR_ALLOW_NODE !== String(nodeMajor))
    throw new Error(
      `char:update records on Node ${REQUIRED_NODE_MAJOR} only (CI's); this is Node ${nodeMajor}.`
    );
  const names = (env.CHAR_CASES ?? '')
    .split(',')
    .map((name) => name.trim())
    .filter(Boolean);
  const committed = !env.CHAR_OUT || samePlace(env.CHAR_OUT, committedDir);
  const manifest = read<Manifest>(join(committedDir, 'manifest.json'), {});
  const existing = Object.values(manifest).flatMap((entries) => Object.keys(entries));
  const problem = updateProblem({
    committed,
    recorded: existing.length > 0,
    initial: env.CHAR_INITIAL === '1',
    names,
    existing,
    ...(env.CHAR_REGISTER_ID ? { registerId: env.CHAR_REGISTER_ID } : {}),
  });
  if (problem) throw new Error(`char:update: ${problem}`);
  if (!committed) return { names, committed, existing, outDir: resolve(env.CHAR_OUT!), marker: '' };
  const outDir = mkdtempSync(join(tmpdir(), 'char-update-'));
  if (existsSync(committedDir)) cpSync(committedDir, outDir, { recursive: true });
  return { names, committed, existing, outDir, marker: env.CHAR_REGISTER_ID ?? '' };
}

/** What `characterize` hands its observations to in an update run. */
export function createSink({
  outDir,
  marker,
  existing,
  names,
}: Pick<UpdatePlan, 'outDir' | 'marker' | 'existing' | 'names'>) {
  const only = new Set(names);
  const known = new Set(existing);
  const pending = new Map<
    string,
    Map<string, { def: CaseDef; fixed: Observation; advancing: Observation }>
  >();
  const sorted = <T>(all: Record<string, T>) =>
    Object.fromEntries(
      Object.keys(all)
        .sort()
        .map((k) => [k, all[k]!])
    );
  return {
    collect(family: string, def: CaseDef, fixed: Observation, advancing: Observation) {
      if (only.size > 0 && !only.has(def.id)) return;
      mkdirSync(outDir, { recursive: true });
      appendFileSync(join(outDir, SEEN), `${def.id}\n`);
      if (!pending.has(family)) pending.set(family, new Map());
      pending.get(family)!.set(def.id, { def, fixed, advancing });
    },
    done(family: string) {
      const collected = pending.get(family);
      if (!collected) return;
      const goldenFile = join(outDir, `${family}.json`);
      const manifestFile = join(outDir, 'manifest.json');
      const golden = only.size > 0 ? read<Golden>(goldenFile, {}) : {};
      const manifest = read<Manifest>(manifestFile, {});
      const entries = only.size > 0 ? { ...(manifest[family] ?? {}) } : {};
      for (const [id, { def, fixed, advancing }] of collected) {
        golden[id] = JSON.parse(encode({ fixed, advancing }));
        entries[id] = {
          row: def.row,
          ...hashes(fixed, advancing),
          ...(def.pinnedDefect ? { pinnedDefect: def.pinnedDefect } : {}),
          ...(marker && known.has(id) ? { regenerationRegisterId: marker } : {}),
        };
      }
      writeFileSync(goldenFile, `${encode(sorted(golden))}\n`);
      manifest[family] = sorted(entries);
      writeFileSync(manifestFile, `${JSON.stringify(sorted(manifest), null, 2)}\n`);
    },
  };
}

/**
 * Ends a run: every name must have been recorded; only then are the staged files formatted and the
 * changed ones copied over. A refused, failed or killed run leaves the committed folder untouched.
 */
export function finishUpdate(
  { names, committed, outDir }: Pick<UpdatePlan, 'names' | 'committed' | 'outDir'>,
  committedDir: string,
  format: (files: string[]) => void
): void {
  const seenFile = join(outDir, SEEN);
  const seen = new Set(
    existsSync(seenFile) ? readFileSync(seenFile, 'utf8').split('\n').filter(Boolean) : []
  );
  rmSync(seenFile, { force: true });
  try {
    const unrecorded = names.filter((id) => !seen.has(id));
    if (unrecorded.length > 0)
      throw new Error(
        `char:update: not recorded: ${unrecorded.join(', ')} (no such case, a file filter that leaves it out, or an earlier failure above). Nothing was written.`
      );
    if (!committed) return;
    const staged = readdirSync(outDir).filter((file) => file.endsWith('.json'));
    format(staged.map((file) => join(outDir, file)));
    mkdirSync(committedDir, { recursive: true });
    for (const file of staged) {
      const to = join(committedDir, file);
      if (!existsSync(to) || !readFileSync(to).equals(readFileSync(join(outDir, file))))
        copyFileSync(join(outDir, file), to);
    }
  } finally {
    if (committed) rmSync(outDir, { recursive: true, force: true });
  }
}
