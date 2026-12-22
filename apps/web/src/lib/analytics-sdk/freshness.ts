/**
 * Read-time freshness evaluation (PENDING_ALL 5.173).
 *
 * THE DEFECT THIS EXISTS FOR: `deriveDataStatus()` runs ONCE, at generation,
 * with `run = computed_at`, and its verdict is frozen into static JSON that is
 * then served for a week. `DataFreshnessBadge` does no date maths. So the panel
 * could not degrade: the moment a cycle slipped or a PR sat unmerged, the page
 * kept asserting a freshness it could not have. Measured on production
 * 2026-09-12: seven sources rendering FRESH / HIGH while two FRED anchors were
 * 15 days old against the pipeline's own 14-day allowance. **This was the
 * steady state, not an incident** — FRED anchors are ~10 days old at generation
 * and the artifact serves for 7 more, so even a punctual pipeline published a
 * false FRESH roughly 3 days in every 7.
 *
 * WHY IT IS SHAPED LIKE THIS — the cadence POLICY stays in the pipeline
 * (`scripts/market-refresh/lib/data-status.mjs`), which is the only place that
 * knows the doc-02 rules. It now ships `delayed_after` per source: the instant
 * its own rule flips FRESH to DELAYED. This module does arithmetic against that
 * instant and nothing else. Two consequences worth stating:
 *   - shipped code never imports build tooling (no `src` file imports from
 *     `scripts/`, and this does not become the first);
 *   - there is no second copy of the cadence rules to drift, which was the
 *     failure mode the fix had to avoid, not create.
 *
 * DIRECTION IS ONE-WAY. This can only ever DOWNGRADE. It never promotes a
 * source the pipeline called DELAYED or UNAVAILABLE back to FRESH: the
 * pipeline knows things (a missing candle, a warm-up count) that a clock does
 * not, and time never makes a stale source fresh.
 *
 * This module stays: no analytics API that would compute freshness server-side is planned (no
 * diBoaS Analytics product "for now", `DR-2026-11-11-market-cleanup-decisions` item 13; C2-S G1).
 */

import type { DataStatus, ConfidenceLevel, FreshnessStatus } from './types';

function isPast(instant: string | null | undefined, now: Date): boolean {
  if (!instant) return false;
  const t = Date.parse(instant);
  return Number.isFinite(t) && now.getTime() > t;
}

/**
 * Recompute the headline confidence from the (possibly downgraded) sources.
 * Mirrors `deriveDataStatus`'s rule exactly — HIGH when all fresh, LOW when two
 * or more are unavailable, any source is past its own `stale_after` or carries a LOW effect,
 * MODERATE otherwise. The equivalence test pins the two together at
 * `now === computed_at`, so a change to one that is not made to the other fails.
 */
function overallConfidence(sources: DataStatus['sources'], now: Date): ConfidenceLevel {
  const unavailable = sources.filter((s) => s.status === 'UNAVAILABLE').length;
  const delayed = sources.filter((s) => s.status === 'DELAYED' || s.status === 'STALE').length;
  const pastStale = sources.some((s) => isPast(s.stale_after, now));
  if (unavailable >= 2 || pastStale || sources.some((s) => s.confidence_effect === 'LOW'))
    return 'LOW';
  if (delayed || unavailable) return 'MODERATE';
  return 'HIGH';
}

/**
 * Apply the clock to a generated panel. Pure; returns a new object.
 *
 * @param status the panel as generated at build time
 * @param now    evaluation instant (injected — never read from the ambient clock
 *               here, so the behaviour is testable at any date)
 */
export function applyReadTimeFreshness(status: DataStatus, now: Date): DataStatus {
  const sources = status.sources.map((src) => {
    // Two thresholds, in order of severity. STALE was in the type and rendered
    // by `DataFreshnessBadge` (icon + a correct label in all four locales) but
    // NOTHING ever emitted it: the panel could only ever say "Delayed" while
    // the headline dropped to LOW because something was past its stale_after,
    // leaving a reader told the confidence is low and no row saying which
    // source is the reason. The architecture review listed "also make STALE
    // reachable" as part of this item; this is that half.
    if (src.status === 'FRESH' || src.status === 'DELAYED') {
      if (isPast(src.stale_after, now)) return { ...src, status: 'STALE' as FreshnessStatus };
    }
    if (src.status === 'FRESH' && isPast(src.delayed_after, now)) {
      return { ...src, status: 'DELAYED' as FreshnessStatus };
    }
    return src;
  });

  return {
    ...status,
    sources,
    // STALE is a worse DELAYED, not a different axis: the panel summary's
    // "not fresh" list must still name it, or the worst case disappears from
    // the summary while the headline blames it.
    delayed_sources: sources
      .filter((s) => s.status === 'DELAYED' || s.status === 'STALE')
      .map((s) => s.source),
    unavailable_sources: sources.filter((s) => s.status === 'UNAVAILABLE').map((s) => s.source),
    ...withLowCauses(sources, now),
  };
}

/** The confidence, plus (only when LOW) the facts that made it LOW, at the same `now`. */
function withLowCauses(
  sources: DataStatus['sources'],
  now: Date
): Pick<DataStatus, 'overall_confidence' | 'low_confidence_causes'> {
  const overall_confidence = overallConfidence(sources, now);
  if (overall_confidence !== 'LOW') return { overall_confidence };
  return {
    overall_confidence,
    low_confidence_causes: {
      past_stale: sources.filter((s) => isPast(s.stale_after, now)).map((s) => s.source),
      unavailable: sources.filter((s) => s.status === 'UNAVAILABLE').map((s) => s.source),
      insufficient: sources.filter((s) => s.confidence_effect === 'LOW').map((s) => s.source),
    },
  };
}
