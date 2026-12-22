/**
 * ETF-COLLECT-1 · the weekly ETF collection into the private store (plan MP-5, ETF E2;
 * diboas-docs `lanes/market/plans/MARKET_MP5_ETF_WEEKLY_COLLECTION_PLAN_2026-12-03.md` §3–§4).
 *
 * Requirements, each tested here offline (stand-in providers, temporary stores; every value is
 * invented, no real figure; no date is compared with today's):
 *  - the ledger, the manifest and the run log only grow; a revision is a new row; one append
 *    per run per file; each row carries ITS OWN response's attempt id, hash and time;
 *  - a provider that stops or fails keeps the other's rows and every attempt;
 *  - the cutoff is the summary's instant, capped at the Tuesday after R; earlier is refused;
 *  - the summary holds aggregates only (the allow-list); the fallback writes only when needed;
 *  - monthly ledger files are read apart; the health check counts pulls, not runs;
 *  - the calendar runway fails at 119 days left; nothing on stdout or stderr carries a value.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  EXIT,
  PULL_BUDGET_MS,
  RUNWAY_DAYS,
  main,
  pull,
  runway,
  summarise,
} from '../../../../scripts/market-data/etf-collect.mjs';
import {
  buildSummary,
  fallbackNeeded,
  firstCollectionAt,
  healthCheck,
  joinLedgerFiles,
  ledgerMonths,
  summaryCutoff,
  summaryFileName,
  weeksOfCollection,
} from '../../../../scripts/market-data/etf-summary.mjs';
import {
  evaluateStaged,
  onlyAppends,
  parseArgs,
  parseNameStatus,
} from '../../../../scripts/market-data/commit-guard.mjs';
import { collectProvider } from '../../../../scripts/market-refresh/etf-daily/providers.mjs';
import { createEvidenceStore } from '../../../../scripts/market-refresh/etf-daily/request.mjs';
import { decideEtf01 } from '../../../../scripts/market-refresh/etf-daily/window.mjs';
import {
  addDays,
  dayMs,
  isSession,
  NYSE_CALENDAR,
} from '../../../../scripts/market-refresh/etf-daily/calendar.mjs';
import { requiredFunds } from '../../../../scripts/market-refresh/etf-daily/universe.mjs';

const SCRIPT = path.resolve(__dirname, '../../../../scripts/market-data/etf-collect.mjs');
const ENV = { CRYPTOETF_API_KEY: 'ce-stand-in', SOSOVALUE_API_KEY: 'ss-stand-in' };
const SHA_A = 'a'.repeat(40);
const SHA_B = 'b'.repeat(40);
/** A distinctive invented value (US$ millions) planted where output must never show it. */
const PLANTED_M = 987.6;
const PLANTED_DIGITS = '9876';

const roots: string[] = [];
afterEach(() => {
  vi.restoreAllMocks();
  for (const r of roots.splice(0)) fs.rmSync(r, { recursive: true, force: true });
});
function tempStore(): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'etf-collect-'));
  roots.push(root);
  const store = path.join(root, 'market');
  fs.mkdirSync(store);
  return store;
}

/** The sessions a pull returns: about 21 trading days ending at `last`. */
function sessionsUpTo(last: string, n = 21): string[] {
  const out: string[] = [];
  for (let d = last; out.length < n; d = addDays(d, -1)) if (isSession(d)) out.unshift(d);
  return out;
}

type Value = (session: string, ticker: string) => number | null;
/** An invented flow in US$ millions with one decimal (CryptoETF's precision). */
const base = (s: string, t: string): number =>
  ((t.charCodeAt(0) + t.length + Number(s.slice(-2))) % 9) / 10 + 0.5;

/** Stand-in providers answering from `value`; `status` per provider forces an HTTP status. */
function providers(
  value: Value,
  { last = '2026-12-11', status = {} as Record<string, number> } = {}
): typeof fetch {
  const days = sessionsUpTo(last);
  return (async (input: string | URL) => {
    const u = new URL(String(input));
    const provider = u.hostname.includes('cryptoetf') ? 'cryptoetf' : 'sosovalue';
    if (status[provider]) return new Response('{}', { status: status[provider] });
    let body: unknown;
    if (provider === 'cryptoetf') {
      body = {
        days: days.map((d) => ({
          date: d,
          funds: requiredFunds(d).map((t) => ({ ticker: t, netFlowUsdM: value(d, t) })),
        })),
      };
    } else {
      const t = decodeURIComponent(u.pathname.split('/')[4]);
      body = {
        code: 0,
        data: days
          .filter((d) => requiredFunds(d).includes(t))
          .map((d) => {
            const m = value(d, t);
            return { date: d, ticker: t, net_inflow: m === null ? null : Math.round(m * 1e6) };
          }),
      };
    }
    return new Response(JSON.stringify(body), { status: 200 });
  }) as typeof fetch;
}

const quiet = () => {};
const noSleep = async () => {};
/** One pull at a fixed instant. */
const pullAt = (store: string, iso: string, value: Value = base, opts = {}, env = ENV) =>
  pull({
    store,
    runId: '1',
    env,
    fetchImpl: providers(value, opts),
    sleep: noSleep,
    now: () => new Date(iso),
    log: quiet,
  });
const summaryAt = (store: string, iso: string, fallback = false) =>
  summarise({
    store,
    runId: '2',
    ledgerCommit: SHA_A,
    ledgerTree: SHA_B,
    fallback,
    now: () => new Date(iso),
    log: quiet,
  });
const readSummary = (store: string, rel: string) =>
  JSON.parse(fs.readFileSync(path.join(path.dirname(store), rel), 'utf8'));
const ledgerText = (store: string, month: string) =>
  fs.readFileSync(path.join(store, 'etf/ledger', `${month}.jsonl`), 'utf8');
const jsonl = (text: string) =>
  text
    .split('\n')
    .filter(Boolean)
    .map((l) => JSON.parse(l));

