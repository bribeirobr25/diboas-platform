/**
 * ⛑ LEDGER-CHAR-1 · compare two recordings case by case (the CI job `ledger-char-base`; plan P12
 * D11 as amended by P12a J5 and P12b B7; register 5.1029, 5.1008).
 *
 * Reads each family file (`<family>.json`; `manifest.json` is not a family) from both folders, the
 * base's `frozen.json`, the base's manifest and the PR's manifest (read from git as data; no PR code
 * runs here). A changed case the PR's manifest names by register id is permitted and printed
 * (`permitRegenerations`); everything else must be identical (`compareRecordings`). Exit codes: 0
 * identical or permitted; 1 any problem (named), and also a folder or file that cannot be read; 2 a
 * usage error.
 *
 * Usage: node compareOutputs.mjs <base-dir> <head-dir> <base frozen.json> <base manifest> <PR manifest>
 */
import { appendFileSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { compareRecordings } from './compareRecordings.mjs';
import { permitRegenerations } from './regenerations.mjs';

const [baseDir, headDir, frozenPath, baseManifestPath, headManifestPath] = process.argv.slice(2);
if (!baseDir || !headDir || !frozenPath || !baseManifestPath || !headManifestPath) {
  console.error(
    'usage: node compareOutputs.mjs <base-dir> <head-dir> <base frozen.json> <base manifest> <PR manifest>'
  );
  process.exit(2);
}

/** Every family file in `dir`, parsed. A missing folder reads as no family (the floor then fails). */
function readFamilies(dir) {
  let files;
  try {
    files = readdirSync(dir).filter((f) => f.endsWith('.json') && f !== 'manifest.json');
  } catch (error) {
    if (error?.code === 'ENOENT') return {};
    console.log(`::error::cannot read the recording folder ${dir}: ${error?.message ?? error}`);
    process.exit(1);
  }
  return Object.fromEntries(
    files.map((f) => [f.replace(/\.json$/, ''), JSON.parse(readFileSync(join(dir, f), 'utf8'))])
  );
}
const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'));

const base = readFamilies(baseDir);
const { compared, permitted, problems } = permitRegenerations(
  base,
  readFamilies(headDir),
  readJson(baseManifestPath),
  readJson(headManifestPath)
);
const result = compareRecordings(base, compared, readJson(frozenPath));

const all = [...problems, ...result.problems];
if (all.length > 0) {
  console.log(`::error::${all.length} problem(s) (LEDGER-CHAR-1):`);
  console.log(`  ${all.slice(0, 50).join('\n  ')}`);
  process.exit(1);
}
const lines = permitted.map(
  (p) =>
    `${p.family} · ${p.id}: ${p.recordingChanged ? 'behaviour' : 'recording inputs'} changed on purpose, ${p.from ?? 'no id'} → ${p.to}${p.reused ? ' (the SAME id as before: explain it in the PR record)' : ''}`
);
for (const line of lines) console.log(`::notice::${line}`);
if (lines.length > 0 && process.env.GITHUB_STEP_SUMMARY)
  appendFileSync(
    process.env.GITHUB_STEP_SUMMARY,
    `### Recorded cases changed on purpose\n\n${lines.map((l) => `- ${l}`).join('\n')}\n`
  );
const changed = permitted.filter((p) => p.recordingChanged).length;
console.log(
  `Identical: ${result.compared - changed} recorded cases in ${result.families} families${changed > 0 ? `; ${changed} changed on purpose` : ''}.`
);
