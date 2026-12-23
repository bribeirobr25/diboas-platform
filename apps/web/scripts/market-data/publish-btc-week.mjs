#!/usr/bin/env node
/**
 * publish-btc-week.mjs: copy Bitcoin's price on the last two finished Fridays from the store into
 * the repository (docs #368, PR W). Read-only on the store; writes one file, `btc-week.json`.
 *
 *   node publish-btc-week.mjs --store <dir>/market --store-commit <sha> [--as-of <ISO instant>]
 *
 * Without both prices it writes nothing: the committed file then belongs to an older week, which
 * `weekPriceFor` refuses by its date. Exit 0 = written, 1 = nothing written.
 */
import fs from 'node:fs';
import path from 'node:path';
import { isDirectInvocation } from '../market-refresh/lib/invocation.mjs';
import { writeFileAtomic } from '../market-refresh/lib/atomic.mjs';
import { BTC_WEEK_PATH, buildBtcWeek } from '../market-refresh/lib/btc-week.mjs';
import { readCsvText } from './store.mjs';

export function publishBtcWeek({ storeDir, storeCommit, nowMs, out = BTC_WEEK_PATH }) {
  const rows = readCsvText(fs.readFileSync(path.join(storeDir, 'daily', 'btc.csv'), 'utf8'));
  const record = buildBtcWeek(rows, { nowMs, storeCommit });
  writeFileAtomic(out, `${JSON.stringify(record, null, 2)}\n`);
  return record;
}

if (isDirectInvocation(import.meta.url)) {
  const arg = (name) => {
    const i = process.argv.indexOf(name);
    return i === -1 ? undefined : process.argv[i + 1];
  };
  const storeDir = arg('--store');
  const storeCommit = arg('--store-commit');
  const nowMs = process.argv.includes('--as-of') ? Date.parse(arg('--as-of')) : Date.now();
  if (!storeDir || !storeCommit || !Number.isFinite(nowMs)) {
    console.error(
      'usage: publish-btc-week.mjs --store <dir>/market --store-commit <sha> [--as-of <ISO>]'
    );
    process.exit(1);
  }
  try {
    const { from, to } = publishBtcWeek({ storeDir, storeCommit, nowMs });
    console.log(`Bitcoin's weekly price: ${from.usd} (${from.date}) to ${to.usd} (${to.date}).`);
  } catch (e) {
    console.error(`✖ ${e.message}; nothing written`);
    process.exit(1);
  }
}
