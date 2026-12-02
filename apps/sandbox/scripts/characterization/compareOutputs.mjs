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

/** Ids come from the PR's tree: a newline in one must not start a workflow command. */
const safe = (text) => text.replace(/[\r\n]+/g, ' ');

const all = [...problems, ...result.problems];
if (all.length > 0) {
  console.log(`::error::${all.length} problem(s) (LEDGER-CHAR-1):`);
  console.log(`  ${all.slice(0, 50).map(safe).join('\n  ')}`);
  process.exit(1);
}
const WHAT = {
  named: 'behaviour changed on purpose',
  restored: 'restored to the recorded behaviour (main had drifted)',
  inputs: 'recording inputs changed on purpose (checked by the suite, not here)',
  marker: 'only its register id changed',
};
const lines = permitted.map((p) =>
  safe(
    `${p.family} · ${p.id}: ${WHAT[p.kind]}${p.kind === 'restored' ? '' : `, ${p.from ?? 'no id'} → ${p.to ?? 'no id'}`}${p.doubt ? ` — ${p.doubt}: explain it in the PR record` : ''}`
  )
);
for (const line of lines) console.log(`::notice::${line}`);
const walks = permitted.filter((p) => p.walk && p.kind === 'named');
const WALK_WARNING =
  'The random walk was re-recorded. It keeps only a hash per step, so it can no longer show an accidental change in this PR: a named change that moves the walk needs a direct case for every behaviour only the walk covers, or a review that says why not.';
if (walks.length > 0) console.log(`::warning::${WALK_WARNING}`);
if (lines.length > 0 && process.env.GITHUB_STEP_SUMMARY)
  appendFileSync(
    process.env.GITHUB_STEP_SUMMARY,
    `### Recorded cases that are not main's\n\n${lines.map((l) => `- ${l}`).join('\n')}\n${walks.length > 0 ? `\n**${WALK_WARNING}**\n` : ''}`
  );
const named = permitted.filter((p) => p.kind === 'named').length;
const restored = permitted.filter((p) => p.kind === 'restored').length;
console.log(
  `Identical: ${result.compared - named - restored} recorded cases in ${result.families} families${named > 0 ? `; ${named} changed on purpose` : ''}${restored > 0 ? `; ${restored} restored` : ''}.`
);
