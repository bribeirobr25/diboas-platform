#!/usr/bin/env node
/**
 * etf-collect.mjs — the weekly ETF collection into the private store (plan MP-5, ETF E2;
 * `lanes/market/plans/MARKET_MP5_ETF_WEEKLY_COLLECTION_PLAN_2026-12-03.md`; gate ETF-COLLECT-1).
 *
 * Writes under `<store>/etf/` only (`<store>` is the clone's `market/` folder):
 *   ledger/<YYYY-MM>.jsonl   E1's schema-1 rows, by month of retrieval, ONE append per file per run
 *   raw/bodies/<id>.json     each provider response, redacted (E1's evidence store)
 *   raw/manifest.jsonl       one row per attempt
 *   runs.jsonl               a `started` and an `ended` row per run: COUNTS ONLY
 *   summary/<R>/<cutoff>.json  the weekly summary (etf-summary.mjs), added, never changed
 *
 * It never runs git and never reads the store's writer token: the workflow commits and pushes
 * between the steps (plan §3.3), so the provider keys and the token are never in one step.
 *
 * THE PUBLIC LOG (plan §3.2, review S-2). Actions logs of this repository are public. This
 * script prints counts, statuses and fixed kinds only: never a row, a body or a value. Every
 * error is caught at the top and printed as its class and a fixed kind, because a JSON parse
 * error quotes the input it failed on.
 *
 *   --start   --store D --mode pull|final|fallback --slot S --run-id N
 *   --pull    --store D --run-id N                    exit 0 both recorded the whole universe ·
 *             1 one or both short (empty, incomplete, stopped) but some rows · 3 no rows, or storage failed
 *   --summary --store D --run-id N --ledger-commit SHA --ledger-tree SHA [--fallback] [--now I]
 *             prints `summary_path=…` and `eligible=…` for the workflow (validated there)
 *   --health  --summary-file F                        exit 1 when a provider pulled too little
 *   --runway                                          exit 1 when the calendar has < 120 days left
 *   exit 2 = bad arguments · 4 = a summary asked for before the Tuesday after its week
 */

import fs from 'node:fs';
import path from 'node:path';
import { isDirectInvocation } from '../market-refresh/lib/invocation.mjs';
import { appendJsonlLine } from '../market-refresh/lib/jsonl.mjs';
import { NYSE_CALENDAR, dayMs } from '../market-refresh/etf-daily/calendar.mjs';
import { ETF_PROVIDERS, collectProvider } from '../market-refresh/etf-daily/providers.mjs';
import {
  EvidenceStorageError,
  ProviderStopped,
  createEvidenceStore,
} from '../market-refresh/etf-daily/request.mjs';
import { toLedgerRows } from '../market-refresh/etf-daily/ledger.mjs';
import { ETF_UNIVERSE } from '../market-refresh/etf-daily/universe.mjs';
import { decideEtf01 } from '../market-refresh/etf-daily/window.mjs';
import {
  buildSummary,
  fallbackNeeded,
  healthCheck,
  joinLedgerFiles,
  ledgerMonths,
  summaryCutoff,
  summaryFileName,
} from './etf-summary.mjs';

export const EXIT = Object.freeze({ ok: 0, partial: 1, args: 2, failed: 3, refused: 4 });
export const RUN_SCHEMA = 1;
/** The calendar must cover at least this many more days (plan §3.2; checked last, in this workflow). */
export const RUNWAY_DAYS = 120;
/**
 * The pull's time budget: past it no new provider request starts (plan MP-5; audits 1 and 2,
 * 2026-12-03). One request can still take 2 × 20 s plus a 5 s retry and the 3.5 s pace, and
 * CryptoETF up to 45 s, so a pull ends within about 11 min: the step allows 13.
 */
export const PULL_BUDGET_MS = 9 * 60_000;
const SHA = /^[0-9a-f]{40}$/;
const ISO_INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{3})?Z$/;

/** The ETF folder's paths under a store (`<clone>/market`). */
export function etfPaths(store) {
  const etf = path.join(store, 'etf');
  return {
    etf,
    ledger: path.join(etf, 'ledger'),
    raw: path.join(etf, 'raw'),
    runs: path.join(etf, 'runs.jsonl'),
    summary: path.join(etf, 'summary'),
  };
}

/** Append several JSONL rows to one file in ONE write (a torn tail still cannot swallow them). */
function appendRows(file, rows) {
  if (!rows.length) return;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  appendJsonlLine(file, rows.map((r) => JSON.stringify(r)).join('\n'));
}

/** The universe's tickers, every fund that is not delisted (SoSoValue answers one per request). */
const universeTickers = (universe) =>
  universe.funds.filter((f) => f.delistedOn === null).map((f) => f.ticker);

