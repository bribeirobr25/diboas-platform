/**
 * RATE-SOURCE-1 · the daily check of Practice's rate sources (register 5.1135, batch 1).
 *
 * Requirement: a source that closes, changes shape, stops updating or disagrees with the
 * protocol's own contract fails the run; one lost request or one public server down does not;
 * and no rate is ever printed. Every answer is faked: no test here reaches the network.
 */
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import {
  ARBITRUM_SERVERS,
  ArbitrumContractRates,
  CURRENT_CATALOG_PROTOCOL_NETWORK,
  DefiLlamaApyProvider,
  FIRST_SOURCE_WAIT_MS,
  MAX_SKY_AGE_MS,
  POOL_MATCHERS,
  PROVIDER_FETCH_TIMEOUT_MS,
  type ProtocolId,
} from '@diboas/defi';
import {
  APP_CURRENT_WAIT_MS,
  APP_TIMEOUT_MS,
  checkRateSources,
  historyProblem,
  LEGS,
  MIN_HISTORY_DAYS,
  pickPool,
  POOLS_URL,
  PROTOCOLS_URL,
  readWord,
  report,
  RPC_URLS,
  SKY_MAX_DAYS,
  STORED_DAYS_URL,
  storedDaysProblem,
  toPercent,
} from '../../../scripts/rate-sources/check.mjs';

const NOW = Date.parse('2026-12-22T21:00:00Z');
const DAY = 86_400_000;

/* Contract answers recorded on 2026-12-22 from Arbitrum; the rates they mean are asserted below. */
const AAVE_LIQUIDITY_RATE = 0x18cc528cc5a7d4bdd08002n;
const COMPOUND_PER_SECOND = 624_521_816n;
const SKY_FACTOR = 0x33b2e3cb03a167c715dfc4fn;
const UTILIZATION = 0x797a2e8ec8075e3n;

/* The contracts of record (plan P24), by the function each call asks for. */
const NATIVE_USDC = 'af88d065e77c8cC2239327C5EDb3A432268e5831';
const CONTRACTS: Record<string, string> = {
  '0x35ea6a75': '0x794a61358D6845594F94dc1DB02A252b5b4814aD', // Aave pool, getReserveData
  '0x7eb71131': '0x9c4ec768c28520B50860ea7a15bd7213a9fF58bf', // Compound, getUtilization
  '0xd955759d': '0x9c4ec768c28520B50860ea7a15bd7213a9fF58bf', // Compound, getSupplyRate
  '0x5e37e811': '0xEE2816c1E1eed14d444552654Ed3027abC033A36', // Sky on Arbitrum, getSSR
  '0xb4c7ec78': '0xEE2816c1E1eed14d444552654Ed3027abC033A36', // Sky on Arbitrum, getRho
};

const hex = (v: bigint) => v.toString(16).padStart(64, '0');

interface Pool {
  pool: string;
  project: string;
  chain: string;
  symbol: string;
  apy: number | null;
  apyBase: number | null;
  apyReward: number | null;
  tvlUsd: number | null;
}

const pool = (project: string, chain: string, symbol: string, apy: number): Pool => ({
  pool: `${project}-id`,
  project,
  chain,
  symbol,
  apy,
  apyBase: apy,
  apyReward: null,
  tvlUsd: 1_000_000,
});

const history = (days = 400, end = NOW) => ({
  data: Array.from({ length: days }, (_, i) => ({
    timestamp: new Date(end - (days - 1 - i) * DAY).toISOString(),
    apy: 4,
  })),
});

/** Practice's own copy as its public address reports it, with this newest day. */
const storedDays = (arbitrum = '2026-12-21', defillama = '2026-12-21') => ({
  newest: ['aaveV3', 'compoundV3', 'skySsr'].flatMap((protocolId) => [
    { protocolId, source: 'arbitrum', day: arbitrum },
    { protocolId, source: 'defillama', day: defillama },
  ]),
});

