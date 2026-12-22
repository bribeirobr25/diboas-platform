/**
 * GET /api/market?currency=USD|BRL|EUR
 *
 * The server-side data seam: providers run HERE (keys and caches stay
 * server-side — SANDBOX_RULES R-6), the client receives stamped values.
 * Returns current APYs for the six execution protocols, per-chain gas, and
 * the USDC local price (the honest USD→local conversion for gas display).
 */

import { after, NextRequest, NextResponse } from 'next/server';
import {
  PROTOCOL_IDS,
  type Chain,
  type DisplayCurrency,
  type ProtocolApy,
  type ProtocolId,
} from '@diboas/defi';
import { getApyProvider, getGasProvider, getPriceProvider } from '@/lib/market/factory';
import { ingestNetworkCosts } from '@/lib/evidence/ingest';
import { MARKET_CACHE_CONTROL, MARKET_ERROR_CACHE_CONTROL } from '@/lib/marketCacheHeaders';
import { checkMarketRateLimit, rateLimitedResponse } from '@/lib/security/rateLimiter';
import { Logger } from '@/lib/monitoring/Logger';

/* The one exhaustive list (`PROTOCOL_IDS`, defi) — a new protocol cannot be left out. */
const PROTOCOLS: ProtocolId[] = [...PROTOCOL_IDS];
/**
 * The chains the product actually enters on (`5.352`).
 *
 * Every strategy in the catalogue is Arbitrum or Solana, so quotes for
 * Ethereum/Bitcoin/Sui were fetched, serialised and shipped on every market
 * read while no surface could ever resolve them: `networkFeeLocal` and
 * `gasStampFor` both look a quote up by `strategy.entryChain`.
 */
/** The two networks a Practice entry settles on — not `@diboas/defi`'s `CHAINS` (every chain). */
const GAS_CHAINS: Chain[] = ['Arbitrum', 'Solana'];

/** The sources of the last answer of this server instance; a change is logged once, no rates. */
let lastRateSources: string | null = null;
function noteRateSources(apys: readonly ProtocolApy[]): void {
  const sources = apys.map((a) => `${a.protocolId}:${a.stamp.source}`).join(' ');
  if (sources === lastRateSources) return;
  lastRateSources = sources;
  Logger.info('market rate sources', { sources });
}

/* Providers resolve through the `5.243` seam — never constructed here. */

function parseCurrency(value: string | null): DisplayCurrency {
  return value === 'BRL' || value === 'EUR' ? value : 'USD';
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  /**
   * `5.213` · R-5 / `SANDBOX_SPEC_D-F` (FT-4). Refuse BEFORE any provider is
   * touched — a limiter that runs after the fetch has limited nothing that
   * costs anything.
   */
  const rate = await checkMarketRateLimit(request.headers);
  if (!rate.allowed) return rateLimitedResponse(rate);

  const currency = parseCurrency(request.nextUrl.searchParams.get('currency'));
  try {
    const [apys, usdcQuotes, gasQuotes] = await Promise.all([
      getApyProvider().getCurrentApys(PROTOCOLS),
      getPriceProvider().getPrices(['USDC'], currency),
      Promise.all(GAS_CHAINS.map((chain) => getGasProvider().getGas(chain))),
    ]);
    noteRateSources(apys);
    /**
     * ⛑ A REFUSED CHAIN IS OMITTED, NEVER ZERO-FILLED (Block C).
     *
     * `getGas` is refusable now that the port admits a source which can fail.
     * A missing chain already reaches `unavailableEvidence('NO_OBSERVATION')`
     * in `normalize.ts`, so absence is handled — while a placeholder row would
     * be a fabricated cost, which `MISSING != 0` forbids.
     */
    const gas = gasQuotes.filter((q): q is NonNullable<typeof q> => q !== null);
    /**
     * F-A · the evidence persistence path runs AFTER the response.
     *
     * `after()` is what keeps this increment honest: the response bytes and the
     * request latency are unchanged because the response is already composed and
     * returned before ingestion starts. Nothing rendered reads persisted
     * evidence — F-B is the first Product consumer — and a persistence failure
     * cannot reach this route's result, because the promise is not awaited here.
     *
     * Only fixture/MODELLED, unconverted, USD network cost is eligible
     * (LC-LIC-01 scope guard in `evidence/eligibility.ts`); everything else is
     * refused and logged, never persisted.
     */
    after(async () => {
      /* The CURRENT-FACING moment for the 90-day retention window, captured at
         the request that produced this evidence — not inside the store, so the
         boundary stays explicit and testable. */
      await ingestNetworkCosts(gas, new Date().toISOString());
    });
    return NextResponse.json(
      {
        currency,
        apys,
        gas,
        /** Local units per 1 USD-pegged dollar (via the USDC quote). */
        /* ⚑ AUD-F05. `?? 1` asserted 1:1 parity with the ledger currency —
           a fabricated FX rate for BRL/EUR, not a neutral default. */
        usdPriceLocal: usdcQuotes[0]?.price ?? null,
        usdPriceStamp: usdcQuotes[0]?.stamp ?? null,
      },
      { headers: { 'Cache-Control': MARKET_CACHE_CONTROL } }
    );
  } catch (error) {
    // Providers already fail open; this is the belt to their suspenders. An error
    // that reaches it is unexpected (a factory throw, a coding error), so it is
    // LOGGED — no user data is in scope (2026-10-18 lane audit, P12/R-14).
    Logger.error('market route failed', { route: 'market' }, error);
    return NextResponse.json(
      { error: 'market_unavailable' },
      { status: 503, headers: { 'Cache-Control': MARKET_ERROR_CACHE_CONTROL } }
    );
  }
}
