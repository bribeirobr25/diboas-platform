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
 *   node apps/web/scripts/market-refresh/run.mjs --etf-snapshot # ONLY append this week's ETF-01
 *                                                               # snapshot (POLYGON_API_KEY); no core run;
 *                                                               # refused together with --append-btc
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
import { fetchEtfSharesOutstanding, SPOT_BTC_ETFS } from './providers/polygon.mjs';
import {
  readSnapshots,
  recordEtfSnapshot,
  WARMUP_SNAPSHOTS,
  ETF_SNAPSHOT_EXIT,
  etfSnapshotAnchor,
} from './lib/etf-flows.mjs';
import { archiveSignals, archiveLine, publishRun } from './lib/archive.mjs';
import { readEtfWeekly } from './lib/etf-weekly.mjs';
import { correctEtf } from './lib/etf-correction.mjs';
import { isCompleteSnapshot, ledgerCoverage } from './lib/etf-coverage.mjs';
import { fetchYahooDaily, fetchYahooMonthlyBars } from './providers/yahoo.mjs';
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

/**
 * Weekly ETF-01 leg (P4, Polygon route): snapshot per-fund shares outstanding
 * + NAV proxy (Yahoo close), append to the append-only ledger. Idempotent per
 * Friday anchor. Paced for the free tier (~2.4 min for 11 tickers).
 */
/** The week's ETF snapshot was not added to the ledger (2026-10-19). */
class EtfSnapshotNotRecorded extends Error {
  /** @param {string} message @param {{kind: 'refused' | 'incompleteRecord'}} opts */
  constructor(message, { kind }) {
    super(message);
    this.kind = kind;
  }
}

/** Set once this week's COMPLETE snapshot is in the ledger (recorded now or earlier). */
let etfWeekRecorded = false;

/** Files this run has already written, so a later failure never claims "nothing written". */
const written = [];

async function maybeSnapshotEtfShares() {
  // Anchor = the most recent Friday on or before today (strict-Friday spirit; the snapshot
  // describes the week that closed on that Friday). One rule with the simulator (5.1094).
  const anchor = etfSnapshotAnchor(TODAY);
  const existing = readSnapshots().find((snap) => snap.anchor === anchor);
  if (existing && isCompleteSnapshot(existing)) {
    console.log(`[etf-snapshot] ${anchor} already recorded — nothing to do.`);
    etfWeekRecorded = true;
    return;
  }
  if (existing) {
    // A record written before the completeness rule (2026-10-16 is one). It is
    // kept as written and never collected over, so this week has no complete
    // record: report it as such, not as success.
    throw new EtfSnapshotNotRecorded(
      `[etf-snapshot] ${anchor} already has an INCOMPLETE ledger record, kept as written and ` +
        `not collected again; this week has no complete record.`,
      { kind: 'incompleteRecord' }
    );
  }
  console.log(`[etf-snapshot] fetching ${SPOT_BTC_ETFS.length} funds (paced, ~2.4 min)…`);
  const { funds } = await fetchEtfSharesOutstanding();
  const snap = { anchor, funds: {} };
  for (const t of SPOT_BTC_ETFS) {
    let price = null;
    try {
      const { series } = await fetchYahooDaily(t, '5d');
      price = series.length ? series[series.length - 1][1] : null;
    } catch (e) {
      console.log(`[etf-snapshot] NAV proxy fetch failed for ${t}: ${e.message}`);
    }
    snap.funds[t] = { shares: funds[t].shares, price, lastUpdated: funds[t].lastUpdated };
  }
  // 2026-10-19: only a COMPLETE snapshot enters the ledger. An incomplete one
  // is refused as ledger data and kept, with what came back, in
  // etf-snapshot-attempts.jsonl; the ledger is untouched, so this week can be
  // collected again. The step then fails, which the weekly workflow reports
  // without stopping the core refresh (the ETF step is fail-open).
  const res = recordEtfSnapshot(snap, {
    attemptedAt: new Date().toISOString(),
    source: 'Polygon:/v3/reference/tickers + Yahoo daily close',
  });
  if (res.outcome === 'refused') {
    throw new EtfSnapshotNotRecorded(
      `[etf-snapshot] ${anchor} NOT added to the ledger: incomplete data (no usable share count ` +
        `for ${res.missing.shares.length} fund(s), no usable price for ${res.missing.price.length}). ` +
        `The attempt is kept in etf-snapshot-attempts.jsonl; a later complete collection for ` +
        `this week is still accepted.`,
      { kind: 'refused' }
    );
  }
  // `already-recorded` only says a record with this anchor exists (another
  // writer appended it during the fetch): trust it only if it is COMPLETE.
  if (res.outcome !== 'recorded') {
    const now = readSnapshots().find((snap) => snap.anchor === anchor);
    if (!now || !isCompleteSnapshot(now)) {
      throw new EtfSnapshotNotRecorded(
        `[etf-snapshot] ${anchor} was written by another run while this one collected, and that ` +
          `record is not complete; it is kept as written and not collected again.`,
        { kind: 'incompleteRecord' }
      );
    }
  }
  etfWeekRecorded = true; // this week's record is in the ledger and complete
  console.log(
    res.outcome === 'recorded'
      ? `[etf-snapshot] recorded ${anchor} (${ledgerCoverage(readSnapshots()).complete}/${WARMUP_SNAPSHOTS} complete toward ETF-01 warm-up)`
      : `[etf-snapshot] ${anchor} already recorded`
  );
}

