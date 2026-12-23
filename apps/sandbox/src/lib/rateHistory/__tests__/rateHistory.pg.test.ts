/**
 * RATE-HISTORY-1 · Practice's own copy of past rates (`5.1135`, batch 3).
 *
 * REQUIREMENT: once a day the real rates of Sky, Aave and Compound are kept from both sources; a
 * finished day never changes; a value from before midnight is never stored as the finished day's;
 * our own reference values are never stored; a source that gives nothing is reported.
 *
 * The statements run on a real Postgres in this process. Its table is SYNTHETIC: the canonical one
 * is the private migration `007_rate_history.sql`, with the same columns, key and checks. The two
 * sources are faked at `fetch`, so the readers run for real. No test here reaches the network.
 */
import { PGlite } from '@electric-sql/pglite';
import { NextRequest } from 'next/server';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SqlExecutor } from '@diboas/banking';
import { expectedLogs } from '@/test/expectedLogs';
import { marketUpstream, unknownUpstreams } from '@/test/marketUpstream';
import { collectRateHistory } from '../collect';
import { RateHistoryStore, type StoredRate } from '../RateHistoryStore';

expectedLogs({
  error: [
    'rate history: incomplete',
    'rate history: not saved',
    'rate history: CRON_SECRET is not set; the job cannot run',
    'market route failed',
  ],
  warn: [
    'rate history: a side step failed',
    'rate history: trying again',
    'rate history: a source changed finished days; ours are kept',
  ],
});

let db: PGlite;
/** Statements that start with this word fail this many times. */
let failing = { word: '', times: 0 };
const sql: SqlExecutor = async (strings, ...values) => {
  const text = strings.reduce((acc, part, i) => `${acc}$${i}${part}`);
  if (failing.times > 0 && text.trim().startsWith(failing.word)) {
    failing.times -= 1;
    throw new Error('database asleep');
  }
  return (await db.query<Record<string, unknown>>(text, values)).rows;
};
vi.mock('@/lib/database/client', () => ({
  sql: (strings: TemplateStringsArray, ...values: unknown[]) => sql(strings, ...values),
}));

/** Next's shared cache, as far as this file needs it: one answer per key, errors not kept. */
const nextCache = new Map<string, unknown>();
vi.mock('next/cache', () => ({
  unstable_cache:
    (read: (...a: string[]) => Promise<unknown>) =>
    async (...args: string[]) => {
      const key = args.join();
      if (!nextCache.has(key)) nextCache.set(key, await read(...args));
      return nextCache.get(key);
    },
}));
const withdrawn = new Set<string>();
vi.mock('@diboas/defi', async (original) => {
  const defi = await original<typeof import('@diboas/defi')>();
  return {
    ...defi,
    mayKeepRateHistory: (s: Parameters<typeof defi.mayKeepRateHistory>[0]) =>
      !withdrawn.has(s) && defi.mayKeepRateHistory(s),
  };
});

const store = new RateHistoryStore(sql);
const noWait = async () => {};
const aave = (day: string, source: StoredRate['source'], percent: number, readAt: string) =>
  ({
    protocolId: 'aaveV3',
    day,
    source,
    totalPercent: source === 'defillama' ? percent : null,
    basePercent: percent,
    readAt,
  }) satisfies StoredRate;
const stored = async () =>
  (
    await db.query<{ row: string }>(
      `SELECT day::text || ' ' || source || ' ' || base_percent AS row FROM rate_history ORDER BY day, source`
    )
  ).rows.map((r) => r.row);

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`SET TIME ZONE 'America/Sao_Paulo'; -- a wrong zone must not move a day
    CREATE TABLE rate_history (
      protocol_id text NOT NULL, day date NOT NULL,
      source text NOT NULL CHECK (source <> 'fixture'),
      total_percent numeric, base_percent numeric, read_at timestamptz NOT NULL,
      PRIMARY KEY (protocol_id, day, source),
      CHECK (total_percent IS NOT NULL OR base_percent IS NOT NULL)
    );`);
}, 120_000);
afterAll(() => db.close());
beforeEach(async () => {
  failing = { word: '', times: 0 };
  nextCache.clear();
  withdrawn.clear();
  await db.exec('TRUNCATE rate_history');
});

