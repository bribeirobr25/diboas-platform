/**
 * etf-suspension.mjs: the switch that pauses ETF-01.
 *
 * HISTORY. The founder paused ETF-01 on 2026-10-18 because the share counts it was scored from
 * could not support a weekly reading, and brought it back on 2026-12-22 on our own daily data
 * (plan MP-12, `lib/etf-weekly.mjs`).
 *
 * WHAT THE SWITCH DOES. While `active` is true, ETF-01 is UNAVAILABLE with
 * `values.variant: 'suspended'` and 0 points, whatever data exist. Weights, thresholds, bands and
 * the 14-point scale do not change. It is the rollback: turn it on, compute, generate, and record
 * the change in the methodology. It never ends by itself, and it never touches earlier records.
 *
 * WHAT IT NO LONGER STATES. The date of a pause is read from the archive (`lib/coverage.mjs`), so
 * a new pause can never be dated to the old one, and the wording names no data route.
 */
import { ETF01_WEIGHT, ETF_VARIANT } from './regime-engine.mjs';

export const ETF01_SUSPENSION = Object.freeze({
  active: false,
  /** The founder decision behind the current value. */
  decidedOn: '2026-12-22',
});

/** The ETF-01 record while the switch is on. */
export function suspendedEtfSignal() {
  return {
    id: 'ETF-01',
    state: 'UNAVAILABLE',
    weight: ETF01_WEIGHT,
    detail:
      'ETF-01 is paused by an explicit decision. Scored unavailable (0 points), not weak; ' +
      'only another explicit decision ends the pause.',
    values: { variant: ETF_VARIANT.SUSPENDED, confidenceEffect: null, holdForReview: false },
    anchor: null,
    anchorKind: 'weekly',
  };
}

/** True when a computed/archived ETF-01 record is the suspension record. */
export function isSuspendedEtf(signal) {
  return signal?.id === 'ETF-01' && signal?.values?.variant === ETF_VARIANT.SUSPENDED;
}
