/**
 * The market UPSTREAMS, faked at the network boundary — DeFiLlama and CoinGecko answers in
 * their real wire shapes, deterministic, with no request ever leaving the process.
 *
 * ⛑ `5.578` (2026-10-20): `route.test.ts` and `rateLimit.test.ts` drove the REAL factory
 * with nothing faked below it, so every run sent 11 live requests to `yields.llama.fi` and
 * `api.coingecko.com` (measured with a fetch probe; up to 4.6 s each). Under load or a slow
 * upstream they timed out, a timed-out test left its scheduled `after()` work behind for the
 * next one, and every CI run spent the providers' public rate limits. Only the network is
 * faked here: the route, the factory, the adapters and their parsing still run for real.
 *
 * An unknown URL answers 404 and is remembered in `unknownUpstreams`, so a test can fail on it:
 * with a second source and reference values behind it, a 404 alone would pass unseen.
 */
import { ARBITRUM_SERVERS } from '@diboas/defi';

export const unknownUpstreams: string[] = [];

const hex = (n: bigint) => n.toString(16).padStart(64, '0');
/** What the contracts answered on 2026-12-22, by the first four bytes of the call. */
const CONTRACT_ANSWERS: Record<string, string> = {
  '0x35ea6a75': `0x${hex(0n)}${hex(0n)}${hex(0x1928f87a2acc142eced12cn)}`,
  '0x7eb71131': `0x${hex(0x797a94a060fb186n)}`,
  '0xd955759d': `0x${hex(0x2539a2f7n)}`,
  '0x5e37e811': `0x${hex(0x33b2e3cb03a167c715dfc4fn)}`,
};

/** One batched answer of an Arbitrum server. Sky's rate reached the network a week before `now`. */
function contractsAnswer(body: string, now: number): Response {
  const calls = JSON.parse(body) as { id: number; method: string; params: { data: string }[] }[];
  const answer = (c: (typeof calls)[number]) => {
    if (c.method === 'eth_chainId') return '0xa4b1';
    if (c.method === 'eth_getBlockByNumber')
      return { timestamp: `0x${Math.floor(now / 1000).toString(16)}` };
    const selector = c.params[0].data.slice(0, 10);
    if (selector === '0xb4c7ec78') return `0x${hex(BigInt(Math.floor((now - 7 * DAY) / 1000)))}`;
    return CONTRACT_ANSWERS[selector];
  };
  return new Response(
    JSON.stringify(calls.map((c) => ({ jsonrpc: '2.0', id: c.id, result: answer(c) })))
  );
}

const DAY = 86_400_000;

const POOLS = [
  ['sky-lending', 'SUSDS', 'Arbitrum'],
  ['aave-v3', 'USDC', 'Arbitrum'],
  ['compound-v3', 'USDC', 'Arbitrum'],
  ['sanctum-infinity', 'INF', 'Solana'],
  ['jupiter-perpetual-exchange', 'JLP', 'Solana'],
  ['jito-liquid-staking', 'JITOSOL', 'Solana'],
].map(([project, symbol, chain], i) => ({
  pool: `pool-${i}`,
  project,
  symbol,
  chain,
  apy: 4 + i / 10,
  apyBase: 4 + i / 10,
  apyReward: 0,
  tvlUsd: 1_000_000 + i,
}));

/** One upstream answer for `url`, with day-series ending at `now` (epoch ms). */
export function marketUpstream(url: string, now: number, body?: unknown): Response {
  if ((ARBITRUM_SERVERS as readonly string[]).includes(url))
    return contractsAnswer(String(body), now);
  const daysBack = (n: number) => Array.from({ length: n }, (_, i) => now - (n - 1 - i) * DAY);
  const json = (b: unknown) => new Response(JSON.stringify(b), { status: 200 });
  if (url === 'https://yields.llama.fi/pools') return json({ status: 'success', data: POOLS });
  if (url.startsWith('https://yields.llama.fi/chart/'))
    return json({
      // PR 2 (P3 §2): 400 days with a base split, so the rate ranges have a full year to read.
      data: daysBack(400).map((t, i) => ({
        timestamp: new Date(t).toISOString(),
        apy: 5,
        apyBase: 4.5 + (i % 30) / 100,
        apyReward: 0.5,
      })),
    });
  if (url.includes('/simple/price'))
    return json(
      Object.fromEntries(
        ['bitcoin', 'ethereum', 'solana', 'sui', 'usd-coin', 'tether-gold'].map((id) => [
          id,
          { usd: id === 'usd-coin' ? 1 : 100, brl: 5.4, eur: 0.86 },
        ])
      )
    );
  if (url.includes('/market_chart')) return json({ prices: daysBack(366).map((t) => [t, 150]) });
  unknownUpstreams.push(url);
  return new Response('not found', { status: 404 });
}
