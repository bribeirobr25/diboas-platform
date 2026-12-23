/**
 * GET /api/cron/rate-history · saves the day's rates in Practice's own copy (`5.1135`).
 *
 * Scheduled by `crons` in apps/sandbox/vercel.json, once a day at 23:15 UTC. Vercel sends
 * `Authorization: Bearer ${CRON_SECRET}`. Without the secret set it answers 503 and does nothing;
 * a wrong bearer gets 401. The answer names what was missing, never a rate. Running it twice
 * is harmless. A stopped job is noticed by `RATE-SOURCE-1`, which reads
 * `/api/market/rate-history`.
 */
import { NextRequest, NextResponse } from 'next/server';
import { sql } from '@/lib/database/client';
import { timingSafeEqualStr } from '@/lib/gate';
import { Logger } from '@/lib/monitoring/Logger';
import { collectRateHistory } from '@/lib/rateHistory/collect';
import { RateHistoryStore } from '@/lib/rateHistory/RateHistoryStore';

export const dynamic = 'force-dynamic';
/** Three tries at each step, with pauses; the project's default of 30 s is for users. */
export const maxDuration = 300;

const answer = (body: unknown, status: number) =>
  NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

export async function GET(request: NextRequest): Promise<NextResponse> {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    Logger.error('rate history: CRON_SECRET is not set; the job cannot run');
    return answer({ error: 'not_configured' }, 503);
  }
  if (!timingSafeEqualStr(request.headers.get('authorization') ?? '', `Bearer ${secret}`))
    return answer({ error: 'unauthorized' }, 401);
  try {
    const result = await collectRateHistory(new RateHistoryStore(sql));
    return answer({ ok: result.complete, ...result }, result.complete ? 200 : 500);
  } catch (error) {
    Logger.error('rate history: not saved', undefined, error);
    return answer({ ok: false, error: 'not_saved' }, 500);
  }
}