/** A healthy world; each test breaks one thing in it. */
function world() {
  return {
    pools: [
      pool('sky-lending', 'Arbitrum', 'SUSDS', 3.9),
      pool('aave-v3', 'Arbitrum', 'USDC', 3.1),
      pool('compound-v3', 'Arbitrum', 'USDC', 2.1),
      pool('sanctum-infinity', 'Solana', 'INF', 6.6),
      pool('jito-liquid-staking', 'Solana', 'JITOSOL', 7.7),
    ] as unknown,
    chart: (() => history()) as (id: string) => unknown,
    protocols: [{ slug: 'aave-v3', tvl: 1 }] as unknown,
    stored: storedDays() as unknown,
    chainId: '0xa4b1',
    sky: SKY_FACTOR,
    skyDays: 7 as number | null,
    skyDaysAt: undefined as ((url: string) => number) | undefined,
    /** How long an address takes to answer, in milliseconds. */
    takes: (() => 0) as (url: string) => number,
    /** Return a response to replace the healthy answer of a URL, or nothing. */
    override: (() => undefined) as (url: string, attempt: number) => Response | undefined,
  };
}

function run(w = world()) {
  const attempts = new Map<string, number>();
  let clock = NOW;
  const waits: number[] = [];
  const fetchFake = vi.fn(async (input: string, init?: { body?: string; signal?: AbortSignal }) => {
    const attempt = (attempts.get(input) ?? 0) + 1;
    attempts.set(input, attempt);
    clock += w.takes(input);
    const replaced = w.override(input, attempt);
    if (replaced) return replaced;
    const json = (body: unknown) => new Response(JSON.stringify(body));
    if (input === POOLS_URL) return json({ data: w.pools });
    if (input === PROTOCOLS_URL) return json(w.protocols);
    if (input === STORED_DAYS_URL) return json(w.stored);
    if (input.startsWith('https://yields.llama.fi/chart/'))
      return json(w.chart(input.split('/').at(-1) as string));
    if (RPC_URLS.includes(input)) {
      const calls = JSON.parse(init?.body ?? '[]') as {
        id: number;
        method: string;
        params: [{ to: string; data: string }];
      }[];
      const answer = (c: (typeof calls)[number]) => {
        if (c.method === 'eth_chainId') return w.chainId;
        const { to, data } = c.params[0];
        // A call to any other address answers nothing, as a real server does.
        if (to !== CONTRACTS[data.slice(0, 10)]) return '0x';
        if (data === `0x35ea6a75${NATIVE_USDC.toLowerCase().padStart(64, '0')}`)
          return `0x${hex(1n)}${hex(2n)}${hex(AAVE_LIQUIDITY_RATE)}${hex(3n)}`;
        if (data === '0x7eb71131') return `0x${hex(UTILIZATION)}`;
        if (data === `0xd955759d${hex(UTILIZATION)}`) return `0x${hex(COMPOUND_PER_SECOND)}`;
        if (data === '0x5e37e811') return `0x${hex(w.sky)}`;
        if (data === '0xb4c7ec78') {
          const days = w.skyDaysAt?.(input) ?? w.skyDays;
          return days === null ? '0x' : `0x${hex(BigInt(Math.floor((NOW - days * DAY) / 1000)))}`;
        }
        throw new Error(`unexpected contract call ${data}`);
      };
      // Answers may arrive in any order; the ids decide.
      return json(calls.map((c) => ({ jsonrpc: '2.0', id: c.id, result: answer(c) })).reverse());
    }
    throw new Error(`unexpected address ${input}`);
  });
  const io = {
    fetch: fetchFake as unknown as typeof fetch,
    sleep: async (ms: number) => void waits.push(ms),
    now: () => clock,
  };
  return checkRateSources(io).then((results) => ({
    results,
    failed: results.filter((r) => r.level === 'FAIL').map((r) => `${r.what}: ${r.detail}`),
    warned: results.filter((r) => r.level === 'WARN').map((r) => `${r.what}: ${r.detail}`),
    waits,
    asked: fetchFake.mock.calls.map(([url]) => url),
    signals: fetchFake.mock.calls.map(([, init]) => init?.signal),
  }));
}