/** Count by a key, e.g. rows by observation or problems by kind. */
const countBy = (items, key) =>
  items.reduce((acc, it) => ({ ...acc, [it[key]]: (acc[it[key]] ?? 0) + 1 }), {});

/** Append the run's `started` row. */
export function start({ store, mode, slot, runId, now = () => new Date() }) {
  const p = etfPaths(store);
  appendRows(p.runs, [
    { schema: RUN_SCHEMA, event: 'started', run_id: runId, mode, slot, at: now().toISOString() },
  ]);
  return EXIT.ok;
}

/**
 * One pull of both providers. A provider that stops (401/403/429) or fails writes no rows; its
 * attempts are kept as evidence and the other provider continues. A storage failure ends the
 * run (exit 3) after writing what was collected.
 *
 * @param {{store: string, runId: string, env: Record<string, string | undefined>,
 *   fetchImpl?: typeof fetch, sleep?: (ms: number) => Promise<void>, now?: () => Date,
 *   universe?: typeof ETF_UNIVERSE, log?: (line: string) => void}} o
 */
export async function pull({
  store,
  runId,
  env,
  fetchImpl,
  sleep,
  now = () => new Date(),
  universe = ETF_UNIVERSE,
  log = console.log,
}) {
  const p = etfPaths(store);
  const startedAt = now().toISOString();
  const secrets = Object.values(ETF_PROVIDERS).map((pr) => env[pr.keyEnv]);
  const store_ = createEvidenceStore(p.raw, secrets.filter(Boolean));
  const providers = {};
  const written = new Set(); // ledger files this run appended to
  const deadlineMs = Date.parse(startedAt) + PULL_BUDGET_MS;
  let storageFailed = false;
  for (const provider of Object.keys(ETF_PROVIDERS)) {
    let attempts = 0;
    const evidence = {
      manifest: store_.manifest,
      record: (entry) => {
        attempts += 1;
        return store_.record(entry);
      },
    };
    if (!env[ETF_PROVIDERS[provider].keyEnv]) {
      providers[provider] = { status: 'no-key', attempts: 0 };
      continue;
    }
    if (storageFailed) {
      providers[provider] = { status: 'not-run', attempts: 0 };
      continue;
    }
    try {
      const res = await collectProvider(provider, {
        env,
        evidence,
        tickers: universeTickers(universe),
        fetchImpl,
        sleep,
        now,
        deadlineMs,
      });
      const rows = [];
      const byFile = new Map(); // ledger file -> this provider's rows
      for (const g of res.groups) {
        const ledgerRows = toLedgerRows(provider, g.rows, {
          retrievedAt: g.evidence.retrieved_at,
          attemptId: g.evidence.attempt_id,
          responseSha256: g.evidence.sha256,
          kind: 'pull',
          universeVersion: universe.version,
        });
        if (!ledgerRows.length) continue;
        rows.push(...ledgerRows);
        const file = path.join(p.ledger, `${g.evidence.retrieved_at.slice(0, 7)}.jsonl`);
        byFile.set(file, [...(byFile.get(file) ?? []), ...ledgerRows]);
      }
      // Written as soon as this provider finishes, one append per file: a later provider that
      // hangs until the step's timeout cannot take these rows with it (audit 2026-12-03).
      for (const [file, fileRows] of byFile) {
        appendRows(file, fileRows);
        written.add(file);
      }
      // Recorded = rows for the whole universe: SoSoValue answers per fund, so a fund without a
      // response (a failed request, the time budget) leaves the provider incomplete.
      providers[provider] = {
        status: rows.length === 0 ? 'empty' : res.incomplete ? 'incomplete' : 'recorded',
        attempts,
        responses: res.groups.length,
        rows: countBy(rows, 'observation'),
        problems: countBy(res.problems, 'kind'),
      };
    } catch (err) {
      if (err instanceof EvidenceStorageError) storageFailed = true;
      providers[provider] = {
        status:
          err instanceof ProviderStopped
            ? 'stopped'
            : err instanceof EvidenceStorageError
              ? 'storage-failed'
              : 'failed',
        attempts,
        ...(err instanceof ProviderStopped ? { http: err.status } : {}),
      };
    }
  }
  const statuses = Object.values(providers).map((v) => v.status);
  const wroteRows = statuses.some((st) => st === 'recorded' || st === 'incomplete');
  const code = storageFailed
    ? EXIT.failed
    : statuses.every((st) => st === 'recorded')
      ? EXIT.ok
      : wroteRows
        ? EXIT.partial
        : EXIT.failed;
  const files = [...written].map((f) => path.relative(store, f)).sort();
  appendRows(p.runs, [
    {
      schema: RUN_SCHEMA,
      event: 'ended',
      run_id: runId,
      started_at: startedAt,
      at: now().toISOString(),
      providers,
      ledger_files: files,
      exit: code,
    },
  ]);
  for (const [provider, v] of Object.entries(providers)) {
    const rows = v.rows
      ? `, rows ${['value', 'pending', 'invalid'].map((k) => `${k} ${v.rows[k] ?? 0}`).join(' · ')}`
      : '';
    log(
      `etf-collect pull: ${provider} ${v.status}${v.http ? ` (HTTP ${v.http})` : ''}, ${v.attempts} attempt(s)${rows}`
    );
  }
  log(`etf-collect pull: ledger files ${files.join(', ') || 'none'}; exit ${code}`);
  return code;
}