describe('RATE-HISTORY-1: what a stored day may become', () => {
  it('should update today, take the first reading after midnight as final, then never change', async () => {
    const day = '2026-12-22';
    expect(await store.save([aave(day, 'defillama', 2.9, '2026-12-22T23:15:00Z')])).toBe(1);
    expect(await store.save([aave(day, 'defillama', 1, '2026-12-22T20:00:00Z')])).toBe(0);
    expect(await store.save([aave(day, 'defillama', 3.04, '2026-12-23T00:00:00Z')])).toBe(1);
    const later = [aave(day, 'defillama', 9, '2026-12-23T23:15:00Z')];
    expect(await store.countChangedAfterFinal(later)).toBe(1);
    expect(await store.save(later)).toBe(0);
    // The base alone counts too: the projection reads it.
    const total = { ...later[0], totalPercent: 3.04 };
    expect(await store.countChangedAfterFinal([{ ...total, basePercent: 2 }])).toBe(1);
    expect(await store.countChangedAfterFinal([{ ...total, basePercent: null }])).toBe(1);
    expect(await store.countChangedAfterFinal([{ ...total, basePercent: 3.04 }])).toBe(0);
    expect(await stored()).toEqual(['2026-12-22 defillama 3.04']);
  });

  it('should keep the contract’s day when the aggregator fills it more than 48 hours late', async () => {
    await store.save([
      aave('2026-12-10', 'arbitrum', 2, '2026-12-10T23:15:00Z'),
      aave('2026-12-11', 'arbitrum', 2, '2026-12-11T23:15:00Z'),
    ]);
    await store.save(
      ['2026-12-09', '2026-12-10', '2026-12-11'].map((day) =>
        aave(day, 'defillama', 2.2, '2026-12-13T23:15:00Z')
      )
    );
    expect(await stored()).toEqual([
      '2026-12-09 defillama 2.2', // nobody else has it
      '2026-12-10 arbitrum 2', // too late
      '2026-12-11 arbitrum 2',
      '2026-12-11 defillama 2.2', // in time
    ]);
  });

  it('should still finish the aggregator’s own unfinished day days later when no contract has it', async () => {
    await store.save([aave('2026-12-10', 'defillama', 2, '2026-12-10T23:15:00Z')]);
    await store.save([aave('2026-12-10', 'defillama', 2.2, '2026-12-20T23:15:00Z')]);
    expect(await stored()).toEqual(['2026-12-10 defillama 2.2']);
  });

  it('should keep the newest 731 days, counted from the newest day and not from the clock', async () => {
    const start = Date.parse('2020-01-01');
    await store.save(
      Array.from({ length: 733 }, (_, i) => {
        const day = new Date(start + i * 86_400_000).toISOString().slice(0, 10);
        return aave(day, 'defillama', 3, '2026-12-22T23:15:00Z');
      })
    );
    expect(await store.removeOld()).toBe(2);
    expect(await store.removeOld()).toBe(0);
    const rows = await stored();
    expect(rows).toHaveLength(731);
    expect(rows[0]).toMatch(/^2020-01-03/);
  });
});