describe('RATE-SOURCE-1: the copy of the app’s selection rules', () => {
  it('should name every leg of the app except JLP, which has no live rate', () => {
    expect(Object.keys(LEGS).sort()).toEqual(
      Object.keys(POOL_MATCHERS)
        .filter((id) => id !== 'jupiterJlp')
        .sort()
    );
  });

  it('should look for the same projects and network as the app', () => {
    for (const [id, leg] of Object.entries(LEGS)) {
      expect(leg.projects, id).toEqual(POOL_MATCHERS[id as ProtocolId].projects);
      expect(leg.chain, id).toBe(CURRENT_CATALOG_PROTOCOL_NETWORK[id as ProtocolId]);
    }
  });

  it('should pick the pool the app itself picks, for every leg, among near misses', async () => {
    const ids = Object.keys(LEGS) as (keyof typeof LEGS)[];
    // Every symbol the app looks at, wrong ones with more money in them; then the usual traps.
    const feed = [
      null,
      ...ids.flatMap((id, i) => {
        const { projects, symbols } = POOL_MATCHERS[id];
        const { chain, symbol } = LEGS[id];
        const entry = (on: string, name: string, apy: number, tvlUsd: number | null) => ({
          ...pool(projects[0], on, name, apy),
          tvlUsd,
        });
        return [
          ...symbols.filter((s) => s !== symbol).map((s) => entry(chain, s, 20, 8e9)),
          entry('Base', symbol, 21, 9e9),
          entry(chain, symbol, 0, 7e9),
          entry(chain, symbol, 22, null),
          entry(chain, symbol, 3 + i, 2e6),
          entry(chain, symbol, 23, 1e6),
          { ...entry(chain, symbol, 24, 6e9), apyBase: null, apyReward: null },
        ];
      }),
    ];
    const fetchFeed = async () => new Response(JSON.stringify({ data: feed }));
    const app = await new DefiLlamaApyProvider(fetchFeed as unknown as typeof fetch).getCurrentApys(
      ids
    );
    ids.forEach((id, i) => {
      const served = app.find((a) => a.protocolId === id);
      expect(served?.stamp.source, id).toBe('defillama');
      expect(served?.apyPercent, id).toBe(3 + i);
      expect(pickPool(feed, LEGS[id])?.apy, id).toBe(3 + i);
    });
  });
});

describe('RATE-SOURCE-1: Practice’s own copy of past rates', () => {
  it('should fail when the saving job stopped, although every source still answers', async () => {
    const w = world();
    w.stored = storedDays('2026-12-20', '2026-12-20');
    const { failed } = await run(w);
    expect(failed).toHaveLength(1);
    expect(failed[0]).toContain('aaveV3 from arbitrum: newest day 2026-12-20');
  });

  it('should fail when nothing is stored, one rate is missing or the address does not answer', async () => {
    const without = storedDays();
    without.newest.splice(2, 1);
    for (const stored of [{ newest: [] }, without, { error: 'rate_history_unavailable' }]) {
      const w = world();
      w.stored = stored;
      expect((await run(w)).failed, JSON.stringify(stored).slice(0, 60)).toHaveLength(1);
    }
    const w = world();
    w.override = (url) => (url === STORED_DAYS_URL ? new Response('', { status: 503 }) : undefined);
    expect((await run(w)).failed).toHaveLength(1);
    w.override = (url) =>
      url === STORED_DAYS_URL
        ? new Response('', { status: 403, headers: { 'x-vercel-mitigated': 'challenge' } })
        : undefined;
    expect((await run(w)).failed[0]).toContain('its state is unknown');
  });

  it('should name what was never stored', () => {
    expect(storedDaysProblem({ newest: [] }, NOW)).toContain(
      'skySsr from arbitrum: nothing stored'
    );
  });

  it('should give DeFiLlama one day more, because its next answer repairs the past', () => {
    expect(storedDaysProblem(storedDays('2026-12-21', '2026-12-20'), NOW)).toBeNull();
    expect(storedDaysProblem(storedDays('2026-12-21', '2026-12-19'), NOW)).toContain('defillama');
  });
});

