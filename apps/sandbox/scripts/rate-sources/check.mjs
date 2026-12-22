#!/usr/bin/env node
/**
 * RATE-SOURCE-1 · do the free addresses Practice reads its interest rates from still work?
 * (register 5.1135, batch 1)
 *
 * WHY: DeFiLlama marks the two addresses Practice uses as closing soon, without a date. The app
 * answers a dead source with its reference rates, so nobody would notice. This read-only check
 * runs daily outside the app (`practice-rate-sources.yml`); a failed run emails the owner.
 *
 * It reads each address the way the app does, and compares DeFiLlama with the protocols' own
 * contracts (the planned second source). It uses the app's selection rules, copied here because
 * the workflow installs nothing; `rateSourceCheck.test.ts` fails when the copy drifts.
 *
 * ⚑ It prints DIFFERENCES, never the rates: run logs of this repository are public and
 * DeFiLlama's figures are not ours to publish again.
 *
 *   node apps/sandbox/scripts/rate-sources/check.mjs
 * Exits 1 when something the app needs is broken, 0 otherwise (warnings included).
 */
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

export const POOLS_URL = 'https://yields.llama.fi/pools';
export const CHART_URL = 'https://yields.llama.fi/chart/';
export const PROTOCOLS_URL = 'https://api.llama.fi/protocols';
/** Public Arbitrum servers without a key, in the order the app is planned to ask them. */
export const RPC_URLS = ['https://arbitrum-one-rpc.publicnode.com', 'https://arb1.arbitrum.io/rpc'];
const ARBITRUM_CHAIN_ID = 42161;

/**
 * The legs with a live DeFiLlama rate. JLP is absent on purpose: DeFiLlama has no rate for it.
 * `limit`: how many percentage points DeFiLlama and the contract may differ. Aave and Compound
 * move with demand between DeFiLlama's hourly readings; Sky's rate changes only by a vote.
 */
export const LEGS = {
  skySsr: {
    projects: ['sky-lending', 'sky', 'makerdao', 'spark'],
    symbol: 'SUSDS',
    chain: 'Arbitrum',
    limit: 0.25,
  },
  aaveV3: { projects: ['aave-v3'], symbol: 'USDC', chain: 'Arbitrum', limit: 1 },
  compoundV3: { projects: ['compound-v3'], symbol: 'USDC', chain: 'Arbitrum', limit: 1 },
  sanctumInf: {
    projects: ['sanctum-infinity', 'sanctum', 'sanctum-validator-lsts'],
    symbol: 'INF',
    chain: 'Solana',
  },
  jito: { projects: ['jito-liquid-staking', 'jito'], symbol: 'JITOSOL', chain: 'Solana' },
};

/** Above this a rate is a defect, not a market. Tighter than the app's bound: this only warns us. */
export const MAX_PLAUSIBLE_PERCENT = 50;
/** The projection reads at most 366 days, and one missing day in them refuses the whole series. */
export const HISTORY_DAYS = 366;
/** The youngest pool had 307 days on 2026-12-22 and grows daily: fewer means lost history. */
export const MIN_HISTORY_DAYS = 300;
/** The newest daily point may be this old before the history counts as stopped. */
const MAX_HISTORY_AGE_DAYS = 2;

const YEAR_SECONDS = 31_536_000;
const DAY_MS = 86_400_000;

const isNumber = (v) => typeof v === 'number' && Number.isFinite(v);
const plausible = (v) => isNumber(v) && v > 0 && v <= MAX_PLAUSIBLE_PERCENT;

/** The pool the app would use for a leg: right project, symbol and network, highest TVL. */
export function pickPool(pools, leg) {
  const tvl = (p) => (isNumber(p.tvlUsd) ? p.tvlUsd : 0);
  return (
    pools
      .filter(
        (p) =>
          p !== null &&
          typeof p === 'object' &&
          leg.projects.includes(p.project) &&
          p.chain === leg.chain &&
          typeof p.symbol === 'string' &&
          p.symbol.trim().toUpperCase() === leg.symbol &&
          isNumber(p.apy) &&
          p.apy > 0
      )
      .sort((a, b) => tvl(b) - tvl(a))[0] ?? null
  );
}

