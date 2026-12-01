/**
 * ⛑ LEDGER-CHAR-1 · around an update run, once (P12b B8). Global setup of the update config only.
 *
 * BEFORE: what the run may not do is refused, and a run into the COMMITTED folder is pointed at a
 * staging copy of it, outside the repository (`planUpdate`).
 * AFTER: only when every name was really recorded, the staged files are formatted the way they are
 * committed, and the ones that changed are copied over (`finishUpdate`).
 */
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { finishUpdate, planUpdate } from './updateRun';

const COMMITTED = join(__dirname, '../../src/lib/ledger/decide/__tests__/characterization/goldens');
const ROOT = join(__dirname, '../../../..');

export default function setup() {
  const plan = planUpdate(process.env, COMMITTED, Number(process.versions.node.split('.')[0]));
  // Read by `updateSetup.ts`, which loads again for every test file, after earlier ones were written.
  process.env.CHAR_PLAN = JSON.stringify(plan);

  return () =>
    finishUpdate(plan, COMMITTED, (files) =>
      execFileSync(
        process.execPath,
        [
          createRequire(join(ROOT, 'package.json')).resolve('prettier/bin/prettier.cjs'),
          '--config',
          join(ROOT, '.prettierrc.json'),
          '--write',
          ...files,
        ],
        { stdio: 'ignore' }
      )
    );
}
