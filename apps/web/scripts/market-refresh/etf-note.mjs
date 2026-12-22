#!/usr/bin/env node
/**
 * etf-note.mjs: what the refresh PR says about ETF-01 (plan MP-12), read from the computed run.
 * Prints step outputs (`hold`, `note`) for the weekly workflow, and stops the run when it cannot read it.
 *
 *   node etf-note.mjs | tee -a "$GITHUB_OUTPUT"   (under `shell: bash`, for pipefail)
 *
 * `hold` is true when the summary asked for a person to look first (damaged data, a calendar that
 * does not cover the week, or two sources that disagree): the PR is then titled and labelled so.
 */
import fs from 'node:fs';
import path from 'node:path';
import { isDirectInvocation } from './lib/invocation.mjs';
import { isSuspendedEtf } from './lib/etf-suspension.mjs';
import { SHARED_DIR } from './lib/paths.mjs';

/** @returns {{hold: boolean, note: string}} one line each, safe as a step output */
export function etfNote(computed) {
  const etf = computed.signals.find((s) => s.id === 'ETF-01');
  const hold = etf.values?.holdForReview === true;
  const reading =
    etf.state !== 'UNAVAILABLE'
      ? `${etf.state}, ${etf.values.positives} of the last ${etf.values.weeks} full weeks above zero, to ${etf.anchor}.`
      : isSuspendedEtf(etf)
        ? 'paused by decision, 0 points.'
        : `no reading this week (${etf.values?.reason}), 0 points.`;
  return {
    hold,
    note: `ETF-01: ${reading}${hold ? ' The summary asks for a review: look at the ETF data in the store before merging.' : ''}`,
  };
}

if (isDirectInvocation(import.meta.url)) {
  const computed = JSON.parse(fs.readFileSync(path.join(SHARED_DIR, 'computed.json'), 'utf8'));
  const { hold, note } = etfNote(computed);
  console.log(`hold=${hold}\nnote=${note}`);
}