describe('ETF-COLLECT-1: the pull', () => {
  it('should give each ledger row its own response attempt id, hash and retrieval time', async () => {
    const store = tempStore();
    expect(await pullAt(store, '2026-12-13T08:00:00Z')).toBe(EXIT.ok);
    const rows = jsonl(ledgerText(store, '2026-12'));
    const manifest = jsonl(fs.readFileSync(path.join(store, 'etf/raw/manifest.jsonl'), 'utf8'));
    const byId = new Map(manifest.map((m) => [m.attempt_id, m]));
    const soso = rows.filter((r) => r.provider === 'sosovalue');
    expect(new Set(soso.map((r) => r.attempt_id)).size).toBe(12); // one response per fund
    for (const r of rows) {
      const m = byId.get(r.attempt_id);
      expect(m, r.attempt_id).toBeDefined();
      expect(r.response_sha256).toBe(m.sha256);
      expect(r.retrieved_at).toBe(m.retrieved_at);
      if (r.provider === 'sosovalue') expect(m.url).toContain(`/etfs/${r.ticker}/history`);
      expect(r.kind).toBe('pull');
    }
    // every body file the manifest names exists, and no key reached it
    for (const m of manifest) {
      const body = fs.readFileSync(path.join(store, 'etf/raw', m.saved_as), 'utf8');
      expect(body).not.toContain(ENV.CRYPTOETF_API_KEY);
      expect(body).not.toContain(ENV.SOSOVALUE_API_KEY);
    }
  });

  it('should append once per ledger file per provider, and only ever grow the files', async () => {
    const store = tempStore();
    await pullAt(store, '2026-12-13T08:00:00Z');
    const before = ledgerText(store, '2026-12');
    const manifestBefore = fs.readFileSync(path.join(store, 'etf/raw/manifest.jsonl'), 'utf8');
    const appends = vi.spyOn(fs, 'appendFileSync');
    // a revision: one fund-day changes on the next pull
    const revised: Value = (s, t) => (s === '2026-12-11' && t === 'IBIT' ? 4.2 : base(s, t));
    await pullAt(store, '2026-12-14T09:00:00Z', revised);
    const ledgerAppends = appends.mock.calls.filter(([f]) => String(f).includes('/etf/ledger/'));
    // one per provider, each written as that provider finishes (audits 1 and 2, 2026-12-03)
    expect(ledgerAppends).toHaveLength(2);
    const after = ledgerText(store, '2026-12');
    expect(after.startsWith(before)).toBe(true);
    expect(
      fs.readFileSync(path.join(store, 'etf/raw/manifest.jsonl'), 'utf8').startsWith(manifestBefore)
    ).toBe(true);
    const ibit = jsonl(after).filter(
      (r) => r.provider === 'cryptoetf' && r.session === '2026-12-11' && r.ticker === 'IBIT'
    );
    expect(ibit.map((r) => r.net_flow_usd)).toEqual([
      Math.round(base('2026-12-11', 'IBIT') * 1e6),
      4_200_000,
    ]);
  });

  it('should keep the other provider and every attempt when one provider stops (429)', async () => {
    const store = tempStore();
    const code = await pullAt(store, '2026-12-13T08:00:00Z', base, { status: { sosovalue: 429 } });
    expect(code).toBe(EXIT.partial);
    const rows = jsonl(ledgerText(store, '2026-12'));
    expect(rows.every((r) => r.provider === 'cryptoetf')).toBe(true);
    expect(rows.length).toBeGreaterThan(0);
    const manifest = jsonl(fs.readFileSync(path.join(store, 'etf/raw/manifest.jsonl'), 'utf8'));
    expect(manifest.filter((m) => m.provider === 'sosovalue').map((m) => m.status)).toEqual([429]);
    const ended = jsonl(fs.readFileSync(path.join(store, 'etf/runs.jsonl'), 'utf8')).at(-1);
    expect(ended.providers.sosovalue).toMatchObject({ status: 'stopped', http: 429, attempts: 1 });
    expect(ended.exit).toBe(EXIT.partial);
  });

  it('should exit 1 for a missing key and 3 when no provider recorded', async () => {
    expect(
      await pullAt(tempStore(), '2026-12-13T08:00:00Z', base, {}, { ...ENV, SOSOVALUE_API_KEY: '' })
    ).toBe(EXIT.partial);
    expect(
      await pullAt(tempStore(), '2026-12-13T08:00:00Z', base, {
        status: { cryptoetf: 403, sosovalue: 401 },
      })
    ).toBe(EXIT.failed);
  });

  it('should split the ledger by the month each response was retrieved in', async () => {
    const store = tempStore();
    let t = Date.parse('2026-12-31T23:59:30Z');
    const code = await pull({
      store,
      runId: '1',
      env: ENV,
      fetchImpl: providers(base, { last: '2026-12-31' }),
      sleep: noSleep,
      now: () => new Date((t += 5_000)), // SoSoValue's responses cross midnight
      log: quiet,
    });
    expect(code).toBe(EXIT.ok);
    const files = fs.readdirSync(path.join(store, 'etf/ledger')).sort();
    expect(files).toEqual(['2026-12.jsonl', '2027-01.jsonl']);
    for (const f of files)
      for (const r of jsonl(fs.readFileSync(path.join(store, 'etf/ledger', f), 'utf8')))
        expect(r.retrieved_at.slice(0, 7)).toBe(f.slice(0, 7));
  });

  it('should group each response with its own rows in collectProvider (E1 change 1)', async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'etf-groups-'));
    roots.push(root);
    const res = await collectProvider('sosovalue', {
      env: ENV,
      evidence: createEvidenceStore(root, [ENV.SOSOVALUE_API_KEY]),
      tickers: ['IBIT', 'FBTC'],
      fetchImpl: providers(base),
      sleep: noSleep,
    });
    expect(
      (res.groups as { rows: { ticker: string }[] }[]).map((g) => [
        ...new Set(g.rows.map((r) => r.ticker)),
      ])
    ).toEqual([['IBIT'], ['FBTC']]);
    expect(res.groups.map((g: { evidence: unknown }) => g.evidence)).toEqual(res.evidence);
  });
});

/** Answer some requests differently: `pick` returns a Response to override, or undefined. */
function overriding(
  inner: typeof fetch,
  pick: (provider: string, url: URL) => Response | Promise<Response> | undefined
): typeof fetch {
  return (async (input: string | URL, init?: RequestInit) => {
    const u = new URL(String(input));
    const provider = u.hostname.includes('cryptoetf') ? 'cryptoetf' : 'sosovalue';
    return (await pick(provider, u)) ?? inner(input, init);
  }) as typeof fetch;
}
const endedRow = (store: string) =>
  jsonl(fs.readFileSync(path.join(store, 'etf/runs.jsonl'), 'utf8')).at(-1);
const pullWith = (store: string, fetchImpl: typeof fetch, extra: object = {}) =>
  pull({
    store,
    runId: '1',
    env: ENV,
    fetchImpl,
    sleep: noSleep,
    now: () => new Date('2026-12-13T08:00:00Z'),
    log: quiet,
    ...extra,
  });

