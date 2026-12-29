/**
 * simulate-next-week.mjs — run the weekly blocking gate against NEXT week's
 * data, before next week's run does (Tuesdays since plan MP-3b; written when it was Monday) (PENDING_ALL 5.363).
 *
 * WHY THIS EXISTS. The weekly publish has failed four times in ten cycles, and
 * four of the five failures were the same step: the blocking test run. Three
 * different tests, one mechanism — each asserted something true of THIS week's
 * committed artefacts, and the refresh rewrites those artefacts every week.
 * The 2026-09-14 cycle died on `toBe(10)` run days when the run appended day 11.
 *
 * A test suite that is green today tells you nothing about next week's run. This
 * tells you about it: it moves the clock forward a week the way a real run does,
 * regenerates the editorial layer with the REAL generator, and runs the exact
 * command the workflow's blocking step runs.
 *
 * SAFETY, because this mutates committed data in place:
 *   * it REFUSES to start if the market data directory is already dirty, so the
 *     restore can never be ambiguous;
 *   * it snapshots every file first and restores in a `finally`, so a failing
 *     gate still leaves the tree clean;
 *   * a per-worktree lock (lib/sim-lock.mjs, 5.1094) is taken before any change:
 *     a run killed outright leaves it behind, the next start refuses (exit 4) and
 *     names the files left changed, and only `--recover` rewrites them from HEAD.
 *
 * It does NOT fetch. The point is the shape of next week's data, not its values.
 *
 * SCENARIOS (5.466, 2026-09-29). One "normal week" was not enough: on 2026-09-28
 * the real run failed on a state this simulator could not produce (the previous
 * refresh PR unmerged, so main's ETF ledger skipped a Friday), and on #629/#674
 * data it failed for a reason the real run did not have. Each scenario below is
 * a failure mode that HAPPENED or is PREDICTED, and each must PASS the blocking
 * gate, because each is a legitimate state of the world the pipeline must be able
 * to publish honestly:
 *   A, B, C, E, K to S   the ETF weeks (plan MP-12): worth points, worth none, no summary, still
 *                        changing, two providers that disagree, both down, damaged data, a new
 *                        pause, a pause that ends worth 2 or 0 points, and a reading worth
 *                        points that goes missing or comes back without a pause. B is also the skip week
 *                        (2026-09-28): the previous refresh PR never merged
 *   F                    two unmerged weeks in one run (C1a, 5.632). It does NOT call
 *                        carry-open-pr.mjs or git (carryOpenPr.test.ts does)
 *   H, I, J, G, D        see each one's name below
 * Every scenario checks what the reader sees about ETF-01 (`assertEtfPublished`).
 *
 *   node apps/web/scripts/market-refresh/simulate-next-week.mjs [--help]
 */

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { REPO_ROOT, SHARED_DIR, MONTHLY_PRICES_PATH } from './lib/paths.mjs';
import { isDirectInvocation } from './lib/invocation.mjs';
import { ETF01_RULE } from './lib/etf-rule.mjs';
import {
  ETF_WEEKLY_PATH,
  NO_READING,
  expectedReference,
  readEtfWeekly,
  toEtfWeekly,
} from './lib/etf-weekly.mjs';
import { addDays, sessionsInWeek } from './etf-daily/calendar.mjs';
import {
  createLock,
  lockState,
  manifestOf,
  recoverFromLock,
  releaseLock,
} from './lib/sim-lock.mjs';
import { etfNote } from './etf-note.mjs';
import { archiveSignals } from './lib/archive.mjs';
import { appendJsonlLine, readJsonlTolerant } from './lib/jsonl.mjs';
import { deriveDataStatus } from './lib/data-status.mjs';
import {
  scoreSignals,
  anchorCoherence,
  ETF_VARIANT,
  MAX_SCORE,
  evaluateBtcStructure,
  expectedConfirmedMonthYM,
  nextMonthYM,
  strictFridayCloses,
} from './lib/regime-engine.mjs';
import { readStoreInputs, storeSeriesFor } from './lib/store-inputs.mjs';
import {
  asCollectedOnSaturday,
  classifyStale,
  heldInStore,
  movedAWeek,
} from './lib/saturday-store.mjs';
import { FETCHED_SOURCES, SCORE_SOURCES } from './lib/source-registry.mjs';
import { assertMarketSourcesQuality, resolveEtfSignals } from './lib/market-sources.mjs';
import {
  FX_SERIES,
  PRICE_SERIES,
  PUBLISHED_FILES,
  lastWeekday,
  main as publish,
} from '../market-data/publish.mjs';

const SHARED = SHARED_DIR;
/** The ETF panel row, named as the registry names it (a renamed label follows here). */
const ETF_SOURCE = SCORE_SOURCES.find((s) => s.signals.includes('ETF-01')).label;
// Scenario D (5.478) also writes the monthly series the pipeline and the store
// publisher write (plan 5.760 increment 2), so they are covered by the same
// dirty-tree refusal, snapshot and restore.
const MONTHLY = MONTHLY_PRICES_PATH;
const DATA_DIR = path.dirname(MONTHLY);
const PUBLISHED = Object.values(PUBLISHED_FILES).map((f) => path.join(DATA_DIR, f));
const WATCHED = [SHARED, ...PUBLISHED];
const DATA_KEY = (f) => `\u0000${f}`;
/**
 * Test directories OUTSIDE the weekly blocking step whose tests read the monthly
 * series the pipeline writes (they gate the refresh PR's own CI). Exported so
 * `releaseGateBoundary.test.ts` can assert every declared reader lives in one of
 * them — one list, not two that drift.
 */
/**
 * The weekly workflow's BLOCKING test step, as pnpm arguments. Run verbatim by
 * every scenario; `workflowGuards.test.ts` pins it to the workflow file, so the
 * simulator cannot quietly drift from the gate it claims to rehearse
 * (2026-10-18 compliance pass).
 */
export const WEEKLY_BLOCKING_VITEST_ARGS = Object.freeze([
  '--filter',
  'web',
  'exec',
  'vitest',
  'run',
  'src/lib/market-data',
  'src/lib/analytics-sdk',
  '--exclude',
  '**/memoFigureReconciliation.test.ts',
]);

export const PIPELINE_READER_DIRS = [
  'src/lib/asset-history',
  'src/lib/time-to-target',
  'src/lib/emergency-fund',
  'src/lib/idle-cash',
  'src/lib/inflation-impact',
  'src/lib/currency-depreciation',
  'src/components/Sections/ToolNumberField',
];
const DAY_MS = 86400000;
const shiftIso = (iso, d) => new Date(Date.parse(iso) + d * DAY_MS).toISOString();
const shiftDay = (day, d) => shiftIso(`${day}T00:00:00Z`, d).slice(0, 10);

/** Exit codes (5.1094): a setup error is NOT RUN, never a pipeline failure. */
export const SIM_EXIT = Object.freeze({
  ok: 0,
  failed: 1,
  args: 2,
  notRun: 3,
  locked: 4,
  restoreIncomplete: 5,
  refused: 6,
  interrupted: 130,
});

/**
 * Child output a step may print before it fails. A child over `execFileSync`'s 1 MiB default is
 * killed with SIGTERM (ENOBUFS), which read as an interruption: a failing gate with a long diff
 * was reported as exit 130 and hid the failure (5.1094 audit).
 */
const CHILD_MAX_BUFFER = 256 * 1024 * 1024;

/**
 * Only a Ctrl-C stops the run. Any other way a child ends (a non-zero exit, ENOBUFS, a worker
 * killed for memory) is that scenario's failure, reported as one.
 */
export function isInterrupt(err) {
  return err?.signal === 'SIGINT' && err?.code !== 'ENOBUFS';
}

/**
 * The end of every run that took the lock: restore, check, and drop the lock only when the data is
 * clean again. A restore that throws, or leaves anything changed, keeps the lock (exit 5), so the
 * next start names the files and `--recover` can undo them (5.1094).
 * @param {{ restore: () => void, status: () => string, release: () => void, lockFile: string,
 *   log?: (m: string) => void, error?: (m: string) => void }} run
 * @returns {boolean} true when the restore is incomplete
 */
export function finishRun({
  restore,
  status,
  release,
  lockFile,
  log = console.log,
  error = console.error,
}) {
  let dirty;
  try {
    restore();
    dirty = status();
  } catch (err) {
    dirty = `the restore itself failed: ${err.message}`;
  }
  if (dirty) {
    error(`  ⚠ RESTORE INCOMPLETE (the lock is kept: ${lockFile}):\n${dirty}`);
    return true;
  }
  release();
  log('  data restored — tree clean');
  return false;
}