/**
 * `--etf-snapshot` is snapshot-only, so combining it with `--append-btc` would
 * append the BTC candle and then stop without computing anything. Refused
 * before any request or write. `--no-archive` stays allowed: the weekly
 * workflow passes it with `--etf-snapshot`, where it has no effect.
 */
function assertCompatibleArgs(argv) {
  if (argv.includes('--correct-etf') && argv.length > 3) {
    throw new Error(
      '--correct-etf re-scores ETF-01 on the published run and takes no other option.'
    );
  }
  if (argv.includes('--etf-snapshot') && argv.includes('--append-btc')) {
    throw new Error(
      '--etf-snapshot runs ONLY the ETF-01 snapshot and cannot be combined with --append-btc. ' +
        'Run them as two invocations, as the weekly workflow does.'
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
  // `--etf-snapshot` is SNAPSHOT-ONLY (2026-10-18 compliance pass). The weekly
  // workflow runs it as its own fail-open step WITHOUT `--append-btc`; carrying
  // on into the full pipeline made that step fetch every source a second time
  // and, on a month-roll Monday past the grace period, throw STALE INPUT AFTER
  // the snapshot had been appended — so the step reported "snapshot FAILED"
  // for a snapshot that was saved. The core run is the next workflow step.
  if (process.argv.includes('--etf-snapshot')) {
    await maybeSnapshotEtfShares();
    return;
  }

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
 * The first line of a failed run's report. It states only what this run
 * established: refusal evidence, a recorded ETF week, the files already
 * written before the failure (2026-10-20: a failure after the BTC append or
 * after `computed.json` used to say "nothing written beyond the log"), and an
 * append that failed part-way (2026-10-20, the same day: a failed ETF-ledger or
 * refusal-evidence append could leave part of a row on disk while the report
 * said "nothing written").
 *
 * `written` lists COMPLETED writes only. `partial` is the one append that
 * failed (`appendJsonlLine`'s `partialAppend`, path made repository-relative):
 * `bytesAdded` 0 means the file is unchanged, null that its size could not be
 * read again, so either way the report cannot claim it is untouched.
 *
 * @param {{notRecorded: boolean, kind?: string, etfWeekRecorded: boolean, written: string[],
 *   partial?: {file: string, bytesAdded: number|null} | null}} state
 */
export function failureHeadline({ notRecorded, kind, etfWeekRecorded, written, partial = null }) {
  if (notRecorded) {
    return kind === 'refused'
      ? 'ETF snapshot NOT added to the ledger — only the attempt evidence was written'
      : 'ETF snapshot NOT added to the ledger — nothing written beyond the log';
  }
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
  if (etfWeekRecorded) {
    return `market-refresh failed closed AFTER this week’s ETF snapshot was recorded — the ledger line stands${files}${partialNote}`;
  }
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
    // A week not added to the ledger exits with its own code, so the weekly
    // workflow can word the two cases differently (ETF_SNAPSHOT_EXIT).
    const notRecorded = e instanceof EtfSnapshotNotRecorded;
    const partial = e?.partialAppend
      ? {
          file: path.relative(REPO_ROOT, e.partialAppend.path),
          bytesAdded: e.partialAppend.bytesAdded,
        }
      : null;
    const head = failureHeadline({ notRecorded, kind: e.kind, etfWeekRecorded, written, partial });
    console.error(`\n✖ ${head}:\n  ${e.message}`);
    const code = notRecorded
      ? (ETF_SNAPSHOT_EXIT[e.kind] ?? 1)
      : etfWeekRecorded
        ? ETF_SNAPSHOT_EXIT.recordedThenFailed
        : 1;
    process.exit(code);
  });
}