/** What is wrong with a daily history, or `null`. Same rules as the app: real, unbroken days. */
export function historyProblem(body, now) {
  if (!Array.isArray(body?.data)) return 'unexpected shape';
  const points = body.data.filter((d) => isNumber(d?.apy) && typeof d.timestamp === 'string');
  if (points.length < MIN_HISTORY_DAYS)
    return `only ${points.length} days, at least ${MIN_HISTORY_DAYS} expected`;
  const recent = points.slice(-HISTORY_DAYS);
  if (recent.some((d) => d.apy < 0 || d.apy > 1000)) return 'a value outside the limits';
  const days = recent.map((d) => Date.parse(`${d.timestamp.slice(0, 10)}T00:00:00Z`));
  const gap = days.findIndex((d, i) => i > 0 && d - days[i - 1] !== DAY_MS);
  if (gap !== -1) return `not one point a day around ${recent[gap].timestamp.slice(0, 10)}`;
  const age = Math.floor((now - days.at(-1)) / DAY_MS);
  return age > MAX_HISTORY_AGE_DAYS ? `last point is ${age} days old` : null;
}

const POOL = '0x794a61358D6845594F94dc1DB02A252b5b4814aD'; // Aave v3 pool
const USDC = '0xaf88d065e77c8cC2239327C5EDb3A432268e5831'; // native USDC
const COMET = '0x9c4ec768c28520B50860ea7a15bd7213a9fF58bf'; // Compound v3, native USDC
const SKY_ORACLE = '0xEE2816c1E1eed14d444552654Ed3027abC033A36'; // Sky savings rate on Arbitrum

const word = (hex) => hex.replace(/^0x/, '').toLowerCase().padStart(64, '0');
const CALLS = {
  aave: { to: POOL, data: `0x35ea6a75${word(USDC)}` }, // getReserveData(address)
  utilization: { to: COMET, data: '0x7eb71131' }, // getUtilization()
  sky: { to: SKY_ORACLE, data: '0x5e37e811' }, // getSSR()
};
const supplyRateCall = (utilization) => ({
  to: COMET,
  data: `0xd955759d${word(utilization)}`, // getSupplyRate(uint256)
});

/** The nth 32-byte word of a contract answer. Throws when the answer is too short. */
export function readWord(hex, n) {
  const part = typeof hex === 'string' ? hex.slice(2 + n * 64, 2 + (n + 1) * 64) : '';
  if (!/^[0-9a-f]{64}$/i.test(part)) throw new Error('contract answer has an unexpected shape');
  return BigInt(`0x${part}`);
}

/** Yearly percent from each contract's own unit, on the same basis DeFiLlama uses. */
export const toPercent = {
  /** Aave: yearly rate, 27 decimals, simple. */
  aaveV3: (raw) => (Number(raw) / 1e27) * 100,
  /** Compound: rate per second, 18 decimals, simple. */
  compoundV3: (raw) => (Number(raw) / 1e18) * YEAR_SECONDS * 100,
  /** Sky: growth factor per second, 27 decimals, compounded. */
  skySsr: (raw) => ((Number(raw) / 1e27) ** YEAR_SECONDS - 1) * 100,
};

/** One JSON request. Three attempts, because a daily alarm must not ring for one lost packet. */
async function readJson(io, url, body) {
  let last;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    if (attempt > 0) await io.sleep(attempt * 10_000);
    try {
      const res = await io.fetch(url, {
        signal: AbortSignal.timeout(30_000),
        ...(body
          ? {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify(body),
            }
          : {}),
      });
      if (!res.ok) throw new Error(`answered ${res.status}`);
      const closing = res.headers.get('sunset') ?? res.headers.get('deprecation');
      return { json: await res.json(), closing };
    } catch (error) {
      last = error instanceof Error ? error.message : String(error);
    }
  }
  throw new Error(last);
}

/** Several contract calls in one request; the answers in the order asked. */
async function callServer(io, url, requests) {
  const { json } = await readJson(
    io,
    url,
    requests.map((r, id) => ({ jsonrpc: '2.0', id, ...r }))
  );
  if (!Array.isArray(json)) throw new Error('unexpected shape');
  return requests.map((_, id) => {
    const answer = json.find((a) => a?.id === id);
    if (typeof answer?.result !== 'string') throw new Error('a call was refused');
    return answer.result;
  });
}

const ethCall = (call) => ({ method: 'eth_call', params: [call, 'latest'] });

/** The three rates as one server reports them. */
async function readContracts(io, url) {
  const [chainId, aave, utilization, sky] = await callServer(io, url, [
    { method: 'eth_chainId', params: [] },
    ethCall(CALLS.aave),
    ethCall(CALLS.utilization),
    ethCall(CALLS.sky),
  ]);
  if (Number(chainId) !== ARBITRUM_CHAIN_ID) throw new Error('the server is on another network');
  readWord(utilization, 0); // refuse a malformed answer before asking with it
  const [supply] = await callServer(io, url, [ethCall(supplyRateCall(utilization))]);
  const rates = {
    aaveV3: toPercent.aaveV3(readWord(aave, 2)), // currentLiquidityRate
    compoundV3: toPercent.compoundV3(readWord(supply, 0)),
    skySsr: toPercent.skySsr(readWord(sky, 0)),
  };
  for (const [leg, rate] of Object.entries(rates))
    if (!plausible(rate)) throw new Error(`${leg}: implausible rate`);
  return rates;
}

