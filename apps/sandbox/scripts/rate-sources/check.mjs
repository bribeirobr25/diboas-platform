#!/usr/bin/env node
/**
 * RATE-SOURCE-1 · do the free addresses Practice reads its interest rates from still work?
 * (register 5.1135, batch 1)
 *
 * WHY: DeFiLlama marks the two addresses Practice uses as closing soon, without a date. Without
 * them nobody can start a strategy, and earnings are calculated from the app's own reference rates
 * with no sign of it. Nothing tells us either. This read-only check runs daily outside the app
 * (`practice-rate-sources.yml`); a failed run emails the owner.
 *
 * It accepts the same answers as the app, and compares DeFiLlama with the protocols' own
 * contracts (the app's second source). It also sees when Practice stops saving its own copy of
 * past rates: while DeFiLlama answers, nothing else would show that. It uses the app's selection rules, copied here because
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
/** The newest day Practice's own copy of past rates holds, per rate and source. Dates only. */
export const STORED_DAYS_URL = 'https://app.diboas.com/api/market/rate-history';
/** Public Arbitrum servers without a key, in the order the app asks them. */
export const RPC_URLS = ['https://arbitrum-one-rpc.publicnode.com', 'https://arb1.arbitrum.io/rpc'];
const ARBITRUM_CHAIN_ID = 42161;

/**
 * The legs with a live DeFiLlama rate. JLP is absent on purpose: DeFiLlama has no rate for it.
 * `limit`: how many percentage points DeFiLlama and the contract may differ before the run fails;
 * `warn`: before it warns. Aave and Compound move with demand, and DeFiLlama's reading can be an
 * hour old (Aave moved by more than a point on 23 of the last 365 days), so they get room. Sky's
 * rate changes only by a vote.
 */
export const LEGS = {
  skySsr: {
    projects: ['sky-lending', 'sky', 'makerdao', 'spark'],
    symbol: 'SUSDS',
    chain: 'Arbitrum',
    warn: 0.25,
    limit: 0.25,
  },
  aaveV3: { projects: ['aave-v3'], symbol: 'USDC', chain: 'Arbitrum', warn: 1, limit: 10 },
  compoundV3: { projects: ['compound-v3'], symbol: 'USDC', chain: 'Arbitrum', warn: 1, limit: 10 },
  sanctumInf: {
    projects: ['sanctum-infinity', 'sanctum', 'sanctum-validator-lsts'],
    symbol: 'INF',
    chain: 'Solana',
  },
  jito: { projects: ['jito-liquid-staking', 'jito'], symbol: 'JITOSOL', chain: 'Solana' },
};

/** Above this a rate is a defect, not a market. Tighter than the app's bound: this only warns us. */
export const MAX_PLAUSIBLE_PERCENT = 50;
/**
 * The projection reads 366 days, and one missing day in them refuses the whole series. (A user away
 * for longer reads up to 730; an older gap, such as Compound's of July 2025, is not judged here.)
 */
export const HISTORY_DAYS = 366;
/** The youngest pool had 307 days on 2026-12-22 and grows daily: fewer means lost history. */
export const MIN_HISTORY_DAYS = 300;
/** The app waits this long for a source; a slower answer is no answer to a user. */
export const APP_TIMEOUT_MS = 8_000;
/** For the current rates it waits less, then asks the contracts; Jito and INF have none. */
export const APP_CURRENT_WAIT_MS = 5_000;
/** The newest daily point may be this old before the history counts as stopped. */
const MAX_HISTORY_AGE_DAYS = 2;

const YEAR_SECONDS = 31_536_000;
const DAY_MS = 86_400_000;

const isNumber = (v) => typeof v === 'number' && Number.isFinite(v);
const plausible = (v) => isNumber(v) && v > 0 && v <= MAX_PLAUSIBLE_PERCENT;

/**
 * The pool the app would use for a leg: right project, symbol and network, a stated base or
 * reward part (the app refuses a rate whose parts are unknown), highest TVL.
 */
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
          p.apy > 0 &&
          (isNumber(p.apyBase) || isNumber(p.apyReward))
      )
      .sort((a, b) => tvl(b) - tvl(a))[0] ?? null
  );
}

/** The app's rule for a point's base rate: stated, or the total when there is no reward. */
const hasBase = (d) => isNumber(d.apyBase) || d.apyReward == null || d.apyReward === 0;

