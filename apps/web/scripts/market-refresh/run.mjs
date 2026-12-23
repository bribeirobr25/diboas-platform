#!/usr/bin/env node
/**
 * run.mjs — market-refresh pipeline orchestrator (P2: stages 1–3).
 *
 *   [1 FETCH] → [2 QUALITY GATE] → [3 ANALYZE] → computed.json + archive
 *
 * Stage 4 (template generator → editorial JSONs) is P3; until it ships, the
 * editorial files stay hand-written against THIS script's output, and the
 * reconciliation vitest (computedReconciliation.test.ts) makes regime.json
 * ↔ computed.json divergence unmergeable (F-M4).
 *
 * Usage:
 *   node apps/web/scripts/market-refresh/run.mjs                # compute + write computed.json
 *   node apps/web/scripts/market-refresh/run.mjs --append-btc   # also append the due BTC candle
 *                                                               # (dual-source verified, gated)
 *   node apps/web/scripts/market-refresh/run.mjs --no-archive   # skip the run-archive line
 *   node apps/web/scripts/market-refresh/run.mjs --correct-etf  # ONLY re-score ETF-01 on the published run,
 *                                                               # from etf01-weekly.json; no fetch
 *
 * Fail-closed: any QualityGateError or STALE INPUT exits non-zero and writes
 * NOTHING — the last-good committed data keeps serving.
 *
 * Plan: docs/audit/MARKET_REFRESH_AUDIT_AND_AUTOMATION_PLAN_2026-07-11.md §B.
 */

import fs from 'node:fs';
import path from 'node:path';
import { isDirectInvocation } from './lib/invocation.mjs';
import { writeFileAtomic } from './lib/atomic.mjs';
import { appendJsonlLine } from './lib/jsonl.mjs';
import { expectedConfirmedMonthYM, MAX_SCORE } from './lib/regime-engine.mjs';
import {
  assertOhlcBar,
  assertBtcCloseVerified,
  BTC_CLOSE_TOLERANCE_PCT,
} from './lib/quality-gate.mjs';
import {
  fetchMarketSources,
  assertMarketSourcesQuality,
  evaluateMarketSignals,
} from './lib/market-sources.mjs';
import { archiveSignals, archiveLine, publishRun } from './lib/archive.mjs';
import { readEtfWeekly } from './lib/etf-weekly.mjs';
import { correctEtf } from './lib/etf-correction.mjs';
import { fetchYahooMonthlyBars } from './providers/yahoo.mjs';
import { fetchBtcMonthCloseVerifier } from './providers/coingecko.mjs';
import { btcMonths, appendBtcMonth } from './providers/inrepo.mjs';
import { MONTHLY_PRICES_PATH, REPO_ROOT, RUN_ARCHIVE_PATH, SHARED_DIR } from './lib/paths.mjs';

// 5.92 (2026-08-19): the weekly run's outputs are SHARED across views (bitcoin,
// backdrop, umbrella) — `SHARED_DIR` (providers/inrepo.mjs, one definition).
const COMPUTED_PATH = path.join(SHARED_DIR, 'computed.json');
const REGIME_PATH = path.join(SHARED_DIR, 'regime.json');
const ARCHIVE_PATH = RUN_ARCHIVE_PATH;

const TODAY = new Date();

async function maybeAppendBtc() {
  const expectedYm = expectedConfirmedMonthYM(TODAY);
  if (btcMonths().some((m) => m.ym === expectedYm)) {
    console.log(`[append-btc] ${expectedYm} already present — nothing to do.`);
    return null;
  }
  console.log(`[append-btc] ${expectedYm} missing — fetching with dual-source verification…`);
  const { bars } = await fetchYahooMonthlyBars('BTC-USD', '1y');
  const bar = bars.get(expectedYm);
  if (!bar) throw new Error(`[append-btc] Yahoo has no closed monthly bar for ${expectedYm}`);
  assertOhlcBar(`BTC ${expectedYm}`, bar);
  const verifier = await fetchBtcMonthCloseVerifier(expectedYm);
  const divergencePct = assertBtcCloseVerified(expectedYm, bar.close, verifier.price);
  const row = appendBtcMonth(bar);
  written.push(`${path.relative(REPO_ROOT, MONTHLY_PRICES_PATH)} (BTC ${expectedYm} candle)`);
  console.log(
    `[append-btc] appended ${expectedYm} close ${row.close} ` +
      `(Yahoo vs CoinGecko ${verifier.price.toFixed(2)} — divergence ${divergencePct.toFixed(3)}% ≤ ${BTC_CLOSE_TOLERANCE_PCT}%)`
  );
  return { ym: expectedYm, row, verifier: verifier.price, divergencePct };
}

/** Files this run has already written, so a later failure never claims "nothing written". */
const written = [];

const OPTIONS = ['--append-btc', '--no-archive', '--correct-etf'];