/** Read a file as text, '' when it does not exist. */
const readText = (file) => {
  try {
    return fs.readFileSync(file, 'utf8');
  } catch (err) {
    if (err.code === 'ENOENT') return '';
    throw err;
  }
};

/** Parse JSONL, keeping only lines that parse; a parse error is never thrown (it quotes input). */
function readRows(text) {
  const rows = [];
  for (const line of text.split('\n')) {
    if (!line.trim()) continue;
    try {
      rows.push(JSON.parse(line));
    } catch {
      // a torn run-log line: skipped (counts only; the ledger has its own damage rule)
    }
  }
  return rows;
}

/**
 * Compute and write the week's summary.
 *
 * @param {{store: string, runId: string, ledgerCommit: string, ledgerTree: string,
 *   fallback?: boolean, now?: () => Date, universe?: typeof ETF_UNIVERSE,
 *   log?: (line: string) => void}} o
 * @returns {{code: number, summaryPath?: string, eligible?: boolean}}
 */
export function summarise({
  store,
  runId,
  ledgerCommit,
  ledgerTree,
  fallback = false,
  now = () => new Date(),
  universe = ETF_UNIVERSE,
  log = console.log,
}) {
  const p = etfPaths(store);
  const at = now();
  const cut = summaryCutoff(at.getTime());
  if (!cut.ok) {
    log(`etf-collect summary: refused, ${cut.reason} (reference week ${cut.reference})`);
    return { code: EXIT.refused };
  }
  const dir = path.join(p.summary, cut.reference);
  const existing = fs.existsSync(dir)
    ? fs
        .readdirSync(dir)
        .filter((n) => n.endsWith('.json'))
        .map((name) => {
          try {
            return { name, summary: JSON.parse(fs.readFileSync(path.join(dir, name), 'utf8')) };
          } catch {
            return { name, summary: null }; // unreadable: fallbackNeeded treats it as needing one
          }
        })
    : [];
  const name = summaryFileName(cut.cutoffMs);
  const verdict = fallback
    ? fallbackNeeded(existing, cut.cutoffMs)
    : existing.some((e) => e.name === name)
      ? { needed: false, why: 'a summary at this cutoff exists' }
      : { needed: true, why: 'the final run' };
  const ended = (extra) =>
    fallback &&
    appendRows(p.runs, [
      {
        schema: RUN_SCHEMA,
        event: 'ended',
        run_id: runId,
        started_at: at.toISOString(),
        at: now().toISOString(),
        providers: {},
        ledger_files: [],
        ...extra,
      },
    ]);
  if (!verdict.needed) {
    ended({ summary: 'skipped', exit: EXIT.ok });
    log(`etf-collect summary: skipped, ${verdict.why}`);
    return { code: EXIT.ok };
  }
  const months = ledgerMonths(cut.reference, cut.cutoffMs);
  const { text, damaged } = joinLedgerFiles(
    months.map((month) => ({ month, text: readText(path.join(p.ledger, `${month}.jsonl`)) }))
  );
  const decision = decideEtf01({ cutoffMs: cut.cutoffMs, ledger: text, universe });
  const summary = buildSummary(decision, {
    reference: cut.reference,
    cutoffMs: cut.cutoffMs,
    capped: cut.capped,
    computedAt: at.toISOString(),
    ledgerCommit,
    ledgerTree,
    ledgerText: text,
    runRows: readRows(readText(p.runs)),
  });
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, name), `${JSON.stringify(summary, null, 2)}\n`, { flag: 'wx' });
  const summaryPath = path.posix.join('market', 'etf', 'summary', cut.reference, name);
  ended({ summary: 'written', exit: EXIT.ok });
  log(
    `etf-collect summary: week ${cut.reference}, cutoff ${summary.cutoff}${cut.capped ? ' (capped)' : ''}; ` +
      `${decision.state}${decision.reason ? ` (${decision.reason})` : ''}, selected ${decision.selected ?? 'none'}, ` +
      `ledger months ${months.join(', ')}, damaged lines ${damaged.length}`
  );
  return { code: EXIT.ok, summaryPath, eligible: decision.selected !== null };
}