/**
 * What is wrong with a daily history, or `null`. Same rules as the app: every value within its
 * limits, real unbroken days, and for a lending or savings leg (`needsBase`) a usable base rate.
 */
export function historyProblem(body, now, needsBase = false) {
  if (!Array.isArray(body?.data)) return 'unexpected shape';
  const points = body.data.filter((d) => isNumber(d?.apy) && typeof d.timestamp === 'string');
  if (points.length < MIN_HISTORY_DAYS)
    return `only ${points.length} days, at least ${MIN_HISTORY_DAYS} expected`;
  if (points.some((d) => d.apy < 0 || d.apy > 1000)) return 'a value outside the limits';
  const recent = points.slice(-HISTORY_DAYS);
  if (needsBase && !recent.every(hasBase)) return 'days without a base rate';
  const days = recent.map((d) => Date.parse(`${d.timestamp.slice(0, 10)}T00:00:00Z`));
  const gap = days.findIndex((d, i) => i > 0 && d - days[i - 1] !== DAY_MS);
  if (gap !== -1) return `not one point a day around ${recent[gap].timestamp.slice(0, 10)}`;
  const age = Math.floor((now - days.at(-1)) / DAY_MS);
  return age > MAX_HISTORY_AGE_DAYS ? `last point is ${age} days old` : null;
}

/**
 * What is wrong with Practice's own copy of past rates, or `null`. The job writes once a day at
 * 23:15 UTC: a contract rate must be there for yesterday, or that day is lost. DeFiLlama's value
 * may be a day older, because its answer can lag and its next one repairs the past.
 */
export function storedDaysProblem(body, now) {
  if (!Array.isArray(body?.newest)) return 'unexpected shape';
  const problems = [];
  for (const id of Object.keys(LEGS).filter((leg) => 'limit' in LEGS[leg]))
    for (const [source, daysBack] of [
      ['arbitrum', 1],
      ['defillama', 2],
    ]) {
      const due = new Date(now - daysBack * DAY_MS).toISOString().slice(0, 10);
      const row = body.newest.find((r) => r?.protocolId === id && r.source === source);
      if (typeof row?.day !== 'string') problems.push(`${id} from ${source}: nothing stored`);
      else if (row.day < due) problems.push(`${id} from ${source}: newest day ${row.day}`);
    }
  return problems.length > 0 ? problems.join('; ') : null;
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
  skyDate: { to: SKY_ORACLE, data: '0xb4c7ec78' }, // getRho(): the date inside the rate Sky last sent
};
/** The app stops using Sky's rate from the contract this long after the date Sky sent with it. */
export const SKY_MAX_DAYS = 14;
const SKY_WARN_DAYS = 10;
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
async function readJson(io, url, body, read = (json) => json) {
  let last;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    if (attempt > 0) await io.sleep(attempt * 10_000);
    const started = io.now();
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
      if (res.headers.get('x-vercel-mitigated'))
        throw new Error("blocked by Vercel's firewall, so its state is unknown");
      if (!res.ok) throw new Error(`answered ${res.status}`);
      const closing = res.headers.get('sunset') ?? res.headers.get('deprecation');
      // A parse error quotes the answer; the log is public, so say only what is wrong.
      const json = await res.json().catch(() => {
        throw new Error('the answer is not JSON');
      });
      return { json: read(json), closing, ms: io.now() - started };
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
    requests.map((r, id) => ({ jsonrpc: '2.0', id, ...r })),
    // Judged inside the retries: a busy server refuses single calls in an answer that is "200".
    (answers) => {
      if (!Array.isArray(answers)) throw new Error('unexpected shape');
      return requests.map((_, id) => {
        const answer = answers.find((a) => a?.id === id);
        if (typeof answer?.result !== 'string') throw new Error('a call was refused');
        return answer.result;
      });
    }
  );
  return json;
}

const ethCall = (call) => ({ method: 'eth_call', params: [call, 'latest'] });

