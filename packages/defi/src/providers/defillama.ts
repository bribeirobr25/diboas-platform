/**
 * DeFiLlama APY provider — REAL yield data, free, no API key.
 *
 * Design (decision G-9, docs/sandbox-app/BUILD_ORDER.md):
 * pool ids are NOT hardcoded. We fetch the public `/pools` feed once (cached),
 * then match each protocol by (project, chain, symbol) preference rules —
 * self-healing when DeFiLlama rotates pool UUIDs. The matched pool's id feeds
 * the `/chart/{pool}` history endpoint for return replay.
 *
 * Failure posture (Principle 7): any network/shape failure degrades to the
 * documented fixture value with an honest `fixture` stamp — never a crash,
 * never silent staleness (the stamp travels to the UI).
 */

import { CURRENT_CATALOG_PROTOCOL_NETWORK } from '../catalog';
import { FIXTURE_APYS, fixtureDateSeries } from '../fixtures';
import type { ApyPoint, IApyProvider, ProtocolApy, ProtocolApyHistory, ProtocolId } from '../types';
import { evidenceStamp } from '../types';
import { PROVIDER_FETCH_TIMEOUT_MS, SANDBOX_MARKET_TTL_MS } from '../types';
import {
  RETRY_FAILED_SOURCE_MS,
  serveCurrentRates,
  type CurrentRateSource,
  type RateObservation,
} from './currentRates';
import { createRevalidatingCache, type RevalidatedEntry } from './revalidatingCache';
import { waitAtMost } from './waitAtMost';
import { permitsUse } from '../providerDisposition';
import { fallbackFor } from '../fallbackEligibility';
import { originOf } from '../evidenceOrigin';
import { boundsRefusal } from '../evidenceBounds';
import { recordSourceOutcome } from '../sourceHealth';
import type { EvidenceReason } from '../evidenceObservability';
import { domainIdentityOf, rateComposition, symbolSatisfies } from '../domainIdentity';
import { buildHistoricalSeries } from '../historicalEvidence';

const POOLS_URL = 'https://yields.llama.fi/pools';
const CHART_URL = 'https://yields.llama.fi/chart/';

/** How each protocol is located in the pools feed (preference-ordered). */
interface PoolMatcher {
  /** DeFiLlama `project` slugs to accept, in preference order. */
  projects: string[];
  /** Accepted symbols (upper-cased compare). */
  symbols: string[];
  /** Preferred chains in order; falls back to highest-TVL match on any chain. */
  preferredChains: string[];
}

export const POOL_MATCHERS: Record<ProtocolId, PoolMatcher> = {
  skySsr: {
    projects: ['sky-lending', 'sky', 'makerdao', 'spark'],
    symbols: ['SUSDS', 'USDS', 'SDAI'],
    preferredChains: ['Arbitrum', 'Ethereum'],
  },
  aaveV3: {
    projects: ['aave-v3'],
    symbols: ['USDC', 'USDC.E'],
    preferredChains: ['Arbitrum'],
  },
  compoundV3: {
    projects: ['compound-v3'],
    symbols: ['USDC', 'USDC.E'],
    preferredChains: ['Arbitrum'],
  },
  sanctumInf: {
    projects: ['sanctum-infinity', 'sanctum', 'sanctum-validator-lsts'],
    symbols: ['INF'],
    preferredChains: ['Solana'],
  },
  jupiterJlp: {
    projects: ['jupiter-perpetual-exchange', 'jupiter-perps', 'jupiter'],
    symbols: ['JLP'],
    preferredChains: ['Solana'],
  },
  jito: {
    projects: ['jito-liquid-staking', 'jito'],
    symbols: ['JITOSOL'],
    preferredChains: ['Solana'],
  },
};

interface LlamaPool {
  pool: string;
  project: string;
  chain: string;
  symbol: string;
  apy: number | null;
  /**
   * ⛑ READ SO THE COMPOSITE CAN BE KNOWN (Block B).
   *
   * The adapter previously read `apy` alone, so nothing in the repository could
   * say whether the number was a base rate or a base-plus-incentive composite.
   * M&E accepts a composite whose composition is KNOWN and refuses one that is
   * ambiguous — which is answerable only if these are read.
   */
  apyBase?: number | null;
  apyReward?: number | null;
  tvlUsd: number | null;
}

