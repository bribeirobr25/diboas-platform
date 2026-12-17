/**
 * The market data store's official statistics (plan 5.760, founder rulings of
 * 2026-11-05): consumer-price indices and interest rates. Parsers on fixtures
 * cut from real responses, the two new comparison modes, a monthly index end
 * to end with every provider faked, the zero-value rule, the POST source and
 * the commit guard's revisable list. No network; no committed data.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { collectSeries, comparable } from '../../../../scripts/market-data/collect.mjs';
import { compareCloses, monthlyChanges } from '../../../../scripts/market-data/checks.mjs';
import { createFetcher } from '../../../../scripts/market-data/fetch-source.mjs';
import { createStore, sameValue } from '../../../../scripts/market-data/store.mjs';
import {
  evaluateStaged,
  parseNumstat,
  windowContents,
  windowViolations,
} from '../../../../scripts/market-data/commit-guard.mjs';
import { SERIES as SERIES_MJS, SOURCES } from '../../../../scripts/market-data/catalogue.mjs';
import * as P from '../../../../scripts/market-data/parsers.mjs';

const GUARD = path.resolve(__dirname, '../../../../scripts/market-data/commit-guard.mjs');

// catalogue.mjs is untyped JavaScript; its rows are read through this shape
type CatalogueRow = {
  id: string;
  kind: string;
  revisable?: boolean;
  checks: { compare?: string; tolerance: number }[];
};
const SERIES = SERIES_MJS as unknown as CatalogueRow[];

const tmp: string[] = [];
afterEach(() => {
  for (const d of tmp.splice(0)) fs.rmSync(d, { recursive: true, force: true });
});
const freshStore = () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'mdo-'));
  tmp.push(d);
  return createStore(d);
};

// ---- parsers (fixtures are cut from responses saved on 2026-11-05) ----

describe('official-statistics parsers read the real formats', () => {
  it('should read SDMX CSV by column name, quoted commas included, when it comes from BIS or the ECB', () => {
    const bis =
      'FREQ,REF_AREA,UNIT_MEASURE,TITLE_TS,TIME_PERIOD,OBS_VALUE\n' +
      'M,US,628,"Consumer prices, US",2026-08,153.62144\n' +
      'M,US,628,"Consumer prices, US",2026-09,154.520294\n';
    expect(P.parseSdmxCsv(bis, 'bis').rows).toEqual([
      { date: '2026-08-01', close: 153.62144 },
      { date: '2026-09-01', close: 154.520294 },
    ]);
  });

  it('should read the Bundesbank CSV when it is semicolon-separated with a byte-order mark', () => {
    const bbk =
      '﻿DATAFLOW;BBK_STD_FREQ;TIME_PERIOD;OBS_VALUE;BBK_UNIT\n' +
      'BBK:BBIM1(1.0);M;2026-08;0.51;% p.a.\n' +
      'BBK:BBIM1(1.0);M;2026-09;0.52;% p.a.\n';
    expect(P.parseSdmxCsv(bbk, 'bbk').rows.map((r) => r.close)).toEqual([0.51, 0.52]);
  });

  it('should report the ECB provisional statuses in date order, and none for a file without the column', () => {
    const ecb =
      'KEY,FREQ,TIME_PERIOD,OBS_VALUE,OBS_STATUS,OBS_CONF\n' +
      'MIR.M.ES,M,2026-07,2.31,E,F\n' +
      'MIR.M.ES,M,2026-08,2.28,A,F\n' +
      'MIR.M.ES,M,2026-10,2.39,P,F\n' +
      'MIR.M.ES,M,2026-11,,M,F\n' +
      'MIR.M.ES,M,2026-09,2.3,A,F\n';
    const r = P.parseSdmxCsv(ecb, 'ecb');
    expect(r.rows.map((x: { close: number }) => x.close)).toEqual([2.31, 2.28, 2.3, 2.39]);
    expect(r.flagged).toEqual([
      { date: '2026-07-01', flag: 'E' },
      { date: '2026-10-01', flag: 'P' },
    ]);
    const bbim1 =
      '\uFEFFDATAFLOW;BBK_STD_FREQ;TIME_PERIOD;OBS_VALUE;OBS_STATUS;BBK_UNIT\n' +
      'BBK:BBIM1(1.0);M;2026-08;0.51;;% p.a.\n' +
      'BBK:BBIM1(1.0);M;2026-09;0.52;;% p.a.\n' +
      'BBK:BBIM1(1.0);M;2026-10;0.54;P;% p.a.\n';
    const b = P.parseSdmxCsv(bbim1, 'bbk');
    expect(b.rows.map((x: { close: number }) => x.close)).toEqual([0.51, 0.52, 0.54]);
    expect(b.flagged).toEqual([{ date: '2026-10-01', flag: 'P' }]);
    const bbsis = 'DATAFLOW;TIME_PERIOD;OBS_VALUE\nBBK:BBSIS(1.0);2026-10;2.01\n';
    expect(P.parseSdmxCsv(bbsis, 'bbk').flagged).toEqual([]);
  });

  it('should refuse an SDMX body without TIME_PERIOD and OBS_VALUE when the agency returns an error page', () => {
    expect(() => P.parseSdmxCsv('{"status":406}', 'bbk')).toThrow(/no TIME_PERIOD/);
  });

  it('should read BLS v1 months and skip the annual average M13 when it is present', () => {
    const body = JSON.stringify({
      status: 'REQUEST_SUCCEEDED',
      Results: {
        series: [
          {
            data: [
              { year: '2025', period: 'M13', value: '322.0' },
              { year: '2026', period: 'M09', value: '336.940' },
              { year: '2026', period: 'M08', value: '334.980' },
            ],
          },
        ],
      },
    });
    expect(P.parseBlsV1(body, 'bls').rows).toEqual([
      { date: '2026-08-01', close: 334.98 },
      { date: '2026-09-01', close: 336.94 },
    ]);
  });

  it('should refuse a BLS reply that did not succeed when the daily limit or a bad request comes back', () => {
    const body = JSON.stringify({ status: 'REQUEST_NOT_PROCESSED', message: ['threshold'] });
    expect(() => P.parseBlsV1(body, 'bls')).toThrow(/REQUEST_NOT_PROCESSED/);
  });

  it('should read IBGE SIDRA, skipping its header row, when the IPCA index is requested', () => {
    const body = JSON.stringify([
      { V: 'Valor', D3C: 'Mês (Código)' },
      { V: '7633.23', D3C: '202608' },
      { V: '7695.82', D3C: '202609' },
    ]);
    expect(P.parseSidra(body, 'ibge').rows).toEqual([
      { date: '2026-08-01', close: 7633.23 },
      { date: '2026-09-01', close: 7695.82 },
    ]);
  });

  it('should read BCB SGS dates written dd/mm/yyyy when a monthly or daily series is requested', () => {
    const body = '[{"data":"01/08/2026","valor":"-0.32"},{"data":"04/11/2026","valor":"13.75"}]';
    expect(P.parseSgs(body, 'bcb').rows).toEqual([
      { date: '2026-08-01', close: -0.32 },
      { date: '2026-11-04', close: 13.75 },
    ]);
  });

  it('should read Eurostat JSON-stat for one series and refuse a response holding several', () => {
    const one = {
      id: ['freq', 'geo', 'time'],
      size: [1, 1, 2],
      dimension: { time: { category: { index: { '2026-09': 0, '2026-10': 1 } } } },
      value: { '0': 103.93, '1': 103.8 },
    };
    expect(P.parseEurostat(JSON.stringify(one), 'estat').rows).toEqual([
      { date: '2026-09-01', close: 103.93 },
      { date: '2026-10-01', close: 103.8 },
    ]);
    const two = { ...one, size: [1, 2, 2] };
    expect(() => P.parseEurostat(JSON.stringify(two), 'estat')).toThrow(/2 categories/);
  });

  it('should read a Banco de España table by series code, skipping "_" values, when it is Latin-1', () => {
    const body = [
      '"CÓDIGO DE LA SERIE",DN_1TI1T0010,DN_1TI2T0025',
      '"FRECUENCIA","MENSUAL","MENSUAL"',
      '"AGO 2026",0.1582,2.20',
      '"SEP 2026",0.1601,"_"',
    ].join('\n');
    expect(P.parseBdeTable(body, 'bde', { code: 'DN_1TI2T0025' }).rows).toEqual([
      { date: '2026-08-01', close: 2.2 },
    ]);
    expect(() => P.parseBdeTable(body, 'bde', { code: 'NOPE' })).toThrow(/not in the table/);
  });

  it('should read the US Treasury par-yield CSV by column name when one maturity is wanted', () => {
    const body =
      'Date,"1 Mo","6 Mo","1 Yr","2 Yr"\n11/04/2026,4.01,4.25,4.39,4.58\n11/03/2026,4.03,4.26,4.40,4.61\n';
    expect(P.parseTreasuryCsv(body, 'ust', { column: '1 Yr' }).rows).toEqual([
      { date: '2026-11-03', close: 4.4 },
      { date: '2026-11-04', close: 4.39 },
    ]);
  });
});

// ---- the comparison modes ----

const months = (start: string, n: number) =>
  Array.from({ length: n }, (_, i) => {
    const d = new Date(`${start}T00:00:00Z`);
    d.setUTCMonth(d.getUTCMonth() + i);
    return d.toISOString().slice(0, 10);
  });
const index = (dates: string[], base = 100, step = (i: number) => 0.2 + 0.1 * Math.sin(i)) => {
  let v = base;
  return dates.map((date, i) => {
    if (i) v *= 1 + step(i) / 100;
    return { date, close: Math.round(v * 1000) / 1000 };
  });
};

describe('checks compare official statistics the way each is published', () => {
  it('should give each change its span in months when the publisher skipped one', () => {
    const rows = [
      { date: '2025-09-01', close: 100 },
      { date: '2025-11-01', close: 101 }, // 2025-10 never published (the 2025 shutdown)
      { date: '2025-12-01', close: 102.01 },
    ];
    const ch = monthlyChanges(rows);
    expect(ch.map((r) => [r.date, r.span])).toEqual([
      ['2025-11-01', 2],
      ['2025-12-01', 1],
    ]);
    expect(ch[1].close).toBeCloseTo(1, 9);
  });

  it('should compare a change across a gap only with a change over the same months', () => {
    const both = [
      { date: '2025-09-01', close: 100 },
      { date: '2025-11-01', close: 101 },
    ];
    const gapless = [
      { date: '2025-09-01', close: 100 },
      { date: '2025-10-01', close: 100.5 },
      { date: '2025-11-01', close: 101 },
    ];
    const s = { kind: 'index' };
    const c = { compare: 'change' };
    // both skipped 2025-10: the two-month changes are compared
    expect(comparable(s, c, both, both).check.map((r: { date: string }) => r.date)).toEqual([
      '2025-11-01',
    ]);
    // only the primary skipped it: its two-month change has nothing to match
    expect(comparable(s, c, both, gapless).check).toEqual([]);
  });

  it('should not call an exact same-day match misaligned when a rate stays flat for weeks', () => {
    const flat = Array.from({ length: 40 }, (_, i) => ({
      date: new Date(Date.UTC(2026, 8, 1 + i)).toISOString().slice(0, 10),
      close: 13.75,
    }));
    expect(compareCloses(flat, flat, 0.001, { mode: 'points' }).alignment?.misaligned).toBe(false);
  });

  it('should agree on changes when two agencies publish the same index on different base years', () => {
    const dates = months('2024-01-01', 24);
    const a = index(dates, 100);
    const b = a.map((r) => ({ ...r, close: Math.round(r.close * 1.6543 * 1000) / 1000 }));
    const res = compareCloses(monthlyChanges(a), monthlyChanges(b), 0.02, {
      mode: 'points',
      shiftUnit: 'month',
    });
    expect(res.outliers).toEqual([]);
    expect(res.alignment?.misaligned).toBe(false);
  });

  it('should report a check shifted by one month when the months are labelled one month early', () => {
    const dates = months('2024-01-01', 24);
    const a = index(dates);
    const shifted = a.map((r, i) => ({ date: dates[i - 1] ?? '2023-12-01', close: r.close }));
    const res = compareCloses(monthlyChanges(a), monthlyChanges(shifted), 5, {
      mode: 'points',
      shiftUnit: 'month',
    });
    expect(res.alignment?.misaligned).toBe(true);
  });

  it('should measure interest rates in absolute points, not relative change, in points mode', () => {
    const p = [{ date: '2026-11-03', close: 0.16 }];
    const c = [{ date: '2026-11-03', close: 0.2 }];
    // 0.04 points apart: 25% in relative terms, inside a 0.05-point tolerance
    expect(compareCloses(p, c, 0.05, { mode: 'points' }).outliers).toEqual([]);
    expect(compareCloses(p, c, 0.05).outliers).toHaveLength(1);
  });

  it('should compare a published change and a daily first-of-month value when the catalogue says so', () => {
    const s = { kind: 'index' };
    const prim = index(months('2026-01-01', 3));
    const pub = monthlyChanges(prim);
    const cmp = comparable(s, { compare: 'change', checkIsChange: true }, prim, pub);
    expect(cmp.primary).toEqual(cmp.check);
    const daily = [
      { date: '2026-10-01', close: 0.1616 },
      { date: '2026-10-02', close: 0.12 },
      { date: '2026-11-01', close: 0.1196 },
    ];
    const tr = comparable(
      { kind: 'monthly' },
      { compare: 'points', onlyFirstOfMonth: true },
      [],
      daily
    );
    expect(tr.check.map((r: { date: string }) => r.date)).toEqual(['2026-10-01', '2026-11-01']);
    expect(tr.opts).toMatchObject({ mode: 'points', shiftUnit: 'month' });
  });
});

// ---- a monthly index end to end ----

const TODAY = '2026-11-05';
const DATES = months('2024-09-01', 25); // 2024-09 .. 2026-09
const PRIMARY = index(DATES, 300);
const sdmx = (rows: { date: string; close: number }[]) =>
  `TIME_PERIOD,OBS_VALUE\n${rows.map((r) => `${r.date.slice(0, 7)},${r.close}`).join('\n')}\n`;
const fakeFetch = (routes: Record<string, string>) => async (url: string) => {
  const r = routes[new URL(url).host];
  if (r == null) throw new Error(`connect ECONNREFUSED ${new URL(url).host}`);
  return new Response(r, { status: 200 });
};
const indexSeries = (tolerance = 0.02, over: object = {}) => ({
  id: 't',
  kind: 'index',
  since: '2024-09-01',
  primary: { provider: 'ecb', parser: 'sdmx', url: () => 'https://p.test/x' },
  checks: [
    {
      source: { provider: 'bis', parser: 'sdmx', url: () => 'https://c.test/x' },
      compare: 'change',
      tolerance,
      relation: 'same-figure',
    },
  ],
  fullHistory: true,
  ...over,
});
type Run = {
  blocked: string[];
  added?: number;
  held?: number;
  notes: string[];
  revisions?: object[];
};
type Rows = { date: string; close: number }[];
const runIdx = async ({
  primary = PRIMARY,
  check,
  store = freshStore(),
  series = indexSeries(),
  backfill = true,
}: {
  primary?: Rows;
  check: Rows;
  store?: ReturnType<typeof createStore>;
  series?: object;
  backfill?: boolean;
}) => {
  const fetcher = createFetcher({
    store,
    retryBaseMs: 1,
    fetchImpl: fakeFetch({ 'p.test': sdmx(primary), 'c.test': sdmx(check) }),
  });
  // collect.mjs is untyped JavaScript: its result is read as a plain record here
  const out: Run = await collectSeries(series, {
    store,
    fetcher,
    today: TODAY,
    backfill,
    exceptions: [],
  });
  return { out, store };
};
const runIndex = (check: Rows) => runIdx({ check });
const storedRows = (store: ReturnType<typeof createStore>) =>
  fs.existsSync(path.join(store.root, 'daily', 't.csv'))
    ? fs
        .readFileSync(path.join(store.root, 'daily', 't.csv'), 'utf8')
        .trim()
        .split('\n').length - 1
    : 0;

const loggedRevisions = (store: ReturnType<typeof createStore>) => {
  const f = path.join(store.root, 'revisions.jsonl');
  return fs.existsSync(f)
    ? fs
        .readFileSync(f, 'utf8')
        .trim()
        .split('\n')
        .map((l) => JSON.parse(l))
    : [];
};
const storedClose = (store: ReturnType<typeof createStore>, date: string) =>
  fs
    .readFileSync(path.join(store.root, 'daily', 't.csv'), 'utf8')
    .split('\n')
    .find((l) => l.startsWith(`${date},`))
    ?.split(',')[4];

describe('a monthly price index is stored only when its changes agree', () => {
  it('should store the index and no weekly series when the check agrees on another base year', async () => {
    const rebased = PRIMARY.map((r) => ({ ...r, close: Math.round((r.close / 3) * 1e6) / 1e6 }));
    const { out, store } = await runIndex(rebased);
    expect(out.blocked).toEqual([]);
    expect(out.added).toBe(25);
    expect(fs.existsSync(path.join(store.root, 'derived', 'weekly', 't.csv'))).toBe(false);
    expect(fs.existsSync(path.join(store.root, 'derived', 'monthly', 't.csv'))).toBe(true);
  });

  it('should block and write nothing when one month-on-month change disagrees', async () => {
    const wrong = PRIMARY.map((r, i) => (i === 20 ? { ...r, close: r.close * 1.004 } : r));
    const { out, store } = await runIndex(wrong);
    expect(out.blocked.join(' ')).toMatch(/beyond 0.02 points/);
    expect(fs.existsSync(path.join(store.root, 'daily', 't.csv'))).toBe(false);
  });

  it('should block by the month-shift alignment alone when the check is labelled one month early', async () => {
    const early = PRIMARY.map((r, i) => ({ ...r, date: DATES[i - 1] ?? '2024-08-01' }));
    // a tolerance wide enough that no single month is an outlier: only the
    // alignment test can see the shift
    const { out } = await runIdx({ check: early, series: indexSeries(5) });
    expect(out.blocked).toEqual(['check bis looks shifted by one month']);
  });
});

describe('the collector holds, re-checks and refuses what no check has verified', () => {
  it('should hold the newest month until the check publishes it, then check it', async () => {
    const store = freshStore();
    const lagging = PRIMARY.slice(0, -1); // the check has not published 2026-09 yet
    const first = await runIdx({ check: lagging, store });
    expect(first.out.blocked).toEqual([]);
    expect(first.out.held).toBe(1);
    expect(storedRows(store)).toBe(24);
    // a week later the check publishes 2026-09, and the primary's value is wrong
    const wrong = PRIMARY.map((r, i) => (i === 24 ? { ...r, close: r.close * 1.05 } : r));
    const second = await runIdx({ primary: wrong, check: PRIMARY, store, backfill: false });
    expect(second.out.blocked.join(' ')).toMatch(/beyond 0.02 points \(first 2026-09-01\)/);
    expect(storedRows(store)).toBe(24);
  });

  it('should block as stale when a check has published nothing for longer than the limit', async () => {
    const old = PRIMARY.slice(0, -3); // three months behind (limit: 2)
    const { out, store } = await runIdx({ check: old });
    expect(out.blocked.join(' ')).toMatch(/checks are stale: 3 row\(s\)/);
    expect(storedRows(store)).toBe(0);
  });

  it('should block a revision of a stored month when the check still disagrees with it', async () => {
    const store = freshStore();
    await runIdx({ check: PRIMARY, store, series: indexSeries(0.02, { revisable: true }) });
    const revised = PRIMARY.map((r, i) => (i === 10 ? { ...r, close: r.close * 1.08 } : r));
    const { out } = await runIdx({
      primary: revised,
      check: PRIMARY,
      store,
      series: indexSeries(0.02, { revisable: true }),
      backfill: false,
    });
    expect(out.blocked.join(' ')).toMatch(/beyond 0.02 points/);
    // nothing was stored, so the log must not say the revision was accepted
    expect(loggedRevisions(store)).toEqual([
      expect.objectContaining({ date: DATES[10], accepted: false }),
    ]);
  });

  it('should check the month after a gap both sources skipped', async () => {
    const gap = PRIMARY.filter((_, i) => i !== 20);
    const wrongAfter = gap.map((r) => (r.date === DATES[21] ? { ...r, close: r.close * 1.1 } : r));
    const { out } = await runIdx({ primary: wrongAfter, check: gap });
    expect(out.blocked.join(' ')).toMatch(/beyond 0.02 points/);
  });

  it('should report a value the publisher flags as estimated when the primary is Eurostat', async () => {
    const estat = {
      id: ['geo', 'time'],
      size: [1, 2],
      dimension: { time: { category: { index: { '2026-09': 0, '2026-10': 1 } } } },
      value: { '0': 103.93, '1': 103.8 },
      status: { '1': 'e' },
    };
    expect(P.parseEurostat(JSON.stringify(estat), 'estat').flagged).toEqual([
      { date: '2026-10-01', flag: 'e' },
    ]);
  });
});

// ---- the ECB's MIR rates: a confirmation inside the window is accepted (5.1118) ----

const RATES: Rows = DATES.map((date, i) => ({
  date,
  close: Math.round((2 + i * 0.01) * 1e4) / 1e4,
}));
const withStatus = (rows: Rows, status: Record<string, string>) =>
  `TIME_PERIOD,OBS_VALUE,OBS_STATUS\n${rows
    .map((r) => `${r.date.slice(0, 7)},${r.close},${status[r.date] ?? 'A'}`)
    .join('\n')}\n`;
const mirSeries = (over: object = {}) => ({
  id: 't',
  kind: 'monthly',
  since: '2024-09-01',
  primary: { provider: 'ecb', parser: 'sdmx', url: () => 'https://p.test/x' },
  checks: [
    {
      source: { provider: 'bundesbank', parser: 'sdmx', url: () => 'https://c.test/x' },
      compare: 'points',
      tolerance: 0.006,
      relation: 'same-figure',
    },
  ],
  fullHistory: true,
  revisable: true,
  revisionWindowMonths: 6,
  ...over,
});
const bump = (rows: Rows, i: number, by = 0.01) =>
  rows.map((r, k) => (k === i ? { ...r, close: Math.round((r.close + by) * 1e4) / 1e4 } : r));
const runMir = async ({
  primary,
  check,
  store,
  primaryBody,
  exceptions = [],
}: {
  primary: Rows;
  check: Rows;
  store: ReturnType<typeof createStore>;
  primaryBody?: string;
  exceptions?: object[];
}) => {
  const fetcher = createFetcher({
    store,
    retryBaseMs: 1,
    fetchImpl: fakeFetch({ 'p.test': primaryBody ?? sdmx(primary), 'c.test': sdmx(check) }),
  });
  const out: Run = await collectSeries(mirSeries(), {
    store,
    fetcher,
    today: TODAY,
    backfill: false,
    exceptions,
  });
  return out;
};
const seeded = async () => {
  const store = freshStore();
  const first = await runMir({ primary: RATES, check: RATES, store });
  expect(first.blocked).toEqual([]);
  return store;
};

describe('an ECB MIR rate accepts a confirmed month inside its window and blocks the rest', () => {
  it('should store the confirmed value and log it accepted when the check agrees inside the window', async () => {
    const store = await seeded();
    const confirmed = bump(RATES, 23);
    const out = await runMir({ primary: confirmed, check: confirmed, store });
    expect(out.blocked).toEqual([]);
    expect(storedClose(store, DATES[23])).toBe(String(confirmed[23].close));
    expect(loggedRevisions(store)).toEqual([
      expect.objectContaining({ date: DATES[23], accepted: true, kept_by_review: false }),
    ]);
  });

  it('should block, store nothing and log it refused when the check still disagrees', async () => {
    const store = await seeded();
    const out = await runMir({ primary: bump(RATES, 22), check: RATES, store });
    expect(out.blocked.join(' ')).toMatch(/beyond 0.006 points/);
    expect(storedClose(store, DATES[22])).toBe(String(RATES[22].close));
    expect(loggedRevisions(store)).toEqual([
      expect.objectContaining({ date: DATES[22], accepted: false }),
    ]);
  });

  it('should block a change older than the window even when the check agrees', async () => {
    const store = await seeded();
    const old = bump(RATES, 10);
    const out = await runMir({ primary: old, check: old, store });
    expect(out.blocked.join(' ')).toMatch(
      /1 stored day\(s\) changed outside the 6-month revision window \(first 2025-07-01\)/
    );
    expect(storedClose(store, DATES[10])).toBe(String(RATES[10].close));
  });

  it('should accept five months back and block six, counted from the newest stored month', async () => {
    const five = await seeded();
    const at19 = bump(RATES, 19);
    expect((await runMir({ primary: at19, check: at19, store: five })).blocked).toEqual([]);
    const six = await seeded();
    const at18 = bump(RATES, 18);
    expect((await runMir({ primary: at18, check: at18, store: six })).blocked.join(' ')).toMatch(
      /outside the 6-month revision window/
    );
  });

  it('should count the window from the newest stored month when a new month arrives in the same run', async () => {
    const store = freshStore();
    const first = await runMir({ primary: RATES.slice(0, 24), check: RATES.slice(0, 24), store });
    expect(first.blocked).toEqual([]);
    // newest stored is 2026-08: March is five months back (inside); counted from the
    // newly fetched 2026-09 it would be six (outside)
    const march = bump(RATES, 18);
    const out = await runMir({ primary: march, check: march, store });
    expect(out.blocked).toEqual([]);
    expect(storedClose(store, DATES[18])).toBe(String(march[18].close));
    expect(storedClose(store, DATES[24])).toBe(String(RATES[24].close));
  });

  it('should block a changed month that no check compared', async () => {
    const store = await seeded();
    const changed = bump(RATES, 21);
    const hole = changed.filter((_, k) => k !== 21);
    const out = await runMir({ primary: changed, check: hole, store });
    expect(out.blocked.join(' ')).toMatch(
      /1 stored day\(s\) changed with no check agreeing \(first 2026-06-01\)/
    );
    expect(storedClose(store, DATES[21])).toBe(String(RATES[21].close));
  });

  it('should accept a reviewed check exception as agreement for a changed month', async () => {
    const store = await seeded();
    const changed = bump(RATES, 22);
    const exceptions = [
      {
        kind: 'check',
        series: 't',
        date: DATES[22],
        source: 'bundesbank',
        primary: changed[22].close,
      },
    ];
    const out = await runMir({ primary: changed, check: RATES, store, exceptions });
    expect(out.blocked).toEqual([]);
    expect(storedClose(store, DATES[22])).toBe(String(changed[22].close));
  });

  it('should accept the confirmation of last month while the new month waits for a lagging check', async () => {
    const store = freshStore();
    const first = await runMir({ primary: RATES.slice(0, 24), check: RATES.slice(0, 24), store });
    expect(first.blocked).toEqual([]);
    const confirmed = bump(RATES, 23);
    const out = await runMir({ primary: confirmed, check: confirmed.slice(0, 24), store });
    expect(out.blocked).toEqual([]);
    expect(out.held).toBe(1);
    expect(storedClose(store, DATES[23])).toBe(String(confirmed[23].close));
    expect(loggedRevisions(store)).toEqual([
      expect.objectContaining({ date: DATES[23], accepted: true }),
    ]);
  });

  it('should note how many values the ECB still marks provisional, naming the latest', async () => {
    const store = await seeded();
    const out = await runMir({
      primary: RATES,
      check: RATES,
      store,
      // a flagged month before the series' start date is not counted
      primaryBody: withStatus([{ date: '2024-08-01', close: 1.9 }, ...RATES], {
        '2024-08-01': 'P',
        [DATES[24]]: 'P',
      }),
    });
    expect(out.notes.join(' ')).toMatch(
      /1 value\(s\) flagged by the publisher as estimated or provisional \(latest 2026-09-01: P\)/
    );
  });
});

// ---- the store, the fetch layer and the commit guard ----

describe('the store, the fetch layer and the guard handle official statistics', () => {
  it('should treat zero as a real value when an interest rate is 0 in both the store and the source', () => {
    expect(sameValue(0, 0)).toBe(true);
    expect(sameValue(-0.5, -0.5)).toBe(true);
    expect(sameValue(0.1196, 0.1196 * (1 + 1e-12))).toBe(true);
    expect(sameValue(0, 0.0001)).toBe(false);
    expect(sameValue(13.75, 13.65)).toBe(false);
  });

  it('should send BLS its years in a POST body when the series is fetched', async () => {
    const seen: { url: string; method?: string; body?: string }[] = [];
    const body = JSON.stringify({
      status: 'REQUEST_SUCCEEDED',
      Results: {
        series: [
          {
            seriesID: 'CUUR0000SA0',
            data: [{ year: '2010', period: 'M01', value: '216.687' }],
          },
        ],
      },
    });
    const store = freshStore();
    const fetcher = createFetcher({
      store,
      retryBaseMs: 1,
      fetchImpl: async (url: string, opts: { method?: string; body?: string }) => {
        seen.push({ url, method: opts?.method, body: opts?.body });
        return new Response(body, { status: 200 });
      },
    });
    await fetcher.fetchSource(SOURCES.bls('CUUR0000SA0'), {
      from: '2010-01-01',
      to: '2026-10-31',
      series: 'cpi_us',
    });
    expect(seen.length).toBeGreaterThanOrEqual(2); // ten years at most per request
    for (const s of seen) {
      expect(s.method).toBe('POST');
      const q = JSON.parse(String(s.body));
      expect(q.seriesid).toEqual(['CUUR0000SA0']);
      expect(Number(q.endyear) - Number(q.startyear)).toBeLessThan(10);
    }
  });

  it('should let only revisable catalogue series change stored lines when the commit is checked', () => {
    const revisable = SERIES.filter((s) => s.revisable).map((s) => s.id);
    expect([...revisable].sort()).toEqual(
      [
        'us_m2',
        'hicp_de',
        'hicp_es',
        'rate_de_overnight',
        'rate_de_deposit_1y',
        'rate_es_overnight',
        'rate_es_deposit_1y',
      ].sort()
    );
    const mod = (id: string) => ({ status: 'M', path: `market/daily/${id}.csv` });
    const numstat = new Map(
      ['hicp_de', 'cpi_us'].map((id) => [`market/daily/${id}.csv`, { added: 1, deleted: 1 }])
    );
    expect(evaluateStaged([mod('hicp_de')], numstat)).toEqual([]);
    expect(evaluateStaged([mod('cpi_us')], numstat)).toEqual([
      'market/daily/cpi_us.csv: lines removed from an append-only file',
    ]);
  });

  it('should let an ECB MIR rate change a line only inside its window, never the 1-year yields', () => {
    const file = (id: string) => `market/daily/${id}.csv`;
    const mod = (id: string) => ({ status: 'M', path: file(id) });
    const csv = (rows: [string, number][]) =>
      `date,open,high,low,close,source\n${rows.map(([d, v]) => `${d},,,,${v},ecb`).join('\n')}\n`;
    const months = [
      '2026-03-01',
      '2026-04-01',
      '2026-05-01',
      '2026-06-01',
      '2026-07-01',
      '2026-08-01',
      '2026-09-01',
      '2026-10-01',
    ];
    const before = csv(months.map((d) => [d, 2]));
    const inside = csv(months.map((d) => [d, d === '2026-09-01' ? 2.1 : 2]));
    const outside = csv(months.map((d) => [d, d === '2026-04-01' ? 2.1 : 2]));
    const one = new Map([[file('rate_es_deposit_1y'), { added: 1, deleted: 1 }]]);
    const contents = (after: string) => new Map([[file('rate_es_deposit_1y'), { before, after }]]);
    expect(
      evaluateStaged([mod('rate_es_deposit_1y')], one, {}, new Map(), contents(inside))
    ).toEqual([]);
    expect(
      evaluateStaged([mod('rate_es_deposit_1y')], one, {}, new Map(), contents(outside)).join(' ')
    ).toMatch(/2026-04-01 changed outside its 6-month revision window/);
    // a windowed file whose contents the guard was not given is refused, not waved through
    expect(evaluateStaged([mod('rate_es_deposit_1y')], one).join(' ')).toMatch(
      /window not checked/
    );
    for (const id of ['rate_de_1y', 'rate_es_1y']) {
      const ns = new Map([[file(id), { added: 1, deleted: 1 }]]);
      expect(evaluateStaged([mod(id)], ns)).toEqual([
        `${file(id)}: lines removed from an append-only file`,
      ]);
    }
  });

  it('should refuse a revisable file that loses lines, and a numstat it cannot read', () => {
    const p = 'market/daily/hicp_de.csv';
    const mod = [{ status: 'M', path: p }];
    expect(evaluateStaged(mod, new Map([[p, { added: 1, deleted: 2 }]]))).toEqual([
      `${p}: more lines removed than added in a revisable file (a revision replaces a line)`,
    ]);
    expect(evaluateStaged(mod, new Map([[p, { added: NaN, deleted: 1 }]])).join(' ')).toMatch(
      /unreadable line counts/
    );
    expect(parseNumstat('-\t-\tmarket/daily/cpi_us.csv\0').get('market/daily/cpi_us.csv')).toEqual({
      added: NaN,
      deleted: NaN,
    });
  });

  it('should refuse a removed month, a repeated date and an empty file in a windowed file', () => {
    const p = 'market/daily/rate_es_deposit_1y.csv';
    const mod = [{ status: 'M', path: p }];
    const csv = (rows: [string, number][]) =>
      `date,open,high,low,close,source\n${rows.map(([d, v]) => `${d},,,,${v},ecb`).join('\n')}\n`;
    const months = ['2026-05-01', '2026-06-01', '2026-07-01', '2026-08-01', '2026-09-01'];
    const before = csv(months.map((d) => [d, 2]));
    const check = (after: string, added = 1, deleted = 1) =>
      evaluateStaged(
        mod,
        new Map([[p, { added, deleted }]]),
        {},
        new Map(),
        new Map([[p, { before, after }]])
      );
    // an in-window month removed and a new month appended (one line each way)
    const removed = csv(
      [...months.filter((d) => d !== '2026-06-01'), '2026-10-01'].map((d) => [d, 2])
    );
    expect(check(removed)).toEqual([`${p}: 2026-06-01 removed`]);
    // a second line for an old date, placed ABOVE the original, so a last-wins read would miss it
    const dup = before.replace(
      '2026-05-01,,,,2,ecb\n',
      '2026-05-01,,,,9.9,ecb\n2026-05-01,,,,2,ecb\n'
    );
    expect(check(dup, 1, 0)).toEqual([`${p}: 2026-05-01 appears more than once`]);
    // an emptied file is refused with a reason, not a crash
    expect(check('', 0, 6)).toEqual([
      `${p}: more lines removed than added in a revisable file (a revision replaces a line)`,
    ]);
    expect(windowViolations(p, { before, after: '' }, 6)).toEqual([
      `${p}: STORE: ${p} (after) exists but is empty`,
    ]);
  });

  it('should count the guard window from the file before the change, as the collector does', () => {
    const p = 'market/daily/rate_es_deposit_1y.csv';
    const csv = (rows: [string, number][]) =>
      `date,open,high,low,close,source\n${rows.map(([d, v]) => `${d},,,,${v},ecb`).join('\n')}\n`;
    const months = [
      '2026-04-01',
      '2026-05-01',
      '2026-06-01',
      '2026-07-01',
      '2026-08-01',
      '2026-09-01',
      '2026-10-01',
    ];
    const before = csv(months.map((d) => [d, 2]));
    // November arrives with a change to May: five months back from October (inside),
    // six from November (outside)
    const after = csv([...months, '2026-11-01'].map((d) => [d, d === '2026-05-01' ? 2.1 : 2]));
    expect(windowViolations(p, { before, after }, 6)).toEqual([]);
    const april = csv([...months, '2026-11-01'].map((d) => [d, d === '2026-04-01' ? 2.1 : 2]));
    expect(windowViolations(p, { before, after: april }, 6)).toEqual([
      `${p}: 2026-04-01 changed outside its 6-month revision window`,
    ]);
  });

  it('should refuse a binary diff of an append-only file', () => {
    const p = 'market/daily/spy.csv';
    expect(evaluateStaged([{ status: 'M', path: p }], parseNumstat(`-\t-\t${p}\0`))).toEqual([
      `${p}: unreadable line counts (a binary or missing diff)`,
    ]);
  });

  it('should read the before and after text of modified windowed files only', () => {
    const asked: string[] = [];
    const blob = (spec: string) => {
      asked.push(spec);
      return Buffer.from(spec.startsWith('B:') ? 'old' : 'new');
    };
    const changes = [
      { status: 'M', path: 'market/daily/rate_es_deposit_1y.csv' },
      { status: 'A', path: 'market/daily/rate_de_deposit_1y.csv' },
      { status: 'M', path: 'market/daily/spy.csv' },
    ];
    const got = windowContents(changes, blob, 'B:', 'A:');
    expect([...got]).toEqual([
      ['market/daily/rate_es_deposit_1y.csv', { before: 'old', after: 'new' }],
    ]);
    expect(asked).toEqual([
      'B:market/daily/rate_es_deposit_1y.csv',
      'A:market/daily/rate_es_deposit_1y.csv',
    ]);
  });

  it('should pass an in-window confirmation and refuse an older change when the guard runs on a real index', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'guard-'));
    try {
      const env: NodeJS.ProcessEnv = {
        NODE_ENV: 'test',
        PATH: process.env.PATH,
        HOME: root,
        GIT_CONFIG_NOSYSTEM: '1',
        GIT_AUTHOR_NAME: 't',
        GIT_AUTHOR_EMAIL: 't@example.invalid',
        GIT_COMMITTER_NAME: 't',
        GIT_COMMITTER_EMAIL: 't@example.invalid',
      };
      const git = (...a: string[]) =>
        execFileSync('git', ['-C', root, ...a], { encoding: 'utf8', stdio: 'pipe', env });
      const guard = () => spawnSync('node', [GUARD], { cwd: root, encoding: 'utf8', env });
      const file = path.join(root, 'market/daily/rate_es_deposit_1y.csv');
      const csv = (rows: [string, number][]) =>
        `date,open,high,low,close,source\n${rows.map(([d, v]) => `${d},,,,${v},ecb`).join('\n')}\n`;
      const months = [
        '2026-04-01',
        '2026-05-01',
        '2026-06-01',
        '2026-07-01',
        '2026-08-01',
        '2026-09-01',
        '2026-10-01',
      ];
      git('init', '-q', '-b', 'main');
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, csv(months.map((d) => [d, 2])));
      git('add', '-A');
      git('commit', '-q', '-m', 'seed');
      // November arrives with May confirmed: inside the window counted from October
      fs.writeFileSync(
        file,
        csv([...months, '2026-11-01'].map((d) => [d, d === '2026-05-01' ? 2.1 : 2]))
      );
      git('add', '-A');
      const ok = guard();
      expect(ok.status, ok.stdout + ok.stderr).toBe(0);
      // April changed instead: outside it
      fs.writeFileSync(
        file,
        csv([...months, '2026-11-01'].map((d) => [d, d === '2026-04-01' ? 2.1 : 2]))
      );
      git('add', '-A');
      const refused = guard();
      expect(refused.status).toBe(1);
      expect(refused.stderr).toMatch(/2026-04-01 changed outside its 6-month revision window/);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  }, 30_000);

  it('should give every catalogue series a unique id and a comparison its kind supports', () => {
    const ids = SERIES.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const s of SERIES) {
      for (const c of s.checks) {
        if (c.compare === 'change') expect(s.kind, s.id).toBe('index');
        if (s.kind === 'index') expect(c.compare, s.id).toBe('change');
        expect(c.tolerance, s.id).toBeGreaterThan(0);
      }
    }
  });
});

// ---- review of #820 (2026-11-05): strict parsing, the fetch layer, the catalogue rules ----

describe('official-statistics parsers refuse what they cannot read exactly', () => {
  it('should refuse a decimal comma instead of storing a value 100 times too large', () => {
    expect(() => P.parseSdmxCsv('TIME_PERIOD;OBS_VALUE\n2026-09;0,51\n', 'bbk')).toThrow(
      /unreadable number "0,51"/
    );
    expect(() => P.parseSgs('[{"data":"01/08/2026","valor":"0,32"}]', 'bcb')).toThrow(
      /unreadable number/
    );
    const bde = '"CÓDIGO DE LA SERIE",X\n"SEP 2026","0,57"\n';
    expect(() => P.parseBdeTable(bde, 'bde', { code: 'X' })).toThrow(/unreadable number/);
  });

  it('should refuse a date seen twice when two series arrive in one SDMX response', () => {
    const two = 'REF_AREA,TIME_PERIOD,OBS_VALUE\nDE,2026-09,1\nES,2026-09,999\n';
    expect(() => P.parseSdmxCsv(two, 'ecb')).toThrow(/appears twice/);
  });

  it('should refuse a cut-off SDMX row or a quoted field that spans lines', () => {
    expect(() => P.parseSdmxCsv('A,TIME_PERIOD,OBS_VALUE\nx,2026-09\n', 'ecb')).toThrow(
      /2 of 3 fields/
    );
    expect(() => P.parseSdmxCsv('A,TIME_PERIOD,OBS_VALUE\n"x,2026-09,1\n', 'ecb')).toThrow(
      /spans lines/
    );
  });

  it('should refuse a SIDRA reply without its header row instead of losing the first month', () => {
    const noHeader = JSON.stringify([{ V: '7633.23', D3C: '202608' }]);
    expect(() => P.parseSidra(noHeader, 'ibge')).toThrow(/no SIDRA header row/);
  });

  it('should refuse a BLS reply for a different series than the one asked for', () => {
    const body = JSON.stringify({
      status: 'REQUEST_SUCCEEDED',
      Results: { series: [{ seriesID: 'CUUR0000SA0L1E', data: [] }] },
    });
    expect(() => P.parseBlsV1(body, 'bls', { seriesId: 'CUUR0000SA0' })).toThrow(/not CUUR0000SA0/);
  });

  it('should keep the full-month TR period when several periods start on 1 March', () => {
    const body = JSON.stringify([
      { data: '28/02/2010', dataFim: '28/03/2010', valor: '0.0013' },
      { data: '01/03/2010', dataFim: '29/03/2010', valor: '0.0016' },
      { data: '01/03/2010', dataFim: '31/03/2010', valor: '0.0566' },
      { data: '01/03/2010', dataFim: '01/04/2010', valor: '0.0792' },
    ]);
    expect(P.parseSgs(body, 'bcb', { fullMonthPeriods: true }).rows).toEqual([
      { date: '2010-02-28', close: 0.0013 },
      { date: '2010-03-01', close: 0.0792 },
    ]);
    // read without the option, the same reply mixes three periods on one date
    expect(() => P.parseSgs(body, 'bcb')).toThrow(/appears twice/);
  });

  it('should refuse bad dates in SGS and Treasury replies instead of skipping them', () => {
    expect(() => P.parseSgs('[{"data":"2026-08-01","valor":"1"}]', 'bcb')).toThrow(/bad date/);
    expect(() =>
      P.parseTreasuryCsv('Date,"1 Yr"\n2026-11-04,4.39\n', 'ust', { column: '1 Yr' })
    ).toThrow(/bad date/);
  });

  it('should map every Spanish month label to its own month when a Banco de España table is read', () => {
    const labels = [
      'ENE',
      'FEB',
      'MAR',
      'ABR',
      'MAY',
      'JUN',
      'JUL',
      'AGO',
      'SEP',
      'OCT',
      'NOV',
      'DIC',
    ];
    const body = ['"CÓDIGO DE LA SERIE",X', ...labels.map((m, i) => `"${m} 2026",${i + 1}`)].join(
      '\n'
    );
    const rows = P.parseBdeTable(body, 'bde', { code: 'X' }).rows;
    expect(rows.map((r) => [r.date.slice(5, 7), r.close])).toEqual(
      labels.map((_, i) => [String(i + 1).padStart(2, '0'), i + 1])
    );
  });
});

describe('the fetch layer sends what each official source needs', () => {
  const okBls = JSON.stringify({
    status: 'REQUEST_SUCCEEDED',
    Results: { series: [{ seriesID: 'X', data: [] }] },
  });

  it('should send a POST even when the source is not fetched in chunks', async () => {
    const seen: { method?: string }[] = [];
    const store = freshStore();
    const fetcher = createFetcher({
      store,
      retryBaseMs: 1,
      fetchImpl: async (_url: string, opts: { method?: string }) => {
        seen.push({ method: opts?.method });
        return new Response(okBls, { status: 200 });
      },
    });
    const one = { ...SOURCES.bls('X'), chunkDays: undefined };
    await fetcher.fetchSource(one, { from: '2025-01-01', to: '2026-10-31', series: 't' });
    expect(seen).toEqual([{ method: 'POST' }]);
  });

  it('should pass the method and body through the shared fetchWithTimeout to the network', async () => {
    const http = await import('node:http');
    const got: { method?: string; body: string }[] = [];
    const server = http.createServer((req, res) => {
      let body = '';
      req.on('data', (c) => (body += c));
      req.on('end', () => {
        got.push({ method: req.method, body });
        res.end(okBls);
      });
    });
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
    const { port } = server.address() as { port: number };
    try {
      const { fetchWithTimeout } =
        await import('../../../../scripts/market-refresh/lib/fetch-timeout.mjs');
      const res = await fetchWithTimeout(`http://127.0.0.1:${port}/`, {
        method: 'POST',
        body: '{"seriesid":["X"]}',
        headers: { 'Content-Type': 'application/json' },
      });
      expect(res.status).toBe(200);
      const plain = await fetchWithTimeout(`http://127.0.0.1:${port}/`);
      expect(plain.status).toBe(200);
    } finally {
      server.close();
    }
    expect(got).toEqual([
      { method: 'POST', body: '{"seriesid":["X"]}' },
      { method: 'GET', body: '' },
    ]);
  });

  it('should record a POST method and request body in the raw manifest', async () => {
    const store = freshStore();
    const fetcher = createFetcher({
      store,
      retryBaseMs: 1,
      fetchImpl: async () => new Response(okBls, { status: 200 }),
    });
    await fetcher.fetchSource(SOURCES.bls('X'), {
      from: '2025-01-01',
      to: '2026-10-31',
      series: 't',
    });
    const lines = fs
      .readFileSync(path.join(store.root, 'raw', 'manifest.jsonl'), 'utf8')
      .trim()
      .split('\n')
      .map((l) => JSON.parse(l));
    expect(lines[0]).toMatchObject({ method: 'POST' });
    expect(JSON.parse(lines[0].request_body)).toMatchObject({ seriesid: ['X'], startyear: '2025' });
  });

  it('should send the Bundesbank its Accept header and decode Banco de España as Latin-1', async () => {
    const seen: Record<string, string>[] = [];
    const latin1 = Buffer.from('"CÓDIGO DE LA SERIE",X\n"SEP 2026",0.16\n', 'latin1');
    const store = freshStore();
    const fetcher = createFetcher({
      store,
      retryBaseMs: 1,
      fetchImpl: async (url: string, opts: { headers: Record<string, string> }) => {
        seen.push(opts.headers);
        return url.includes('bde.es')
          ? new Response(latin1, { status: 200 })
          : new Response('TIME_PERIOD;OBS_VALUE\n2026-09;0.52\n', { status: 200 });
      },
    });
    await fetcher.fetchSource(SOURCES.bundesbank('BBIM1', 'K'), {
      from: '2026-09-01',
      to: '2026-10-31',
      series: 't',
    });
    expect(seen[0].Accept).toBe('text/csv');
    const r = await fetcher.fetchSource(SOURCES.bde('be1907', 'X'), {
      from: '2026-09-01',
      to: '2026-10-31',
      series: 't',
    });
    expect(r.rows).toEqual([{ date: '2026-09-01', close: 0.16 }]);
  });
});

describe('every catalogue check states what it is and is re-read whole when monthly', () => {
  type Check = {
    relation?: string;
    compare?: string;
    tolerance: number;
    source: { url: (...a: string[]) => string };
  };
  const rows = SERIES as unknown as {
    id: string;
    kind: string;
    fullHistory?: boolean;
    checks: Check[];
  }[];

  it('should give every check a relation, independent or another publication of the same figure', () => {
    for (const s of rows)
      for (const c of s.checks) expect(['independent', 'same-figure'], s.id).toContain(c.relation);
  });

  it('should re-read every monthly or index series with a check in full, so the check sees it', () => {
    for (const s of rows)
      if (['monthly', 'index'].includes(s.kind) && s.checks.length)
        expect(s.fullHistory, s.id).toBe(true);
  });

  it('should keep every tolerance small enough to catch a real error', () => {
    for (const s of rows)
      for (const c of s.checks) {
        if (c.compare) expect(c.tolerance, s.id).toBeLessThanOrEqual(0.05);
        else expect(c.tolerance, s.id).toBeLessThanOrEqual(0.05);
      }
  });

  it('should check the IPCA against the BCB series that publishes its monthly change (SGS 433)', () => {
    const br = rows.find((s) => s.id === 'cpi_br');
    expect(br?.checks[0].source.url('2026-01-01', '2026-10-31')).toContain('bcdata.sgs.433/');
  });
});
