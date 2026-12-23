/**
 * The daily run that fills `rate_history` (`5.1135`, plan P24 batch 3).
 *
 * Once a day at 23:15 UTC (founder, 2026-12-23: one write a day, always at the same time). It
 * reads both sources fresh, asks again for what is missing, then writes once. While DeFiLlama is
 * open its answer holds the whole past, so the next run repairs a missed day; a contract knows
 * only the present, so a day nobody read is lost.
 */
import {
  ArbitrumContractRates,
  CONTRACT_LEGS,
  DefiLlamaApyProvider,
  mayKeepRateHistory,
  type ContractLeg,
} from '@diboas/defi';
import { disabledSources } from '@/lib/market/killSwitch';
import { Logger } from '@/lib/monitoring/Logger';
import {
  RATE_HISTORY_DAYS,
  type RateHistorySource,
  type RateHistoryStore,
  type StoredRate,
} from './RateHistoryStore';

const DAY_MS = 86_400_000;
/** One request. Longer than a user would wait: nobody is waiting here. */
const REQUEST_TIMEOUT_MS = 20_000;
/** Pauses before the second and third try. */
const PAUSES_MS = [15_000, 45_000] as const;

const utcDay = (ms: number): string => new Date(ms).toISOString().slice(0, 10);

type Reading = Map<ContractLeg, StoredRate[]>;
export type RateHistoryReader = (missing: readonly ContractLeg[]) => Promise<Reading>;

export interface CollectionResult {
  /** Every rate was read from both sources. */
  readonly complete: boolean;
  /** `rate:source` for each one that could not be read. */
  readonly missing: readonly string[];
  readonly written: number;
  readonly removed: number;
  readonly changedAfterFinal: number;
}

/** DeFiLlama's whole past, limited to the days we keep; one value a day. */
export async function readAggregator(missing: readonly ContractLeg[]): Promise<Reading> {
  const provider = new DefiLlamaApyProvider(undefined, REQUEST_TIMEOUT_MS, disabledSources());
  const answers = await provider.readPastRatesNow(missing);
  const reading: Reading = new Map();
  for (const [id, { points, readAt }] of answers) {
    const today = readAt.slice(0, 10);
    const oldest = utcDay(Date.parse(readAt) - (RATE_HISTORY_DAYS - 1) * DAY_MS);
    // Keyed by day: a repeated day would make the whole statement fail.
    const byDay = new Map<string, StoredRate>();
    for (const p of points) {
      if (!isUtcDay(p.date) || p.date < oldest || p.date > today) continue;
      byDay.set(p.date, {
        protocolId: id as ContractLeg,
        day: p.date,
        source: 'defillama',
        totalPercent: p.apyPercent,
        basePercent: p.apyBasePercent ?? null,
        readAt,
      });
    }
    if (byDay.size > 0) reading.set(id as ContractLeg, [...byDay.values()]);
  }
  return reading;
}

/** The three contracts, now. The rate belongs to the day it was read. */
export async function readContracts(missing: readonly ContractLeg[]): Promise<Reading> {
  const rates = await new ArbitrumContractRates(
    undefined,
    disabledSources(),
    REQUEST_TIMEOUT_MS
  ).readNow();
  const reading: Reading = new Map();
  for (const id of missing) {
    const rate = rates[id];
    if (!rate) continue;
    reading.set(id, [
      {
        protocolId: id,
        day: rate.readAt.slice(0, 10),
        source: 'arbitrum',
        totalPercent: null,
        basePercent: rate.percent,
        readAt: rate.readAt,
      },
    ]);
  }
  return reading;
}

const isUtcDay = (d: string): boolean =>
  /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d)) && utcDay(Date.parse(d)) === d;

/** Try, and try again after each pause. The last failure is the caller's. */
async function withRetries<T>(
  attempt: () => Promise<T>,
  sleep: (ms: number) => Promise<void>
): Promise<T> {
  for (const pause of PAUSES_MS) {
    try {
      return await attempt();
    } catch (error) {
      Logger.warn('rate history: trying again', { pauseMs: pause }, error);
      await sleep(pause);
    }
  }
  return attempt();
}

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * One run. Throws only when the database refuses to save after every try; a source that gives
 * nothing is reported, and what the other one gave is still saved.
 */
export async function collectRateHistory(
  store: RateHistoryStore,
  sources: Readonly<Record<RateHistorySource, RateHistoryReader>> = {
    defillama: readAggregator,
    arbitrum: readContracts,
  },
  sleep: (ms: number) => Promise<void> = wait
): Promise<CollectionResult> {
  const missing: string[] = [];
  const readAll = async (source: RateHistorySource): Promise<StoredRate[]> => {
    if (!mayKeepRateHistory(source)) return [];
    const got: Reading = new Map();
    const lacking = () => CONTRACT_LEGS.filter((id) => !got.has(id));
    await withRetries(async () => {
      for (const [id, rows] of await sources[source](lacking())) got.set(id, rows);
      if (lacking().length > 0) throw new Error(`${source}: no answer for ${lacking().join(', ')}`);
    }, sleep).catch(() => missing.push(...lacking().map((id) => `${id}:${source}`)));
    return [...got.values()].flat();
  };
  const [aggregator, contracts] = await Promise.all([readAll('defillama'), readAll('arbitrum')]);
  const rows = [...aggregator, ...contracts];

  const changedAfterFinal = await withRetries(
    () => store.countChangedAfterFinal(aggregator),
    sleep
  );
  const written = await withRetries(() => store.save(rows), sleep);
  const removed = await withRetries(() => store.removeOld(), sleep);

  const result = {
    complete: missing.length === 0,
    missing,
    written,
    removed,
    changedAfterFinal,
  };
  if (changedAfterFinal > 0)
    Logger.warn('rate history: a source changed finished days; ours are kept', {
      days: changedAfterFinal,
    });
  if (result.complete) Logger.info('rate history: saved', { written, removed });
  else Logger.error('rate history: incomplete', { missing: missing.join(','), written });
  return result;
}
