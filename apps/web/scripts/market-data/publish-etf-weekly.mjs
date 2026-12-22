#!/usr/bin/env node
/**
 * publish-etf-weekly.mjs: copy this week's ETF summary from the store into the repository
 * (plan MP-12). Read-only on the store; writes one file, `etf01-weekly.json`.
 *
 *   node publish-etf-weekly.mjs --store <dir>/market --store-commit <sha> [--as-of <ISO instant>]
 *
 * Takes the newest summary of the Friday the run expects that was already computed at the run. With
 * none, it writes nothing and says so: the old file then belongs to an older week, and the score
 * reads "no summary" from its date. Exit 0 = written or nothing to write, 1 = refused.
 */
import fs from 'node:fs';
import path from 'node:path';
import { isDirectInvocation } from '../market-refresh/lib/invocation.mjs';
import { writeFileAtomic } from '../market-refresh/lib/atomic.mjs';
import {
  ETF_WEEKLY_PATH,
  expectedReference,
  toEtfWeekly,
} from '../market-refresh/lib/etf-weekly.mjs';

/** The newest usable summary for a run at `nowMs`, or null. */
export function pickSummary(storeDir, nowMs) {
  const reference = expectedReference(nowMs);
  const dir = path.join(storeDir, 'etf', 'summary', reference);
  if (!fs.existsSync(dir)) return { reference, summary: null };
  const usable = fs
    .readdirSync(dir)
    .filter((n) => n.endsWith('.json'))
    .map((n) => JSON.parse(fs.readFileSync(path.join(dir, n), 'utf8')))
    .filter((s) => Date.parse(s.computed_at) <= nowMs)
    .sort(
      (a, b) =>
        Date.parse(a.cutoff) - Date.parse(b.cutoff) ||
        Date.parse(a.computed_at) - Date.parse(b.computed_at)
    );
  const summary = usable.at(-1) ?? null;
  if (summary && summary.reference_week_end !== reference)
    throw new Error(`the summary filed under ${reference} describes ${summary.reference_week_end}`);
  return { reference, summary };
}

export function publishEtfWeekly({ storeDir, storeCommit, nowMs, out = ETF_WEEKLY_PATH }) {
  const { reference, summary } = pickSummary(storeDir, nowMs);
  if (!summary) return { written: false, reference };
  const record = toEtfWeekly(summary, storeCommit);
  writeFileAtomic(out, `${JSON.stringify(record, null, 2)}\n`);
  return { written: true, reference, state: record.state };
}

if (isDirectInvocation(import.meta.url)) {
  const arg = (name) => {
    const i = process.argv.indexOf(name);
    return i === -1 ? undefined : process.argv[i + 1];
  };
  const storeDir = arg('--store');
  const storeCommit = arg('--store-commit');
  const nowMs = arg('--as-of') ? Date.parse(arg('--as-of')) : Date.now();
  if (!storeDir || !storeCommit || !Number.isFinite(nowMs)) {
    console.error(
      'usage: publish-etf-weekly.mjs --store <dir>/market --store-commit <sha> [--as-of <ISO>]'
    );
    process.exit(1);
  }
  try {
    const res = publishEtfWeekly({ storeDir, storeCommit, nowMs });
    console.log(
      res.written
        ? `[etf-weekly] wrote the summary of the week ending ${res.reference} (${res.state})`
        : `[etf-weekly] no summary for the week ending ${res.reference}: nothing written`
    );
  } catch (e) {
    console.error(`✖ etf-weekly: ${e.message}; nothing written`);
    process.exit(1);
  }
}