/**
 * Module-level caches (server runtime). ONE ruled TTL (founder 2026-08-19):
 * every externally-fetched market value in the SANDBOX refreshes at most every
 * 6 hours — free-tier protection at visitor scale (1k/10k/100k visits must
 * never fan out to the providers). Real-time data is the REAL app's property,
 * served by paid APIs through the analytics layer (P2BD-14).
 *
 * The stamp is the FETCH moment, carried on the cache entry. It used to be
 * minted as `new Date()` at serve time, so a value up to six hours old was
 * stamped as "now" — verified live: three requests seconds apart returned three
 * different `asOf` values for the same cached pools. Data Vintage P-4: freshness
 * is never simulated by re-stamping.
 */
const POOLS_TTL_MS = SANDBOX_MARKET_TTL_MS; // founder-ruled 6 h (was 30 min)
const CHART_TTL_MS = SANDBOX_MARKET_TTL_MS; // daily-granularity history — 6 h
/* ⛑ One shared revalidation primitive, not four hand-rolled TTL checks. The
   TTL constants, the call timing and the lazy request-driven pattern are all
   unchanged — this is a refactor of WHERE the rule lives, not of WHEN we
   fetch. */
const poolsCache = createRevalidatingCache<LlamaPool[]>(POOLS_TTL_MS);
const chartCache = createRevalidatingCache<ApyPoint[]>(CHART_TTL_MS);
/** Single-entry caches key on a constant; the primitive is keyed for both shapes. */
const POOLS_KEY = 'pools';

/** One request for the pools, no cache. */
async function requestPools(fetchImpl: typeof fetch, timeoutMs: number): Promise<LlamaPool[]> {
  const res = await fetchImpl(POOLS_URL, { signal: AbortSignal.timeout(timeoutMs) });
  if (!res.ok) throw new Error(`defillama /pools ${res.status}`);
  const body = (await res.json()) as { data?: LlamaPool[] };
  if (!Array.isArray(body.data)) throw new Error('defillama /pools: unexpected shape');
  return body.data;
}