/** An unknown option stops the run: ignored, a retired one would start a full refresh. */
function assertCompatibleArgs(argv) {
  const unknown = argv.slice(2).filter((arg) => !OPTIONS.includes(arg));
  if (unknown.length) {
    throw new Error(`unknown option: ${unknown.join(', ')}. Known: ${OPTIONS.join(', ')}.`);
  }
  if (argv.includes('--correct-etf') && argv.length > 3) {
    throw new Error(
      '--correct-etf re-scores ETF-01 on the published run and takes no other option.'
    );
  }
}

/**
 * `--correct-etf` (plan MP-12 §5): the published run, with ETF-01 re-scored from the weekly
 * record. No fetch, same instant; the archive keeps the first line and gains a marked second one
 * (the later line of a day stands, `archive.mjs#runDayIndex`).
 */
function correctPublishedRun() {
  const before = JSON.parse(fs.readFileSync(COMPUTED_PATH, 'utf8'));
  const after = correctEtf(before, readEtfWeekly());
  const line = archiveLine({
    runAt: after.computed_at,
    pipeline: 'market-refresh/run.mjs --correct-etf',
    score: after.score,
    regimeCode: after.regime_code,
    groupTotals: after.group_totals,
    published: { score: before.score, regime_code: before.regime_code },
    anchorSpreadDays: after.anchor_spread_days,
    anchorWarning: after.anchor_warning,
    btcAppend: after.btc_append,
    signals: after.signals,
    correction: { corrected_at: TODAY.toISOString(), what: 'ETF-01' },
  });
  publishRun({
    computedPath: COMPUTED_PATH,
    computedText: JSON.stringify(after, null, 2) + '\n',
    archivePath: ARCHIVE_PATH,
    archiveText: JSON.stringify(line) + '\n',
    writeFile: (p, t) => {
      writeFileAtomic(p, t);
      written.push(path.relative(REPO_ROOT, p));
    },
    appendFile: (p, t) => {
      appendJsonlLine(p, t);
      written.push(path.relative(REPO_ROOT, p));
    },
  });
  const etf = after.signals.find((s) => s.id === 'ETF-01');
  console.log(
    `[correct-etf] run ${after.computed_at}: ${before.score}/${before.regime_code} → ` +
      `${after.score}/${after.regime_code}; ETF-01 ${etf.state} (${etf.detail})`
  );
}

