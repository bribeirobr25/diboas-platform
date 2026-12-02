/**
 * S1a (plan P12, P12b): the time machine's decision, row 9. It runs for every returning user
 * (`useSettleToNow`) and for the Time Machine screen, so it moved alone and last. A mechanical rewrite
 * of `ledger/journey.ts` (D9): state, ids and the clock come through `ctx`, at the same points and in
 * the same order; object literals keep their field order (it is the stored order).
 */
import {
  PROTOCOL_RETURN_MODEL,
  getStrategy,
  type ProtocolApyHistory,
  type ProtocolPriceHistory,
} from '@diboas/defi';
import { planAdvance, type PositionLeg } from '../../advancePlanner';
import { stamp } from './stamp';
import { emitted, type Decision, type DecisionContext, type Nothing } from './types';

/** The evidence to replay; a server sources its own (Appendix A row 9). */
interface AdvanceEvidence {
  histories: ProtocolApyHistory[];
  priceHistories: ProtocolPriceHistory[];
}
/** On the Time Machine screen the person asks for a number of days. */
export interface MachineAdvanceIntent {
  days: number;
}
export interface MachineAdvanceEnv extends AdvanceEvidence {
  source: 'machine';
}
/** On a real settle nobody asks: the environment derives the days from the clock. */
export interface RealAdvanceEnv extends AdvanceEvidence {
  source: 'real';
  days: number;
}

/**
 * The time machine: advance simulated days, replaying real APY history onto
 * every open position (blended by the strategy's allocation weights).
 *
 * Accrual is replayed in SEGMENTS on the merged monthly grid
 * (`accrualSegmentDays`: the 30-day cadence unioned with this position's
 * deposit days), so each contribution compounds from its own day (an annuity
 * replay) AND a plan-less advance still produces a real path rather than one
 * year-long jump. Every segment passes the GLOBAL `toDay` as `anchorDay`
 * (A-1) — segment slices are then contiguous and their union equals the
 * single-call slice. Deposits are bounded by the
 * shared Working pool, granted in strict day order across all positions (a
 * partial last deposit, then paused). A move within the reconciliation `held`
 * set → the invariant holds by construction.
 */