describe('ETF-COLLECT-1: what counts as recorded (audit 2026-12-03)', () => {
  it('should call a provider empty, not recorded, when it answers but yields no rows', async () => {
    const store = tempStore();
    const code = await pullWith(
      store,
      overriding(providers(base), (pr) =>
        pr === 'cryptoetf' ? new Response('{"error":"x"}', { status: 200 }) : undefined
      )
    );
    expect(code).toBe(EXIT.partial);
    expect(endedRow(store).providers.cryptoetf.status).toBe('empty');
    expect(endedRow(store).providers.sosovalue.status).toBe('recorded');
  });

  it('should exit 3 with no ledger file named when neither provider yields a row', async () => {
    const store = tempStore();
    const code = await pullWith(
      store,
      overriding(providers(base), (pr) =>
        pr === 'cryptoetf'
          ? new Response('{"error":"x"}', { status: 200 })
          : new Response('{}', { status: 500 })
      )
    );
    expect(code).toBe(EXIT.failed);
    expect(endedRow(store).providers.sosovalue.status).toBe('empty');
    expect(endedRow(store).ledger_files).toEqual([]);
    expect(fs.existsSync(path.join(store, 'etf/ledger'))).toBe(false);
  });

  it('should call SoSoValue incomplete when a fund gets no response, and keep the others', async () => {
    const store = tempStore();
    const code = await pullWith(
      store,
      overriding(providers(base), (pr, u) =>
        pr === 'sosovalue' && u.pathname.includes('/GBTC/')
          ? new Response('{}', { status: 500 })
          : undefined
      )
    );
    expect(code).toBe(EXIT.partial);
    const sv = endedRow(store).providers.sosovalue;
    expect(sv.status).toBe('incomplete');
    expect(sv.responses).toBe(11);
    const tickers = new Set(
      jsonl(ledgerText(store, '2026-12'))
        .filter((r) => r.provider === 'sosovalue')
        .map((r) => r.ticker)
    );
    expect(tickers.has('GBTC')).toBe(false);
    expect(tickers.size).toBe(11);
  });

  it('should keep a renamed fund whole across the change: the week still scores', async () => {
    const store = tempStore();
    const inner = providers(base, { last: '2026-12-18' });
    const renamed = (text: string) => new Response(text.replaceAll('"ARKB"', '"TBIT"'));
    // both providers switch to the new ticker between two pulls, a day apart
    const before = (async (input: string | URL) =>
      String(input).includes('/etfs/TBIT/')
        ? new Response('{}', { status: 404 })
        : inner(input)) as typeof fetch;
    const after = (async (input: string | URL) => {
      const u = String(input);
      if (u.includes('/etfs/ARKB/')) return new Response('{}', { status: 404 });
      return renamed(await (await inner(u.replace('/etfs/TBIT/', '/etfs/ARKB/'))).text());
    }) as typeof fetch;
    for (const [iso, fetchImpl] of [
      ['2026-12-19T08:00:00Z', before],
      ['2026-12-20T21:00:00Z', after],
    ] as const)
      expect(await pullWith(store, fetchImpl, { now: () => new Date(iso) })).toBe(EXIT.ok);
    const r = summaryAt(store, '2026-12-22T08:00:00Z');
    const summary = readSummary(store, r.summaryPath as string);
    expect(ledgerText(store, '2026-12')).not.toContain('TBIT');
    expect(r.eligible).toBe(true);
    expect(summary.decision.selected).toBe('cryptoetf');
    expect(summary.reference_week_end).toBe('2026-12-18'); // five sessions under the new ticker
    // the backup lost nothing either: both providers recorded all twelve funds in both pulls
    for (const provider of ['cryptoetf', 'sosovalue'])
      for (const day of ['2026-12-19', '2026-12-20'])
        expect(
          new Set(
            jsonl(ledgerText(store, '2026-12'))
              .filter((x) => x.provider === provider && x.retrieved_at.startsWith(day))
              .map((x) => x.ticker)
          ).size
        ).toBe(12);
  });

  it('should count a row already stored under the later ticker for the same fund', async () => {
    const store = tempStore();
    for (const iso of ['2026-12-13T08:00:00Z', '2026-12-14T21:00:00Z']) await pullAt(store, iso);
    const file = path.join(store, 'etf/ledger/2026-12.jsonl');
    const text = fs.readFileSync(file, 'utf8');
    // the first pull as an older version of the collector would have stored it
    const older = text
      .split('\n')
      .map((l) => (l.includes('2026-12-13T') ? l.replace('"ARKB"', '"TBIT"') : l))
      .join('\n');
    expect(older).toContain('"TBIT"');
    fs.writeFileSync(file, older);
    expect(summaryAt(store, '2026-12-15T08:00:00Z').eligible).toBe(true);
  });

  it('should start no request past the time budget, and list the funds not asked', async () => {
    const store = tempStore();
    let t = Date.parse('2026-12-13T08:00:00Z');
    const asked: string[] = [];
    const code = await pull({
      store,
      runId: '1',
      env: ENV,
      fetchImpl: overriding(providers(base), (_pr, u) => {
        asked.push(u.pathname);
        return undefined;
      }),
      // each pause between SoSoValue funds takes a minute of the clock
      sleep: async () => {
        t += 60_000;
      },
      now: () => new Date(t),
      log: quiet,
    });
    expect(PULL_BUDGET_MS).toBe(9 * 60_000);
    expect(code).toBe(EXIT.partial);
    const sv = endedRow(store).providers.sosovalue;
    expect(sv.status).toBe('incomplete');
    expect(sv.problems.deadline).toBeGreaterThan(0);
    expect(sv.responses + sv.problems.deadline).toBe(12);
    // one request per fund, plus the renamed fund's new name, which this stand-in does not know
    const requests = asked.filter((a) => a.includes('/etfs/'));
    expect(requests.filter((a) => !a.includes('/etfs/TBIT/'))).toHaveLength(sv.responses);
  });

  it('should keep the first provider rows when the second never answers (a step timeout)', async () => {
    const store = tempStore();
    void pullWith(
      store,
      overriding(providers(base), (pr) =>
        pr === 'sosovalue' ? new Promise<Response>(() => {}) : undefined
      )
    );
    await vi.waitFor(() =>
      expect(fs.existsSync(path.join(store, 'etf/ledger/2026-12.jsonl'))).toBe(true)
    );
    const rows = jsonl(ledgerText(store, '2026-12'));
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((r) => r.provider === 'cryptoetf')).toBe(true);
  });

  it('should exit 3 and run nothing more when evidence cannot be stored', async () => {
    const store = tempStore();
    const bodies = path.join(store, 'etf/raw/bodies');
    fs.mkdirSync(bodies, { recursive: true });
    fs.chmodSync(bodies, 0o555);
    try {
      const code = await pullWith(store, providers(base));
      expect(code).toBe(EXIT.failed);
      expect(endedRow(store).providers).toMatchObject({
        cryptoetf: { status: 'storage-failed' },
        sosovalue: { status: 'not-run' },
      });
      expect(fs.existsSync(path.join(store, 'etf/ledger'))).toBe(false);
    } finally {
      fs.chmodSync(bodies, 0o755);
    }
  });

  it('should print no value or key when a provider stops with a body that carries them', async () => {
    const store = tempStore();
    const lines: string[] = [];
    await pull({
      store,
      runId: '1',
      env: ENV,
      fetchImpl: overriding(providers(base), (pr) =>
        pr === 'sosovalue'
          ? new Response(`{"error":"limit ${PLANTED_DIGITS}54 ${ENV.SOSOVALUE_API_KEY}"}`, {
              status: 429,
            })
          : undefined
      ),
      sleep: noSleep,
      now: () => new Date('2026-12-13T08:00:00Z'),
      log: (l) => lines.push(l),
    });
    expect(lines.join('\n')).toMatch(/sosovalue stopped \(HTTP 429\)/);
    expect(lines.join('\n')).not.toContain(PLANTED_DIGITS);
    expect(lines.join('\n')).not.toMatch(/ce-stand-in|ss-stand-in/);
  });
});

