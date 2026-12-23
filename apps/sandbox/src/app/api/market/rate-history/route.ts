/**
 * GET /api/market/rate-history · the newest day our own copy of past rates holds, per rate and
 * source (`5.1135`). DATES ONLY, never a rate.
 *
 * WHY IT IS PUBLIC: the daily check `RATE-SOURCE-1` runs outside the app and must see that the
 * saving job still runs. While DeFiLlama answers, nothing else would show that it stopped.
 * Shared cache of an hour, no stale copy: the job writes once a day, and visitors must not be
 * able to keep the database awake.
 */
import { NextRequest, NextResponse } from 'next/server';
import { sql } from '@/lib/database/client';
import { MARKET_ERROR_CACHE_CONTROL } from '@/lib/marketCacheHeaders';
import { Logger } from '@/lib/monitoring/Logger';
import { RateHistoryStore } from '@/lib/rateHistory/RateHistoryStore';
import { checkMarketRateLimit, rateLimitedResponse } from '@/lib/security/rateLimiter';

export async function GET(request: NextRequest): Promise<NextResponse> {
  const rate = await checkMarketRateLimit(request.headers);
  if (!rate.allowed) return rateLimitedResponse(rate);
  try {
    const newest = await new RateHistoryStore(sql).newestDays();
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