/**
 * The run's exit code, from what happened (5.1094). The order is the order of precedence.
 * @param {{ restoreIncomplete: boolean, interrupted: object | null, failures: string[],
 *   notRun: string[] }} outcome
 */
export function finalExitCode({ restoreIncomplete, interrupted, failures, notRun }) {
  if (restoreIncomplete) return SIM_EXIT.restoreIncomplete;
  if (interrupted) return SIM_EXIT.interrupted;
  if (failures.length) return SIM_EXIT.failed;
  if (notRun.length) return SIM_EXIT.notRun;
  return SIM_EXIT.ok;
}

/** The scenario's state cannot be a real week's: reported as NOT RUN (exit 3), never as red. */
export class SimSetupError extends Error {}

/**
 * The ETF week a simulated run finds in the store (plan MP-12). Each is written through the real
 * allow-list and scored by the real route.
 *   positive / negative / none   four full weeks with 4, 1 or 0 of them above zero
 *   absent                       no summary for the week (the store could not be read, or a late job)
 *   unstable / down              figures still changing; neither provider usable
 *   disagree / damaged           the two weeks a person must look at first
 *   paused                       the switch in lib/etf-suspension.mjs turned on again
 */
export const ETF_MODES = Object.freeze({
  positive: { positives: 4, state: 'ACTIVE' },
  negative: { positives: 1, state: 'INACTIVE' },
  none: { positives: 0, state: 'INACTIVE', variant: ETF_VARIANT.NONE },
  absent: { state: 'UNAVAILABLE', reason: 'no-summary' },
  unstable: { state: 'UNAVAILABLE', reason: 'insufficient-history' },
  down: { state: 'UNAVAILABLE', reason: 'insufficient-history', provider: null },
  disagree: { state: 'UNAVAILABLE', reason: 'provider-disagreement', hold: true },
  damaged: { state: 'UNAVAILABLE', reason: 'ledger-damaged', hold: true, provider: null },
  paused: { positives: 4, state: 'UNAVAILABLE', variant: ETF_VARIANT.SUSPENDED, paused: true },
});

/** The store summary of `mode` for a run at `nowMs`: synthetic figures, the real shape. */
export function simulatedSummary(mode, nowMs) {
  const m = ETF_MODES[mode];
  if (!m) throw new Error(`unknown ETF week: ${mode}`);
  const reference = expectedReference(nowMs);
  const scored = m.positives !== undefined;
  const weeks = Array.from({ length: ETF01_RULE.weeks }, (_, i) => {
    const friday = addDays(reference, -7 * (ETF01_RULE.weeks - 1 - i));
    return {
      friday,
      sessions: sessionsInWeek(friday).length,
      net_usd: i < m.positives ? 250_000_000 : -250_000_000,
    };
  });
  // The last week's days: all different (so two swapped days are seen), one of them against the
  // week's direction, adding up to its total.
  const total = weeks.at(-1).net_usd;
  const last_week_daily = sessionsInWeek(reference).map((session, i) => ({
    session,
    net_usd: i === 0 ? -total / 5 : total / 5 + i * 1_000_000,
  }));
  last_week_daily.at(-1).net_usd += total - last_week_daily.reduce((sum, d) => sum + d.net_usd, 0);
  return {
    reference_week_end: reference,
    cutoff: `${addDays(reference, 4)}T00:00:00.000Z`,
    computed_at: `${addDays(reference, 4)}T00:00:00.000Z`,
    universe_version: '2026-12-22.1',
    weeks: scored ? weeks : null,
    last_week_daily: scored ? last_week_daily : null,
    decision: {
      state: !scored
        ? 'UNAVAILABLE'
        : m.positives >= ETF01_RULE.minPositive
          ? 'ACTIVE'
          : 'INACTIVE',
      reason: scored ? null : m.reason,
      selected: m.provider === undefined ? 'cryptoetf' : m.provider,
      cross_check: 'unavailable',
      hold_for_review: m.hold ?? false,
      positives: scored ? m.positives : null,
    },
  };
}

const USAGE = `usage: node apps/web/scripts/market-refresh/simulate-next-week.mjs [--scenario=<key>] [--store=<dir>] [--recover] [--help]
  --scenario=<key>  run one scenario (--help lists the keys)
  --store=<dir>     scenario G reads the real store moved a week
  --recover         undo the data an interrupted run left changed (the lock names it)
  --help            this text
exit codes: 0 every scenario passed · 1 a scenario failed · 2 bad arguments ·
  3 NOT RUN (scenario setup) · 4 locked (a run in progress, or an interrupted run to recover) ·
  5 the data could not be restored · 6 refused to start (the market data is not clean;
  nothing was touched) · 130 interrupted (Ctrl-C while a step ran)`;

/**
 * The arguments, parsed before anything else is touched (5.1094): an unknown argument used to
 * run every scenario. A lone `--` (pnpm forwards it) is ignored.
 * @returns {{ help?: true, recover?: true, scenario?: string, store?: string, error?: string }}
 */
export function parseArgs(argv, keys) {
  const out = {};
  for (const a of argv) {
    if (a === '--') continue;
    if (a === '--help') out.help = true;
    else if (a === '--recover') out.recover = true;
    else if (a.startsWith('--scenario=')) {
      if (out.scenario !== undefined) return { error: 'repeated --scenario' };
      out.scenario = a.slice('--scenario='.length);
      if (!keys.includes(out.scenario))
        return { error: `unknown scenario ${out.scenario}; keys: ${keys.join(' ')}` };
    } else if (a.startsWith('--store=') && a.length > '--store='.length) out.store = a.slice(8);
    else return { error: `unknown argument ${a}` };
  }
  return out;
}

function assertClean() {
  const out = execFileSync('git', ['status', '--porcelain', ...WATCHED], {
    cwd: REPO_ROOT,
    encoding: 'utf8',
  }).trim();
  if (out) {
    throw new Error(
      `market data is already modified — commit or restore first so the rollback is unambiguous:\n${out}`
    );
  }
}

const snapshot = () => ({
  ...Object.fromEntries(
    fs.readdirSync(SHARED).map((f) => [f, fs.readFileSync(path.join(SHARED, f))])
  ),
  ...Object.fromEntries(PUBLISHED.map((f) => [DATA_KEY(f), fs.readFileSync(f)])),
});

const restore = (snap) => {
  // A scenario may CREATE a file: remove what
  // was not there, or it leaks into the next scenario and dirties the tree.
  for (const f of fs.readdirSync(SHARED)) if (!(f in snap)) fs.rmSync(path.join(SHARED, f));
  for (const [f, buf] of Object.entries(snap))
    fs.writeFileSync(f.startsWith('\u0000') ? f.slice(1) : path.join(SHARED, f), buf);
};

/**
 * Roll every monthly series `n` months on, each a large move (`factor` per
 * month), the way Monday's run would leave them. The values are deliberately
 * extreme: a test that only passes for this month's prices — a band on a moving
 * number, a bounded month count — fails here before a real month-roll fails it on
 * a Monday (5.478).
 *
 * BTC is appended directly, as `run.mjs --append-btc` does. Every other series
 * goes through the REAL path (plan 5.760 increment 2): a store is built from the
 * committed series plus the new months, and `publish.mjs` writes prices, FX and
 * the manifest from it, so its rules (every series has the month; bars hold
 * their close; nothing published is removed) run here too.
 */
