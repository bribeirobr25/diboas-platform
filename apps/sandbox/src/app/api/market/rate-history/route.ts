/**
 * GET /api/market/rate-history · the newest day our own copy of past rates holds, per rate and
 * source (`5.1135`). DATES ONLY, never a rate.
 *
 * WHY IT IS PUBLIC: the daily check `RATE-SOURCE-1` runs outside the app and must see that the
 * saving job still runs. While DeFiLlama answers, nothing else would show that it stopped.
 *
 * ⚑ ONE DATABASE READ AN HOUR, WHOEVER ASKS. A query string or an `Authorization` header passes
 * the CDN, and a request every few minutes would keep the free database awake until its monthly
 * hours are gone, and with them the saving job. The hour is part of the key, not a `revalidate`:
 * that one would serve yesterday's answer once more and ring the alarm for nothing.
 */
import { unstable_cache } from 'next/cache';
import { NextRequest, NextResponse } from 'next/server';
import { sql } from '@/lib/database/client';
import { MARKET_ERROR_CACHE_CONTROL } from '@/lib/marketCacheHeaders';
import { Logger } from '@/lib/monitoring/Logger';
import { RateHistoryStore } from '@/lib/rateHistory/RateHistoryStore';
import { checkMarketRateLimit, rateLimitedResponse } from '@/lib/security/rateLimiter';

const newestDays = unstable_cache(
  // The hour is only the key.
  (_hour: string) => new RateHistoryStore(sql).newestDays(),
  ['rate-history-newest-days'],
  { revalidate: 7_200 }
);

export async function GET(request: NextRequest): Promise<NextResponse> {
  const rate = await checkMarketRateLimit(request.headers);
  if (!rate.allowed) return rateLimitedResponse(rate);
  try {
    const newest = await newestDays(new Date().toISOString().slice(0, 13));
    return NextResponse.json(
      { newest },
      { headers: { 'Cache-Control': 'public, max-age=0, s-maxage=3600' } }
    );
  } catch (error) {
    Logger.error('market route failed', { route: 'rate-history' }, error);
    return NextResponse.json(
      { error: 'rate_history_unavailable' },
      { status: 503, headers: { 'Cache-Control': MARKET_ERROR_CACHE_CONTROL } }
    );
  }
}