/** The calendar runway (plan §3.2): fewer than 120 days of coverage left fails the run, last. */
export function runway(nowMs) {
  const left = Math.floor((dayMs(NYSE_CALENDAR.coverage.to) - nowMs) / 86_400_000);
  return { ok: left >= RUNWAY_DAYS, left };
}

/** Read `--flag value` pairs and bare flags. */
function parseArgv(argv) {
  const out = { flags: new Set(), values: {} };
  const VALUED = [
    '--store',
    '--mode',
    '--slot',
    '--run-id',
    '--ledger-commit',
    '--ledger-tree',
    '--now',
  ];
  for (let i = 0; i < argv.length; i += 1) {
    if (VALUED.includes(argv[i]) || argv[i] === '--summary-file') {
      out.values[argv[i]] = argv[i + 1];
      i += 1;
    } else out.flags.add(argv[i]);
  }
  return out;
}

/**
 * @param {string[]} argv
 * @param {{env?: Record<string, string | undefined>, now?: () => Date,
 *   fetchImpl?: typeof fetch, sleep?: (ms: number) => Promise<void>,
 *   log?: (line: string) => void, out?: (line: string) => void}} [io]
 */
export async function main(argv, io = {}) {
  const { env = process.env, now = () => new Date(), log = console.log, out = console.log } = io;
  const a = parseArgv(argv);
  const v = a.values;
  const store = v['--store'];
  const runId = v['--run-id'];
  const okStore = typeof store === 'string' && store.length > 0;
  const okRun = /^\d{1,20}$/.test(runId ?? '');
  const MODES = ['--start', '--pull', '--summary', '--health', '--runway'];
  const modes = MODES.filter((m) => a.flags.has(m));
  const unknown = [...a.flags].filter((f) => !MODES.includes(f) && f !== '--fallback');
  if (modes.length !== 1 || unknown.length) return EXIT.args;
  if (v['--now'] !== undefined && !a.flags.has('--summary')) return EXIT.args;
  if (a.flags.has('--start')) {
    const mode = v['--mode'];
    const slot = v['--slot'];
    if (!okStore || !okRun || !['pull', 'final', 'fallback'].includes(mode ?? '')) return EXIT.args;
    if (!/^(call|[0-9*/ ,-]{9,40})$/.test(slot ?? '')) return EXIT.args;
    return start({ store, mode, slot, runId, now });
  }
  if (a.flags.has('--pull')) {
    if (!okStore || !okRun) return EXIT.args;
    return pull({ store, runId, env, now, log, fetchImpl: io.fetchImpl, sleep: io.sleep });
  }
  if (a.flags.has('--summary')) {
    const ledgerCommit = v['--ledger-commit'];
    const ledgerTree = v['--ledger-tree'];
    if (!okStore || !okRun || !SHA.test(ledgerCommit ?? '') || !SHA.test(ledgerTree ?? ''))
      return EXIT.args;
    // --now <instant>: the summary's clock for a rehearsal or a test (plan MP-5 §3.2); the
    // workflow never passes it, so a scheduled run reads the real clock
    const fixed = v['--now'];
    if (fixed !== undefined && !ISO_INSTANT.test(fixed)) return EXIT.args;
    const r = summarise({
      store,
      runId,
      ledgerCommit,
      ledgerTree,
      fallback: a.flags.has('--fallback'),
      now: fixed === undefined ? now : () => new Date(fixed),
      log,
    });
    if (r.summaryPath) {
      out(`summary_path=${r.summaryPath}`);
      out(`eligible=${r.eligible}`);
    }
    return r.code;
  }
  if (a.flags.has('--health')) {
    const file = v['--summary-file'];
    if (typeof file !== 'string' || !file) return EXIT.args;
    let summary;
    try {
      summary = JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch {
      log('etf-collect health: the summary cannot be read');
      return EXIT.partial;
    }
    const h = healthCheck(summary);
    for (const line of h.lines) log(`etf-collect health: ${line}`);
    return h.ok ? EXIT.ok : EXIT.partial;
  }
  const r = runway(now().getTime());
  log(`etf-collect runway: the NYSE calendar covers ${r.left} more day(s)`);
  return r.ok ? EXIT.ok : EXIT.partial;
}

if (isDirectInvocation(import.meta.url)) {
  // One handler for everything: the class and a fixed kind, never the message (a JSON parse
  // error quotes the text it failed on, review S-2).
  const fail = (err) => {
    console.error(`etf-collect: run failed (${err?.constructor?.name ?? 'Error'})`);
    process.exitCode = EXIT.failed;
  };
  process.on('uncaughtException', fail);
  main(process.argv.slice(2)).then((code) => {
    process.exitCode = code;
  }, fail);
}
