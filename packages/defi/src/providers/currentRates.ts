/**
 * CURRENT RATES FROM SEVERAL LIVE SOURCES (`5.1135`).
 *
 * DeFiLlama has announced that its free addresses will close. Each source answers for the
 * legs it can observe; a leg no source answered takes the declared fallback, exactly as it
 * did when there was one source. The order of the sources is the order of preference.
 *
 * ⚑ A SECOND SOURCE IS NOT A FALLBACK. Its value is an observation with its own stamp, so
 * `fallbackUsed` stays false. Whether the reference values may stand in when every source
 * failed is still `fallbackFor`'s decision, never this module's.
 */

import { recordEvidenceEvent, type EvidenceReason } from '../evidenceObservability';
import type { EvidenceSourceId, ProtocolApy, ProtocolId } from '../types';
import { PROVIDER_FETCH_TIMEOUT_MS } from '../types';
import type { IApyProvider, ProtocolApyHistory } from '../types';
import { FallbackOnlyApyProvider } from './fallbackOnly';

/** What a source says about one leg: an observation, or why there is none. */
export type RateObservation = ProtocolApy | EvidenceReason;

export interface CurrentRateSource {
  readonly source: EvidenceSourceId;
  /** Never throws. A leg missing from the answer is one this source does not know. */
  observeCurrent(
    protocolIds: readonly ProtocolId[],
    timeoutMs: number
  ): Promise<Map<ProtocolId, RateObservation>>;
}

const isObservation = (o: RateObservation | undefined): o is ProtocolApy => typeof o === 'object';

/** Serve what was observed; give every other leg the declared fallback, or omit it. */
export async function serveCurrentRates(
  protocolIds: readonly ProtocolId[],
  observed: ReadonlyMap<ProtocolId, RateObservation>,
  primary: EvidenceSourceId,
  alsoDisabled?: ReadonlySet<string>
): Promise<ProtocolApy[]> {
  const missing = protocolIds.filter((id) => !isObservation(observed.get(id)));
  const fallback = await new FallbackOnlyApyProvider(alsoDisabled).getCurrentApys(missing);
  const served: ProtocolApy[] = [];
  for (const id of protocolIds) {
    const seen = observed.get(id);
    if (isObservation(seen)) {
      recordEvidenceEvent({
        subject: 'APY_CURRENT',
        source: seen.stamp.source,
        leg: id,
        outcome: 'SERVED_PRIMARY',
      });
      served.push(seen);
      continue;
    }
    const substitute = fallback.find((a) => a.protocolId === id);
    recordEvidenceEvent({
      subject: 'APY_CURRENT',
      source: primary,
      leg: id,
      outcome: substitute ? 'SERVED_FALLBACK' : 'REFUSED',
      reason: seen ?? 'NO_OBSERVATION',
    });
    /* A refused leg is OMITTED, never zero-filled: absence is what
       `strategyRateAvailability` already turns into NO_OBSERVATION. */
    if (substitute) served.push(substitute);
  }
  return served;
}

/** The first source gets this much of the time limit, so the next one always has some left. */
const FIRST_SOURCE_SHARE = 0.625;
/** After a source could not be read at all, it is not asked again for this long. */
const PAUSE_MS = 60_000;

/**
 * Current rates from `sources` in order; past rates from `history`, unchanged.
 *
 * All steps share ONE limit: a hanging first source must not cost the user the answer of
 * the second.
 */
export class MultiSourceApyProvider implements IApyProvider {
  private readonly pausedUntil = new Map<EvidenceSourceId, number>();

  constructor(
    readonly sources: readonly [CurrentRateSource, ...CurrentRateSource[]],
    private readonly history: IApyProvider,
    private readonly alsoDisabled?: ReadonlySet<string>,
    private readonly timeoutMs: number = PROVIDER_FETCH_TIMEOUT_MS
  ) {}

  async getCurrentApys(protocolIds: ProtocolId[]): Promise<ProtocolApy[]> {
    const deadline = Date.now() + this.timeoutMs;
    const observed = new Map<ProtocolId, RateObservation>();
    for (const [i, source] of this.sources.entries()) {
      const wanted = protocolIds.filter((id) => !isObservation(observed.get(id)));
      const left = deadline - Date.now();
      if (wanted.length === 0 || left <= 0) break;
      if (Date.now() < (this.pausedUntil.get(source.source) ?? 0)) continue;
      const isLast = i === this.sources.length - 1;
      const answer = await source.observeCurrent(
        wanted,
        isLast ? left : Math.round(left * FIRST_SOURCE_SHARE)
      );
      for (const [id, observation] of answer) {
        /* The first reason is kept: it says why the preferred source did not answer. */
        if (isObservation(observation) || !observed.has(id)) observed.set(id, observation);
      }
      const said = [...answer.values()];
      if (said.length > 0 && said.every((o) => o === 'FETCH_FAILED'))
        this.pausedUntil.set(source.source, Date.now() + PAUSE_MS);
    }
    return serveCurrentRates(protocolIds, observed, this.sources[0].source, this.alsoDisabled);
  }

  getApyHistory(protocolId: ProtocolId, days: number): Promise<ProtocolApyHistory | null> {
    return this.history.getApyHistory(protocolId, days);
  }
}
