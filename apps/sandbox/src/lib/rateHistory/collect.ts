/**
 * The daily run that fills `rate_history` (`5.1135`, plan P24 batch 3).
 *
 * Once a day at 23:15 UTC (founder, 2026-12-23: one write a day, always at the same time). It
 * reads both sources fresh, asks again for what is missing, and saves each as soon as it is read. While DeFiLlama is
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
/** No source is asked again after this long, so that saving still fits in the route's 300 s. */
const LAST_TRY_MS = 120_000;

const utcDay = (ms: number): string => new Date(ms).toISOString().slice(0, 10);

type Reading = Map<ContractLeg, StoredRate[]>;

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
async function readAggregator(missing: readonly ContractLeg[]): Promise<Reading> {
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

/**
 * The three contracts, now. A rate belongs to the day it was read: read after midnight, it is no
 * answer for the `day` of this run, and must be reported as missing.
 */
async function readContracts(missing: readonly ContractLeg[], day: string): Promise<Reading> {
  const rates = await new ArbitrumContractRates(
    undefined,
    disabledSources(),
    REQUEST_TIMEOUT_MS
  ).readNow();
  const reading: Reading = new Map();
  for (const id of missing) {
    const rate = rates[id];
    if (rate?.readAt.slice(0, 10) !== day) continue;
    reading.set(id, [
      {
        protocolId: id,
        day,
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

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Try, and try again after each pause while `mayRetry`. The last failure is the caller's. */
async function withRetries<T>(
  attempt: () => Promise<T>,
  sleep: (ms: number) => Promise<void>,
  mayRetry: () => boolean = () => true
): Promise<T> {
  for (const pause of PAUSES_MS) {
    try {
      return await attempt();
    } catch (error) {
      Logger.warn('rate history: trying again', { pauseMs: pause }, error);
      await sleep(pause);
      if (!mayRetry()) throw error;
    }
  }
  return attempt();
}

/** For what is useful but not worth losing a run for. */
async function orZero(what: string, attempt: () => Promise<number>): Promise<number> {
  try {
    return await attempt();
  } catch (error) {
    Logger.warn('rate history: a side step failed', { what }, error);
    return 0;
  }
}

/**
 * One run. Each source is read and saved on its own, so the contract rates, which nobody can read
 * again tomorrow, never wait for DeFiLlama. A source that gives nothing is reported and the other
 * is still saved. Throws, after both are done, when the database refused to save.
 */
export async function collectRateHistory(
  store: RateHistoryStore,
  sleep: (ms: number) => Promise<void> = wait
): Promise<CollectionResult> {
  const started = Date.now();
  const day = utcDay(started);
  const missing: string[] = [];

  const readAndSave = async (
    source: RateHistorySource,
    read: (missing: readonly ContractLeg[], day: string) => Promise<Reading>
  ) => {
    const got: Reading = new Map();
    const lacking = () => CONTRACT_LEGS.filter((id) => !got.has(id));
    if (mayKeepRateHistory(source)) {
      const ask = async () => {
        for (const [id, rows] of await read(lacking(), day)) got.set(id, rows);
        if (lacking().length > 0) throw new Error(`${source}: nothing for ${lacking().join(', ')}`);
      };
      const mayRetry = () => Date.now() - started < LAST_TRY_MS;
      await withRetries(ask, sleep, mayRetry).catch(() => undefined); // reported just below
    }
    missing.push(...lacking().map((id) => `${id}:${source}`));
    const rows = [...got.values()].flat();
    return { rows, written: await withRetries(() => store.save(rows), sleep) };
  };

  const [contracts, aggregator] = await Promise.allSettled([
    readAndSave('arbitrum', readContracts),
    readAndSave('defillama', readAggregator),
  ]);
  if (contracts.status === 'rejected') throw contracts.reason;
  if (aggregator.status === 'rejected') throw aggregator.reason;

  // `save` never changes a finished day, so counting afterwards counts the same.
  const changedAfterFinal = await orZero('count', () =>
    store.countChangedAfterFinal(aggregator.value.rows)
  );
  const removed = await orZero('remove', () => store.removeOld());

  const written = contracts.value.written + aggregator.value.written;
  const complete = missing.length === 0;
  if (changedAfterFinal > 0)
    Logger.warn('rate history: a source changed finished days; ours are kept', {
      days: changedAfterFinal,
    });
  if (complete) Logger.info('rate history: saved', { written, removed });
  else Logger.error('rate history: incomplete', { missing: missing.join(','), written });
  return { complete, missing, written, removed, changedAfterFinal };
}