describe('RATE-SOURCE-1: reading the contracts', () => {
  it('should turn recorded answers into the rates measured that day', () => {
    expect(toPercent.aaveV3(AAVE_LIQUIDITY_RATE)).toBeCloseTo(2.998, 3);
    expect(toPercent.compoundV3(COMPOUND_PER_SECOND)).toBeCloseTo(1.9695, 4);
    expect(toPercent.skySsr(SKY_FACTOR)).toBeCloseTo(3.8, 4);
  });

  it('should refuse an empty or short answer instead of reading it as zero', () => {
    for (const bad of ['0x', '', `0x${hex(1n).slice(1)}`, undefined])
      expect(() => readWord(bad, 0)).toThrow(/unexpected shape/);
    expect(() => readWord(`0x${hex(1n)}`, 1)).toThrow(/unexpected shape/);
  });
});

describe('RATE-SOURCE-1: past rates', () => {
  it('should accept an unbroken history that reaches yesterday', () => {
    expect(historyProblem(history(400, NOW - DAY), NOW)).toBeNull();
    expect(historyProblem(history(MIN_HISTORY_DAYS), NOW)).toBeNull();
  });

  it('should name what is wrong', () => {
    const gap = history();
    gap.data.splice(390, 1);
    const twice = history();
    twice.data.splice(390, 0, twice.data[390]);
    const wild = history();
    wild.data[390].apy = 5000;
    expect(historyProblem({}, NOW)).toBe('unexpected shape');
    expect(historyProblem(null, NOW)).toBe('unexpected shape');
    expect(historyProblem(history(MIN_HISTORY_DAYS - 1), NOW)).toMatch(/^only 299 days/);
    expect(historyProblem(gap, NOW)).toMatch(/^not one point a day around 2026-12-/);
    expect(historyProblem(twice, NOW)).toMatch(/^not one point a day/);
    expect(historyProblem(wild, NOW)).toBe('a value outside the limits');
    wild.data[390].apy = -1;
    expect(historyProblem(wild, NOW)).toBe('a value outside the limits');
    expect(historyProblem(history(400, NOW - 3 * DAY), NOW)).toBe('last point is 3 days old');
  });

  it('should judge exactly the 366 days the projection reads, and every value', () => {
    const first = history();
    first.data[0].apy = 5000;
    expect(historyProblem(first, NOW)).toBe('a value outside the limits');
    const old = history();
    old.data.splice(400 - 367, 1);
    expect(historyProblem(old, NOW)).toBeNull();
    const inside = history();
    inside.data.splice(400 - 365, 1);
    expect(historyProblem(inside, NOW)).toMatch(/^not one point a day/);
  });
});