/** Three pulls over a normal weekend, then the summary. */
async function normalWeek(store: string, value: Value = base) {
  for (const t of ['2026-12-13T08:00:00Z', '2026-12-14T09:00:00Z', '2026-12-14T21:00:00Z'])
    await pullAt(store, t, value);
}

describe('ETF-COLLECT-1: the cutoff and the summary', () => {
  it('should cap the cutoff at the Tuesday after R and refuse a summary before that Tuesday', () => {
    expect(summaryCutoff(Date.parse('2026-12-15T14:47:00Z'))).toMatchObject({
      ok: true,
      reference: '2026-12-11',
      capped: false,
      cutoffMs: Date.parse('2026-12-15T14:47:00Z'),
    });
    for (const late of ['2026-12-16T07:00:00Z', '2026-12-17T20:00:00Z', '2026-12-18T23:00:00Z'])
      expect(summaryCutoff(Date.parse(late))).toMatchObject({
        ok: true,
        reference: '2026-12-11',
        capped: true,
        cutoffMs: Date.parse('2026-12-15T23:59:59.999Z'),
      });
    for (const early of ['2026-12-14T23:59:59Z', '2026-12-19T07:00:00Z', '2026-12-12T07:00:00Z'])
      expect(summaryCutoff(Date.parse(early))).toMatchObject({
        ok: false,
        reason: 'before-tuesday',
      });
  });

  it('should refuse a summary asked for on a Monday (exit 4, nothing written)', async () => {
    const store = tempStore();
    await normalWeek(store);
    expect(summaryAt(store, '2026-12-14T22:00:00Z').code).toBe(EXIT.refused);
    expect(fs.existsSync(path.join(store, 'etf/summary'))).toBe(false);
  });

  it('should score a normal week from the pulls, with the cutoff recorded and the ledger pinned', async () => {
    const store = tempStore();
    await normalWeek(store);
    const r = summaryAt(store, '2026-12-15T15:00:00Z');
    expect(r.code).toBe(EXIT.ok);
    expect(r.eligible).toBe(true);
    const s = readSummary(store, r.summaryPath!);
    expect(r.summaryPath).toBe(
      `market/etf/summary/2026-12-11/${summaryFileName(Date.parse('2026-12-15T15:00:00Z'))}`
    );
    expect(s).toMatchObject({
      reference_week_end: '2026-12-11',
      cutoff: '2026-12-15T15:00:00.000Z',
      cutoff_capped: false,
      ledger_commit: SHA_A,
      ledger_tree: SHA_B,
      decision: { selected: 'cryptoetf', cross_check: 'agreed' },
    });
    // the Thanksgiving window: 19 sessions, a four-session week
    expect(s.weeks.map((w: { sessions: number }) => w.sessions)).toEqual([5, 4, 5, 5]);
    const daily = s.last_week_daily;
    expect(daily.map((d: { session: string }) => d.session)).toEqual([
      '2026-12-07',
      '2026-12-08',
      '2026-12-09',
      '2026-12-10',
      '2026-12-11',
    ]);
    expect(daily.reduce((n: number, d: { net_usd: number }) => n + d.net_usd, 0)).toBe(
      s.weeks[3].net_usd
    );
    expect(s.collection.this_week.cryptoetf).toMatchObject({ pulls: 3, span_hours: 37 });
  });

  it('should ignore a pull retrieved after the capped cutoff', async () => {
    const store = tempStore();
    await normalWeek(store);
    // Wednesday: a revised value arrives after the Tuesday cap
    await pullAt(store, '2026-12-16T08:00:00Z', (s, t) => (t === 'IBIT' ? 9.9 : base(s, t)));
    const late = summaryAt(store, '2026-12-16T09:00:00Z');
    const s = readSummary(store, late.summaryPath!);
    expect(s.cutoff).toBe('2026-12-15T23:59:59.999Z');
    expect(s.cutoff_capped).toBe(true);
    expect(s.decision.not_stable.cryptoetf.changing).toBe(0);
    expect(s.collection.this_week.cryptoetf.pulls).toBe(3);
  });

  it('should leave a week UNAVAILABLE, never a value, when a revision arrives in the last pull', async () => {
    const store = tempStore();
    await pullAt(store, '2026-12-13T08:00:00Z');
    await pullAt(store, '2026-12-14T09:00:00Z');
    const revised: Value = (s, t) => (s === '2026-12-11' && t === 'IBIT' ? 3.3 : base(s, t));
    await pullAt(store, '2026-12-15T14:00:00Z', revised);
    const s = readSummary(store, summaryAt(store, '2026-12-15T15:00:00Z').summaryPath!);
    expect(s.decision.state).toBe('UNAVAILABLE');
    expect(s.decision.confidence_effect).toBe('LOW');
    expect(s.weeks).toBeNull();
    expect(s.decision.not_stable.cryptoetf.changing).toBe(1);
    expect(s.decision.not_stable.sosovalue.changing).toBe(1);
  });

  it('should score from the backup when only the primary is still settling', async () => {
    const store = tempStore();
    await pullAt(store, '2026-12-13T08:00:00Z');
    await pullAt(store, '2026-12-14T09:00:00Z');
    const revised: Value = (s, t) => (s === '2026-12-11' && t === 'IBIT' ? 3.3 : base(s, t));
    await pullAt(store, '2026-12-15T14:00:00Z', revised, {}, { ...ENV, SOSOVALUE_API_KEY: '' });
    const r = summaryAt(store, '2026-12-15T15:00:00Z');
    const s = readSummary(store, r.summaryPath!);
    expect(s.decision).toMatchObject({ selected: 'sosovalue', cross_check: 'unavailable' });
    expect(s.decision.not_stable.cryptoetf.changing).toBe(1);
    expect(r.eligible).toBe(true);
  });

  it('should take a holiday Friday as the reference week end (New Year, a four-session week)', async () => {
    const store = tempStore();
    for (const t of ['2027-01-02T08:00:00Z', '2027-01-03T09:00:00Z', '2027-01-03T21:00:00Z'])
      await pullAt(store, t, base, { last: '2026-12-31' });
    const r = summaryAt(store, '2027-01-05T15:00:00Z');
    const s = readSummary(store, r.summaryPath!);
    expect(s.reference_week_end).toBe('2027-01-01');
    expect(s.last_week_daily.map((d: { session: string }) => d.session)).toEqual([
      '2026-12-28',
      '2026-12-29',
      '2026-12-30',
      '2026-12-31',
    ]);
    expect(s.collection.this_week.cryptoetf.pulls).toBe(3);
  });

  it('should date the first collection from runs at or before the cutoff only', () => {
    const ended = (started_at: string) => ({
      event: 'ended',
      started_at,
      providers: { cryptoetf: { status: 'recorded' } },
    });
    const rows = [
      ended('2026-12-16T08:00:00Z'),
      {
        event: 'ended',
        started_at: '2026-12-13T08:00:00Z',
        providers: { cryptoetf: { status: 'empty' } },
      },
    ];
    expect(firstCollectionAt(rows, Date.parse('2026-12-15T23:59:59.999Z'))).toBeNull();
    expect(firstCollectionAt(rows)).toBe('2026-12-16T08:00:00.000Z');
    expect(
      firstCollectionAt([ended('2026-12-13T08:00:00Z')], Date.parse('2026-12-15T23:59:59.999Z'))
    ).toBe('2026-12-13T08:00:00.000Z');
  });

  it('should keep a holiday out of the daily totals (Christmas, a four-session week)', async () => {
    const store = tempStore();
    for (const t of ['2026-12-27T08:00:00Z', '2026-12-28T09:00:00Z', '2026-12-28T21:00:00Z'])
      await pullAt(store, t, base, { last: '2026-12-24' });
    const s = readSummary(store, summaryAt(store, '2026-12-29T15:00:00Z').summaryPath!);
    expect(s.reference_week_end).toBe('2026-12-25');
    expect(s.last_week_daily.map((d: { session: string }) => d.session)).toEqual([
      '2026-12-21',
      '2026-12-22',
      '2026-12-23',
      '2026-12-24',
    ]);
    expect(s.weeks[3].sessions).toBe(4);
  });

  it('should never overwrite a summary (one per cutoff)', async () => {
    const store = tempStore();
    await normalWeek(store);
    const first = summaryAt(store, '2026-12-16T09:00:00Z');
    expect(first.code).toBe(EXIT.ok);
    const again = summaryAt(store, '2026-12-17T09:00:00Z');
    expect(again).toEqual({ code: EXIT.ok });
    expect(fs.readdirSync(path.join(store, 'etf/summary/2026-12-11'))).toHaveLength(1);
  });
});