async function main() {
  assertCompatibleArgs(process.argv);
  if (process.argv.includes('--correct-etf')) {
    correctPublishedRun();
    return;
  }
  const appendRequested = process.argv.includes('--append-btc');
  const appendResult = appendRequested ? await maybeAppendBtc() : null;

  // ── Stages 1-3: FETCH → QUALITY GATE (fail-closed) → ANALYZE ────────────
  // One definition shared with the manual CLI (lib/market-sources.mjs): the
  // same fetch list and windows, the same gate, the same engine.
  console.log('[fetch] pulling sources…');
  const sources = await fetchMarketSources();
  const { dxy, us10y, m2, nasdaq, btc, gold } = sources;
  console.log('[gate] running quality checks…');
  assertMarketSourcesQuality(sources, TODAY);
  console.log('[gate] all schema/outlier/recency checks passed.');
  const { all, groupTotals, score, band, spreadDays, warning } = evaluateMarketSignals({
    sources,
    btcMonths: btcMonths(),
    etfWeekly: readEtfWeekly(),
    today: TODAY,
  });

  console.log('\n=== Signals ===');
  for (const s of all) {
    const pts = s.state === 'ACTIVE' ? s.weight : 0;
    console.log(
      `  ${s.id.padEnd(8)} [${String(s.state).padEnd(11)}] ${pts}/${s.weight}  — ${s.detail}`
    );
  }
  console.log(`\n=== Total: ${score} / ${MAX_SCORE} → ${band.code} ===`);
  if (warning) console.log(`\n  ⚠ ANCHOR COHERENCE (F-M3): ${warning}`);
  else console.log(`  Weekly anchor spread: ${spreadDays.toFixed(0)}d (coherent)`);

  // Reconciliation vs published
  let published = null;
  try {
    published = JSON.parse(fs.readFileSync(REGIME_PATH, 'utf8'));
  } catch {
    /* absent on a fresh clone — computed.json still written */
  }
  if (published) {
    if (published.score !== score || published.regime_code !== band.code) {
      console.log(
        `\n  ⚠ PUBLISH DRIFT: computed ${score}/${band.code} vs published ` +
          `${published.score}/${published.regime_code} — update the editorial JSONs ` +
          `(the reconciliation vitest will fail until they agree).`
      );
    } else {
      console.log(`  Published regime.json matches (${score}/${band.code}).`);
    }
  }

  // ── Output: computed.json (machine-readable truth for stage 4 + CI) ─────
  const computed = {
    _comment:
      'Machine-readable regime computation (P2 Stage 3 output). Written ONLY by ' +
      'scripts/market-refresh/run.mjs after the quality gate passes. The reconciliation ' +
      'vitest asserts regime.json agrees with this file — hand-edit regime.json scores ' +
      'and CI goes red (F-M4). Regenerate by running the pipeline, never by hand.',
    // The run's single clock (5.629): the same instant the gate and the engine
    // were given, not a second reading taken minutes later after the fetches.
    // New runs only; existing archive lines are never re-stamped.
    computed_at: TODAY.toISOString(),
    score,
    max_score: MAX_SCORE,
    regime_code: band.code,
    group_totals: groupTotals,
    anchor_spread_days: Number(spreadDays.toFixed(2)),
    anchor_warning: warning,
    btc_append: appendResult
      ? {
          ym: appendResult.ym,
          close: appendResult.row.close,
          divergence_pct: Number(appendResult.divergencePct.toFixed(3)),
        }
      : null,
    // 5.187a: one producer for the signal record, shared with the manual CLI so
    // the two archive writers cannot drift apart again.
    signals: archiveSignals(all),
    sources: [dxy, us10y, m2, nasdaq, btc, gold].map((s) => s.provenance),
  };
  // ── publish ──────────────────────────────────────────────────────────────
  // 5.302: DERIVE EVERYTHING BEFORE PUBLISHING ANYTHING. `archiveLine()` can
  // throw on unexpected engine output, and building it after `computed.json`
  // was already on disk is exactly how you get published data with no
  // provenance row — a state `realSnapshotCount` reads as "that week never
  // ran". Both payloads now exist before either lands.
  const archiving = !process.argv.includes('--no-archive');
  const archiveText = archiving
    ? JSON.stringify(
        archiveLine({
          runAt: computed.computed_at,
          pipeline: 'market-refresh/run.mjs',
          score,
          regimeCode: band.code,
          groupTotals,
          published,
          anchorSpreadDays: computed.anchor_spread_days,
          anchorWarning: warning,
          btcAppend: computed.btc_append,
          signals: computed.signals,
        })
      ) + '\n'
    : null;

  // The archive stays APPEND-ONLY and is deliberately not made "idempotent" by
  // rewriting same-day lines: a correction re-run is a real event, and a ledger
  // you edit is not a provenance authority. Duplicate DAYS are collapsed on
  // READ instead, by the one shared rule in archive.mjs#runDayIndex.
  //
  // 5.328a: the two writes and their ORDER live in `publishRun` so the window
  // between them is testable. computed.json first, archive second — never the
  // reverse, because a provenance row for data that was not published is a
  // phantom run day (5.137), and that is worse than losing a row for a run that
  // did publish.
  publishRun({
    computedPath: COMPUTED_PATH,
    computedText: JSON.stringify(computed, null, 2) + '\n',
    archivePath: ARCHIVE_PATH,
    archiveText,
    writeFile: (p, t) => {
      writeFileAtomic(p, t);
      written.push(path.relative(REPO_ROOT, p));
    },
    appendFile: (p, t) => {
      appendJsonlLine(p, t);
      written.push(path.relative(REPO_ROOT, p));
    },
  });
  console.log(`  Wrote ${path.relative(REPO_ROOT, COMPUTED_PATH)}`);
  if (archiveText) console.log(`  Archived run → ${path.relative(REPO_ROOT, ARCHIVE_PATH)}\n`);
}

/**
 * The first line of a failed run's report. It states only what this run established: the files
 * already written before the failure, and an append that failed part-way (2026-10-20: both cases
 * used to be reported as "nothing written beyond the log").
 *
 * `written` lists COMPLETED writes only. `partial` is the one append that
 * failed (`appendJsonlLine`'s `partialAppend`, path made repository-relative):
 * `bytesAdded` 0 means the file is unchanged, null that its size could not be
 * read again, so either way the report cannot claim it is untouched.
 *
 * @param {{written: string[], partial?: {file: string, bytesAdded: number|null} | null}} state
 */
export function failureHeadline({ written, partial = null }) {
  // No trailing period: the caller appends ':' and the error message.
  const files = written.length
    ? `; already written by this run (review before committing anything): ${written.join(', ')}`
    : '';
  const maybePartial = partial !== null && partial.bytesAdded !== 0;
  const growth =
    maybePartial &&
    (partial.bytesAdded === null
      ? 'its size could not be read after the failure'
      : `${partial.bytesAdded} bytes added before the failure`);
  const partialNote = maybePartial
    ? `; ${partial.file} may now end in a partial line (${growth}, left as written)`
    : '';
  if (files) return `market-refresh failed closed AFTER writing files${files}${partialNote}`;
  if (maybePartial) {
    return (
      `market-refresh failed closed — no write completed, but ${partial.file} may now end in a ` +
      `partial line (${growth}, left as written; review before committing anything)`
    );
  }
  return 'market-refresh failed closed — nothing written beyond the log';
}

// Run ONLY when invoked directly: importing a writing script must be a no-op.
// Why, and the two footguns in the obvious implementation: lib/invocation.mjs.
if (isDirectInvocation(import.meta.url)) {
  main().catch((e) => {
    const partial = e?.partialAppend
      ? {
          file: path.relative(REPO_ROOT, e.partialAppend.path),
          bytesAdded: e.partialAppend.bytesAdded,
        }
      : null;
    const head = failureHeadline({ written, partial });
    console.error(`\n✖ ${head}:\n  ${e.message}`);
    process.exit(1);
  });
}
