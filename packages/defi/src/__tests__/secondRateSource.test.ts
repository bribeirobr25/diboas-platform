/**
 * THE SECOND SOURCE OF CURRENT RATES (`5.1135`): the contracts on Arbitrum.
 *
 * REQUIREMENT: when DeFiLlama does not answer, Sky, Aave and Compound keep a true, live rate
 * from their own contracts; a wrong, old or foreign answer is never served as a rate; and the
 * reference values appear only after every live source has failed.
 *
 * Each case runs on fresh module state (caches and health are module-level). The contract
 * answers were recorded on 2026-12-22. No test here reaches the network.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ProtocolId } from '../types';

const NOW = Date.parse('2026-12-22T22:14:00.000Z');
const RHO = 0x6b22929f;
const THREE: ProtocolId[] = ['aaveV3', 'compoundV3', 'skySsr'];

const w = (n: bigint) => n.toString(16).padStart(64, '0');
const RECORDED: Record<string, unknown> = {
  chain: '0xa4b1',
  // getReserveData: 15 words; the rate suppliers earn is the third.
  '0x35ea6a75': `0x${w(1n)}${w(0x3d7ddf279d9e362dbad144dn)}${w(0x1928f87a2acc142eced12cn)}${w(0x40fdcb5241698852879e9b1n)}${w(0x21a1b0e6ea6241db937347n)}${w(0n).repeat(10)}`,
  '0x7eb71131': `0x${w(0x797a94a060fb186n)}`,
  '0xd955759d': `0x${w(0x2539a2f7n)}`,
  '0x5e37e811': `0x${w(0x33b2e3cb03a167c715dfc4fn)}`,
  '0xb4c7ec78': `0x${w(BigInt(RHO))}`,
};
const [FIRST, SECOND] = ['https://arbitrum-one-rpc.publicnode.com', 'https://arb1.arbitrum.io/rpc'];
const LLAMA = 'https://yields.llama.fi/pools';

type Server = Record<string, unknown> | 'down' | 'hang' | 'not a batch';
interface World {
  llama?: 'down' | 'hang' | { [K in 'aaveV3' | 'compoundV3' | 'skySsr']?: number };
  first?: Server;
  second?: Server;
}
const POOL = {
  aaveV3: ['aave-v3', 'USDC'],
  compoundV3: ['compound-v3', 'USDC'],
  skySsr: ['sky-lending', 'SUSDS'],
} as const;

function world({ llama = 'down', first = RECORDED, second = 'down' }: World) {
  const calls: { url: string; data: string[] }[] = [];
  const hang = (signal?: AbortSignal | null) =>
    new Promise<Response>((_, reject) => {
      signal?.addEventListener('abort', () => reject(signal.reason));
    });
  const impl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url === LLAMA) {
      calls.push({ url, data: [] });
      if (llama === 'hang') return hang(init?.signal);
      if (llama === 'down') return new Response('', { status: 503 });
      const data = Object.entries(llama).map(([id, apy]) => {
        const [project, symbol] = POOL[id as keyof typeof POOL];
        return { pool: id, project, symbol, chain: 'Arbitrum', apy, apyBase: apy, tvlUsd: 1e9 };
      });
      return new Response(JSON.stringify({ data }));
    }
    const server = url === FIRST ? first : url === SECOND ? second : null;
    if (server === null) throw new Error(`unknown address ${url}`);
    const asked = JSON.parse(String(init?.body)) as {
      id: number;
      method: string;
      params: { data: string }[];
    }[];
    calls.push({ url, data: asked.map((a) => a.params[0]?.data ?? a.method) });
    if (server === 'hang') return hang(init?.signal);
    if (server === 'not a batch') return new Response(JSON.stringify({ error: { code: -32600 } }));
    const down = server === 'down';
    const known = down ? RECORDED : server;
    const answers = asked.map((a) => {
      const key = a.method === 'eth_chainId' ? 'chain' : a.params[0].data.slice(0, 10);
      return known[key] !== undefined
        ? { jsonrpc: '2.0', id: a.id, result: known[key] }
        : { jsonrpc: '2.0', id: a.id, error: { code: 3, message: 'execution reverted' } };
    });
    // Servers may answer a batch in any order.
    // A refusing server may still send a body that reads like an answer.
    return new Response(JSON.stringify(answers.reverse()), { status: down ? 429 : 200 });
  }) as typeof fetch;
  return { impl, calls, asked: (url: string) => calls.filter((c) => c.url === url).length };
}

async function load() {
  vi.resetModules();
  const [contracts, current, llama, health, events, fixtures] = await Promise.all([
    import('../providers/arbitrumContracts'),
    import('../providers/currentRates'),
    import('../providers/defillama'),
    import('../sourceHealth'),
    import('../evidenceObservability'),
    import('../fixtures'),
  ]);
  return { ...contracts, ...current, ...llama, ...health, ...events, ...fixtures };
}
type Modules = Awaited<ReturnType<typeof load>>;

function provider(m: Modules, impl: typeof fetch, disabled?: ReadonlySet<string>, limit?: number) {
  const llama = new m.DefiLlamaApyProvider(impl, undefined, disabled);
  const contracts = new m.ArbitrumContractRates(impl, disabled);
  return new m.MultiSourceApyProvider([llama, contracts], llama, disabled, limit);
}
const said = (apys: { protocolId: string; stamp: { source: string } }[]) =>
  Object.fromEntries(apys.map((a) => [a.protocolId, a.stamp.source]));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: NOW });
});
afterEach(() => {
  vi.useRealTimers();
});

describe('the contracts, read from real recorded answers', () => {
  it('should give the three rates, on the same basis as DeFiLlama', async () => {
    const m = await load();
    const { impl, calls } = world({});
    const got = await new m.ArbitrumContractRates(impl).observeCurrent(THREE, 1000);
    const rate = (id: ProtocolId) => (got.get(id) as { apyPercent: number }).apyPercent;
    expect(rate('aaveV3')).toBeCloseTo(3.0418, 3); // simple
    expect(rate('compoundV3')).toBeCloseTo(1.9695, 4); // simple; DeFiLlama said 1.96949
    expect(rate('skySsr')).toBeCloseTo(3.8, 6); // compounded; DeFiLlama said 3.8
    // One batch of five, then Compound's rate at the utilization the batch returned.
    expect(calls.map((c) => c.data.length)).toEqual([5, 1]);
    expect(calls[1].data[0]).toBe(`0xd955759d${w(0x797a94a060fb186n)}`);
  });

  it('should stamp an observation, with the time asked and the source time where there is one', async () => {
    const m = await load();
    const got = await new m.ArbitrumContractRates(world({}).impl).observeCurrent(THREE, 1000);
    const stamp = (id: ProtocolId) => (got.get(id) as { stamp: unknown }).stamp;
    const common = {
      source: 'arbitrum',
      origin: 'OBSERVED',
      asOf: new Date(NOW).toISOString(),
      fallbackUsed: false,
      fixtureVersion: null,
    };
    expect(stamp('aaveV3')).toMatchObject({ ...common, observedAt: null });
    expect(stamp('skySsr')).toMatchObject({
      ...common,
      observedAt: new Date(RHO * 1000).toISOString(),
    });
  });

  it('should ask nothing for legs it cannot read, and nothing when switched off', async () => {
    const m = await load();
    const { impl, calls } = world({});
    const other = await new m.ArbitrumContractRates(impl).observeCurrent(
      ['jito', 'jupiterJlp'],
      1000
    );
    const off = await new m.ArbitrumContractRates(impl, new Set(['arbitrum'])).observeCurrent(
      THREE,
      1000
    );
    expect([other.size, off.size, calls.length]).toEqual([0, 0, 0]);
  });
});

describe('a wrong answer is refused, never served', () => {
  const EVERY = THREE;
  const cases: [string, Record<string, unknown>, ProtocolId[]][] = [
    ['another network', { chain: '0x1' }, EVERY],
    ['no network named', { chain: undefined }, EVERY],
    ['Aave: an empty answer (no contract there)', { '0x35ea6a75': '0x' }, ['aaveV3']],
    ['Aave: a refused call', { '0x35ea6a75': undefined }, ['aaveV3']],
    ['Aave: too few words', { '0x35ea6a75': `0x${w(1n)}${w(2n)}` }, ['aaveV3']],
    ['Aave: a broken word', { '0x35ea6a75': `${RECORDED['0x35ea6a75']}ab` }, ['aaveV3']],
    ['Aave: a number, not text', { '0x35ea6a75': 7 }, ['aaveV3']],
    ['Aave: zero', { '0x35ea6a75': `0x${w(0n).repeat(15)}` }, ['aaveV3']],
    ['Aave: above the ceiling', { '0x35ea6a75': `0x${w(10n ** 29n).repeat(15)}` }, ['aaveV3']],
    ['Compound: no utilization', { '0x7eb71131': '0x' }, ['compoundV3']],
    ['Compound: zero', { '0xd955759d': `0x${w(0n)}` }, ['compoundV3']],
    ['Compound: above the ceiling', { '0xd955759d': `0x${w(10n ** 18n)}` }, ['compoundV3']],
    ['Sky: no growth', { '0x5e37e811': `0x${w(10n ** 27n)}` }, ['skySsr']],
    ['Sky: zero', { '0x5e37e811': `0x${w(0n)}` }, ['skySsr']],
    ['Sky: beyond any number', { '0x5e37e811': `0x${w(2n * 10n ** 27n)}` }, ['skySsr']],
    ['Sky: no date', { '0xb4c7ec78': undefined }, ['skySsr']],
    ['Sky: 31 days old', { '0xb4c7ec78': `0x${w(BigInt(NOW / 1000 - 31 * 86_400))}` }, ['skySsr']],
    ['Sky: from the future', { '0xb4c7ec78': `0x${w(BigInt(NOW / 1000 + 7200))}` }, ['skySsr']],
  ];
  it.each(cases)('%s', async (_, change, refused) => {
    const m = await load();
    const { impl } = world({ first: { ...RECORDED, ...change } });
    const got = await new m.ArbitrumContractRates(impl).observeCurrent(THREE, 1000);
    for (const leg of THREE) {
      if (refused.includes(leg)) expect(got.get(leg), leg).toBe('FETCH_FAILED');
      else expect(got.get(leg), leg).toMatchObject({ protocolId: leg });
    }
    expect(m.sourceHealth('arbitrum').lastOutcome).toBe(refused === EVERY ? 'FAILURE' : 'SUCCESS');
  });

  it('should accept a Sky rate 29 days old: it changes only when Sky votes', async () => {
    const m = await load();
    const rho = `0x${w(BigInt(NOW / 1000 - 29 * 86_400))}`;
    const { impl } = world({ first: { ...RECORDED, '0xb4c7ec78': rho } });
    const got = await new m.ArbitrumContractRates(impl).observeCurrent(['skySsr'], 1000);
    expect(got.get('skySsr')).toMatchObject({ protocolId: 'skySsr' });
  });
});

describe('the two servers', () => {
  it.each(['down', 'hang', 'not a batch', { ...RECORDED, chain: '0x1' }] as Server[])(
    'should use the second server when the first is of no use (%j)',
    async (first) => {
      const m = await load();
      const w2 = world({ first, second: RECORDED });
      const got = await new m.ArbitrumContractRates(w2.impl).observeCurrent(THREE, 200);
      for (const leg of THREE) expect(got.get(leg)).toMatchObject({ protocolId: leg });
      expect(w2.asked(FIRST)).toBe(1);
    }
  );

  it('should leave the second server time when the first hangs', async () => {
    vi.useRealTimers();
    const m = await load();
    const now = `0x${w(BigInt(Math.floor(Date.now() / 1000)))}`;
    const w2 = world({ first: 'hang', second: { ...RECORDED, '0xb4c7ec78': now } });
    const started = performance.now();
    const got = await new m.ArbitrumContractRates(w2.impl).observeCurrent(THREE, 1000);
    expect(performance.now() - started).toBeLessThan(900);
    for (const leg of THREE) expect(got.get(leg)).toMatchObject({ protocolId: leg });
  });

  it('should ask the second server only for what is missing, and keep what the first said', async () => {
    const m = await load();
    const w2 = world({
      first: { ...RECORDED, '0xd955759d': undefined },
      second: { ...RECORDED, '0x35ea6a75': `0x${w(5n * 10n ** 25n).repeat(15)}` },
    });
    const got = await new m.ArbitrumContractRates(w2.impl).observeCurrent(THREE, 1000);
    expect((got.get('aaveV3') as { apyPercent: number }).apyPercent).toBeCloseTo(3.0418, 3);
    expect(got.get('compoundV3')).toMatchObject({ protocolId: 'compoundV3' });
  });

  it('should not ask the second server when the first answered everything', async () => {
    const m = await load();
    const w2 = world({ second: RECORDED });
    await new m.ArbitrumContractRates(w2.impl).observeCurrent(THREE, 1000);
    expect(w2.asked(SECOND)).toBe(0);
  });
});

describe('the order: DeFiLlama, then the contracts, then the reference values', () => {
  it('should leave the contracts alone while DeFiLlama answers for the three', async () => {
    const m = await load();
    const w2 = world({ llama: { aaveV3: 3, compoundV3: 2, skySsr: 4 } });
    const apys = await provider(m, w2.impl).getCurrentApys(THREE);
    expect(said(apys)).toEqual({
      aaveV3: 'defillama',
      compoundV3: 'defillama',
      skySsr: 'defillama',
    });
    expect(w2.asked(FIRST)).toBe(0);
  });

  it('should fill only the leg DeFiLlama lacks, in the order asked', async () => {
    const m = await load();
    const w2 = world({ llama: { aaveV3: 3, skySsr: 4 } });
    const apys = await provider(m, w2.impl).getCurrentApys(THREE);
    expect(apys.map((a) => [a.protocolId, a.stamp.source])).toEqual([
      ['aaveV3', 'defillama'],
      ['compoundV3', 'arbitrum'],
      ['skySsr', 'defillama'],
    ]);
  });

  it('should replace a DeFiLlama rate outside the limits with the contract, not the reference', async () => {
    const m = await load();
    const w2 = world({ llama: { aaveV3: 54_000, compoundV3: 2, skySsr: 4 } });
    const apys = await provider(m, w2.impl).getCurrentApys(THREE);
    expect(apys[0].stamp.source).toBe('arbitrum');
    expect(apys[0].apyPercent).toBeCloseTo(3.0418, 3);
  });

  it('should serve the reference values only after both failed, with the first reason', async () => {
    const m = await load();
    const apys = await provider(m, world({ first: 'down' }).impl).getCurrentApys(THREE);
    for (const a of apys) expect(a.stamp).toEqual(m.FIXTURE_STAMP);
    expect(m.evidenceEvents().map((e) => [e.source, e.leg, e.outcome, e.reason])).toEqual(
      THREE.map((leg) => ['defillama', leg, 'SERVED_FALLBACK', 'FETCH_FAILED'])
    );
  });

  it('should record why the preferred source did not answer, not why the last one did not', async () => {
    const m = await load();
    const w2 = world({ llama: { aaveV3: 54_000 }, first: 'down' });
    await provider(m, w2.impl).getCurrentApys(['aaveV3']);
    expect(m.evidenceEvents().map((e) => e.reason)).toEqual(['ABOVE_MAXIMUM']);
  });

  it('should omit the legs when both failed and no reference value is allowed', async () => {
    const m = await load();
    const p = provider(m, world({ first: 'down' }).impl, new Set(['fixture']));
    expect(await p.getCurrentApys(THREE)).toEqual([]);
  });

  it('should keep the reference value for a leg no live source knows', async () => {
    const m = await load();
    const apys = await provider(m, world({}).impl).getCurrentApys(['jupiterJlp', 'skySsr']);
    expect(said(apys)).toEqual({ jupiterJlp: 'fixture', skySsr: 'arbitrum' });
  });
});

describe('one shared limit, a cache, and a short memory of failures', () => {
  it.each([
    ['DeFiLlama hangs', { llama: 'hang' }, 'arbitrum'],
    ['everything hangs', { llama: 'hang', first: 'hang', second: 'hang' }, 'fixture'],
  ] as [string, World, string][])(
    'should answer within the limit when %s',
    async (_, how, source) => {
      vi.useRealTimers();
      const m = await load();
      const fresh = { ...RECORDED, '0xb4c7ec78': `0x${w(BigInt(Math.floor(Date.now() / 1000)))}` };
      const w2 = world({ first: fresh, ...how });
      const started = performance.now();
      const apys = await provider(m, w2.impl, undefined, 400).getCurrentApys(THREE);
      expect(performance.now() - started).toBeLessThan(700);
      for (const a of apys) expect(a.stamp.source).toBe(source);
    }
  );

  it('should read the contracts once in six hours, and keep the time they were read', async () => {
    const m = await load();
    const w2 = world({});
    const p = provider(m, w2.impl);
    await p.getCurrentApys(THREE);
    vi.setSystemTime(NOW + 5 * 3_600_000);
    const later = await p.getCurrentApys(THREE);
    expect(w2.asked(FIRST)).toBe(2); // the batch and Compound's follow-up, once
    for (const a of later) expect(a.stamp.asOf).toBe(new Date(NOW).toISOString());
    vi.setSystemTime(NOW + 7 * 3_600_000);
    await p.getCurrentApys(THREE);
    expect(w2.asked(FIRST)).toBe(4);
  });

  it('should ask a source that failed again only after a minute', async () => {
    const m = await load();
    const w2 = world({ first: 'down' });
    const p = provider(m, w2.impl);
    await p.getCurrentApys(THREE);
    vi.setSystemTime(NOW + 59_000);
    await p.getCurrentApys(THREE);
    expect([w2.asked(LLAMA), w2.asked(FIRST), w2.asked(SECOND)]).toEqual([1, 1, 1]);
    vi.setSystemTime(NOW + 61_000);
    await p.getCurrentApys(THREE);
    expect([w2.asked(LLAMA), w2.asked(FIRST), w2.asked(SECOND)]).toEqual([2, 2, 2]);
  });

  it('should not pause a source that answered but lacked a leg', async () => {
    const m = await load();
    const w2 = world({ llama: { aaveV3: 3 }, first: 'down' });
    const p = provider(m, w2.impl);
    await p.getCurrentApys(['skySsr']);
    expect(said(await p.getCurrentApys(['aaveV3']))).toEqual({ aaveV3: 'defillama' });
  });

  it('should send one request for two visitors at the same moment', async () => {
    const m = await load();
    const w2 = world({});
    const contracts = new m.ArbitrumContractRates(w2.impl);
    await Promise.all([
      contracts.observeCurrent(THREE, 1000),
      contracts.observeCurrent(THREE, 1000),
    ]);
    expect(w2.asked(FIRST)).toBe(2);
  });
});