describe('ETF-COLLECT-1: the fallback', () => {
  const unavailable = (counts: Record<string, number>) => ({
    name: '2026-12-15T15-00-00.000Z.json',
    summary: {
      decision: {
        state: 'UNAVAILABLE',
        reason: 'insufficient-history',
        not_stable: { cryptoetf: counts, sosovalue: {} },
      },
    },
  });
  const capMs = Date.parse('2026-12-15T23:59:59.999Z');

  it('should write when no summary exists, or the newest waited on settling fund-days', () => {
    expect(fallbackNeeded([], capMs).needed).toBe(true);
    for (const k of ['too_close', 'changing', 'pending', 'single_observation'])
      expect(fallbackNeeded([unavailable({ [k]: 2 })], capMs).needed, k).toBe(true);
  });

  it('should retry a week held by an invalid value in one provider while the other settles', () => {
    const held = {
      name: '2026-12-15T15-00-00.000Z.json',
      summary: {
        decision: {
          state: 'UNAVAILABLE',
          reason: 'invalid-observation',
          not_stable: { cryptoetf: { changing: 1 }, sosovalue: { invalid: 1 } },
        },
      },
    };
    expect(fallbackNeeded([held], capMs).needed).toBe(true);
    const onlyInvalid = {
      ...held,
      summary: {
        decision: { ...held.summary.decision, not_stable: { sosovalue: { invalid: 2 } } },
      },
    };
    expect(fallbackNeeded([onlyInvalid], capMs).needed).toBe(false);
  });

  it('should skip when the newest stands, or only missing or invalid data held it', () => {
    const stands = { name: 'x.json', summary: { decision: { state: 'ACTIVE', not_stable: {} } } };
    expect(fallbackNeeded([stands], capMs).needed).toBe(false);
    expect(fallbackNeeded([unavailable({ missing: 3, invalid: 1 })], capMs).needed).toBe(false);
    expect(fallbackNeeded([{ name: summaryFileName(capMs), summary: null }], capMs).needed).toBe(
      false
    );
  });

  it('should write a summary-only fallback at the cap, and never pull', async () => {
    const store = tempStore();
    await normalWeek(store);
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    const r = summaryAt(store, '2026-12-16T08:00:00Z', true);
    vi.unstubAllGlobals();
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(readSummary(store, r.summaryPath!).cutoff).toBe('2026-12-15T23:59:59.999Z');
    const ended = jsonl(fs.readFileSync(path.join(store, 'etf/runs.jsonl'), 'utf8')).at(-1);
    expect(ended).toMatchObject({ event: 'ended', summary: 'written' });
    // a second fallback the same week skips: the newest summary stands
    expect(summaryAt(store, '2026-12-16T09:00:00Z', true)).toEqual({ code: EXIT.ok });
  });
});