function rollMonths(n, factor) {
  const data = JSON.parse(fs.readFileSync(MONTHLY, 'utf8'));
  const nextYm = (ym) => {
    const [y, m] = ym.split('-').map(Number);
    return new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 10);
  };
  const btc = data.BTC;
  for (let i = 0; i < n; i++) {
    const last = btc.months[btc.months.length - 1];
    const close = last.close * factor;
    btc.months.push({
      ym: nextYm(last.ym),
      open: last.close,
      high: Math.max(last.close, close) * 1.02,
      low: Math.min(last.close, close) * 0.98,
      close,
    });
  }
  fs.writeFileSync(MONTHLY, `${JSON.stringify(data, null, 2)}\n`);

  const fx = JSON.parse(fs.readFileSync(path.join(DATA_DIR, PUBLISHED_FILES.fx), 'utf8'));
  const store = fs.mkdtempSync(path.join(os.tmpdir(), 'sim-store-'));
  try {
    fs.mkdirSync(path.join(store, 'derived', 'monthly'), { recursive: true });
    fs.mkdirSync(path.join(store, 'daily'));
    const write = (id, rows) => {
      const ym = (r) => r.ym.slice(0, 7);
      const body = rows.map(
        (r) =>
          `${ym(r)},${r.open},${r.high},${r.low},${r.close},${r.tr ?? ''},0,${lastWeekday(ym(r))}`
      );
      fs.writeFileSync(
        path.join(store, 'derived', 'monthly', `${id}.csv`),
        `ym,open,high,low,close,tr_close,distributions,last_day\n${body.join('\n')}\n`
      );
      const lastDay = lastWeekday(ym(rows.at(-1)));
      fs.writeFileSync(
        path.join(store, 'daily', `${id}.csv`),
        `date,open,high,low,close,source\n${lastDay},,,,${rows.at(-1).close},simulator\n`
      );
    };
    for (const [code, s] of Object.entries(PRICE_SERIES)) {
      const rows = data[code].months.map((r) => ({
        ym: r.ym,
        open: r.open,
        high: r.high,
        low: r.low,
        close: r.closePriceOnly ?? r.close,
        tr: s.totalReturn ? r.close : undefined,
      }));
      for (let i = 0; i < n; i++) {
        const last = rows.at(-1);
        const close = last.close * factor;
        rows.push({
          ym: nextYm(last.ym),
          open: last.close,
          high: Math.max(last.close, close) * 1.02,
          low: Math.min(last.close, close) * 0.98,
          close,
          tr: s.totalReturn ? last.tr * factor : undefined,
        });
      }
      write(s.store, rows);
    }
    for (const [code, s] of Object.entries(FX_SERIES)) {
      const v = (r) => (s.usdPerLocal ? r.closeUsdPerLocal : r.closeLocalPerUsd);
      const rows = fx[code].months.map((r) => ({
        ym: r.ym,
        open: v(r),
        high: v(r),
        low: v(r),
        close: v(r),
      }));
      for (let i = 0; i < n; i++) rows.push({ ...rows.at(-1), ym: nextYm(rows.at(-1).ym) });
      write(s.store, rows);
    }
    const quiet = console.log;
    console.log = () => {};
    let code;
    try {
      code = publish(['--store', store, '--store-commit', '0'.repeat(40), '--out', DATA_DIR]);
    } finally {
      console.log = quiet;
    }
    if (code !== 0) throw new Error(`publish.mjs refused the rolled store (exit ${code})`);
  } finally {
    fs.rmSync(store, { recursive: true, force: true });
  }
}

/**
 * Move the world on by one cycle, the way a real run leaves it.
 * @param {{ days: number, etf: keyof typeof ETF_MODES | 'unchanged' }} opts
 *   etf = the ETF week the store holds; 'unchanged' = the file the last run left (a same-day re-run)
 */
function advance({ days, etf: etfMode, btcRoll = false, correction = false, m2Stale = false }) {
  const p = (f) => path.join(SHARED, f);
  const computed = JSON.parse(fs.readFileSync(p('computed.json'), 'utf8'));
  computed.computed_at = shiftIso(computed.computed_at, days);
  // 5.860 (scenario H): the month Bitcoin's confirmed candle rolls. The candle is appended
  // as `run.mjs --append-btc` leaves it, and BTC-01..04 are recomputed by the real engine
  // (evaluateBtcStructure throws if the expected month is missing, as on the real run).
  if (btcRoll) {
    const data = JSON.parse(fs.readFileSync(MONTHLY, 'utf8'));
    const last = data.BTC.months.at(-1);
    const ym = nextMonthYM(last.ym);
    if (ym !== expectedConfirmedMonthYM(new Date(computed.computed_at)))
      throw new Error(`scenario clock does not roll Bitcoin to ${ym}`);
    const close = last.close * 1.08;
    data.BTC.months.push({
      ym,
      open: last.close,
      high: close * 1.03,
      low: last.close * 0.95,
      close,
    });
    fs.writeFileSync(MONTHLY, `${JSON.stringify(data, null, 2)}\n`);
    const fresh = archiveSignals(
      evaluateBtcStructure(data.BTC.months, new Date(computed.computed_at))
    );
    computed.signals = computed.signals.map((s) => fresh.find((f) => f.id === s.id) ?? s);
  }
  // Scenario I: a same-day re-run that CORRECTS the first (a different score), so the check that
  // the day's chart point follows the LAST run of the day can fail (SNAP-IMMUT-1, runDayIndex).
  if (correction) {
    // A revised Friday dollar close (the source corrected it), moved across its 20-week EMA, and
    // the state, values, detail and points rebuilt with the engine's own MAC-01 rule and wording,
    // so the record stays coherent: a flipped state over unchanged values rendered a sentence
    // contradicting its own numbers (post-merge audit, 2026-11-11).
    const s = computed.signals.find((x) => x.id === 'MAC-01');
    if (!s?.values) throw new Error('no MAC-01 record to correct');
    const { ema20 } = s.values;
    const toActive = s.state !== 'ACTIVE';
    const close = ema20 * (toActive ? 0.99 : 1.01);
    const rsi = toActive ? Math.min(s.values.rsi, 45) : s.values.rsi;
    const gapPct = ((close - ema20) / ema20) * 100;
    s.values = { ...s.values, close, gapPct, rsi };
    s.state = close < ema20 && rsi < 50 ? 'ACTIVE' : 'INACTIVE';
    s.detail = `Broad dollar (DTWEXBGS) ${close.toFixed(4)} vs EMA20W ${ema20.toFixed(4)} (Δ ${gapPct.toFixed(3)}%); RSI ${rsi.toFixed(2)}`;
    if ('points' in s) s.points = s.state === 'ACTIVE' ? s.weight : 0;
    if ((s.state === 'ACTIVE') !== toActive) throw new Error('the MAC-01 correction did not flip');
  }
  // Weekly anchors move because the run re-fetches; monthly ones do not roll here
  // (deliberately — a late monthly print is a legitimate state, 5.462).
  let weekly = 0;
  for (const s of computed.signals) {
    if (s.anchorKind === 'weekly' && s.anchor && s.id !== 'ETF-01') {
      s.anchor = shiftDay(s.anchor, days);
      weekly += 1;
    }
  }

  // The ETF week, written as publish-etf-weekly.mjs writes it and scored by the production route.
  const at = new Date(computed.computed_at);
  if (etfMode !== 'unchanged' && etfMode !== 'absent') {
    const record = toEtfWeekly(simulatedSummary(etfMode, at.getTime()), '0'.repeat(40));
    fs.writeFileSync(ETF_WEEKLY_PATH, `${JSON.stringify(record, null, 2)}\n`);
  }
  const [etfRecord] = archiveSignals(
    resolveEtfSignals(readEtfWeekly(), at, { active: ETF_MODES[etfMode]?.paused ?? false })
  );
  computed.signals = computed.signals.map((s) => (s.id === 'ETF-01' ? etfRecord : s));
  const group = (prefix) => computed.signals.filter((s) => s.id.startsWith(prefix));
  const { groupTotals, score, band } = scoreSignals({
    btc: group('BTC-'),
    macro: group('MAC-'),
    etf: group('ETF-'),
    rel: group('REL-'),
  });
  computed.score = score;
  computed.regime_code = band.code;
  computed.group_totals = groupTotals;
  // Scenario J (5.875): the M2 print stops arriving. MAC-03's anchor is aged by whole months,
  // the fewest that put its row past `stale_after` by the panel's own rule (deriveDataStatus),
  // while the ETF row stays fresh, so the LOW week comes from M2 alone, through the blocking
  // step.
  if (m2Stale) {
    const m2 = computed.signals.find((s) => s.id === 'MAC-03');
    if (!m2?.anchor) throw new Error('no MAC-03 anchor to age');
    const original = m2.anchor;
    let stale = false;
    for (let k = 1; k <= 12 && !stale; k += 1) {
      const a = new Date(`${original.slice(0, 7)}-01T00:00:00Z`);
      a.setUTCMonth(a.getUTCMonth() - k);
      m2.anchor = a.toISOString().slice(0, 10);
      const row = deriveDataStatus(computed).sources.find((s) => s.source.includes('M2SL'));
      stale = row?.status === 'STALE';
    }
    if (!stale) throw new Error('MAC-03 could not be aged past its stale date');
  }
  const coherence = anchorCoherence(computed.signals);
  computed.anchor_spread_days = Number(coherence.spreadDays.toFixed(2));
  computed.anchor_warning = coherence.warning;
  fs.writeFileSync(p('computed.json'), `${JSON.stringify(computed, null, 2)}\n`);

  // The run archive gains the matching line — the growth that broke 2026-09-14.
  // The tolerant reader (lib/jsonl.mjs): a torn line in the real archive must
  // not crash the rehearsal or be taken for the last run.
  const archive = readJsonlTolerant(fs.readFileSync(p('run-archive.jsonl'), 'utf8'));
  const lastRun = archive[archive.length - 1];
  lastRun.run_at = computed.computed_at;
  lastRun.computed = { score, regime_code: band.code, group_totals: groupTotals };
  lastRun.signals = computed.signals;
  lastRun.anchor_spread_days = computed.anchor_spread_days;
  lastRun.anchor_warning = computed.anchor_warning;
  appendJsonlLine(p('run-archive.jsonl'), JSON.stringify(lastRun));

  return {
    weekly,
    archive: archive.length + 1,
    etfState: etfRecord.state,
    etfVariant: etfRecord.values?.variant ?? null,
    score,
    band: band.code,
  };
}

