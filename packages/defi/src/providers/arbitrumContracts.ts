/**
 * CURRENT RATES READ FROM THE CONTRACTS THEMSELVES, on Arbitrum (`5.1135`).
 *
 * The rate Aave, Compound and Sky are applying right now, from their own contracts, through
 * public servers that need no account or key. It takes over when DeFiLlama does not answer.
 *
 * ⚑ BASIS (measured 2026-12-22 against DeFiLlama: Compound and Sky equal, Aave 0.1 points
 * apart because it moves between two of the aggregator's hourly reads). The same meaning as the rate it replaces: Aave and Compound SIMPLE, Sky COMPOUNDED. It is the BASE
 * rate: rewards paid outside the contract are not in it, so it can be lower than the
 * aggregator's total, never higher.
 *
 * ⚑ NO CROSS-NETWORK READ (`5.407`). Every address below is on Arbitrum, the network of the
 * three legs, and each answer must come from a server that says it serves Arbitrum and is
 * not behind.
 */

import { CURRENT_CATALOG_PROTOCOL_NETWORK } from '../catalog';
import { boundsRefusal } from '../evidenceBounds';
import { originOf } from '../evidenceOrigin';
import { permitsUse } from '../providerDisposition';
import { recordSourceOutcome } from '../sourceHealth';
import type { ProtocolId } from '../types';
import { evidenceStamp, SANDBOX_MARKET_TTL_MS } from '../types';
import {
  RETRY_FAILED_SOURCE_MS,
  type CurrentRateSource,
  type RateObservation,
} from './currentRates';
import { createRevalidatingCache } from './revalidatingCache';
import { waitAtMost } from './waitAtMost';

const SOURCE = 'arbitrum' as const;
const ARBITRUM_CHAIN_ID = 42161n;
const YEAR_SECONDS = 31_536_000;

/** Public servers, in order: the first allows production use, the second is for low volume. */
export const ARBITRUM_SERVERS = [
  'https://arbitrum-one-rpc.publicnode.com',
  'https://arb1.arbitrum.io/rpc',
] as const;

const AAVE_POOL = '0x794a61358D6845594F94dc1DB02A252b5b4814aD';
const NATIVE_USDC = 'af88d065e77c8cC2239327C5EDb3A432268e5831';
const COMPOUND_USDC = '0x9c4ec768c28520B50860ea7a15bd7213a9fF58bf';
const SKY_SAVINGS_ORACLE = '0xEE2816c1E1eed14d444552654Ed3027abC033A36';

const word = (hex: string) => hex.toLowerCase().padStart(64, '0');
const call = (to: string, data: string) => ({
  method: 'eth_call',
  params: [{ to, data }, 'latest'],
});
const REQUESTS = [
  { method: 'eth_chainId', params: [] },
  { method: 'eth_getBlockByNumber', params: ['latest', false] },
  call(AAVE_POOL, `0x35ea6a75${word(NATIVE_USDC)}`), // getReserveData(address)
  call(COMPOUND_USDC, '0x7eb71131'), // getUtilization()
  call(SKY_SAVINGS_ORACLE, '0x5e37e811'), // getSSR()
  call(SKY_SAVINGS_ORACLE, '0xb4c7ec78'), // getRho(): the date inside the rate Sky last sent to Arbitrum
];
const supplyRateAt = (utilization: bigint) =>
  call(COMPOUND_USDC, `0xd955759d${word(utilization.toString(16))}`); // getSupplyRate(uint256)

/**
 * Sky sends its rate to Arbitrum every few days (4 to 8 days old on the dates read). Past the
 * age at which the app treats any value as missing, an unrenewed rate is not used; the daily
 * check `rate-sources/check.mjs` warns four days earlier.
 */
export const MAX_SKY_AGE_MS = 14 * 86_400_000;
/** A server further behind than this would give an old rate as a new one. */
const MAX_BLOCK_AGE_MS = 10 * 60_000;
/** One read of all three rates, both servers included. Shorter than what DeFiLlama leaves. */
export const CONTRACT_READ_LIMIT_MS = 2_500;