/** One request for a pool's whole daily history, no cache; its values validated. */
async function requestChart(
  fetchImpl: typeof fetch,
  pool: string,
  timeoutMs: number
): Promise<ApyPoint[]> {
  const res = await fetchImpl(`${CHART_URL}${pool}`, {
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`defillama /chart ${res.status}`);
  const body = (await res.json()) as {
    data?: Array<{
      timestamp: string;
      apy: number | null;
      apyBase?: number | null;
      apyReward?: number | null;
    }>;
  };
  if (!Array.isArray(body.data)) throw new Error('defillama /chart: unexpected shape');
  const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
  const points: ApyPoint[] = body.data
    .filter((d) => typeof d.apy === 'number')
    .map((d) => ({
      date: d.timestamp.slice(0, 10),
      apyPercent: d.apy as number,
      /* PR 2 (Q5): the base rate, resolved HERE — `apyBase` when supplied; else the
         total when the reward is null or 0; else null (a reward without a base split
         is unusable for the projection, never guessed). */
      apyBasePercent: finite(d.apyBase)
        ? d.apyBase
        : d.apyReward === null || d.apyReward === undefined || d.apyReward === 0
          ? (d.apy as number)
          : null,
    }))
    /* The base is held to the same bounds as the total, but ONLY the base pays for a bad
       base (7th audit): an implausible base becomes null — the projection then says the
       rates can't be read (BASE_SPLIT_MISSING) — and the total series, which the replay,
       the strategy chart and /api/market/history read, stays observed. */
    .map((pt) =>
      pt.apyBasePercent != null && boundsRefusal('APY_HISTORY', pt.apyBasePercent) !== null
        ? { ...pt, apyBasePercent: null }
        : pt
    );
  /* §10 bounds, ALL-OR-NOTHING for a series (`5.105`): one corrupt TOTAL makes the
     series unavailable rather than a silent hole. */
  if (points.some((pt) => boundsRefusal('APY_HISTORY', pt.apyPercent) !== null)) {
    throw new Error('defillama /chart: point outside plausible bounds');
  }
  return points;
}

/**
 * The shared read gets the full `timeoutMs`; the current-rate path may wait less for it and
 * move on to the next source, without cutting it short for a past-rates caller or the cache.
 */
async function fetchPools(
  fetchImpl: typeof fetch,
  timeoutMs: number,
  retryAfterMs?: number
): Promise<RevalidatedEntry<LlamaPool[]>> {
  return poolsCache.revalidate(POOLS_KEY, () => requestPools(fetchImpl, timeoutMs), retryAfterMs);
}

/**
 * Pick the best pool for a matcher: preferred chain first, then highest TVL.
 * Pools reporting apy ≤ 0 are excluded — DeFiLlama lists collateral-only
 * entries at 0% (e.g. JLP as lending collateral) and matching one would show
 * a real-stamped wrong number; no-match degrades to the honest fixture instead
 * (live-verified 2026-07-18: jupiterJlp intentionally rides its fixture until
 * research item R4 locates a true JLP yield feed).
 */
/** A TVL usable for RANKING; an unknown or garbled one ranks last. Never displayed. */
const usableTvl = (p: LlamaPool): number =>
  typeof p.tvlUsd === 'number' && Number.isFinite(p.tvlUsd) ? p.tvlUsd : 0;

/**
 * `accept` is applied BEFORE ranking (lane audit 2026-10-21, D3): ranking first and
 * judging the winner afterwards let a refused, higher-TVL pool (a bridged `USDC.E`)
 * hide an acceptable one, and the leg fell back to its fixture with a valid
 * observation in the feed. Malformed entries (a `null`, a non-string symbol) are
 * skipped rather than thrown on (D2): one bad row in `/pools` must not take every leg
 * down for the cache's six hours.
 */
export function matchPool(
  pools: LlamaPool[],
  matcher: PoolMatcher,
  accept: (p: LlamaPool) => boolean = () => true
): LlamaPool | null {
  const candidates = pools.filter(
    (p) =>
      typeof p === 'object' &&
      p !== null &&
      typeof p.project === 'string' &&
      (p.symbol === undefined || p.symbol === null || typeof p.symbol === 'string') &&
      matcher.projects.includes(p.project) &&
      matcher.symbols.includes((p.symbol ?? '').toUpperCase()) &&
      typeof p.apy === 'number' &&
      p.apy > 0 &&
      accept(p)
  );
  if (candidates.length === 0) return null;
  for (const chain of matcher.preferredChains) {
    const onChain = candidates
      .filter((p) => p.chain === chain)
      // Rank on a USABLE TVL only: a non-numeric one ranks as unknown (last), never as a
      // NaN comparator whose order is unspecified (final review 2026-10-19).
      .sort((a, b) => usableTvl(b) - usableTvl(a));
    if (onChain.length > 0) return onChain[0];
  }
  /**
   * `5.407` · NO CROSS-NETWORK FALLBACK.
   *
   * This read `return [...candidates].sort(byTvl)[0]` — so when the preferred
   * network had no pool, the highest-TVL deployment on ANY network was accepted
   * because the project name matched. Founder/Strategy 2026-09-17 §3 names that
   * exactly: *"Do not silently substitute another deployment."* The caller
   * degrades to this protocol's OWN fixture (right network, `fallbackUsed`
   * stamped), which is the existing ruled treatment for an absent observation.
   *
   * ⚑ A test asserted the deleted behaviour (*"should fall back to highest TVL
   * on any chain"*) — a `5.114`-class test protecting a defect. It is inverted,
   * not removed, so the reason survives.
   */
  return null;
}

function fixtureFor(protocolId: ProtocolId): ProtocolApy {
  return { protocolId, ...FIXTURE_APYS[protocolId] };
}

/** This adapter's source identity. Declared once; never spelled at a call site. */
const SOURCE = 'defillama' as const;

/**
 * ONE acceptance rule for a located pool, shared by the CURRENT rate and its HISTORY
 * (lane audit 2026-10-20: the history path used `matchPool` alone, so the time machine
 * could compound a different deployment's chart — another network, a bridged symbol —
 * stamped as an observation of this leg, while the current rate refused the same pool).
 * `null` when the pool may stand for the leg; otherwise the reason it may not.
 *
 * - **Network** (`5.406`/`5.407` §3): expected network + matching observation may be used;
 *   a MISMATCHED or UNKNOWN network is unavailable — never another network's data.
 * - **Declared identity** (Block B): `POOL_MATCHERS` locates candidates broadly; acceptance
 *   is narrow. A bridged asset's rate is not the native asset's rate.
 * - **Composition** (M&E): a rate whose composition cannot be determined is not acceptable
 *   evidence.
 */
function identityRefusal(protocolId: ProtocolId, match: LlamaPool): EvidenceReason | null {
  const observed = match.chain as ProtocolApy['chain'] | undefined;
  if (!observed || observed !== CURRENT_CATALOG_PROTOCOL_NETWORK[protocolId])
    return 'IDENTITY_MISMATCH';
  const identity = domainIdentityOf(protocolId);
  const observedSymbol = typeof match.symbol === 'string' ? match.symbol : '';
  const satisfies =
    identity.kind === 'lending'
      ? symbolSatisfies(identity, observedSymbol)
      : observedSymbol.trim().toUpperCase() === identity.symbol.toUpperCase();
  if (!satisfies) return 'IDENTITY_NOT_SATISFIED';
  if (rateComposition(match) === 'UNDETERMINED') return 'COMPOSITION_UNDETERMINED';
  return null;
}

/**
 * The pool a leg may use: the best ACCEPTED candidate (D3). When candidates exist but
 * none is accepted, the refusal of the best raw match is returned, so the degrade
 * reason stays as specific as before (a mismatched network, a bridged symbol).
 */
function acceptedPool(
  pools: LlamaPool[],
  protocolId: ProtocolId
): { match: LlamaPool | null; refused: EvidenceReason | null } {
  const matcher = POOL_MATCHERS[protocolId];
  const best = matchPool(pools, matcher);
  if (!best) return { match: null, refused: null };
  const accepted = matchPool(pools, matcher, (p) => identityRefusal(protocolId, p) === null);
  return accepted
    ? { match: accepted, refused: null }
    : { match: null, refused: identityRefusal(protocolId, best) };
}

export class DefiLlamaApyProvider implements IApyProvider, CurrentRateSource {
  readonly source = SOURCE;

  constructor(
    private readonly fetchImpl: typeof fetch = fetch,
    private readonly timeoutMs: number = PROVIDER_FETCH_TIMEOUT_MS,
    /**
     * The deployment's operational kill switch — sources disabled by
     * configuration rather than by declaration. Injected rather than read from
     * `process.env`, because this package must stay environment-free and
     * because an injected restriction is testable without mutating globals.
     */
    private readonly alsoDisabled?: ReadonlySet<string>
  ) {}

  /**
   * The eligible fallback for a subject, or `null` when nothing may stand in.
   *
   * ⚑ THE CATCH BLOCKS NO LONGER DECIDE THIS. Each one used to return the
   * fixture on its own authority; now each one ASKS. `technically eligible` is
   * the second half of the test: a declaration naming a source this adapter
   * cannot actually produce is refused rather than trusted.
   */
  private mayServeFixture(subject: Parameters<typeof fallbackFor>[0]): boolean {
    const decision = fallbackFor(subject, this.alsoDisabled);
    return decision.eligible && decision.source === 'fixture';
  }

  /** The declared fallback fills every leg this source could not observe. */
  async getCurrentApys(protocolIds: ProtocolId[]): Promise<ProtocolApy[]> {
    const observed = await this.observeCurrent(protocolIds, this.timeoutMs);
    return serveCurrentRates(protocolIds, observed, SOURCE, this.alsoDisabled);
  }

  /**
   * What this source observes for each leg, or the reason it does not (`5.1135`).
   * No fallback here: another live source may still answer for the leg.
   */
  async observeCurrent(
    protocolIds: readonly ProtocolId[],
    timeoutMs: number
  ): Promise<Map<ProtocolId, RateObservation>> {
    /**
     * ⚑ THE KILL SWITCH, AT THE POINT OF COLLECTION. A source without
     * `NEW_COLLECTION` never reaches `fetchPools`, so no request is issued —
     * the refusal is not "the response is ignored", it is "the call is not
     * made". The sabotage case asserts the fetch COUNT at this seam, because a
     * downstream controlled-unavailable would look identical either way.
     */
    let pools: RevalidatedEntry<LlamaPool[]> | null = null;
    if (permitsUse(SOURCE, 'NEW_COLLECTION', this.alsoDisabled)) {
      try {
        pools = await waitAtMost(
          fetchPools(this.fetchImpl, this.timeoutMs, RETRY_FAILED_SOURCE_MS),
          timeoutMs
        );
      } catch {
        recordSourceOutcome(SOURCE, 'FAILURE');
        pools = null;
      }
    }
    if (!pools) return new Map(protocolIds.map((id) => [id, 'FETCH_FAILED']));
    const { at, value } = pools;
    const asOf = new Date(at).toISOString(); // when fetched, not when served
    const observed = new Map(protocolIds.map((id) => [id, this.observeLeg(value, id, asOf)]));
    /* Recorded once a value was accepted, never on the answer alone (`5.612`). */
    const accepted = [...observed.values()].some((o) => typeof o === 'object');
    recordSourceOutcome(SOURCE, accepted ? 'SUCCESS' : 'FAILURE');
    return observed;
  }

  private observeLeg(pools: LlamaPool[], protocolId: ProtocolId, asOf: string): RateObservation {
    const { match, refused } = acceptedPool(pools, protocolId);
    if (refused !== null) return refused;
    if (!match) return 'NO_OBSERVATION';
    /**
     * `5.406`/`5.407` §3 · THE OBSERVATION MUST AGREE WITH PRODUCT IDENTITY.
     *
     * `chain` previously read `(match.chain as …) ?? 'Solana'`, so an absent
     * chain became a real, named network — and `ProtocolApy.chain` was never
     * compared to the leg's intended network anywhere in app code, so the
     * invariant held by luck. §3's rule: expected network + matching
     * observation may be used; a MISMATCHED or UNKNOWN network is UNAVAILABLE.
     *
     * Unavailable here means the LIVE OBSERVATION is refused and the leg falls
     * back to its own documented fixture — never another network's data.
     * Making the rate itself null is §8.5 consumer enforcement, i.e. H, which
     * sits behind F/G (`5.355`); this containment must not pull it forward.
     */
    const observed = match.chain as ProtocolApy['chain'];
    /* §10 validation · plausible domain bounds. A rate outside them is a
       payload defect, so the LIVE observation is refused and the leg takes
       the same documented-fixture path a chain mismatch already takes. It is
       never clamped into range: a clamped rate is a fabricated rate. */
    const apyPercent = match.apy as number;
    const refusal = boundsRefusal('APY_CURRENT', apyPercent);
    if (refusal !== null) return refusal;
    return {
      protocolId,
      apyPercent,
      /* `null` when the source omits or garbles it (2026-10-19 review): an UNKNOWN TVL is
         `null` by contract, never a missing key the client has to guess about, and
         never a zero. Display-only; no consumer prices with it. */
      tvlUsd:
        typeof match.tvlUsd === 'number' && Number.isFinite(match.tvlUsd) ? match.tvlUsd : null,
      chain: observed,
      /* Determined, not typed — see `evidenceOrigin.ts`. That entry also
         records that this subject's SEMANTICS (supply/borrow, base/incentive,
         native/bridged) remain undetermined until Block B; origin and
         semantics are separate questions and only the first is answered. */
      stamp: evidenceStamp({ source: SOURCE, origin: originOf(SOURCE, 'APY_CURRENT'), asOf }),
    };
  }

  /**
   * The whole daily history of each rate, asked NOW, for our own copy (`5.1135`, batch 3).
   *
   * ⚑ NEVER FROM THE CACHE AND NEVER A REFERENCE VALUE. A value cached before midnight would be
   * stored as the finished day's; `readAt` is taken BEFORE the request for the same reason. A
   * rate that cannot be read is absent from the answer.
   */
  async readPastRatesNow(
    protocolIds: readonly ProtocolId[]
  ): Promise<Map<ProtocolId, { readonly points: readonly ApyPoint[]; readonly readAt: string }>> {
    const answer = new Map<ProtocolId, { points: ApyPoint[]; readAt: string }>();
    if (!permitsUse(SOURCE, 'NEW_COLLECTION', this.alsoDisabled)) return answer;
    let pools: LlamaPool[];
    try {
      pools = await requestPools(this.fetchImpl, this.timeoutMs);
    } catch {
      return answer;
    }
    await Promise.all(
      protocolIds.map(async (id) => {
        const { match } = acceptedPool(pools, id);
        if (!match) return;
        try {
          const readAt = new Date().toISOString();
          const points = await requestChart(this.fetchImpl, match.pool, this.timeoutMs);
          answer.set(id, { points, readAt });
        } catch {
          /* Absent: the caller asks again or reports it. */
        }
      })
    );
    return answer;
  }

  async getApyHistory(protocolId: ProtocolId, days: number): Promise<ProtocolApyHistory | null> {
    try {
      if (!permitsUse(SOURCE, 'NEW_COLLECTION', this.alsoDisabled)) {
        throw new Error('source may not collect');
      }
      /* ONE budget for the whole call (lane audit 2026-10-20): `/pools` then `/chart` each
         used to get the full timeout, so a slow upstream could take ~2× it — past the
         client's 15 s, where the honest fixture fallback is never seen. The chart step now
         gets only what `/pools` left. */
      const started = Date.now();
      const pools = await fetchPools(this.fetchImpl, this.timeoutMs);
      recordSourceOutcome(SOURCE, 'SUCCESS');
      /* The same acceptance as the current rate — a pool refused there is refused here. */
      const { match, refused } = acceptedPool(pools.value, protocolId);
      if (refused !== null) throw new Error(`pool refused: ${refused}`);
      if (!match) throw new Error('no pool match');

      const entry = await chartCache.revalidate(match.pool, () =>
        requestChart(
          this.fetchImpl,
          match.pool,
          Math.max(1, this.timeoutMs - (Date.now() - started))
        )
      );
      /**
       * ⛑ BUILT THROUGH THE NEUTRAL CONTRACT (Block C).
       *
       * The series is validated once, in one place — non-empty, strictly
       * ascending, never interpolated — and records HOW it was obtained. The
       * typed `ProtocolApyHistory` is then a projection of it, so a stored
       * snapshot or a future high-fidelity reconstruction can arrive through
       * the same door without a Product-facing change.
       */
      const built = buildHistoricalSeries({
        kind: 'RATE',
        protocolId,
        points: entry.value
          .slice(-days)
          .map((pt) => ({ date: pt.date, value: pt.apyPercent, base: pt.apyBasePercent })),
        stamp: evidenceStamp({
          source: SOURCE,
          origin: originOf(SOURCE, 'APY_HISTORY'),
          asOf: new Date(entry.at).toISOString(),
        }),
        via: 'AGGREGATOR',
      });
      if (!built.available) throw new Error(`history refused: ${built.reason}`);
      return {
        protocolId,
        points: built.series.points.map((pt) => ({
          date: pt.date,
          apyPercent: pt.value,
          ...(pt.base !== undefined ? { apyBasePercent: pt.base } : {}),
        })),
        stamp: built.series.stamp,
      };
    } catch {
      recordSourceOutcome(SOURCE, 'FAILURE');
      /**
       * Honest degraded mode — but only if a fallback is ELIGIBLE.
       *
       * This block used to be unconditional: any failure produced a flat series
       * at the fixture APY. The series is still exactly that when the fixture
       * may serve; when it may not, the answer is `null` — refused — rather
       * than a synthetic series nobody cleared.
       */
      if (!this.mayServeFixture('APY_HISTORY')) return null;
      const fx = fixtureFor(protocolId);
      // The ONE fixture calendar (do-not-regress: never a second date ladder beside
      // `fixturePriceSeries`), so APY and price fixtures of one position always share
      // a calendar and replay is never refused as mixed-calendar.
      const points: ApyPoint[] = fixtureDateSeries(days).map((date) => ({
        date,
        apyPercent: fx.apyPercent,
      }));
      return { protocolId, points, stamp: fx.stamp };
    }
  }
}
