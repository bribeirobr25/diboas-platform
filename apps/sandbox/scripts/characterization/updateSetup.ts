/**
 * ⛑ LEDGER-CHAR-1 · the ONLY code that writes goldens (plan P12 D11; P12b B8). Loaded solely by
 * `vitest.char-update.config.mts` (`pnpm --filter sandbox char:update`), never by the normal
 * run, so the comparison can never rewrite what it compares against.
 *
 * - `CHAR_OUT=<dir>` writes there instead of the committed folder (the CI base job,
 *   `ledger-char-base`, records the base's and the PR's output this way and compares them).
 * - Into the COMMITTED folder, only named cases: `CHAR_CASES=a,b`. A case that already exists also
 *   needs `CHAR_REGISTER_ID=5.x` and is marked with it; a NEW case carries no marker. Everything that
 *   may not happen is refused before a byte is written (`updateTeardown.ts`, `updateProblem`): no names, an
 *   unknown id, a missing or malformed register id, `CHAR_INITIAL=1` once goldens exist.
 *   `../frozen.json` is never written here.
 * - The teardown then formats the family files it wrote, as they are committed.
 * - Records on Node 24 (CI's) only, unless `CHAR_ALLOW_NODE` names the running major; goldens
 *   recorded on Node 22 and 24 were byte-identical at PR-1.
 */
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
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

const REQUIRED_NODE_MAJOR = 24;
const major = Number(process.versions.node.split('.')[0]);
if (major !== REQUIRED_NODE_MAJOR && process.env.CHAR_ALLOW_NODE !== String(major)) {
  throw new Error(
    `char:update records goldens on Node ${REQUIRED_NODE_MAJOR} only (CI's); this is Node ${major}.`
  );
}

const CHARACTERIZATION = join(__dirname, '../../src/lib/ledger/decide/__tests__/characterization');
const COMMITTED = join(CHARACTERIZATION, 'goldens');
const outDir = process.env.CHAR_OUT || COMMITTED;
const only = new Set((process.env.CHAR_CASES ?? '').split(',').filter(Boolean));
const registerId = process.env.CHAR_REGISTER_ID;
const committed = outDir === COMMITTED;
const read = <T>(file: string, fallback: T): T =>
  existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as T) : fallback;

/**
 * Every case the manifest knew when the run started, from the once-per-run global setup. This file
 * loads again for every test file, after earlier families were written, so reading the manifest here
 * would take a new case for an existing one.
 */
const existing = new Set(
  JSON.parse(process.env.CHAR_EXISTING_AT_START ?? 'null') as string[] | null
);
if (process.env.CHAR_EXISTING_AT_START === undefined)
  throw new Error('char:update: the global setup did not run (vitest.char-update.config.mts).');
/** Ids actually collected, so a mistyped CHAR_CASES id fails (`updateTeardown.ts`). */
const SEEN_FILE = join(outDir, '.seen-case-ids');

const pending = new Map<
  string,
  Map<string, { def: CaseDef; fixed: Observation; advancing: Observation }>
>();

(globalThis as Record<string, unknown>).__charSink = {
  collect(family: string, def: CaseDef, fixed: Observation, advancing: Observation) {
    if (only.size > 0 && !only.has(def.id)) return;
    mkdirSync(outDir, { recursive: true });
    appendFileSync(SEEN_FILE, `${def.id}\n`);
    if (!pending.has(family)) pending.set(family, new Map());
    pending.get(family)!.set(def.id, { def, fixed, advancing });
  },
  done(family: string) {
    const collected = pending.get(family);
    if (!collected) return;
    mkdirSync(outDir, { recursive: true });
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
        ...(committed && existing.has(id) && registerId
          ? { regenerationRegisterId: registerId }
          : {}),
      };
    }
    const sortedGolden = Object.fromEntries(
      Object.keys(golden)
        .sort()
        .map((k) => [k, golden[k]])
    );
    const sortedEntries = Object.fromEntries(
      Object.keys(entries)
        .sort()
        .map((k) => [k, entries[k]])
    );
    writeFileSync(goldenFile, `${encode(sortedGolden)}\n`);
    manifest[family] = sortedEntries;
    const sortedManifest = Object.fromEntries(
      Object.keys(manifest)
        .sort()
        .map((k) => [k, manifest[k]])
    );
    writeFileSync(manifestFile, `${JSON.stringify(sortedManifest, null, 2)}\n`);
  },
};