export type ContractLeg = 'aaveV3' | 'compoundV3' | 'skySsr';
/** The rates that can be read from their own contracts. */
export const CONTRACT_LEGS: readonly ContractLeg[] = ['aaveV3', 'compoundV3', 'skySsr'];
interface ContractRate {
  readonly percent: number;
  /** When the source itself recorded the value, where it says so. */
  readonly observedAt: string | null;
  /** When it was read: one moment for one read, whatever the leg. */
  readonly readAt: string;
}
type ContractRates = Partial<Record<ContractLeg, ContractRate>>;

const cache = createRevalidatingCache<ContractRate>(SANDBOX_MARKET_TTL_MS);

/** The `n`th 32-byte word of an answer; anything else than whole words is refused. */
function readWord(answer: unknown, n: number): bigint {
  if (typeof answer !== 'string' || !/^0x([0-9a-f]{64})+$/i.test(answer))
    throw new Error('contract answer: unexpected shape');
  // Beyond the last word the slice is empty, and `BigInt('0x')` throws.
  return BigInt(`0x${answer.slice(2 + n * 64, 2 + (n + 1) * 64)}`);
}

/** A usable rate, or `undefined`. A stated 0 is a paused market or a wrong read, never a rate. */
function usable(read: () => ContractRate): ContractRate | undefined {
  try {
    const rate = read();
    return rate.percent > 0 && boundsRefusal('APY_CURRENT', rate.percent) === null
      ? rate
      : undefined;
  } catch {
    return undefined;
  }
}

export class ArbitrumContractRates implements CurrentRateSource {
  readonly source = SOURCE;

  constructor(
    private readonly fetchImpl: typeof fetch = fetch,
    private readonly alsoDisabled?: ReadonlySet<string>,
    private readonly readLimitMs: number = CONTRACT_READ_LIMIT_MS
  ) {}

  async observeCurrent(
    protocolIds: readonly ProtocolId[],
    timeoutMs: number
  ): Promise<Map<ProtocolId, RateObservation>> {
    const answer = new Map<ProtocolId, RateObservation>();
    const legs = CONTRACT_LEGS.filter((leg) => protocolIds.includes(leg));
    if (legs.length === 0 || !permitsUse(SOURCE, 'NEW_COLLECTION', this.alsoDisabled))
      return answer;

    /* One read serves every leg that needs one; a leg whose rate is still cached asks nothing,
       and a leg that just failed waits its minute without holding back the others. */
    let read: Promise<ContractRates> | null = null;
    await Promise.all(
      legs.map(async (leg) => {
        try {
          const fetchLeg = async () => {
            read ??= this.readAll();
            const rate = (await read)[leg];
            if (!rate) throw new Error(`no usable rate for ${leg}`);
            return rate;
          };
          const { value } = await waitAtMost(
            cache.revalidate(leg, fetchLeg, RETRY_FAILED_SOURCE_MS),
            timeoutMs
          );
          answer.set(leg, {
            protocolId: leg,
            apyPercent: value.percent,
            tvlUsd: null,
            chain: CURRENT_CATALOG_PROTOCOL_NETWORK[leg],
            stamp: evidenceStamp({
              source: SOURCE,
              origin: originOf(SOURCE, 'APY_CURRENT'),
              asOf: value.readAt,
              observedAt: value.observedAt,
            }),
          });
        } catch {
          answer.set(leg, 'FETCH_FAILED');
        }
      })
    );
    return answer;
  }

  /**
   * The rates read NOW, for our own copy (`5.1135`, batch 3): never from the cache, so `readAt`
   * says which day a rate belongs to. A rate that cannot be read is absent.
   */
  async readNow(): Promise<ContractRates> {
    return permitsUse(SOURCE, 'NEW_COLLECTION', this.alsoDisabled) ? this.readAll() : {};
  }