const SCENARIOS = [
  { key: 'A', name: 'the next real week, ETF-01 worth 2 points', days: 7, etf: ['positive'] },
  {
    key: 'B',
    name: 'skip week: the previous refresh PR never merged; ETF-01 worth none',
    days: 14,
    etf: ['negative'],
  },
  { key: 'C', name: 'no ETF summary this week', days: 7, etf: ['absent'] },
  { key: 'E', name: 'ETF figures still changing', days: 7, etf: ['unstable'] },
  { key: 'K', name: 'the two ETF providers disagree: a review week', days: 7, etf: ['disagree'] },
  { key: 'L', name: 'both ETF providers down', days: 7, etf: ['down'] },
  { key: 'M', name: 'damaged ETF data: a review week', days: 7, etf: ['damaged'] },
  { key: 'N', name: 'a new pause', days: 7, etf: ['paused'] },
  { key: 'O', name: 'a pause, then a return worth 2', days: 7, etf: ['paused', 'positive'] },
  { key: 'P', name: 'a pause, then a return worth 0', days: 7, etf: ['paused', 'none'] },
  { key: 'R', name: 'no reading after a week worth 2', days: 7, etf: ['positive', 'absent'] },
  {
    key: 'S',
    name: 'a week without a reading between two worth 2',
    days: 7,
    etf: ['positive', 'absent', 'positive'],
  },
  {
    key: 'Q',
    name: 'a pause, a week without data, then a return worth 2',
    days: 7,
    etf: ['paused', 'absent', 'positive'],
  },
  {
    key: 'F',
    name: 'two unmerged weeks carried into one run (C1a)',
    days: 7,
    etf: ['negative', 'positive'],
    carried: true,
  },
  {
    key: 'H',
    name: 'Bitcoin month-roll through the blocking step (5.860)',
    // the first weekly step whose clock needs the next Bitcoin month (computed in main)
    btcRoll: true,
    etf: ['positive'],
  },
  {
    key: 'I',
    name: 'same-day re-run through the blocking step (5.860)',
    days: 7,
    etf: ['positive'],
    rerunSameDay: true,
  },
  {
    key: 'J',
    name: 'M2 print overdue past its stale date (5.875)',
    days: 7,
    etf: ['positive'],
    m2Stale: true,
  },
  {
    key: 'G',
    name: "store-backed week: the score reader at next week's clock (plan MP-3)",
    storeBacked: true,
  },
  {
    key: 'D',
    name: 'three month-rolls at +25%/month — tests reading pipeline-written monthly data',
    monthRolls: 3,
    factor: 1.25,
  },
];

/**
 * Scenario J: what generate.mjs wrote must carry the STALE M2 row and a LOW week caused by M2
 * (`low_confidence_causes.past_stale`), with the ETF row not past its own stale date: the
 * panel the reader sees, not the engine's return value.
 */
function assertM2Stale() {
  const status = JSON.parse(fs.readFileSync(path.join(SHARED, 'data-status.json'), 'utf8'));
  const m2 = status.sources.find((s) => s.source.includes('M2SL'));
  const etf = status.sources.find((s) => s.source === ETF_SOURCE);
  const fail = (msg) => {
    throw Object.assign(new Error(msg), { stdout: '' });
  };
  if (m2?.status !== 'STALE') fail(`M2 row is ${m2?.status}, expected STALE`);
  if (status.overall_confidence !== 'LOW')
    fail(`confidence ${status.overall_confidence}, expected LOW`);
  if (!status.low_confidence_causes?.past_stale?.some((s) => s.includes('M2SL')))
    fail('the LOW week does not name M2 as past its stale date');
  if (!etf) fail(`no ${ETF_SOURCE} row in data-status.json: the checks below would read nothing`);
  if (etf.status !== 'FRESH') fail(`the ETF row is ${etf.status}, expected FRESH`);
  console.log('  ✓ M2 STALE, the week LOW for M2 alone, the ETF row not stale (scenario J)');
}

/**
 * What the reader sees about ETF-01, read from what generate.mjs just wrote (the seam where 5.476
 * lived), for every surface: the signal sentence, the panel row, the confidence and its cause, the
 * coverage dates, and the opening line on the run a pause starts or ends.
 * @param {string[]} modes — the scenario's weeks, this run last
 * @param {string[]} days — the run day of each of them
 */
function assertEtfPublished(modes, days) {
  const fail = (msg) => {
    throw Object.assign(new Error(msg), { stdout: '' });
  };
  const read = (f) => JSON.parse(fs.readFileSync(path.join(SHARED, f), 'utf8'));
  const template = (f) =>
    JSON.parse(
      fs.readFileSync(path.join(REPO_ROOT, 'apps/web/scripts/market-refresh/templates', f), 'utf8')
    );
  const want = ETF_MODES[modes.at(-1)];
  const computed = read('computed.json');
  const regime = read('regime.json');
  const record = computed.signals.find((s) => s.id === 'ETF-01');
  const variant = want.variant ?? NO_READING[want.reason]?.variant;
  const points = want.state === 'ACTIVE' ? 2 : 0;
  if (record.state !== want.state || record.points !== points || record.values.variant !== variant)
    fail(`ETF-01 is ${record.state}/${record.values.variant}/${record.points}`);
  if (etfNote(computed).hold !== (want.hold ?? false)) fail('the review flag is wrong');

  const set = template('signal-sentences.json')['ETF-01'][want.state];
  const openers = template('weekly-openers.json');
  const signals = read('signals.json');
  const shown = signals.groups.flatMap((g) => g.signals).find((s) => s.id === 'ETF-01');
  // A pause ends on the first run WITH a reading, however many runs without one lie between.
  const pausedAt = modes.lastIndexOf('paused');
  const starts = pausedAt === modes.length - 1;
  const returns =
    pausedAt !== -1 &&
    !starts &&
    want.state !== 'UNAVAILABLE' &&
    modes.slice(pausedAt + 1, -1).every((m) => ETF_MODES[m].state === 'UNAVAILABLE');
  // 5.1150: a reading worth points goes missing, or comes back worth points after a gap.
  const before = modes.slice(0, -1);
  const lastRead = before.filter((m) => ETF_MODES[m].state !== 'UNAVAILABLE').at(-1);
  const unread = (m) => ETF_MODES[m]?.state === 'UNAVAILABLE' && m !== 'paused';
  const missing = unread(modes.at(-1)) && ETF_MODES[modes.at(-2)]?.state === 'ACTIVE';
  const back =
    !returns && points > 0 && unread(modes.at(-2)) && ETF_MODES[lastRead]?.state === 'ACTIVE';
  const openerKey = starts
    ? ['suspensionStart', 'suspensionStartNoPoints']
    : returns
      ? [points ? 'pauseEnd' : 'pauseEndNoPoints']
      : missing
        ? ['readingMissing']
        : back
          ? ['readingBack']
          : [];
  for (const locale of ['en', 'pt-BR', 'es', 'de']) {
    const sentence = (variant ? set.variants[variant] : set)[locale].replace(
      '{positives}',
      String(want.positives)
    );
    if (shown.summary[locale] !== sentence)
      fail(`the ETF-01 ${locale} sentence is: ${shown.summary[locale]}`);
    const plain = regime.summary[locale].plain;
    const says = (keys) => keys.some((k) => plain.startsWith(openers[k][locale].split('{')[0]));
    if (openerKey.length && !says(openerKey)) fail(`${locale} does not open with ${openerKey}`);
    const others = [
      'suspensionStart',
      'suspensionStartNoPoints',
      'pauseEnd',
      'pauseEndNoPoints',
      'readingMissing',
      'readingBack',
    ];
    if (!openerKey.length && says(others))
      fail(`${locale} announces a pause, a return or a gap: ${plain}`);
  }

  // The bars: this reading's week with its days, or nothing at all.
  const flows = shown.week_flows;
  if (want.state === 'UNAVAILABLE') {
    if (flows) fail(`bars for the week to ${flows.week_end} beside no reading`);
  } else if (
    flows?.week_end !== record.anchor ||
    flows.net_usd !== record.values.lastFlowUsd ||
    flows.days.map((d) => d.session).join() !== sessionsInWeek(record.anchor).join() ||
    flows.days.reduce((sum, d) => sum + d.net_usd, 0) !== flows.net_usd ||
    // each day's own value, not only their sum (two swapped days add up the same), against the
    // summary the store would hold, not the file the generator copied
    JSON.stringify(flows.days) !==
      JSON.stringify(
        simulatedSummary(modes.at(-1), Date.parse(computed.computed_at)).last_week_daily
      )
  )
    fail(`the bars are not the reading's week: ${JSON.stringify(flows)}`);

  const status = read('data-status.json');
  const row = status.sources.find((s) => s.source === ETF_SOURCE);
  const scored = want.state !== 'UNAVAILABLE';
  if (row.status !== (scored ? 'FRESH' : 'UNAVAILABLE')) fail(`the ETF row is ${row.status}`);
  if (Boolean(row.reference_week_end) !== scored) fail('the ETF row dates a week it did not read');
  const low = NO_READING[want.reason]?.low ?? false;
  const lowCause = status.low_confidence_causes?.insufficient.includes(ETF_SOURCE) ?? false;
  if (lowCause !== low || (low && status.overall_confidence !== 'LOW'))
    fail(`confidence ${status.overall_confidence}, ETF named as its cause: ${lowCause}`);

  const { suspended, past_pauses: past, reading_gap: gap, unread_weeks = [] } = regime.coverage;
  // The chart's note names every run without a reading, unless a pause's own note covers it.
  const inPause = (i) =>
    pausedAt !== -1 &&
    i > pausedAt &&
    modes.slice(pausedAt + 1, i + 1).every((m) => ETF_MODES[m].state === 'UNAVAILABLE');
  const gaps = modes.flatMap((m, i) => (unread(m) && !inPause(i) ? [days[i]] : []));
  const named = unread_weeks.map((w) => w.day).filter((d) => days.includes(d));
  if (named.join() !== gaps.join()) fail(`unread weeks ${named.join()}, expected ${gaps.join()}`);
  const change = missing ? 'missing' : back ? 'back' : undefined;
  if (gap?.change !== change || (gap && gap.points !== 2))
    fail(`the reading gap is ${JSON.stringify(gap)}, expected ${change}`);
  if (starts && suspended[0]?.since !== days.at(-1))
    fail(`the new pause is dated ${suspended[0]?.since}, not ${days.at(-1)}`);
  if (!starts && suspended.length) fail('a pause is reported while the switch is off');
  if (returns) {
    const last = past.at(-1);
    if (
      last?.returned_on !== days.at(-1) ||
      last.since !== days[pausedAt] ||
      last.until !== days.at(-2)
    )
      fail(`the ended pause reads ${JSON.stringify(last)}, days ${days.join(', ')}`);
  }
  console.log(
    `  ✓ ETF-01 ${modes.join(' → ')}: sentence ×4, bars, panel, confidence, dates and opening`
  );
}

