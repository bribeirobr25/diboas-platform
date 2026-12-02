/**
 * ⛑ LEDGER-CHAR-1 · records the goldens (plan P12 D11; P12b B8). Loaded solely by
 * `vitest.char-update.config.mts` (`pnpm --filter sandbox char:update`), never by the normal
 * run, so the comparison can never rewrite what it compares against.
 *
 * - `CHAR_OUT=<dir>` records there instead of the committed folder (the CI base job,
 *   `ledger-char-base`, records the base's and the PR's output this way and compares them).
 * - Into the COMMITTED folder, only named cases: `CHAR_CASES=a,b`. A case that already exists also
 *   needs `CHAR_REGISTER_ID=5.x` and is marked with it; a NEW case carries no marker. This file writes
 *   a staging copy; `updateTeardown.ts` refuses, checks, formats and copies it over.
 *   `../frozen.json` is never written.
 * - Records on Node 24 (CI's) only, unless `CHAR_ALLOW_NODE` names the running major; goldens
 *   recorded on Node 22 and 24 were byte-identical at PR-1.
 */
import { createSink, type UpdatePlan } from './updateRun';

if (!process.env.CHAR_PLAN)
  throw new Error('char:update: the global setup did not run (vitest.char-update.config.mts).');
(globalThis as Record<string, unknown>).__charSink = createSink(
  JSON.parse(process.env.CHAR_PLAN) as UpdatePlan
);