describe('RATE-HISTORY-1: the daily run', () => {
  const NOW = Date.parse('2026-12-22T23:15:00Z');
  let upstream: (url: string, body?: unknown) => Response | undefined;

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: NOW });
    upstream = () => undefined;
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async (input: unknown, init?: RequestInit) =>
          upstream(String(input), init?.body) ??
          marketUpstream(String(input), Date.now(), init?.body)
      )
    );
    vi.stubEnv('CRON_SECRET', 'a-secret');
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    expect(unknownUpstreams.splice(0)).toEqual([]);
  });

  const run = () => collectRateHistory(store, noWait);
  const callJob = async (authorization?: string) => {
    const { GET } = await import('@/app/api/cron/rate-history/route');
    return GET(
      new NextRequest('http://localhost/api/cron/rate-history', {
        headers: authorization ? { authorization } : {},
      })
    );
  };

  it('should save the past of three rates and today’s contract rates, and answer without a rate', async () => {
    const res = await callJob('Bearer a-secret');
    expect(res.status).toBe(200);
    expect(res.headers.get('Cache-Control')).toBe('no-store');
    expect(await res.json()).toEqual({
      ok: true,
      complete: true,
      missing: [],
      written: 3 * 400 + 3,
      removed: 0,
      changedAfterFinal: 0,
    });
    const { rows } = await db.query(
      `SELECT protocol_id, source, count(*)::int AS days, max(day)::text AS newest,
              bool_and(total_percent IS NULL) AS no_total
       FROM rate_history GROUP BY 1, 2 ORDER BY 1, 2`
    );
    expect(rows).toEqual(
      ['aaveV3', 'compoundV3', 'skySsr'].flatMap((protocol_id) => [
        { protocol_id, source: 'arbitrum', days: 1, newest: '2026-12-22', no_total: true },
        { protocol_id, source: 'defillama', days: 400, newest: '2026-12-22', no_total: false },
      ])
    );
  });

  it('should store the very numbers the sources gave, each in its own column', async () => {
    await run();
    const { rows } = await db.query(
      `SELECT protocol_id, source, total_percent::float AS total, round(base_percent, 3)::float AS base
       FROM rate_history WHERE day = '2026-12-22' ORDER BY 1, 2`
    );
    const llama = { source: 'defillama', total: 5, base: 4.59 }; // the 400th point of the fake
    const contract = (base: number) => ({ source: 'arbitrum', total: null, base });
    expect(rows).toEqual([
      { protocol_id: 'aaveV3', ...contract(3.042) },
      { protocol_id: 'aaveV3', ...llama },
      { protocol_id: 'compoundV3', ...contract(1.97) },
      { protocol_id: 'compoundV3', ...llama },
      { protocol_id: 'skySsr', ...contract(3.8) },
      { protocol_id: 'skySsr', ...llama },
    ]);
  });

  it('should have saved the contract rates while DeFiLlama is still being asked', async () => {
    let release = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    const answer = vi.mocked(fetch).getMockImplementation() as typeof fetch;
    vi.stubGlobal('fetch', async (input: string, init?: RequestInit) => {
      if (String(input).endsWith('/pools')) await held;
      return answer(input, init);
    });
    const running = run();
    await vi.waitFor(async () => expect(await stored()).toHaveLength(3));
    release();
    expect((await running).written).toBe(3 * 400 + 3);
  });

  it('should not lose the run when only counting or removing fails', async () => {
    for (const word of ['SELECT', 'DELETE']) {
      failing = { word, times: 99 };
      expect((await run()).complete, word).toBe(true);
    }
    expect(await stored()).toHaveLength(3 * 400 + 3);
  });

  it('should report a contract rate read after midnight as missing, not store it as another day', async () => {
    upstream = (url) => {
      if (url.includes('arb')) vi.setSystemTime(Date.parse('2026-12-23T00:00:06Z'));
      return undefined;
    };
    expect((await run()).missing).toEqual([
      'aaveV3:arbitrum',
      'compoundV3:arbitrum',
      'skySsr:arbitrum',
    ]);
  });

  it('should not ask a source again after two minutes, so that saving still fits', async () => {
    upstream = (url) => (url.includes('llama') ? new Response('', { status: 503 }) : undefined);
    await collectRateHistory(store, async () => void vi.setSystemTime(Date.now() + 121_000));
    const pools = vi.mocked(fetch).mock.calls.filter(([u]) => String(u).endsWith('/pools'));
    expect(pools).toHaveLength(1);
  });

  it('should store nothing from a source whose right was withdrawn, and report it', async () => {
    withdrawn.add('defillama');
    const result = await run();
    expect(result).toMatchObject({ complete: false, written: 3 });
    expect(result.missing).toHaveLength(3);
  });

  it('should ask the sources again an hour later, not reuse what the app remembers for six', async () => {
    await run();
    vi.setSystemTime(NOW + 3_600_000); // past midnight
    const second = await run();
    // Yesterday becomes final (3), today is new (3), and today's contract rates (3).
    expect(second).toMatchObject({ complete: true, written: 9 });
    const pools = vi.mocked(fetch).mock.calls.filter(([u]) => String(u).endsWith('/pools'));
    expect(pools).toHaveLength(2);
  });

  it('should save one source and report the other when DeFiLlama is gone', async () => {
    upstream = (url) =>
      url.startsWith('https://yields.llama.fi') ? new Response('', { status: 410 }) : undefined;
    expect(await run()).toMatchObject({
      complete: false,
      missing: ['aaveV3:defillama', 'compoundV3:defillama', 'skySsr:defillama'],
      written: 3,
    });
  });

  it('should answer 500 when a source gave nothing, so the run counts as failed', async () => {
    upstream = (url) => (url.includes('/chart/') ? new Response('', { status: 410 }) : undefined);
    vi.stubGlobal('setTimeout', (then: () => void) => setImmediate(then)); // the pauses
    const res = await callJob('Bearer a-secret');
    expect(res.status).toBe(500);
    expect(await res.json()).toMatchObject({ ok: false, written: 3 });
  });

  it('should ask again only for what is missing, and count as complete when it then answers', async () => {
    let failures = 1;
    upstream = (url) =>
      url.endsWith('/chart/pool-1') && failures-- > 0
        ? new Response('', { status: 503 })
        : undefined;
    expect((await run()).complete).toBe(true);
    const charts = vi.mocked(fetch).mock.calls.filter(([u]) => String(u).includes('/chart/'));
    expect(charts.map(([u]) => String(u).split('/').at(-1)).sort()).toEqual([
      'pool-0',
      'pool-1',
      'pool-1',
      'pool-2',
    ]);
  });

  it('should store nothing from a source that is switched off, and say so', async () => {
    for (const [off, on] of [
      ['arbitrum', 'defillama'],
      ['defillama', 'arbitrum'],
    ]) {
      await db.exec('TRUNCATE rate_history');
      vi.stubEnv('MARKET_SOURCES_DISABLED', off);
      expect((await run()).missing, off).toHaveLength(3);
      const { rows } = await db.query(`SELECT DISTINCT source FROM rate_history`);
      expect(rows, off).toEqual([{ source: on }]);
    }
  });

  it('should skip a repeated, impossible, future or too old day instead of losing the run', async () => {
    const point = (timestamp: string, apy: number) => ({ timestamp, apy, apyBase: apy });
    upstream = (url) =>
      url.includes('/chart/')
        ? new Response(
            JSON.stringify({
              data: [
                point('2024-12-21T23:01:00Z', 1),
                point('2024-12-22T23:01:00Z', 2),
                point('2026-02-31T23:01:00Z', 3),
                point('2026-12-21T11:01:00Z', 4),
                point('2026-12-21T23:01:00Z', 5),
                point('2026-12-23T00:01:00Z', 6),
              ],
            })
          )
        : undefined;
    expect((await run()).written).toBe(3 * 2 + 3); // too old is not even written
    const { rows } = await db.query(
      `SELECT day::text, total_percent::float AS total FROM rate_history
       WHERE protocol_id = 'aaveV3' AND source = 'defillama' ORDER BY day`
    );
    expect(rows).toEqual([
      { day: '2024-12-22', total: 2 },
      { day: '2026-12-21', total: 5 },
    ]);
  });

  it('should try the database again when it is asleep, and fail when it stays down', async () => {
    failing = { word: 'INSERT', times: 2 };
    expect((await run()).written).toBe(3 * 400 + 3);
    failing = { word: 'INSERT', times: 99 };
    await expect(run()).rejects.toThrow('database asleep');
  });

  it('should do nothing without the secret or with a wrong one', async () => {
    for (const wrong of [undefined, 'Bearer other', 'a-secret'])
      expect((await callJob(wrong)).status).toBe(401);
    vi.stubEnv('CRON_SECRET', '');
    for (const wrong of ['Bearer ', 'Bearer undefined'])
      expect((await callJob(wrong)).status).toBe(503);
    expect(fetch).not.toHaveBeenCalled();
    expect(await stored()).toEqual([]);
  });

  it('should publish the newest days only, never a rate, and never keep an error', async () => {
    await run();
    const { GET } = await import('@/app/api/market/rate-history/route');
    const ask = () => GET(new NextRequest('http://localhost/api/market/rate-history'));
    const res = await ask();
    expect(res.headers.get('Cache-Control')).toBe('public, max-age=0, s-maxage=3600');
    expect(await res.json()).toEqual({
      newest: ['aaveV3', 'compoundV3', 'skySsr'].flatMap((protocolId) =>
        ['arbitrum', 'defillama'].map((source) => ({ protocolId, source, day: '2026-12-22' }))
      ),
    });
    failing = { word: 'SELECT', times: 1 };
    vi.setSystemTime(NOW + 60_000);
    expect((await ask()).status).toBe(200); // the same hour: the database is not asked again
    vi.setSystemTime(NOW + 3_600_000);
    const down = await ask();
    expect([down.status, down.headers.get('Cache-Control')]).toEqual([503, 'no-store']);
  });
});