const sh = (cmd, args) =>
  execFileSync(cmd, args, {
    cwd: REPO_ROOT,
    encoding: 'utf8',
    stdio: 'pipe',
    maxBuffer: CHILD_MAX_BUFFER,
  });

/**
 * Scenario F (C1a): what a carried run must still guarantee, after the gate.
 */
function assertCarry({ baseline, generated }) {
  const fail = (msg) => {
    throw Object.assign(new Error(msg), { stdout: '' });
  };
  const archive = readJsonlTolerant(
    fs.readFileSync(path.join(SHARED, 'run-archive.jsonl'), 'utf8')
  );
  if (archive.length !== baseline + 2)
    fail(`expected 2 archive lines beyond main, got ${archive.length - baseline}`);
  if (!/weekly-opener: on/.test(generated))
    fail('the weekly opener is off: the last two run days are not read as a week apart');
  // The ledger check of the workflow, against main (HEAD), sees two whole weeks appended.
  const status = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'sim-ledgers-')), 'status');
  try {
    sh('node', ['apps/web/scripts/market-refresh/check-ledgers.mjs', '--status', status]);
    const got = fs.readFileSync(status, 'utf8').trim();
    if (got !== 'ok') fail(`ledger check status ${got} with two carried weeks`);
  } finally {
    fs.rmSync(status, { force: true });
  }
  console.log('  ✓ two carried weeks: ledger check ok; weekly wording on');
}

/** Days (a whole number of weeks, at least one) until the run needs the next Bitcoin month. */
function daysToBtcRoll() {
  const computed = JSON.parse(fs.readFileSync(path.join(SHARED, 'computed.json'), 'utf8'));
  const months = JSON.parse(fs.readFileSync(MONTHLY, 'utf8')).BTC.months.map((m) => m.ym);
  for (let d = 7; d <= 63; d += 7)
    if (!months.includes(expectedConfirmedMonthYM(new Date(shiftIso(computed.computed_at, d)))))
      return d;
  throw new Error('no Bitcoin month-roll within nine weeks of the committed run');
}

/**
 * Scenario G (plan MP-3): the score's store reader at the NEXT run's clock (the next Tuesday,
 * where the weekly run sits since MP-3b). Offline, so "today's fetch output" is compared by its
 * contract: the keys `fetchMarketSources()` returns (the registry's), [Date, number] pairs in
 * date order, the score's own quality and recency checks, the Friday close and the Bitcoin
 * month. Two stores:
 *   - synthetic, as the Tuesday top-up leaves it (weekday series to the day before, Bitcoin to
 *     Monday), read at the Tuesday clock;
 *   - with `--store=<path>/market` (or SIM_STORE), the REAL store moved one week on, read at
 *     the moment that week's Saturday collection would finish, cut to what that collection leaves
 *     (lib/saturday-store.mjs). It is not read at the Tuesday clock because the real store may
 *     hold no top-up days: read there, its Bitcoin (Friday's) is past the score's 3-day limit,
 *     which is why the top-up collects Bitcoin (TOPUP-1).
 * A store is first checked whole, at the day after its newest row, because the Saturday view drops
 * its last rows. The view itself is rehearsed on synthetic stores that hold a top-up day (5.983,
 * 5.1157): one on time, and one whose dollar index has a holiday on its last Friday, must pass;
 * a yield that stopped weeks ago, the yield, Nasdaq and gold stopping together, and a damaged
 * top-up row must stop.
 */