describe('RATE-SOURCE-1: the run', () => {
  it('should pass when everything answers and agrees', async () => {
    const { results, failed, warned } = await run();
    expect(failed).toEqual([]);
    expect(warned).toEqual([]);
    // 5 current + 5 past + 3 rates × 2 servers + the website's figures + our own copy
    expect(results).toHaveLength(18);
  });

  it('should fail when the current-rate address closes, and still check the rest', async () => {
    const w = world();
    w.override = (url) => (url === POOLS_URL ? new Response('', { status: 402 }) : undefined);
    const { failed, results } = await run(w);
    expect(failed).toEqual(['DeFiLlama current rates: answered 402']);
    expect(results.some((r) => r.what === 'DeFiLlama website figures' && r.level === 'OK')).toBe(
      true
    );
  });

  it('should ask each leg’s own past rates, by the id of the pool it picked', async () => {
    const w = world();
    const { asked, signals } = await run(w);
    expect(asked.filter((u) => u.includes('/chart/')).sort()).toEqual(
      (w.pools as Pool[]).map((p) => `https://yields.llama.fi/chart/${p.pool}`).sort()
    );
    expect(signals.every((s) => s instanceof AbortSignal)).toBe(true);
  });

  it('should fail for each past-rate address that closes', async () => {
    const w = world();
    w.override = (url) => (url.includes('/chart/') ? new Response('', { status: 410 }) : undefined);
    expect((await run(w)).failed).toHaveLength(5);
  });

  it('should fail when an address answers with something else than data', async () => {
    const w = world();
    w.override = (url) =>
      url === POOLS_URL || url === PROTOCOLS_URL
        ? new Response(JSON.stringify({ message: 'moved to the paid API' }))
        : undefined;
    expect((await run(w)).failed).toEqual([
      'DeFiLlama current rates: unexpected shape',
      'DeFiLlama website figures: unexpected shape',
    ]);
  });

  it('should fail when the website figures come back without the figures', async () => {
    for (const protocols of [[], [{ slug: 'aave-v3', tvl: null }], [{ slug: 'other', tvl: 1 }]]) {
      const w = world();
      w.protocols = protocols;
      expect((await run(w)).failed).toEqual(['DeFiLlama website figures: unexpected shape']);
    }
  });

  it('should fail on a closing notice while the address still works', async () => {
    for (const header of ['sunset', 'deprecation']) {
      const w = world();
      w.override = (url) =>
        url.endsWith('/aave-v3-id')
          ? new Response(JSON.stringify(history()), { headers: { [header]: 'Fri, 01 Jan 2027' } })
          : undefined;
      expect((await run(w)).failed, header).toEqual([
        'Closing notice from yields.llama.fi/chart: Fri, 01 Jan 2027',
      ]);
    }
  });

  it('should warn when an answer takes longer than the app waits', async () => {
    expect(APP_TIMEOUT_MS).toBe(PROVIDER_FETCH_TIMEOUT_MS);
    const w = world();
    w.takes = (url) => (url === PROTOCOLS_URL ? 15_000 : 0);
    const { failed, warned } = await run(w);
    expect(failed).toEqual([]);
    expect(warned).toContain('Slow answer from api.llama.fi/protocols: 15 s; the app waits 8 s');

    expect(APP_CURRENT_WAIT_MS).toBe(FIRST_SOURCE_WAIT_MS);
    const slow = world();
    slow.takes = (url) => (url === POOLS_URL ? 6_000 : 0);
    expect((await run(slow)).warned).toContain(
      'Slow answer from yields.llama.fi/pools: 6 s; the app waits 5 s'
    );
  });

  it('should fail when a leg disappears or its value is impossible', async () => {
    const w = world();
    const pools = w.pools as Pool[];
    pools[4].symbol = 'JITO';
    pools[3].apy = 5140;
    expect((await run(w)).failed).toEqual([
      'sanctumInf current rate: implausible value',
      'jito current rate: no matching entry',
    ]);
  });

  it('should fail when DeFiLlama and the contract drift apart', async () => {
    // Just over each limit, above and below: index, contract rate, limit.
    for (const [i, id, rate, limit] of [
      [0, 'skySsr', 3.8, 0.25],
      [1, 'aaveV3', 2.998, 10],
      [2, 'compoundV3', 1.9695, 10],
    ] as const)
      for (const sign of [1, -1]) {
        const w = world();
        (w.pools as Pool[])[i].apyBase = rate + sign * (limit + 0.02);
        const { failed } = await run(w);
        expect(failed, `${id} ${sign}`).toHaveLength(2); // once per server
        expect(failed[0]).toMatch(new RegExp(`^${id} against its contract .*limit ${limit}$`));
      }
  });

  it('should only warn for a move the lending markets make in an hour', async () => {
    for (const i of [1, 2]) {
      const w = world();
      (w.pools as Pool[])[i].apyBase = 4.2;
      const { failed, warned } = await run(w);
      expect(failed).toEqual([]);
      expect(warned).toHaveLength(2);
      expect(warned[0]).toMatch(/points apart, limit 10$/);
    }
  });

  it('should ask again when a busy server refuses a call inside a good answer', async () => {
    const w = world();
    w.override = (url, attempt) =>
      RPC_URLS.includes(url) && attempt === 1
        ? new Response(JSON.stringify([{ jsonrpc: '2.0', id: 0, error: { code: -32005 } }]))
        : undefined;
    const { failed, warned } = await run(w);
    expect([...failed, ...warned]).toEqual([]);
  });

  it('should fail when the days of a lending or savings leg lose their base rate', async () => {
    const noBase = {
      data: history().data.map((d) => ({ ...d, apyBase: null, apyReward: 1 })),
    };
    const w = world();
    w.chart = () => noBase;
    expect((await run(w)).failed.sort()).toEqual([
      'aaveV3 past rates: days without a base rate',
      'compoundV3 past rates: days without a base rate',
      'skySsr past rates: days without a base rate',
    ]);
  });

  it('should compare the total when a source states no base', async () => {
    const w = world();
    Object.assign((w.pools as Pool[])[1], { apyBase: null, apyReward: 0 });
    expect((await run(w)).failed).toEqual([]);
  });

  it('should not ring for one lost request', async () => {
    const w = world();
    w.override = (url, attempt) =>
      attempt === 1 && !RPC_URLS.includes(url) ? new Response('', { status: 503 }) : undefined;
    const { failed, warned, waits } = await run(w);
    expect([...failed, ...warned]).toEqual([]);
    expect(new Set(waits)).toEqual(new Set([10_000]));
  });

  it('should warn for one public server down, and fail when both are', async () => {
    const w = world();
    w.override = (url) => (url === RPC_URLS[0] ? new Response('', { status: 429 }) : undefined);
    const one = await run(w);
    expect(one.failed).toEqual([]);
    expect(one.warned).toEqual(['Contracts via arbitrum-one-rpc.publicnode.com: answered 429']);

    w.override = (url) => (RPC_URLS.includes(url) ? new Response('', { status: 429 }) : undefined);
    expect((await run(w)).failed).toEqual([
      'Contracts: no public server answered: the second source is down',
    ]);
  });

  it('should refuse a server on another network, and an impossible contract rate', async () => {
    const other = world();
    other.chainId = '0x1';
    expect((await run(other)).warned[0]).toMatch(/the server is on another network$/);
    const zero = world();
    zero.sky = 10n ** 27n; // a growth factor of exactly 1: no interest at all
    expect((await run(zero)).warned[0]).toMatch(/skySsr: implausible rate$/);
  });

  it('should never print a rate', async () => {
    const w = world();
    const text = report((await run(w)).results);
    for (const p of w.pools as Pool[]) expect(text).not.toContain(String(p.apy));
    expect(text).not.toMatch(/2\.99|1\.96|3\.80/);
    expect(text).toContain('points apart');
  });
});