  /** Ask the servers in turn until every rate is known. Never throws. */
  private async readAll(): Promise<ContractRates> {
    const deadline = Date.now() + this.readLimitMs;
    let rates: ContractRates = {};
    for (const [i, server] of ARBITRUM_SERVERS.entries()) {
      const left = deadline - Date.now();
      if (left <= 0) break;
      const share = Math.max(1, Math.round(left / (ARBITRUM_SERVERS.length - i)));
      try {
        rates = { ...(await this.readServer(server, Date.now() + share)), ...rates };
      } catch {
        /* This server is of no use now; the next one is asked. */
      }
      if (CONTRACT_LEGS.every((leg) => rates[leg])) break;
    }
    /* Recorded after the values were accepted, not after the request succeeded. */
    recordSourceOutcome(SOURCE, CONTRACT_LEGS.some((leg) => rates[leg]) ? 'SUCCESS' : 'FAILURE');
    return rates;
  }

  private async readServer(server: string, deadline: number): Promise<ContractRates> {
    const [chainId, block, reserve, utilization, ssr, rho] = await this.batch(
      server,
      REQUESTS,
      deadline
    );
    if (typeof chainId !== 'string' || !/^0x[0-9a-f]+$/i.test(chainId)) throw new Error('chain id');
    if (BigInt(chainId) !== ARBITRUM_CHAIN_ID) throw new Error('wrong network');
    const readAt = new Date().toISOString();
    const blockTime = Number((block as { timestamp?: unknown } | undefined)?.timestamp) * 1000;
    if (!(Date.now() - blockTime <= MAX_BLOCK_AGE_MS)) throw new Error('the server is behind');

    const aaveV3 = usable(() => ({
      // ReserveData word 2 is currentLiquidityRate: a yearly rate with 27 decimals.
      percent: (Number(readWord(reserve, 2)) / 1e27) * 100,
      observedAt: null,
      readAt,
    }));
    const skySsr = usable(() => {
      const at = Number(readWord(rho, 0)) * 1000;
      if (!(at <= Date.now() + 3_600_000 && Date.now() - at <= MAX_SKY_AGE_MS))
        throw new Error('sky: the relayed rate is too old');
      return {
        // Growth per second with 27 decimals.
        percent: ((Number(readWord(ssr, 0)) / 1e27) ** YEAR_SECONDS - 1) * 100,
        observedAt: new Date(at).toISOString(),
        readAt,
      };
    });
    let compoundV3: ContractRate | undefined;
    try {
      const [supply] = await this.batch(server, [supplyRateAt(readWord(utilization, 0))], deadline);
      compoundV3 = usable(() => ({
        // Per second with 18 decimals, simple.
        percent: (Number(readWord(supply, 0)) / 1e18) * YEAR_SECONDS * 100,
        observedAt: null,
        readAt,
      }));
    } catch {
      /* The other two rates stand on their own. */
    }
    return {
      ...(aaveV3 ? { aaveV3 } : {}),
      ...(compoundV3 ? { compoundV3 } : {}),
      ...(skySsr ? { skySsr } : {}),
    };
  }

  /** One request, several calls; the results in the order asked, `undefined` where refused. */
  private async batch(
    server: string,
    calls: readonly { method: string; params: unknown[] }[],
    deadline: number
  ): Promise<unknown[]> {
    const res = await this.fetchImpl(server, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(calls.map((c, id) => ({ jsonrpc: '2.0', id, ...c }))),
      redirect: 'error',
      signal: AbortSignal.timeout(Math.max(1, deadline - Date.now())),
    });
    if (!res.ok) throw new Error(`server answered ${res.status}`);
    const body: unknown = await res.json();
    if (!Array.isArray(body)) throw new Error('server answer: unexpected shape');
    return calls.map((_, id) => {
      const item: unknown = body.find((a) => (a as { id?: unknown } | null)?.id === id);
      return (item as { result?: unknown } | undefined)?.result;
    });
  }
}