/** The three rates as one server reports them. */
async function readContracts(io, url) {
  const [chainId, aave, utilization, sky, skyDate] = await callServer(io, url, [
    { method: 'eth_chainId', params: [] },
    ethCall(CALLS.aave),
    ethCall(CALLS.utilization),
    ethCall(CALLS.sky),
    ethCall(CALLS.skyDate),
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
  /* Judged apart from the rates: without a date the app loses Sky only, not the other two. */
  let skyDays = null;
  try {
    skyDays = (io.now() / 1000 - Number(readWord(skyDate, 0))) / 86_400;
  } catch {
    /* Reported below. */
  }
  return { ...rates, skyDays };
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
    const { json, closing, ms } = await readJson(io, url);
    const { host, pathname } = new URL(url);
    const address = `${host}/${pathname.split('/')[1]}`;
    if (closing) add('FAIL', `Closing notice from ${address}`, closing.slice(0, 80));
    const waits = url === POOLS_URL ? APP_CURRENT_WAIT_MS : APP_TIMEOUT_MS;
    if (ms > waits)
      add(
        'WARN',
        `Slow answer from ${address}`,
        `${Math.round(ms / 1000)} s; the app waits ${waits / 1000} s`
      );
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
    step("Practice's own copy of past rates", 'FAIL', async () => {
      const { json } = await readJson(io, STORED_DAYS_URL);
      const problem = storedDaysProblem(json, io.now());
      if (problem) throw new Error(problem);
      add('OK', "Practice's own copy of past rates", 'saved yesterday');
    }),
  ]);
  if (servers.every((s) => s === null))
    add('FAIL', 'Contracts', 'no public server answered: the second source is down');
  else {
    /* The newest date any server gives: the app too asks the next server when one is behind. */
    const dates = servers.flatMap((s) => (s && s.skyDays !== null ? [s.skyDays] : []));
    const days = Math.min(...dates);
    if (dates.length === 0) add('FAIL', 'Sky rate on Arbitrum', 'no readable date');
    else if (days < -1 / 24) add('FAIL', 'Sky rate on Arbitrum', 'its date is in the future');
    else if (days > SKY_WARN_DAYS)
      add(
        days > SKY_MAX_DAYS ? 'FAIL' : 'WARN',
        'Sky rate on Arbitrum',
        `last updated ${Math.floor(days)} days ago; the app does not use it after ${SKY_MAX_DAYS}`
      );
  }

  if (pools)
    await Promise.all(
      Object.entries(LEGS).map(async ([id, leg]) => {
        const pool = pickPool(pools, leg);
        if (!pool) return add('FAIL', `${id} current rate`, 'no matching entry');
        if (!plausible(pool.apy)) add('FAIL', `${id} current rate`, 'implausible value');
        else add('OK', `${id} current rate`, 'answers');

        await step(`${id} past rates`, 'FAIL', async () => {
          const problem = historyProblem(
            await llama(`${CHART_URL}${pool.pool}`),
            io.now(),
            'limit' in leg
          );
          if (problem) throw new Error(problem);
          add('OK', `${id} past rates`, 'complete');
        });

        /* The contracts give the base rate only, so the base is what is compared. */
        const base = isNumber(pool.apyBase) ? pool.apyBase : pool.apy;
        servers.forEach((rates, i) => {
          if (!rates || !(id in rates)) return;
          const points = Math.abs(rates[id] - base);
          add(
            points > leg.limit ? 'FAIL' : points > leg.warn ? 'WARN' : 'OK',
            `${id} against its contract (${new URL(RPC_URLS[i]).host})`,
            `${points.toFixed(2)} points apart, limit ${leg.limit}`
          );
        });
      })
    );
  return results;
}

/** One line without characters that could end a table cell or start a workflow command. */
const oneLine = (text) => text.replace(/[|%\r\n]/g, ' ');

/** The results as a table, worst first. */
export function report(results) {
  const order = ['FAIL', 'WARN', 'OK'];
  const rows = [...results].sort(
    (a, b) => order.indexOf(a.level) - order.indexOf(b.level) || a.what.localeCompare(b.what)
  );
  return [
    '| Result | Check | Detail |',
    '| --- | --- | --- |',
    ...rows.map((r) => `| ${r.level} | ${oneLine(r.what)} | ${oneLine(r.detail)} |`),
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
    console.log(
      `::${r.level === 'FAIL' ? 'error' : 'warning'}::${oneLine(r.what)}: ${oneLine(r.detail)}`
    );
  if (results.some((r) => r.level === 'FAIL')) {
    console.log(
      'What to do: re-run once. If it fails again, tell the webapp lane (register 5.1135, plan P24).'
    );
    process.exitCode = 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href)
  await main();