/**
 * Run every check. `io` carries `fetch`, `sleep` and `now`, so tests never touch the network.
 * @returns {Promise<{ level: 'OK' | 'WARN' | 'FAIL', what: string, detail: string }[]>}
 */
export async function checkRateSources(io) {
  const results = [];
  const add = (level, what, detail) => results.push({ level, what, detail });
  /** Run one step; its error becomes a finding instead of hiding the steps after it. */
  const step = async (what, failLevel, run) => {
    try {
      return await run();
    } catch (error) {
      add(failLevel, what, error instanceof Error ? error.message : String(error));
      return null;
    }
  };
  const llama = async (url) => {
    const { json, closing } = await readJson(io, url);
    if (closing) add('FAIL', `Closing notice from ${new URL(url).host}`, closing.slice(0, 80));
    return json;
  };

  const [pools, servers] = await Promise.all([
    step('DeFiLlama current rates', 'FAIL', async () => {
      const body = await llama(POOLS_URL);
      if (!Array.isArray(body?.data)) throw new Error('unexpected shape');
      return body.data;
    }),
    Promise.all(
      RPC_URLS.map((url) =>
        step(`Contracts via ${new URL(url).host}`, 'WARN', () => readContracts(io, url))
      )
    ),
    step('DeFiLlama website figures', 'FAIL', async () => {
      const body = await llama(PROTOCOLS_URL);
      if (!Array.isArray(body) || !body.some((p) => p?.slug === 'aave-v3' && isNumber(p.tvl)))
        throw new Error('unexpected shape');
      add('OK', 'DeFiLlama website figures', 'answers');
    }),
  ]);
  if (servers.every((s) => s === null))
    add('FAIL', 'Contracts', 'no public server answered: the second source is down');

  if (pools)
    await Promise.all(
      Object.entries(LEGS).map(async ([id, leg]) => {
        const pool = pickPool(pools, leg);
        if (!pool) return add('FAIL', `${id} current rate`, 'no matching entry');
        if (!plausible(pool.apy)) add('FAIL', `${id} current rate`, 'implausible value');
        else add('OK', `${id} current rate`, 'answers');

        await step(`${id} past rates`, 'FAIL', async () => {
          const problem = historyProblem(await llama(`${CHART_URL}${pool.pool}`), io.now());
          if (problem) throw new Error(problem);
          add('OK', `${id} past rates`, 'complete');
        });

        /* The contracts give the base rate only, so the base is what is compared. */
        const base = isNumber(pool.apyBase) ? pool.apyBase : pool.apy;
        servers.forEach((rates, i) => {
          if (!rates || !(id in rates)) return;
          const points = Math.abs(rates[id] - base);
          add(
            points > leg.limit ? 'FAIL' : 'OK',
            `${id} against its contract (${new URL(RPC_URLS[i]).host})`,
            `${points.toFixed(3)} points apart, limit ${leg.limit}`
          );
        });
      })
    );
  return results;
}

/** The results as a table, worst first. */
export function report(results) {
  const order = ['FAIL', 'WARN', 'OK'];
  const rows = [...results].sort(
    (a, b) => order.indexOf(a.level) - order.indexOf(b.level) || a.what.localeCompare(b.what)
  );
  const cell = (text) => text.replace(/[|\r\n]/g, ' ');
  return [
    '| Result | Check | Detail |',
    '| --- | --- | --- |',
    ...rows.map((r) => `| ${r.level} | ${cell(r.what)} | ${cell(r.detail)} |`),
  ].join('\n');
}

async function main() {
  const results = await checkRateSources({
    fetch,
    sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    now: Date.now,
  });
  const table = report(results);
  console.log(table);
  if (process.env.GITHUB_STEP_SUMMARY)
    fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `## Practice rate sources\n\n${table}\n`);
  for (const r of results.filter((x) => x.level !== 'OK'))
    console.log(`::${r.level === 'FAIL' ? 'error' : 'warning'}::${r.what}: ${r.detail}`);
  if (results.some((r) => r.level === 'FAIL')) {
    console.log(
      'What to do: re-run once. If it fails again, tell the webapp lane (register 5.1135, plan P24).'
    );
    process.exitCode = 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href)
  await main();