describe('RATE-SOURCE-1: the alarm itself', () => {
  /** Run the real script in its own process, with every address answered by `response`. */
  const alarm = (response: string) =>
    spawnSync(
      process.execPath,
      [
        '--import',
        `data:text/javascript,${encodeURIComponent(
          `globalThis.fetch = async () => ${response}; globalThis.setTimeout = (f) => queueMicrotask(f);`
        )}`,
        resolve(__dirname, '../../../scripts/rate-sources/check.mjs'),
      ],
      { encoding: 'utf8', env: { ...process.env, GITHUB_STEP_SUMMARY: '' } }
    );

  it('should end the run red, name each source and say what to do', () => {
    const r = alarm(`new Response('', { status: 410 })`);
    expect(r.status).toBe(1);
    expect(r.stdout).toContain('| FAIL | DeFiLlama current rates | answered 410 |');
    expect(r.stdout).toContain('::error::DeFiLlama current rates: answered 410');
    expect(r.stdout).toContain('What to do: re-run once.');
  });

  it('should not let a source write into the public log', () => {
    const r = alarm(`new Response('x\\n::error::pwned')`);
    expect(r.status).toBe(1);
    expect(r.stdout).not.toContain('pwned');
    const closing = report([{ level: 'FAIL', what: 'a|b', detail: 'x\n::error::y%0A' }]);
    expect(closing.split('\n')).toHaveLength(3);
    expect(closing).toContain('| FAIL | a b | x ::error::y 0A |');
  });
});