function storeBackedWeek(storeArg) {
  const computed = JSON.parse(fs.readFileSync(path.join(SHARED, 'computed.json'), 'utf8'));
  const ranAt = new Date(computed.computed_at);
  // the next Tuesday 6 to 8 days on: from a Monday run (the switch week) it is 8 days, from a
  // Tuesday run 7, from a Wednesday retry 6 (WEEK-WORDING-1's window)
  let toTuesday = 6;
  while ((ranAt.getUTCDay() + toTuesday) % 7 !== 2) toTuesday += 1;
  const today = new Date(shiftIso(computed.computed_at, toTuesday));
  const fail = (msg) => {
    throw Object.assign(new Error(msg), { stdout: '' });
  };
  const series = ['us10y', 'dollar_broad', 'nasdaq_composite', 'gold_spot', 'btc', 'us_m2'];
  const check = (label, root, at) => {
    const { sources, btcMonths } = readStoreInputs(root, {
      today: at,
      from: '2023-01-01',
      // a stand-in commit: the reader requires one (G reads a temporary or moved copy)
      storeCommit: '0'.repeat(40),
    });
    const keys = Object.keys(sources).sort();
    const want = FETCHED_SOURCES.map((s) => s.key).sort();
    if (JSON.stringify(keys) !== JSON.stringify(want)) fail(`${label}: keys ${keys} ≠ ${want}`);
    for (const [k, s] of Object.entries(sources)) {
      if (!s.series.length) fail(`${label}: ${k} is empty`);
      for (let i = 0; i < s.series.length; i++) {
        const [d, v] = s.series[i];
        if (!(d instanceof Date) || !Number.isFinite(v))
          fail(`${label}: ${k} row ${i} is not [Date, number]`);
        if (i && d <= s.series[i - 1][0]) fail(`${label}: ${k} is not in date order at row ${i}`);
      }
    }
    assertMarketSourcesQuality(sources, at);
    const friday = strictFridayCloses(sources.dxy.series, at).at(-1)?.[0];
    // The Friday closes must reach the series' own last week. How late that week may be is the
    // recency check's (above): a holiday Friday has no row, so its close is counted only once the
    // next week's rows are in, and an age limit here called an on-time store late.
    const lastRow = sources.dxy.series.at(-1)[0];
    if (!friday || lastRow - friday >= 7 * DAY_MS)
      fail(`${label}: the dollar index has no Friday close in the week before its last row`);
    const expected = expectedConfirmedMonthYM(at);
    if (!btcMonths.some((m) => m.ym === expected)) fail(`${label}: Bitcoin lacks ${expected}`);
    console.log(
      `  ✓ ${label}: ${keys.length} sources pass the score's checks at ${at.toISOString().slice(0, 16)}Z; Friday ${friday.toISOString().slice(0, 10)}; Bitcoin through ${btcMonths.at(-1).ym}`
    );
  };
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sim-store-g-'));
  try {
    // synthetic, per series as Saturday's collection and the Tuesday top-up leave it: Bitcoin
    // and gold through Monday; the Fed and FRED series through Friday (the Fed publishes Friday's
    // values on Monday, FRED a business day late, so Monday's are not out at 02:07 UTC Tuesday;
    // FRED posted Friday's on Monday at 21:16 UTC, plan 5.1122 §1)
    const monday = shiftDay(today.toISOString().slice(0, 10), -1);
    const friday = shiftDay(today.toISOString().slice(0, 10), -4);
    const writeStore = (name, endOf, { topUps = {}, holidays = {}, held = {} } = {}) => {
      const daily = path.join(tmp, name, 'daily');
      fs.mkdirSync(daily, { recursive: true });
      if (Object.keys(held).length) {
        // the store's check report, as the collection writes it: newer rows held for their check
        fs.mkdirSync(path.join(tmp, name, 'checks'), { recursive: true });
        fs.writeFileSync(
          // dated as the Tuesday top-up's report, after the rows it holds back
          path.join(
            tmp,
            name,
            'checks',
            `${today.toISOString().slice(0, 10).replace(/-/g, '')}T092356Z.json`
          ),
          JSON.stringify({ series: Object.entries(held).map(([id, n]) => ({ id, held: n })) })
        );
      }
      for (const id of series) {
        const end = endOf(id);
        const rows = [];
        if (id === 'us_m2') {
          // a month's M2 is out by the 28th of the next one
          const newest = today.getUTCDate() >= 28 ? 1 : 2;
          for (let m = 30; m >= newest; m--) {
            const d = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - m, 1));
            rows.push(
              `${d.toISOString().slice(0, 10)},,,,${(21000 + (30 - m) * 40).toFixed(1)},simulator`
            );
          }
        } else {
          for (let i = 760, v = 100; i >= 0; i--, v += 0.05) {
            const day = shiftDay(end, -i);
            const dow = new Date(`${day}T00:00:00Z`).getUTCDay();
            if (id !== 'btc' && (dow === 0 || dow === 6)) continue;
            if (holidays[id] === day) continue;
            rows.push(`${day},,,,${v.toFixed(4)},simulator`);
          }
        }
        if (topUps[id]) rows.push(`${topUps[id].day},,,,${topUps[id].close},simulator`);
        fs.writeFileSync(
          path.join(daily, `${id}.csv`),
          `date,open,high,low,close,source\n${rows.join('\n')}\n`
        );
      }
    };
    writeStore('synthetic', (id) => (id === 'btc' || id === 'gold_spot' ? monday : friday));
    // the top-up FAILED (an outage, MARKET_TOPUP=off, or a manual run, which never tops up):
    // every series ends on Friday
    writeStore('synthetic-no-topup', () => friday);
    // the Tuesday run at 02:07 UTC, and the Wednesday retry when its own top-up failed (the
    // store as Tuesday's left it): the score's limits must hold at both
    const at = (d, hhmm) =>
      new Date(`${shiftDay(today.toISOString().slice(0, 10), d)}T${hhmm}:00Z`);
    check(
      'synthetic store as the Tuesday top-up leaves it, Tuesday 02:07',
      path.join(tmp, 'synthetic'),
      at(0, '02:07')
    );
    check(
      'the same store at the Wednesday retry, 02:07',
      path.join(tmp, 'synthetic'),
      at(1, '02:07')
    );
    // Without the top-up, Friday's Bitcoin is past the score's 3-day limit on Tuesday. Once the
    // score reads the store (MP-4) that run STOPS, as ruled (decision B-2: a series still blocked
    // after the top-up stops the run); asserted here so the rule is rehearsed, not assumed.
    let stopped = null;
    try {
      check(
        'store without the top-up, Tuesday 02:07',
        path.join(tmp, 'synthetic-no-topup'),
        at(0, '02:07')
      );
    } catch (e) {
      stopped = String(e.message);
    }
    if (!stopped || !/BTC|Bitcoin/.test(stopped))
      fail(
        `without the top-up the score should stop on Bitcoin's recency, got: ${stopped ?? 'no stop'}`
      );
    console.log(
      `  ✓ without the top-up the score stops on Bitcoin's recency (decision B-2), as ruled`
    );
    /** A store's daily files, moved a week on, checked as that week's Saturday collection. */
    const checkOnSaturday = (label, root, name) => {
      const dailyDir = path.join(root, 'daily');
      const { newest, saturday, csvById } = asCollectedOnSaturday(
        Object.fromEntries(
          series.map((id) => [id, fs.readFileSync(path.join(dailyDir, `${id}.csv`), 'utf8')])
        )
      );
      // As stored first. A series whose newer rows the store holds for their check (5.1198) can read
      // as stale here; then the Saturday view still runs, and G fails naming those series as held.
      // Any other failure, or a stale series that is not held, stops G as before.
      const asStoredAt = new Date(`${shiftDay(newest, 1)}T00:00:00Z`);
      let heldFailure = null;
      try {
        check(`${label}: as stored`, root, asStoredAt);
      } catch (e) {
        if (!String(e.message).includes('[quality-gate:freshness]')) throw e;
        const held = heldInStore(root);
        const { sources } = readStoreInputs(root, {
          today: asStoredAt,
          from: '2023-01-01',
          storeCommit: '0'.repeat(40),
        });
        const verdict = classifyStale(sources, asStoredAt, held);
        if (verdict.kind !== 'held')
          fail(
            `${e.message} — stale and not held: ${verdict.notHeld.join(', ') || 'none'}${verdict.held.length ? `; held for their check: ${verdict.held.join(', ')}` : ''}`
          );
        heldFailure = `${label}: as stored, ${verdict.held.map((id) => `${id} reads as stale because the store holds ${held[id].held} newer row(s) until their check publishes them (checks/${held[id].report})`).join('; ')}`;
      }
      const moved = path.join(tmp, name, 'daily');
      fs.mkdirSync(moved, { recursive: true });
      for (const [id, csv] of Object.entries(movedAWeek(csvById)))
        fs.writeFileSync(path.join(moved, `${id}.csv`), csv);
      // 16:00 UTC: the collection starts 09:23 and has run hours late
      try {
        check(label, path.join(tmp, name), new Date(`${shiftDay(saturday, 7)}T16:00:00Z`));
      } catch (e) {
        // the held note is not lost when the Saturday view fails too
        if (heldFailure) fail(`${e.message} — and ${heldFailure}`);
        throw e;
      }
      if (heldFailure)
        fail(
          `${heldFailure}. The Saturday view passes; the store-read score would wait for those checks.`
        );
    };
    const onTime = (id) => (id === 'btc' || id === 'gold_spot' ? monday : friday);
    const row = (day, close = '138.0000') => ({ day, close });
    const topUps = { nasdaq_composite: row(monday) };
    const rehearse = (name, label, endOf, options) => {
      writeStore(name, endOf, options);
      checkOnSaturday(label, path.join(tmp, name), `${name}-moved`);
    };
    rehearse('topped-up', 'a store with a top-up day, moved a week', onTime, { topUps });
    rehearse('holiday', "a holiday on the dollar index's last Friday", onTime, {
      topUps,
      holidays: { dollar_broad: shiftDay(friday, -7) },
    });
    const mustStop = (name, label, reason, endOf, options) => {
      let stop = null;
      try {
        rehearse(name, label, endOf, options);
      } catch (e) {
        stop = String(e.message);
      }
      if (!stop || !reason.test(stop)) fail(`${label} was not stopped: ${stop ?? 'no stop'}`);
      console.log(`  ✓ stopped, as it must be: ${label}`);
    };
    const threeWeeksAgo = shiftDay(friday, -21);
    mustStop(
      'stopped',
      'a yield that stopped three weeks ago, with one top-up row',
      /DGS10|10-year|us10y/i,
      (id) => (id === 'us10y' ? threeWeeksAgo : onTime(id)),
      { topUps: { ...topUps, us10y: row(monday) } }
    );
    mustStop(
      'stopped-together',
      'the yield, Nasdaq and gold, all stopped three weeks ago',
      /\dd old \(max/,
      (id) => (['us10y', 'nasdaq_composite', 'gold_spot'].includes(id) ? threeWeeksAgo : onTime(id))
    );
    mustStop(
      'damaged',
      'a top-up row with no close',
      /nasdaq_composite\.csv row \d+ .* no plain decimal close/,
      onTime,
      { topUps: { nasdaq_composite: row(monday, '') } }
    );
    // 5.1198: gold's newer rows held for their check (as in the holiday week of 2026-12-25)
    const wednesday = shiftDay(friday, -2);
    mustStop(
      'held',
      'gold held for its check: named as held, the Saturday view shown',
      /gold_spot reads as stale because the store holds 2 newer row\(s\).*The Saturday view passes/,
      (id) => (id === 'gold_spot' ? wednesday : onTime(id)),
      { topUps, held: { gold_spot: 2 } }
    );
    mustStop(
      'held-and-stale',
      'gold held, and the yield really stale: the yield named as not held',
      /stale and not held: us10y; held for their check: gold_spot/,
      (id) => (id === 'gold_spot' ? wednesday : id === 'us10y' ? threeWeeksAgo : onTime(id)),
      { topUps, held: { gold_spot: 2 } }
    );
    const real = storeArg ?? process.env.SIM_STORE;
    if (real) {
      checkOnSaturday(
        'real store moved a week, read as its Saturday collection leaves it',
        real,
        'real'
      );
    } else console.log('  (no --store given: the real store was not read; the synthetic one was)');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

const git = (args) => execFileSync('git', args, { cwd: REPO_ROOT, encoding: 'utf8' }).trim();

/** The lock lives in this worktree's own git folder: per worktree, not world-writable. */
function lockFilePath() {
  return path.resolve(REPO_ROOT, git(['rev-parse', '--git-path', 'simulate-next-week.lock']));
}

/** Every path the run may change, as `snapshot()` holds them, absolute. */
const snapshotPaths = (snap) =>
  Object.keys(snap).map((k) => (k.startsWith('\u0000') ? k.slice(1) : path.join(SHARED, k)));

const SHARED_REL = path.relative(REPO_ROOT, SHARED);
const PUBLISHED_REL = new Set(PUBLISHED.map((f) => path.relative(REPO_ROOT, f)));
export const writableRel = (rel) =>
  PUBLISHED_REL.has(rel) || (path.dirname(rel) === SHARED_REL && !rel.endsWith('/'));

const watchedStatus = () =>
  execFileSync('git', ['status', '--porcelain', ...WATCHED], {
    cwd: REPO_ROOT,
    encoding: 'utf8',
  }).trimEnd();

/**
 * What handleLock asks of the repository; tests pass their own.
 * @typedef {object} LockIo
 * @property {(pid: number) => boolean} [alive] whether the lock's run is still going (default: simulatorAlive)
 * @property {() => string} head
 * @property {() => string} changed  `git status --porcelain` of the market data, '' when clean
 * @property {(a: string, b: string) => boolean} marketDiffers
 * @property {(lockFile: string, lock: any, head: string) =>
 *   { ok: boolean, reason?: string, rewritten?: string[], removed?: string[] }} recover
 * @property {(m: string) => void} log
 * @property {(m: string) => void} error
 */

/** @type {LockIo} the real repository */
const LOCK_IO = {
  head: () => git(['rev-parse', 'HEAD']),
  changed: watchedStatus,
  marketDiffers: (a, b) => {
    try {
      git(['diff', '--quiet', a, b, '--', ...WATCHED]);
      return false;
    } catch {
      return true;
    }
  },
  recover: (lockFile, lock, head) =>
    recoverFromLock({
      lockFile,
      lock,
      head,
      repoRoot: REPO_ROOT,
      sharedRel: SHARED_REL,
      allowed: writableRel,
      showHead: (rel) =>
        execFileSync('git', ['show', `HEAD:${rel}`], { cwd: REPO_ROOT, maxBuffer: 1 << 28 }),
    }),
  log: (m) => console.log(m),
  error: (m) => console.error(m),
};

/**
 * A lock left by another run: refuse while it runs; after an interruption, name what it left
 * changed and undo it only on `--recover` (5.1094, plan v2 §2.6). Every refusal names the lock
 * and the files changed now, so a person can always see the state and clear it by hand.
 * @returns {number | null} an exit code, or null to go on with a run
 */
/**
 * @param {string} lockFile
 * @param {boolean | undefined} recover
 * @param {LockIo} [io]
 */
export function handleLock(lockFile, recover, io = LOCK_IO) {
  const st = lockState(lockFile, io.alive);
  if (st.state === 'none') {
    if (recover) {
      io.log('  nothing to recover: no interrupted run left a lock');
      return SIM_EXIT.ok;
    }
    return null;
  }
  const changed = io.changed();
  const now = changed
    ? `The market data is changed now:\n${changed}`
    : 'The market data is clean now.';
  if (st.state === 'corrupt') {
    io.error(
      `  ✖ the simulator's lock is unreadable (${st.reason}): ${lockFile}\n    ${now}\n    Restore the data by hand if needed (git restore), then remove the lock.`
    );
    return SIM_EXIT.locked;
  }
  if (st.state === 'running') {
    io.error(
      `  ✖ another simulator run is in progress in this worktree (pid ${st.lock.pid}, since ${st.lock.startedAt}); nothing was touched.\n` +
        `    ${now}\n` +
        `    If no simulator is running, the lock is stale: remove ${lockFile}, then restore the data by hand if needed.`
    );
    return SIM_EXIT.locked;
  }
  const head = io.head();
  if (!recover) {
    io.error(
      `  ✖ a simulator run was interrupted (pid ${st.lock.pid}, started ${st.lock.startedAt} at ${st.lock.head}).\n` +
        `    It may have left market data changed. ${now}\n` +
        `    Check that no simulator child (generate.mjs, publish.mjs) is still running, then undo it with:\n` +
        `      node apps/web/scripts/market-refresh/simulate-next-week.mjs --recover\n` +
        `    --recover rewrites every file the run could change from HEAD, including edits made since,\n` +
        `    and removes only files a run creates; it stops on any other new file and names it.`
    );
    return SIM_EXIT.locked;
  }
  if (st.lock.head !== head) {
    const note = io.marketDiffers(st.lock.head, head)
      ? 'the market data DIFFERS between them: a commit made since may hold simulated data'
      : 'the market data is the same in both commits';
    io.error(
      `  ✖ the interrupted run started at ${st.lock.head}; HEAD is now ${head} (${note}).\n` +
        `    --recover restores only at the same HEAD. Check the commits, restore the data by hand, then remove ${lockFile}.`
    );
    return SIM_EXIT.locked;
  }
  const res = io.recover(lockFile, st.lock, head);
  if (!res.ok) {
    io.error(`  ✖ recovery stopped: ${res.reason}; the lock is kept: ${lockFile}`);
    return SIM_EXIT.locked;
  }
  io.log(
    `  ✓ recovered the interrupted run: ${res.rewritten.length} file(s) rewritten from HEAD${res.rewritten.length ? ' (' + res.rewritten.join(', ') + ')' : ''}, ` +
      `${res.removed.length} created file(s) removed${res.removed.length ? ' (' + res.removed.join(', ') + ')' : ''}; the lock is removed. Run the simulator again.`
  );
  return SIM_EXIT.ok;
}

/** HEAD cannot restore an ignored file, and `git status` does not show one: refuse to start. */
function assertNoIgnored() {
  const ignored = git([
    'ls-files',
    '--others',
    '--ignored',
    '--exclude-standard',
    '--',
    ...WATCHED,
  ]);
  if (ignored)
    throw new Error(
      `ignored files under the market data the run could change; remove them first:\n${ignored}`
    );
}

function main(argv = process.argv.slice(2)) {
  const args = parseArgs(
    argv,
    SCENARIOS.map((x) => x.key)
  );
  if (args.error) {
    console.error(`  ✖ ${args.error}\n${USAGE}`);
    process.exitCode = SIM_EXIT.args;
    return;
  }
  if (args.help) {
    console.log(
      `${USAGE}\n\nscenarios:\n${SCENARIOS.map((x) => `  ${x.key}  ${x.name}`).join('\n')}`
    );
    return;
  }
  const lockFile = lockFilePath();
  const handled = handleLock(lockFile, args.recover);
  if (handled !== null) {
    process.exitCode = handled;
    return;
  }
  // A refusal to start touches nothing, and says so (exit 6), apart from a failed scenario (1).
  // The race between two starts is benign: the loser has only read, and createLock refuses it.
  let snap;
  let taken;
  try {
    assertClean();
    assertNoIgnored();
    snap = snapshot();
    taken = createLock(lockFile, {
      pid: process.pid,
      head: git(['rev-parse', 'HEAD']),
      startedAt: new Date().toISOString(),
      manifest: manifestOf(snapshotPaths(snap), REPO_ROOT),
    });
  } catch (err) {
    console.error(`  ✖ refused to start, nothing was touched: ${err.message}`);
    process.exitCode = SIM_EXIT.refused;
    return;
  }
  if (!taken) {
    console.error('  ✖ another simulator run took the lock first; nothing was touched.');
    process.exitCode = SIM_EXIT.locked;
    return;
  }
  // Ctrl-C reaches the whole process group: the child dies, its error carries `signal`, the
  // loop stops, and the `finally` below restores at once (5.1094). Inside main() only: this
  // module is imported by tests, which must keep their default SIGINT. LIMIT: main() is
  // synchronous, so Node runs this listener only when main() returns; a Ctrl-C while no child
  // step is running is swallowed and the run goes on to its normal end (data restored); so is a
  // SIGINT sent to this process alone (only its children see a terminal's Ctrl-C). The lock covers
  // every way the parent dies outright (kill -9, SIGTERM, SIGHUP, a closed terminal). The listener
  // stays until the restore is done, so a second Ctrl-C cannot cut the restore short.
  const onSigint = () => {};
  process.on('SIGINT', onSigint);
  const only = args.scenario;
  const failures = [];
  const notRun = [];
  let interrupted = null;
  /** @type {boolean} set by the finally, which every run reaches */
  let restoreIncomplete;
  try {
    for (const sc of SCENARIOS.filter((x) => !only || x.key === only)) {
      restore(snap);
      try {
        if (sc.storeBacked) {
          console.log(`\n=== scenario ${sc.key}: ${sc.name} ===`);
          storeBackedWeek(args.store);
          continue;
        }
        if (sc.btcRoll) sc.days = daysToBtcRoll();
        if (sc.monthRolls) {
          // Scenario D gates the refresh PR's own CI, not the bot pre-flight: these
          // tests stay out of the blocking step on purpose (a failure there would
          // kill the run). See 5.478.
          rollMonths(sc.monthRolls, sc.factor);
          console.log(
            `\n=== scenario ${sc.key}: ${sc.name} ===\n` +
              `  ${sc.monthRolls} months rolled: BTC appended, every other series published from a store by publish.mjs`
          );
          execFileSync(
            'pnpm',
            ['--filter', 'web', 'exec', 'vitest', 'run', ...PIPELINE_READER_DIRS],
            { cwd: REPO_ROOT, encoding: 'utf8', stdio: 'pipe', maxBuffer: CHILD_MAX_BUFFER }
          );
          // PUBLISH-1's secret-free half, as every PR runs it
          sh('node', ['apps/web/scripts/market-data/publish.mjs', '--verify-manifest']);
          console.log(`  ✓ the tests reading pipeline-written monthly data pass (scenario D)`);
          continue;
        }
        const baseline = readJsonlTolerant(
          fs.readFileSync(path.join(SHARED, 'run-archive.jsonl'), 'utf8')
        ).length;
        // Every week but the last is a whole run of its own: its editorial files are generated, so
        // the next one compares against them (scenario F: the PR that is carried in).
        const runDay = () =>
          JSON.parse(fs.readFileSync(path.join(SHARED, 'computed.json'), 'utf8')).computed_at.slice(
            0,
            10
          );
        const days = [];
        let moved;
        for (const [w, etf] of sc.etf.entries()) {
          if (w) sh('node', ['apps/web/scripts/market-refresh/generate.mjs']);
          moved = advance({ ...sc, etf });
          days.push(runDay());
        }
        if (sc.rerunSameDay) {
          // 5.860 (scenario I): a second run on the same UTC day (a manual dispatch after the
          // schedule) that corrects the first: one signal's state differs, so the score does.
          // The archive gains a second line for the day and the chart's point for that day must
          // follow the LAST run (SNAP-IMMUT-1, in the blocking step below).
          sh('node', ['apps/web/scripts/market-refresh/generate.mjs']);
          const first = moved.score;
          const ranAt = Date.parse(
            JSON.parse(fs.readFileSync(path.join(SHARED, 'computed.json'), 'utf8')).computed_at
          );
          const endOfDay = Math.ceil((ranAt + 1) / DAY_MS) * DAY_MS;
          const later = Math.min(3 * 3_600_000, Math.floor((endOfDay - ranAt) / 2)) / DAY_MS;
          moved = advance({ days: later, etf: 'unchanged', correction: true });
          if (moved.score === first)
            throw Object.assign(new Error('the same-day correction did not change the score'), {
              stdout: '',
            });
          console.log(`  same-day correction: ${first} -> ${moved.score}/${MAX_SCORE}`);
        }
        console.log(
          `\n=== scenario ${sc.key}: ${sc.name} ===\n` +
            `  computed_at +${sc.days}d · ${moved.weekly} weekly anchors moved · ` +
            `archive ${moved.archive} lines · ` +
            `ETF-01 ${moved.etfState}${moved.etfVariant ? `/${moved.etfVariant}` : ''} · ${moved.score}/${MAX_SCORE} ${moved.band}`
        );
        // The generator is the real one: the editorial layer must be regenerated
        // from the moved computed.json or the reconciliation gates fail for a
        // reason that has nothing to do with next week.
        const generated = sh('node', ['apps/web/scripts/market-refresh/generate.mjs']);
        assertEtfPublished(sc.etf, days);
        if (sc.m2Stale) assertM2Stale();
        // The workflow's own blocking command, verbatim, with its enforcement env.
        execFileSync('pnpm', [...WEEKLY_BLOCKING_VITEST_ARGS], {
          cwd: REPO_ROOT,
          encoding: 'utf8',
          stdio: 'pipe',
          maxBuffer: CHILD_MAX_BUFFER,
          env: { ...process.env, MARKET_STALENESS_ENFORCE: '1' },
        });
        console.log(`  ✓ the weekly blocking gate passes (scenario ${sc.key})`);
        if (sc.carried) assertCarry({ baseline, generated });
      } catch (err) {
        if (isInterrupt(err)) {
          // Ctrl-C reached the child: stop here, and let the finally restore at once.
          interrupted = { signal: err.signal, scenario: sc.key };
          break;
        }
        if (err instanceof SimSetupError) {
          notRun.push(sc.key);
          console.error(`\n  ⚠ scenario ${sc.key} NOT RUN: ${err.message}\n`);
          continue;
        }
        failures.push(sc.key);
        console.error(
          sc.monthRolls
            ? `\n  ✖ scenario ${sc.key} would turn the refresh PR's CI red after a month-roll:\n`
            : `\n  ✖ scenario ${sc.key} would FAIL the weekly run:\n`
        );
        console.error(
          String(err.stdout || err.message)
            .split('\n')
            .slice(-40)
            .join('\n')
        );
      }
    }
    if (interrupted)
      console.error(
        `\n  ✖ interrupted (${interrupted.signal}) during scenario ${interrupted.scenario}; ` +
          'no later scenario ran, and this run proves nothing\n'
      );
    else if (notRun.length)
      console.error(
        `\n  ⚠ NOT RUN (scenario setup, not a pipeline result): ${notRun.join(', ')}\n`
      );
    if (interrupted) {
      // the summary below would read as a result
    } else if (failures.length) {
      console.error(
        `\n  ✖ failing scenario(s): ${failures.join(', ')} — read the output above.\n` +
          "  The usual cause is a test asserting something true only of THIS week's\n" +
          '  artefacts: make it own its input or derive its expectation.\n'
      );
    } else if (!notRun.length) {
      console.log('\n  ✓ every scenario passes the weekly blocking gate\n');
    }
  } finally {
    restoreIncomplete = finishRun({
      restore: () => restore(snap),
      status: watchedStatus,
      release: () => releaseLock(lockFile),
      lockFile,
    });
    process.off('SIGINT', onSigint);
  }
  process.exitCode = finalExitCode({ restoreIncomplete, interrupted, failures, notRun });
}

if (isDirectInvocation(import.meta.url)) main();