export function decideAdvanceTime(
  intent: MachineAdvanceIntent,
  env: MachineAdvanceEnv,
  ctx: DecisionContext
): Decision<void, never>;
export function decideAdvanceTime(
  intent: Nothing,
  env: RealAdvanceEnv,
  ctx: DecisionContext
): Decision<void, never>;
export function decideAdvanceTime(
  intent: MachineAdvanceIntent | Nothing,
  env: MachineAdvanceEnv | RealAdvanceEnv,
  ctx: DecisionContext
): Decision<void, never> {
  const { histories, priceHistories, source } = env;
  const days = env.source === 'real' ? env.days : intent.days;
  const state = ctx.readState();
  const toDay = state.simDay + days;
  const byProtocol = new Map(histories.map((h) => [h.protocolId, h]));
  const priceByProtocol = new Map(priceHistories.map((h) => [h.protocolId, h]));
  const correlationId = ctx.newId();
  const open = state.positions.filter((p) => p.open);

  // Per-position LEGS (§4.8 G8), built once and reused for every segment.
  //
  // The leg's kind decides what gets replayed: a `lending` leg replays its APY
  // series, a `market` leg replays the token's own PRICE series with nothing
  // added on top. That second case is what finally lets a growth position FALL
  // — APY series are non-negative, so before this the money could only ever go
  // up, which is the most dangerous lesson a practice app can teach.
  const legsByPosition = new Map<string, PositionLeg[]>();
  /** Catalog-resolved positions, replayable or not (batch D — see the planner). */
  const catalogPositions = new Set<string>();
  for (const position of open) {
    const strategy = getStrategy(position.strategyId);
    if (!strategy) continue;
    /**
     * ⚑ I-G1d (`5.105`). A leg with NO history is UNAVAILABLE, not flat.
     *
     * This used to substitute `[1]` for a missing price series and `[0]` for a
     * missing APY series, so the leg silently held its value — "invented data
     * wearing a fixture stamp", as the interim test that pinned it said. The
     * consequence was worst exactly where it mattered: a growth position whose
     * price feed was missing could not fall, which is the one lesson a practice
     * app must never teach.
     *
     * `null` here means "this position cannot be replayed for this span". Time
     * still advances, its DEPOSITS still fire and the trail is still written —
     * what does NOT happen is an accrual claiming earnings nobody can evidence.
     * MISSING is not zero, and it is not flat either.
     *
     * ⚑ The deposits only survive because of batch D: this position is omitted
     * from `legsByPosition` but recorded in `catalogPositions`, and the planner
     * gates its Working reservation on the latter. An earlier revision of this
     * comment claimed "deposits still fire" while the planner still gated them
     * on `legsByPosition` — it did not, and `ledgerClient`'s paused-goal test
     * caught it. The two maps must both be passed for this to stay true.
     */
    const legs: (PositionLeg | null)[] = strategy.allocation.map((leg) => {
      const model = PROTOCOL_RETURN_MODEL[leg.protocolId];
      if (model.kind === 'market') {
        const history = priceByProtocol.get(leg.protocolId);
        if (!history || history.points.length === 0) return null;
        return {
          kind: 'market',
          weightPercent: leg.weightPercent,
          price: {
            points: history.points.map((p) => p.priceUsd),
            /* I-G1a: the dates ride along instead of being discarded here —
               dropping them is what left the replay unable to anchor to a
               calendar window (5.105). */
            dates: history.points.map((p) => p.date),
            /* `5.440` · record the source, do not re-derive it from its name.
               This read `stamp.source === 'coingecko' ? 'coingecko' : 'fixture'`
               — a coercion that would have written 'fixture' for any SUBSTITUTED
               provider's genuinely live series, i.e. a false provenance record
               in an append-only event. The stamp already says what it is. */
            source: history.stamp.source,
          },
        };
      }
      const history = byProtocol.get(leg.protocolId);
      if (!history || history.points.length === 0) return null;
      return {
        kind: 'lending',
        weightPercent: leg.weightPercent,
        apy: {
          points: history.points.map((p) => p.apyPercent),
          /* I-G1a — see the market leg above. `ApyPoint` carries `date`. */
          dates: history.points.map((p) => p.date),
          /* `5.440` — see the market leg above. */
          source: history.stamp.source,
        },
      };
    });
    /* The STRATEGY resolved, so this position is catalog-valid and still owes
       its recurring deposits even when it cannot be replayed (batch D). Recorded
       BEFORE the all-or-nothing check below, which is about replayability only. */
    catalogPositions.add(position.positionId);
    /* All-or-nothing per POSITION (Strategy/M&E §7: PARTIALLY-EVIDENCED POSITION
       = WHOLE-POSITION REPLAY UNAVAILABLE). A partially-replayable position would
       report some legs' movement as the whole position's, understating or
       overstating by the missing legs' weight — and "do not present evidenced
       minority legs as the whole-position result" is explicit. Omitting it from
       this map is the "cannot replay" path; the planner still emits its
       deposits because `catalogPositions` holds it. */
    if (legs.some((l) => l === null)) continue;
    legsByPosition.set(position.positionId, legs as PositionLeg[]);
  }

  /**
   * The replay's calendar window (`5.105`, I-G1c).
   *
   * A `machine` advance replays HISTORY, so it must continue where the previous
   * machine advance stopped. The epoch is pinned once — the oldest date the
   * first advance's series actually carried — and where the next window starts is
   * derived (`simDay − realSettledDays` = machine days already advanced). That is the
   * CALENDAR position; each position's own walk starts at the first day of the advance
   * (`advancePlanner.ts`, lane audit 2026-10-21 B1/B5).
   *
   * A `real` advance gets NO window: real elapsed days correspond to the newest
   * real days, which is exactly what the historic anchoring gives.
   */
  const oldestDate = (() => {
    /**
     * The epoch must be a day the corpus can actually replay FROM — not merely
     * the oldest date it mentions.
     *
     * ⚑ CORRECTED 2026-09-16, and this is why it matters. A PRICE factor is
     * `price[d] / price[d-1]`, so a price series' oldest REPLAYABLE day is its
     * SECOND date; there is no day before its first. Anchoring the epoch to the
     * oldest date therefore made the first segment of every market replay
     * uncoverable. That went unnoticed for as long as an uncoverable window fell
     * back to historic anchoring — the segment replayed a recent tail instead,
     * and nothing said so. Once the refusal landed (`5.105` §2/§3) it surfaced
     * immediately as a refused first span.
     *
     * And it is the LATEST of the per-series oldest-replayable days, never the
     * earliest: §2 requires the window to be coverable by EVERY economically
     * material leg, so an epoch one series cannot reach is an epoch that refuses
     * the whole position.
     */
    const oldestReplayable: string[] = [];
    const dated = (points: Array<{ date?: string }>) =>
      points
        .map((p) => p.date)
        .filter((d): d is string => typeof d === 'string' && d.length > 0)
        .sort();
    for (const h of histories) {
      const ds = dated(h.points);
      if (ds.length > 0) oldestReplayable.push(ds[0]);
    }
    for (const h of priceHistories) {
      const ds = dated(h.points);
      // A single dated price point can never yield a factor.
      if (ds.length > 1) oldestReplayable.push(ds[1]);
    }
    return oldestReplayable.length > 0 ? oldestReplayable.sort().at(-1) : undefined;
  })();
  const epoch = source === 'machine' ? (state.replayEpoch ?? oldestDate) : undefined;
  const machineDaysBefore = state.simDay - state.realSettledDays;
  const windowStartDate = (() => {
    if (epoch === undefined) return undefined;
    const d = new Date(`${epoch}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + machineDaysBefore);
    return d.toISOString().slice(0, 10);
  })();

  // The money-moving logic lives in the pure planner (unit tested); this layer
  // only supplies the store-derived inputs and the event stamps.
  const events = planAdvance({
    positions: open.map((p) => ({
      positionId: p.positionId,
      goalId: p.goalId,
      principal: p.principal,
      accrued: p.accrued,
      accruedThroughSimDay: p.accruedThroughSimDay,
    })),
    // G3/W-17d: a paused goal's schedules are INERT while paused (the pause
    // sheet says "stops your weekly plan" — auto-deposits must honor that or
    // the copy lies). Derived, not stored: resume re-activates them untouched.
    schedules: state.recurring.filter((r) => {
      const goal = state.goals.find((g) => g.goalId === r.goalId);
      return goal ? goal.status === 'active' : false;
    }),
    workingStart: state.buckets.working,
    legsByPosition,
    catalogPositions,
    toDay,
    days,
    source,
    windowStartDate,
    /* `5.105` §2/§3: an undated corpus produces no epoch (empty dates are
       filtered out of `oldestDate` above), and for a MACHINE advance that is an
       evidence statement, not a configuration choice — so the planner refuses
       the span and discloses it instead of replaying a recent month. A `real`
       settle needs no window at all and never refuses. */
    calendarEvidence: source === 'machine' && epoch === undefined ? 'none' : 'present',
    stamp: () => stamp(correlationId, ctx),
  });
  /* Pin the epoch on the first machine advance so every later one continues the
     same window. `state.replayEpoch` already set ⇒ nothing to pin. */
  const pin =
    source === 'machine' && state.replayEpoch === null && epoch !== undefined
      ? { replayEpoch: epoch }
      : {};
  return emitted(
    undefined,
    events.map((e) => (e.type === 'TimeAdvanced' ? { ...e, ...pin } : e))
  );
}