describe('RATE-SOURCE-1: the workflow', () => {
  const root = resolve(__dirname, '../../../../..');
  const workflow = readFileSync(
    resolve(root, '.github/workflows/practice-rate-sources.yml'),
    'utf8'
  );

  it('should run this check every day, read-only and without a secret', () => {
    expect(workflow).toMatch(/- cron: '\d+ \d+ \* \* \*'/);
    expect(workflow).toMatch(/run: node apps\/sandbox\/scripts\/rate-sources\/check\.mjs$/m);
    expect(workflow).toMatch(/permissions:\n {2}contents: read\n\n/);
    expect(workflow).not.toMatch(/secrets\.|continue-on-error|pull_request/);
  });
});

describe('the check watches what the app reads', () => {
  it('should ask the same servers for the same contract calls', async () => {
    expect(RPC_URLS).toEqual([...ARBITRUM_SERVERS]);
    const { marketUpstream } = await import('@/test/marketUpstream');
    type Asked = { method: string; params: [{ to: string; data: string }, string] };
    const record = (into: Set<string>) =>
      vi.fn(async (input: unknown, init?: RequestInit) => {
        if (!RPC_URLS.includes(String(input))) return new Response('', { status: 503 });
        const body = JSON.parse(String(init?.body)) as Asked | Asked[];
        for (const c of [body].flat())
          if (c.method === 'eth_call')
            into.add(`${c.params[0].to}|${c.params[0].data}|${c.params[1]}`);
        return marketUpstream(String(input), NOW, JSON.stringify([body].flat()));
      }) as unknown as typeof fetch;
    vi.useFakeTimers({ toFake: ['Date'], now: NOW });
    const app = new Set<string>();
    const check = new Set<string>();
    await new ArbitrumContractRates(record(app)).observeCurrent(
      ['aaveV3', 'compoundV3', 'skySsr'],
      1000
    );
    vi.useRealTimers();
    await checkRateSources({ fetch: record(check), sleep: async () => {}, now: () => NOW });
    expect(app.size).toBe(5);
    expect([...check].sort()).toEqual([...app].sort());
  });

  it("should warn before the app stops using Sky's rate for its age", async () => {
    const about = async (skyDays: number | null) =>
      (await run({ ...world(), skyDays })).results.filter((r) => r.what.startsWith('Sky rate on'));
    expect(await about(9)).toEqual([]);
    expect(await about(11)).toEqual([
      expect.objectContaining({ level: 'WARN', detail: expect.stringContaining('11 days ago') }),
    ]);
    // Once the app has stopped using it, or cannot, the owner gets the email.
    expect(SKY_MAX_DAYS * DAY).toBe(MAX_SKY_AGE_MS);
    for (const days of [15, -1, null])
      expect(await about(days), String(days)).toEqual([expect.objectContaining({ level: 'FAIL' })]);
  });

  it('should judge the newest date the servers give, and keep the other rates without one', async () => {
    const w = world();
    w.skyDays = null;
    const { failed } = await run(w);
    expect(failed).toEqual(['Sky rate on Arbitrum: no readable date']);
    const two = world();
    two.skyDaysAt = (url) => (url === RPC_URLS[0] ? 20 : 2);
    expect((await run(two)).failed).toEqual([]);
  });
});