describe('ETF-COLLECT-1: the allow-list (no per-fund value in the summary)', () => {
  it('should copy aggregates only, and reduce flags and problems to counts', () => {
    const decision = {
      state: 'ACTIVE',
      points: 2,
      reason: null,
      selected: 'cryptoetf',
      crossCheck: 'flagged',
      holdForReview: true,
      insufficientHistory: false,
      confidenceEffect: null,
      positives: 3,
      universeVersion: 'v-test',
      sensitivity: { uncertainWeeks: [], robust: true },
      weeks: [
        {
          friday: '2026-12-11',
          sessions: ['2026-12-10', '2026-12-11'],
          netUsd: 5,
          roundingBoundUsd: 1,
          dailyNetUsd: [
            { session: '2026-12-10', netUsd: 2 },
            { session: '2026-12-11', netUsd: 3 },
          ],
        },
      ],
      comparison: {
        fundDayFlags: [
          { session: '2026-12-11', ticker: 'IBIT', primaryUsd: 987654321, secondaryUsd: 987654000 },
        ],
        weekFlags: [{ friday: '2026-12-11', primaryUsd: 987654321, secondaryUsd: 987654000 }],
        outcomeMatches: true,
      },
      problems: {
        cryptoetf: [],
        sosovalue: [{ session: '2026-12-11', ticker: 'FBTC', status: 'too-close' }],
      },
      qualityIssues: [{ provider: 'sosovalue', session: '2026-12-11', ticker: 'GBTC', issue: 'x' }],
      reference_week_end: '2026-12-11',
      expected_update_at: 'a',
      delayed_after: 'b',
      stale_after: 'c',
    };
    const s = buildSummary(decision as never, {
      reference: '2026-12-11',
      cutoffMs: Date.parse('2026-12-15T15:00:00Z'),
      capped: false,
      computedAt: '2026-12-15T15:00:00.000Z',
      ledgerCommit: SHA_A,
      ledgerTree: SHA_B,
      ledgerText: '',
      runRows: [],
    });
    const text = JSON.stringify(s);
    expect(text).not.toContain('987654');
    for (const ticker of ['IBIT', 'FBTC', 'GBTC']) expect(text).not.toContain(ticker);
    expect(Object.keys(s)).toEqual([
      'schema',
      'reference_week_end',
      'cutoff',
      'cutoff_capped',
      'computed_at',
      'ledger_commit',
      'ledger_tree',
      'universe_version',
      'decision',
      'weeks',
      'last_week_daily',
      'freshness',
      'collection',
    ]);
    expect(s.decision.flags).toEqual({ fund_days: 1, weeks: 1 });
    expect(
      (s.decision.not_stable as Record<string, Record<string, number>>).sosovalue.too_close
    ).toBe(1);
    expect(s.weeks).toEqual([{ friday: '2026-12-11', sessions: 2, net_usd: 5 }]);
  });

  it('should sum each session over the required funds (E1 change 2)', async () => {
    const store = tempStore();
    await normalWeek(store);
    const text = joinLedgerFiles(
      ['2026-11', '2026-12'].map((month) => ({
        month,
        text: fs.existsSync(path.join(store, 'etf/ledger', `${month}.jsonl`))
          ? ledgerText(store, month)
          : '',
      }))
    ).text;
    const d = decideEtf01({ cutoffMs: Date.parse('2026-12-15T15:00:00Z'), ledger: text });
    for (const w of d.weeks!) {
      expect(w.dailyNetUsd.map((x: { session: string }) => x.session)).toEqual(w.sessions);
      expect(w.dailyNetUsd.reduce((n: number, x: { netUsd: number }) => n + x.netUsd, 0)).toBe(
        w.netUsd
      );
    }
    const day = d.weeks![3].dailyNetUsd[0];
    expect(day.netUsd).toBe(
      requiredFunds(day.session).reduce((n, t) => n + Math.round(base(day.session, t) * 1e6), 0)
    );
  });
});

describe('ETF-COLLECT-1: reading the monthly ledger files', () => {
  const row = (n: number) =>
    JSON.stringify({
      schema: 1,
      provider: 'cryptoetf',
      session: '2026-11-30',
      ticker: 'IBIT',
      observation: 'value',
      net_flow_usd: n,
      issue: null,
      retrieved_at: '2026-12-01T00:00:00.000Z',
      attempt_id: 'a',
      response_sha256: 'h',
      kind: 'pull',
      universe_version: 'v',
    });

  it('should never let a torn tail swallow the next file, and report damage by file and line', () => {
    const torn = joinLedgerFiles([
      { month: '2026-11', text: `${row(1)}\n{"schema":1,"provider` },
      { month: '2026-12', text: `${row(2)}\n` },
    ]);
    expect(torn.damaged).toEqual([{ month: '2026-11', line: 2 }]);
    expect(torn.text.split('\n').filter(Boolean)).toHaveLength(3);
  });

  it('should not count a last row without a final newline as damage', () => {
    const r = joinLedgerFiles([
      { month: '2026-11', text: row(1) },
      { month: '2026-12', text: row(2) },
    ]);
    expect(r.damaged).toEqual([]);
    expect(r.text).toBe(`${row(1)}\n${row(2)}\n`);
  });

  it('should read only the months from the first window Monday to the cutoff', () => {
    expect(ledgerMonths('2026-12-11', Date.parse('2026-12-15T15:00:00Z'))).toEqual([
      '2026-11',
      '2026-12',
    ]);
    expect(ledgerMonths('2027-01-29', Date.parse('2027-02-02T15:00:00Z'))).toEqual([
      '2027-01',
      '2027-02',
    ]);
  });
});

describe('ETF-COLLECT-1: the health check and the calendar runway', () => {
  /** A provider's week: `pulls` pulls, the first and last `spanMinutes` apart. */
  const week = (pulls: number, spanMinutes: number) => {
    const first = Date.parse('2026-12-13T08:00:00Z');
    return {
      pulls,
      first_retrieval: new Date(first).toISOString(),
      last_retrieval: new Date(first + spanMinutes * 60_000).toISOString(),
      span_hours: Math.round((spanMinutes / 60) * 10) / 10,
    };
  };
  it('should fail with fewer than two pulls, or pulls less than 12 h apart, per provider', () => {
    const at = (c: object, s: object) =>
      healthCheck({ collection: { this_week: { cryptoetf: c, sosovalue: s } } });
    expect(at(week(3, 36 * 60), week(2, 12 * 60)).ok).toBe(true);
    expect(at(week(1, 0), week(3, 36 * 60)).ok).toBe(false);
    expect(at(week(3, 36 * 60), week(2, 11 * 60 + 54)).ok).toBe(false);
    // 11 h 57 min reads "12 h" once rounded, and still fails: stability needs a full 12 h
    const short = at(week(3, 36 * 60), week(2, 11 * 60 + 57));
    expect(short.ok).toBe(false);
    expect(short.lines[1]).toMatch(/over 12 h TOO FEW/);
    expect(healthCheck(null as never).ok).toBe(false);
  });

  it('should count pulls from the ledger, not runs: two runs minutes apart are one pull', async () => {
    const store = tempStore();
    await pullAt(store, '2026-12-14T09:00:00Z');
    await pullAt(store, '2026-12-14T09:05:00Z');
    const s = readSummary(store, summaryAt(store, '2026-12-15T15:00:00Z').summaryPath!);
    expect(s.collection.this_week.cryptoetf.pulls).toBe(1);
    expect(healthCheck(s).ok).toBe(false);
  });

  it('should fail the runway at 119 days left and pass at 120 and 121 (injected clock)', () => {
    const end = dayMs(NYSE_CALENDAR.coverage.to);
    expect(RUNWAY_DAYS).toBe(120);
    expect(runway(end - 119 * 86_400_000).ok).toBe(false);
    expect(runway(end - 120 * 86_400_000).ok).toBe(true);
    expect(runway(end - 121 * 86_400_000).ok).toBe(true);
  });
});

