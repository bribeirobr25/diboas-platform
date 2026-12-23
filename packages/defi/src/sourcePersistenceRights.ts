/**
 * SOURCE PERSISTENCE RIGHTS — which sources may be STORED, declared per source.
 *
 * ⚑ FETCHING AND STORING ARE SEPARATE DECISIONS. Being able to fetch a source
 * never makes it persistable: whether normalized or derived data from a source
 * may be stored is declared here, per source, with its basis named by reference
 * (`LC-LIC-01`, recorded privately) and its owner.
 *
 * ⚑ WHAT THIS CHANGES, AND WHAT IT DOES NOT. The persistable lane was a
 * hard-coded set containing exactly `'fixture'`, so widening it meant editing a
 * predicate. It is now a DECLARATION per source, with its basis stated and its
 * owner named — so widening it is a data change made by whoever actually holds
 * the authority, not a refactor.
 *
 * **The evidence store stays as it was:** the fixture lane persists, no provider does.
 * Since 2026-12-23 (`5.1135`) the daily rates of two sources may be kept in their own table,
 * by the founder's decision. Widening either is a Legal/Founder decision (an explicit review
 * trigger, recorded privately). Engineering declares the shape; it does not grant the right.
 */

import type { EvidenceSourceId } from './types';

export interface PersistenceRight {
  /** May normalized/derived evidence from this source be stored at rest? */
  readonly mayPersistNormalized: boolean;
  /**
   * Days the applicable rights permit retaining, or `null` where no ceiling is
   * stated. Feeds `reconcileRetention`, which refuses to `min()` it against a
   * longer Product requirement.
   */
  readonly permittedCeilingDays: number | null;
  /**
   * May this source's DAILY RATES be kept in Practice's own copy (`rate_history`, `5.1135`)?
   * Separate from `mayPersistNormalized`, which opens the evidence store: that stays shut.
   * The basis is stated because no legal clearance exists or is claimed.
   */
  readonly rateHistory: {
    readonly basis: 'FOUNDER_RISK_ACCEPTANCE';
    readonly legalClearance: 'NOT_CLAIMED';
  } | null;
  /** Who decides, and on what basis. */
  readonly because: string;
}

const PERSISTENCE_RIGHTS: Record<EvidenceSourceId, PersistenceRight> = {
  fixture: {
    mayPersistNormalized: true,
    permittedCeilingDays: null,
    rateHistory: null,
    because:
      'diBoaS-authored reference values. No third-party rights attach, so nothing external constrains storage or retention; the applicable limits are our own purpose-bounding and privacy obligations.',
  },
  coingecko: {
    mayPersistNormalized: false,
    permittedCeilingDays: null,
    rateHistory: null,
    because:
      'Not persisted: the per-source persistence decision (LC-LIC-01, recorded privately) has not opened this source. Opening it is a Legal/Founder decision, not an Engineering one.',
  },
  defillama: {
    mayPersistNormalized: false,
    permittedCeilingDays: null,
    rateHistory: { basis: 'FOUNDER_RISK_ACCEPTANCE', legalClearance: 'NOT_CLAIMED' },
    because:
      'As coingecko for the evidence store (LC-LIC-01). Its daily rates may be kept two years for the past-rates reads of the app (founder, 2026-12-23, recorded privately); no public redistribution.',
  },
  arbitrum: {
    mayPersistNormalized: false,
    permittedCeilingDays: null,
    rateHistory: { basis: 'FOUNDER_RISK_ACCEPTANCE', legalClearance: 'NOT_CLAIMED' },
    because:
      'Public contract state. Its daily rates may be kept two years for the past-rates reads of the app (founder, 2026-12-23, recorded privately); the evidence store stays shut.',
  },
};

export function persistenceRightFor(source: EvidenceSourceId): PersistenceRight {
  return PERSISTENCE_RIGHTS[source];
}

/** May normalized evidence from this source be stored at rest? Fail-closed by declaration. */
export function mayPersistNormalized(source: EvidenceSourceId): boolean {
  return PERSISTENCE_RIGHTS[source].mayPersistNormalized;
}

/** May this source's daily rates be kept in Practice's own copy of past rates? */
export function mayKeepRateHistory(source: EvidenceSourceId): boolean {
  return PERSISTENCE_RIGHTS[source].rateHistory !== null;
}
