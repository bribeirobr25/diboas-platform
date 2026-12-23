/**
 * THE READS FOR PRACTICE'S OWN COPY OF PAST RATES (`5.1135`, batch 3).
 *
 * REQUIREMENT: what is stored was asked for now. Never a cached value (one from before midnight
 * would become the finished day's), never a reference value; what cannot be read is absent, and
 * a switched-off source is not asked at all. No test here reaches the network.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ProtocolId } from '../types';

const ALL: ProtocolId[] = ['aaveV3', 'compoundV3', 'skySsr'];
const POOLS = [
  ['aave-v3', 'USDC'],
  ['compound-v3', 'USDC'],
  ['sky-lending', 'SUSDS'],
].map(([project, symbol]) => ({
  pool: project,
  project,
  symbol,
  chain: 'Arbitrum',
  apy: 4,
  apyBase: 4,
  tvlUsd: 1,
}));
const word = (n: bigint) => n.toString(16).padStart(64, '0');

/** The aggregator and one contract server; `apy` is what every chart says at the moment. */
function world() {
  const w = { apy: 3, poolsDown: false, noPool: '', chartDown: '', aave: 3n, onChart: () => {} };
  const impl = vi.fn(async (input: unknown, init?: RequestInit) => {
    const url = String(input);
    if (url.endsWith('/pools'))
      return w.poolsDown
        ? new Response('', { status: 410 })
        : new Response(JSON.stringify({ data: POOLS.filter((p) => p.project !== w.noPool) }));
    if (url.includes('/chart/')) {
      w.onChart();
      return url.endsWith(w.chartDown || '-')
        ? new Response('', { status: 503 })
        : new Response(
            JSON.stringify({ data: [{ timestamp: '2026-12-22T23:01:00Z', apy: w.apy }] })
          );
    }
    const calls = JSON.parse(String(init?.body)) as { id: number; method: string }[];
    const answer = (c: (typeof calls)[number], i: number) => {
      if (c.method === 'eth_chainId') return '0xa4b1';
      if (c.method === 'eth_getBlockByNumber')
        return { timestamp: `0x${Math.floor(Date.now() / 1000).toString(16)}` };
      // Aave only; the other contracts refuse.
      return i === 2 ? `0x${word(0n)}${word(0n)}${word(w.aave * 10n ** 25n)}` : undefined;
    };
    return new Response(JSON.stringify(calls.map((c, i) => ({ id: c.id, result: answer(c, i) }))));
  });
  return { w, fetch: impl as unknown as typeof fetch, impl };
}

describe('the reads for our own copy', () => {
  beforeEach(() => vi.resetModules());

  it('should ask DeFiLlama again although the app still remembers its answer', async () => {
    const { DefiLlamaApyProvider } = await import('../providers/defillama');
    const { w, fetch } = world();
    const provider = new DefiLlamaApyProvider(fetch);
    await provider.getApyHistory('aaveV3', 1);
    w.apy = 5;
    const before = new Date().toISOString();
    const read = await provider.readPastRatesNow(ALL);
    expect([...read.keys()].sort()).toEqual(ALL);
    expect(read.get('aaveV3')?.points).toEqual([
      { date: '2026-12-22', apyPercent: 5, apyBasePercent: 5 },
    ]);
    expect(Date.parse(read.get('aaveV3')?.readAt ?? '')).toBeGreaterThanOrEqual(Date.parse(before));
    // The app's own memory is untouched.
    expect((await provider.getApyHistory('aaveV3', 1))?.points[0].apyPercent).toBe(3);
  });

  it('should date an answer by when it was asked, so one that crosses midnight is not final', async () => {
    const { DefiLlamaApyProvider } = await import('../providers/defillama');
    const { w, fetch } = world();
    vi.useFakeTimers({ toFake: ['Date'], now: Date.parse('2026-12-22T23:59:59Z') });
    w.onChart = () => vi.setSystemTime(Date.parse('2026-12-23T00:00:05Z'));
    const read = await new DefiLlamaApyProvider(fetch).readPastRatesNow(['aaveV3']);
    vi.useRealTimers();
    expect(read.get('aaveV3')?.readAt).toBe('2026-12-22T23:59:59.000Z');
  });

  it('should leave out what DeFiLlama cannot give, never a reference value', async () => {
    const { DefiLlamaApyProvider } = await import('../providers/defillama');
    const { w, fetch } = world();
    const provider = new DefiLlamaApyProvider(fetch);
    w.noPool = 'aave-v3';
    w.chartDown = 'compound-v3';
    expect([...(await provider.readPastRatesNow(ALL)).keys()]).toEqual(['skySsr']);
    w.poolsDown = true;
    expect((await provider.readPastRatesNow(ALL)).size).toBe(0);
  });

  it('should read the contracts again although the app still remembers their rate', async () => {
    const { ArbitrumContractRates } = await import('../providers/arbitrumContracts');
    const { w, fetch } = world();
    const contracts = new ArbitrumContractRates(fetch);
    await contracts.observeCurrent(['aaveV3'], 1_000);
    w.aave = 5n;
    const rates = await contracts.readNow();
    expect(Object.keys(rates)).toEqual(['aaveV3']);
    expect(rates.aaveV3?.percent).toBeCloseTo(5, 6);
  });

  it('should not ask a switched-off source at all', async () => {
    const { DefiLlamaApyProvider } = await import('../providers/defillama');
    const { ArbitrumContractRates } = await import('../providers/arbitrumContracts');
    const { fetch, impl } = world();
    const off = new Set(['defillama', 'arbitrum']);
    const llama = new DefiLlamaApyProvider(fetch, undefined, off);
    expect((await llama.readPastRatesNow(ALL)).size).toBe(0);
    expect(await new ArbitrumContractRates(fetch, off).readNow()).toEqual({});
    expect(impl).not.toHaveBeenCalled();
  });
});