describe('ETF-COLLECT-1: the command line and the public log', () => {
  it('should exit 2 on bad arguments, fetching nothing', async () => {
    const fetchImpl = vi.fn();
    for (const argv of [
      [],
      ['--pull'],
      ['--pull', '--store', 'x', '--run-id', '1\nx=y'],
      [
        '--summary',
        '--store',
        'x',
        '--run-id',
        '1',
        '--ledger-commit',
        'zz',
        '--ledger-tree',
        SHA_B,
      ],
      ['--start', '--store', 'x', '--run-id', '1', '--mode', 'pull', '--slot', 'x\ny'],
      ['--pull', '--summary', '--store', 'x', '--run-id', '1'],
      ['--pull', '--store', 'x', '--run-id', '1', '--dispatch'],
      // --now only for the summary, and only an exact UTC instant
      ['--pull', '--store', 'x', '--run-id', '1', '--now', '2026-12-15T16:00:00Z'],
      [
        '--summary',
        '--store',
        'x',
        '--run-id',
        '1',
        '--ledger-commit',
        SHA_A,
        '--ledger-tree',
        SHA_B,
        '--now',
        'tuesday',
      ],
    ])
      expect(
        await main(argv, { env: ENV, fetchImpl: fetchImpl as never, log: quiet, out: quiet }),
        argv.join(' ')
      ).toBe(EXIT.args);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('should print counts and kinds only, on success and on every failure path', async () => {
    const store = tempStore();
    const lines: string[] = [];
    const log = (l: string) => lines.push(l);
    const planted: Value = (s, t) => (t === 'IBIT' ? PLANTED_M : base(s, t));
    await pull({
      store,
      runId: '1',
      env: ENV,
      fetchImpl: providers(planted),
      sleep: noSleep,
      now: () => new Date('2026-12-13T08:00:00Z'),
      log,
    });
    await pull({
      store,
      runId: '1',
      env: ENV,
      fetchImpl: providers(planted, { status: { sosovalue: 500 } }),
      sleep: noSleep,
      now: () => new Date('2026-12-14T09:00:00Z'),
      log,
    });
    // a damaged ledger line and a torn run-log line, both carrying the planted digits
    fs.appendFileSync(
      path.join(store, 'etf/ledger/2026-12.jsonl'),
      `{"net_flow_usd":${PLANTED_DIGITS}54321,\n`
    );
    fs.appendFileSync(path.join(store, 'etf/runs.jsonl'), `{"x":${PLANTED_DIGITS}1,\n`);
    const r = summarise({
      store,
      runId: '2',
      ledgerCommit: SHA_A,
      ledgerTree: SHA_B,
      now: () => new Date('2026-12-15T15:00:00Z'),
      log,
    });
    expect(r.code).toBe(EXIT.ok);
    expect(readSummary(store, r.summaryPath!).decision.reason).toBe('ledger-damaged');
    expect(lines.join('\n')).not.toContain(PLANTED_DIGITS);
    expect(lines.join('\n')).not.toMatch(/ce-stand-in|ss-stand-in/);
    // the real entry point, as Actions runs it: a store that cannot be written, an unreadable
    // summary, a damaged ledger; stdout and stderr both
    const blocked = path.join(path.dirname(store), 'blocked');
    fs.writeFileSync(blocked, `${PLANTED_DIGITS}`);
    for (const argv of [
      ['--start', '--store', blocked, '--mode', 'pull', '--slot', '41 22 * * 6', '--run-id', '1'],
      ['--health', '--summary-file', path.join(store, 'etf/ledger/2026-12.jsonl')],
      [
        '--summary',
        '--store',
        store,
        '--run-id',
        '3',
        '--ledger-commit',
        SHA_A,
        '--ledger-tree',
        SHA_B,
        '--now',
        '2026-12-15T16:00:00Z',
      ],
    ]) {
      const p = spawnSync(process.execPath, [SCRIPT, ...argv], {
        encoding: 'utf8',
        env: { NODE_ENV: 'test', PATH: process.env.PATH, ...ENV } as NodeJS.ProcessEnv,
      });
      expect(p.stdout + p.stderr, argv[0]).not.toContain(PLANTED_DIGITS);
      expect(p.stdout + p.stderr).not.toMatch(/ce-stand-in|ss-stand-in/);
      if (argv[0] === '--start') {
        expect(p.status).toBe(EXIT.failed);
        expect(p.stderr).toMatch(/^etf-collect: run failed \(\w+\)\n$/);
      }
      // a fixed clock: the summary takes the damaged-ledger path on any day it is run
      if (argv[0] === '--health') expect(p.status).toBe(EXIT.partial);
      if (argv[0] === '--summary') {
        expect(p.status, p.stdout + p.stderr).toBe(EXIT.ok);
        expect(p.stdout).toMatch(/ledger damaged|ledger-damaged/);
        expect(p.stdout).toContain(
          'summary_path=market/etf/summary/2026-12-11/2026-12-15T16-00-00.000Z.json'
        );
      }
    }
  });
});

describe('ETF-COLLECT-1: what the written summary holds (audit 4, 2026-12-03)', () => {
  /** Every key and string value in a JSON value, recursively. */
  const words = (v: unknown): string[] =>
    v === null || typeof v !== 'object'
      ? typeof v === 'string'
        ? [v]
        : []
      : Object.entries(v as Record<string, unknown>).flatMap(([k, x]) => [
          ...(Array.isArray(v) ? [] : [k]),
          ...words(x),
        ]);

  it('should write no ticker and no per-fund value into the stored summary file', async () => {
    const store = tempStore();
    // one fund-day carries a distinctive invented value; the daily total around it differs
    const planted: Value = (s, t) => (s === '2026-12-10' && t === 'IBIT' ? PLANTED_M : base(s, t));
    await normalWeek(store, planted);
    const r = summaryAt(store, '2026-12-15T15:00:00Z');
    const text = fs.readFileSync(path.join(path.dirname(store), r.summaryPath!), 'utf8');
    const perFund = String(Math.round(PLANTED_M * 1e6));
    expect(
      jsonl(ledgerText(store, '2026-12')).some((x) => String(x.net_flow_usd) === perFund)
    ).toBe(true);
    expect(text).not.toContain(perFund);
    const tickers = new Set(requiredFunds('2026-12-11'));
    for (const w of words(JSON.parse(text)))
      for (const t of tickers) expect(w.split(/[^A-Z]+/), `"${w}"`).not.toContain(t);
  });

  it('should count weeks of collection only from complete weeks after the first pull', () => {
    expect(weeksOfCollection(null, '2026-12-11')).toBe(0);
    // first pull Saturday 12-12: the week of 12-14..12-18 is the first complete one
    expect(weeksOfCollection('2026-12-12T22:41:00.000Z', '2026-12-11')).toBe(0);
    expect(weeksOfCollection('2026-12-12T22:41:00.000Z', '2026-12-18')).toBe(1);
    expect(weeksOfCollection('2026-12-12T22:41:00.000Z', '2027-01-01')).toBe(3);
    // a first pull on the Monday morning itself counts that week only from its start
    expect(weeksOfCollection('2026-12-14T00:00:00.000Z', '2026-12-18')).toBe(1);
    expect(weeksOfCollection('2026-12-14T00:00:01.000Z', '2026-12-18')).toBe(0);
  });

  it('should record the first collection and the weeks in the summary, from runs that wrote rows', async () => {
    const store = tempStore();
    // a run whose providers both failed writes no rows and does not start the clock
    await pullAt(store, '2026-12-12T08:00:00Z', base, {
      status: { cryptoetf: 500, sosovalue: 500 },
    });
    await normalWeek(store);
    const s = readSummary(store, summaryAt(store, '2026-12-15T15:00:00Z').summaryPath!);
    expect(s.collection.first_collection_at).toBe('2026-12-13T08:00:00.000Z');
    expect(s.collection.weeks_of_collection).toBe(0);
  });

  it('should count a 429 run as no pull: one good pull and a stopped one leave the health failing', async () => {
    const store = tempStore();
    await pullAt(store, '2026-12-13T08:00:00Z');
    await pullAt(store, '2026-12-14T09:00:00Z', base, {
      status: { cryptoetf: 429, sosovalue: 429 },
    });
    const s = readSummary(store, summaryAt(store, '2026-12-15T15:00:00Z').summaryPath!);
    expect(s.collection.this_week.cryptoetf.pulls).toBe(1);
    expect(healthCheck(s).ok).toBe(false);
  });

  it('should read the months a window spans across a month boundary', () => {
    // R 2027-06-25: its first window Monday is 2027-05-31, the last day of May
    expect(ledgerMonths('2027-06-25', Date.parse('2027-06-29T23:59:59.999Z'))).toEqual([
      '2027-05',
      '2027-06',
    ]);
    expect(ledgerMonths('2027-01-22', Date.parse('2027-01-26T12:00:00Z'))).toEqual([
      '2026-12',
      '2027-01',
    ]);
  });
});

describe('the commit guard: the ETF folder (plan MP-5)', () => {
  const ns = (...pairs: [string, number, number][]) =>
    new Map(pairs.map(([p, a, d]) => [p, { added: a, deleted: d }]));
  const ETF_ONLY = { only: 'market/etf/' };

  it('should let the ETF collection grow its ledger, manifest and run log and add bodies and summaries', () => {
    const changes = parseNameStatus(
      'M\0market/etf/ledger/2026-12.jsonl\0A\0market/etf/ledger/2027-01.jsonl\0M\0market/etf/raw/manifest.jsonl\0M\0market/etf/runs.jsonl\0A\0market/etf/raw/bodies/x.json\0A\0market/etf/summary/2026-12-11/2026-12-15T15-00-00.000Z.json\0'
    );
    const appends = new Map(
      [
        'market/etf/ledger/2026-12.jsonl',
        'market/etf/raw/manifest.jsonl',
        'market/etf/runs.jsonl',
      ].map((p) => [p, true])
    );
    expect(evaluateStaged(changes, ns(), ETF_ONLY, appends)).toEqual([]);
    // the line count no longer decides for these files: without the byte check they are refused
    expect(evaluateStaged(changes, ns(), ETF_ONLY)).toHaveLength(3);
  });

  it('should refuse a changed summary, a changed body, a removed ledger line and any deletion', () => {
    const changes = parseNameStatus(
      'M\0market/etf/summary/2026-12-11/a.json\0M\0market/etf/raw/bodies/x.json\0M\0market/etf/ledger/2026-12.jsonl\0D\0market/etf/runs.jsonl\0'
    );
    const refused = evaluateStaged(
      changes,
      ns(),
      ETF_ONLY,
      new Map([['market/etf/ledger/2026-12.jsonl', false]])
    );
    expect(refused).toHaveLength(4);
    expect(refused.join('\n')).toMatch(/summary.*not an append-only file/);
    expect(refused.join('\n')).toMatch(/2026-12\.jsonl: not an append/);
  });

  it('should accept only bytes added at the end, and the one newline after a torn last line', () => {
    const b = (t: string) => Buffer.from(t);
    expect(onlyAppends(b('{"a":1}\n'), b('{"a":1}\n{"b":2}\n'))).toBe(true);
    expect(onlyAppends(b(''), b('{"b":2}\n'))).toBe(true);
    // a torn tail, then appendJsonlLine's newline and a whole row
    expect(onlyAppends(b('{"a":1}\n{"b":'), b('{"a":1}\n{"b":\n{"c":3}\n'))).toBe(true);
    // a row inserted mid-file adds lines and removes none, and is still refused
    expect(onlyAppends(b('{"a":1}\n{"c":3}\n'), b('{"a":1}\n{"b":2}\n{"c":3}\n'))).toBe(false);
    expect(onlyAppends(b('{"a":1}\n'), b('{"a":2}\n'))).toBe(false);
    expect(onlyAppends(b('{"a":1}\n'), b('{"a":1}\n\n'))).toBe(true);
    expect(onlyAppends(b('{"a":1}'), b('{"a":1}x'))).toBe(true);
    expect(onlyAppends(b('{"a":1}\n'), b(''))).toBe(false);
  });

  it('should keep each collection inside its own folder, both directions', () => {
    const outside = parseNameStatus('A\0market/x.json\0A\0market/daily/btc.csv\0');
    expect(evaluateStaged(outside, ns(), ETF_ONLY)).toHaveLength(2);
    const inside = parseNameStatus('A\0market/etf/ledger/2026-12.jsonl\0');
    expect(evaluateStaged(inside, ns(), { except: 'market/etf/' })[0]).toMatch(
      /another collection/
    );
    expect(evaluateStaged(inside, ns(), {})).toEqual([]);
  });

  it('should read its scope and range from the command line, and refuse anything else', () => {
    expect(parseArgs(['--only', 'market/etf/', '--range', 'a..b'])).toEqual({
      scope: { only: 'market/etf/' },
      range: 'a..b',
    });
    for (const bad of [
      ['--only', 'market/'],
      ['--only', 'other/etf/'],
      ['--only', 'market/etf/', '--except', 'market/etf/'],
      ['--range', 'a'],
      ['--force'],
    ])
      expect(parseArgs(bad), bad.join(' ')).toHaveProperty('error');
  });
});
