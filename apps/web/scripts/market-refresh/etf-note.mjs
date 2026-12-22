#!/usr/bin/env node
/**
 * etf-note.mjs: what the refresh PR says about ETF-01 (plan MP-12), read from the computed run.
 * Prints step outputs (`hold`, `note`) for the weekly workflow, and stops the run when it cannot read it.
 *
 *   node etf-note.mjs | tee -a "$GITHUB_OUTPUT"   (under `shell: bash`, for pipefail)
 *
 * `hold` is true when the summary asked for a person to look first (damaged data, a calendar that
 * does not cover the week, or two sources that disagree), when this week's summary was refused
 * (`ETF_REFUSED=true`), or when an unmerged week carried into this PR asked for it: the PR is then
 * titled and labelled so.
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { isDirectInvocation } from './lib/invocation.mjs';
import { isSuspendedEtf } from './lib/etf-suspension.mjs';
import { readArchiveRows } from './lib/archive.mjs';
import { SHARED_DIR } from './lib/paths.mjs';

const etfOf = (signals) => (signals ?? []).find((s) => s.id === 'ETF-01');

/**
 * @param {object} computed — this run
 * @param {{addedRows?: Array<object>, refused?: boolean}} [context] `addedRows`: the archive rows
 *   this PR adds to main, a carried week's included
 * @returns {{hold: boolean, note: string}} one line each, safe as a step output
 */
export function etfNote(computed, { addedRows = [], refused = false } = {}) {
  const etf = etfOf(computed.signals);
  const today = String(computed.computed_at).slice(0, 10);
  const own = etf.values?.holdForReview === true;
  // A later run of the same day replaces the earlier one, so only other days are carried weeks.
  const carried = [
    ...new Set(
      addedRows
        .filter((row) => etfOf(row.signals)?.values?.holdForReview === true)
        .map((row) => String(row.run_at).slice(0, 10))
        .filter((day) => day !== today)
    ),
  ];
  const reading =
    etf.state !== 'UNAVAILABLE'
      ? `${etf.state}, ${etf.values.positives} of the last ${etf.values.weeks} full weeks above zero, to ${etf.anchor}.`
      : isSuspendedEtf(etf)
        ? 'paused by decision, 0 points.'
        : `no reading this week (${etf.values?.reason}), 0 points.`;
  const why = [
    own && 'The summary asks for a review: look at the ETF data in the store before merging.',
    refused && 'The newest summary was refused: see the log of the copy step before merging.',
    carried.length > 0 &&
      `This PR also carries a week that asks for a review (run of ${carried.join(', ')}).`,
  ].filter(Boolean);
  return { hold: why.length > 0, note: [`ETF-01: ${reading}`, ...why].join(' ') };
}

if (isDirectInvocation(import.meta.url)) {
  const read = (name) => fs.readFileSync(path.join(SHARED_DIR, name), 'utf8');
  const archive = read('run-archive.jsonl');
  // HEAD is main: a carried week lies in the working tree only.
  const onMain = execFileSync('git', ['show', 'HEAD:./run-archive.jsonl'], {
    cwd: SHARED_DIR,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
  const { hold, note } = etfNote(JSON.parse(read('computed.json')), {
    addedRows: readArchiveRows(archive).slice(readArchiveRows(onMain).length),
    refused: process.env.ETF_REFUSED === 'true',
  });
  console.log(`hold=${hold}\nnote=${note}`);
}
