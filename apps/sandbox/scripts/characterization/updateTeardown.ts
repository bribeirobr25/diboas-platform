/**
 * ⛑ LEDGER-CHAR-1 · around an update run, once. BEFORE: what the run may not do is refused, before
 * anything is written (`updateProblem`), and the ids the manifest knows are handed to the setup file.
 * AFTER: every id named in `CHAR_CASES` must have been recorded
 * (a mistyped id used to exit 0 and write nothing), and the committed files are formatted the way
 * they are committed (P12b B8), so a re-recording's diff is the cases it changed. Global teardown of
 * the update config only.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { updateProblem } from './regenerations.mjs';

const COMMITTED = join(__dirname, '../../src/lib/ledger/decide/__tests__/characterization/goldens');

const CASES = join(COMMITTED, '../cases');

export default function setup() {
  const outDir = process.env.CHAR_OUT || COMMITTED;
  const names = (process.env.CHAR_CASES ?? '').split(',').filter(Boolean);
  const manifestFile = join(COMMITTED, 'manifest.json');
  const existing = existsSync(manifestFile)
    ? Object.values(
        JSON.parse(readFileSync(manifestFile, 'utf8')) as Record<string, object>
      ).flatMap((entries) => Object.keys(entries))
    : [];
  /** A case that is not recorded yet must at least be written in a case file. */
  const sources = readdirSync(CASES)
    .map((file) => readFileSync(join(CASES, file), 'utf8'))
    .join('\n');
  const isWritten = (id: string) => sources.includes(`'${id}'`) || sources.includes(`"${id}"`);
  const problem = updateProblem({
    committed: outDir === COMMITTED,
    recorded: existing.length > 0,
    initial: process.env.CHAR_INITIAL === '1',
    names,
    existing,
    known: names.filter((id) => existing.includes(id) || isWritten(id)),
    ...(process.env.CHAR_REGISTER_ID ? { registerId: process.env.CHAR_REGISTER_ID } : {}),
  });
  if (problem) throw new Error(`char:update: ${problem}`);
  process.env.CHAR_EXISTING_AT_START = JSON.stringify(existing);

  return () => {
    const seenFile = join(outDir, '.seen-case-ids');
    const seen = new Set(
      existsSync(seenFile) ? readFileSync(seenFile, 'utf8').split('\n').filter(Boolean) : []
    );
    rmSync(seenFile, { force: true });
    const unknown = names.filter((id) => !seen.has(id));
    if (unknown.length > 0) throw new Error(`char:update: no such case: ${unknown.join(', ')}`);
    if (outDir !== COMMITTED || names.length === 0) return;
    const root = createRequire(join(__dirname, '../../../../package.json'));
    execFileSync(
      process.execPath,
      [
        root.resolve('prettier/bin/prettier.cjs'),
        '--ignore-path',
        '/dev/null',
        '--write',
        ...readdirSync(COMMITTED)
          .filter((file) => file.endsWith('.json'))
          .map((file) => join(COMMITTED, file)),
      ],
      { stdio: 'ignore' }
    );
  };
}
