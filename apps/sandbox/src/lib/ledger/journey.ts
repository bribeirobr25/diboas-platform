/**
 * Core-journey actions (P2BD-4 extraction): grant, goals, strategy entry/exit,
 * the time machine, recurring. Composed over the `ledger/core` seam; consumed
 * via the `ledgerClient` barrel. Since S1a (plan P12) each command is an ADAPTER:
 * its rule is a pure decision in `decide/journey.ts` (row 9: `decide/advanceTime.ts`), and this file keeps the
 * command's name and signature and does the writing.
 */

import Decimal from 'decimal.js';
import { computeExitFee, type LedgerState } from '@diboas/banking';
import type { ProtocolApyHistory, ProtocolPriceHistory, StrategyId } from '@diboas/defi';
import { applyDecision } from './applyDecision';
import { browserContext } from './browserContext';
import {
  decideAccomplishGoal,
  decideCreateGoal,
  decideEnterStrategy,
  decideExitPosition,
  decideGrantPlayMoney,
  decidePauseGoal,
  decideRaiseGoalTarget,
  decideResumeGoal,
  decideSetRecurring,
  decideStopGoalStrategies,
  decideTransferGoalCash,
  openPositionsOf,
} from './decide/journey';
import { decideAdvanceTime } from './decide/advanceTime';
import { feeInCents, splitEntry } from './decide/fees';
import { NOTHING } from './decide/types';

export { splitEntry };

/** The R1 claim grant (W-5a), once per ledger. Decision: `decideGrantPlayMoney`. */
export function grantPlayMoney(
  amount: number,
  currency: 'USD' | 'BRL' | 'EUR',
  mode: 'b2c' | 'b2b'
): void {
  applyDecision(decideGrantPlayMoney({ currency }, { amount, mode }, browserContext));
}

/** Pause a goal's PLAN (G3, W-17d). Decision: `decidePauseGoal`. */
export function pauseGoal(goalId: string): void {
  applyDecision(decidePauseGoal({ goalId }, NOTHING, browserContext));
}

/** Resume a paused goal's plan. Decision: `decideResumeGoal`. */
export function resumeGoal(goalId: string): void {
  applyDecision(decideResumeGoal({ goalId }, NOTHING, browserContext));
}

/** Close a reached goal by the user's disposition (G4 / D-e §3). Decision: `decideAccomplishGoal`. */
export function accomplishGoal(
  goalId: string,
  disposition: 'kept-working' | 'held-as-cash' | 'transferred'
): void {
  applyDecision(decideAccomplishGoal({ goalId, disposition }, NOTHING, browserContext));
}

/** "Move to another goal" (G4). Decision: `decideTransferGoalCash`. */
export function transferGoalCash(fromGoalId: string, toGoalId: string): void {
  applyDecision(decideTransferGoalCash({ fromGoalId, toGoalId }, NOTHING, browserContext));
}

/** "Raise the target" (G4), from the raw input string (AUD-E01). Decision: `decideRaiseGoalTarget`. */
export function raiseGoalTarget(goalId: string, newTarget: string): void {
  applyDecision(decideRaiseGoalTarget({ goalId, newTarget }, NOTHING, browserContext));
}

/** Create a goal; an unaffordable funding leg is withheld. Decision: `decideCreateGoal`. */
export function createGoal(input: {
  name: string;
  icon: string;
  targetAmount: number;
  horizonMonths: number;
  fundAmount: number;
}): string {
  return applyDecision(decideCreateGoal(input, NOTHING, browserContext));
}

/** Enter a strategy with the whole committed total (`5.403`, schema v2). Decision: `decideEnterStrategy`. */
export function enterStrategy(input: {
  goalId: string;
  /** A CATALOGUE id, not a free string (a typo is a compile error). */
  strategyId: StrategyId;
  totalFromCash: number;
  networkFeeLocal: number;
}): string {
  const { goalId, strategyId, totalFromCash, networkFeeLocal } = input;
  return applyDecision(
    decideEnterStrategy({ goalId, strategyId, totalFromCash }, { networkFeeLocal }, browserContext)
  );
}

/**
 * The time machine: advance simulated days, replaying real history onto every open position.
 * Decision: `decideAdvanceTime`.
 */
export function advanceTime(
  days: number,
  histories: ProtocolApyHistory[],
  source: 'real' | 'machine' = 'machine',
  priceHistories: ProtocolPriceHistory[] = []
): void {
  applyDecision(
    source === 'real'
      ? decideAdvanceTime(NOTHING, { source, days, histories, priceHistories }, browserContext)
      : decideAdvanceTime({ days }, { source, histories, priceHistories }, browserContext)
  );
}

/**
 * Set, change, or clear (monthlyAmount = 0) a recurring monthly contribution on
 * an open position (C3). Decision: `decideSetRecurring`.
 */
export function setRecurring(input: {
  goalId: string;
  positionId: string;
  monthlyAmount: number;
}): void {
  applyDecision(decideSetRecurring(input, NOTHING, browserContext));
}

/** Exit one open position; both fees are modelled information. Decision: `decideExitPosition`. */
export function exitPosition(input: { positionId: string; networkFeeLocal: number }): void {
  const { positionId, networkFeeLocal } = input;
  applyDecision(decideExitPosition({ positionId }, { networkFeeLocal }, browserContext));
}

/**
 * Preview the full exit numbers for the manifest (no event appended). The
 * shared exit-preview primitive for BOTH the goal-detail exit manifest and
 * G3's "also stop" / G7's ceremony (Step-0 item 7). `previewExit` has no
 * market/gas access of its own (board §8.1a), so the caller passes the network
 * fee it computes via `networkFeeLocal(market.gas, entryChain, usdPriceLocal)`;
 * this returns the whole itemization incl. `net` (what actually lands back in
 * the goal after both fees).
 */
export function previewExit(
  /**
   * ⚑ AUD-C01. This read `getLedgerState()` itself, which made every preview
   * built on it a function of the CLOCK rather than of its arguments: the same
   * `input` object handed to `selectExitPreview` twice, with an entry in
   * between, returned 100.00 then 200.00. A PREVIEW must describe the state the
   * render saw. Commands (`exitPosition`, `stopGoalStrategies`) still read
   * current state on purpose — they act on now, not on a snapshot.
   */
  state: LedgerState,
  positionId: string,
  networkFeeLocal: number
): { gross: string; exitFee: string; networkFee: string; net: string } | null {
  const position = state.positions.find((p) => p.positionId === positionId);
  if (!position || !position.open) return null;
  const gross = new Decimal(position.principal).plus(position.accrued);
  const exitFee = computeExitFee(gross, state.currency);
  const networkFee = feeInCents(networkFeeLocal);
  /**
   * `5.403` — `net` is what ACTUALLY comes back, and in Practice that is the
   * whole gross: the exit and network fees are modelled cost, shown on their own
   * rows, deducted from nothing. The ceremony's approved label for this figure is
   * *"What actually comes back"*, so it must carry the amount the ledger really
   * credits or the confirmation surface would state a number the transaction
   * contradicts — the FC-15 breakage `feeInCents`'s rounding (`decide/fees.ts`)
   * exists to prevent. The fee figures are unchanged, including the per-position floor.
   */
  return {
    gross: gross.toFixed(2),
    exitFee: exitFee.toFixed(2),
    networkFee: networkFee.toFixed(2),
    net: gross.toFixed(2),
  };
}

/** One position's line in an exit ceremony (G7 itemization, FC-15). */
export interface ExitLine {
  positionId: string;
  strategyId: string;
  gross: string;
  exitFee: string;
  networkFee: string;
  net: string;
}

/** The composed preview for stopping N positions (board §3.3). */
export interface StopPreview {
  lines: ExitLine[];
  gross: string;
  exitFee: string;
  networkFee: string;
  net: string;
}

/**
 * Compose an itemized stop preview over the given open positions (G7, board
 * §3.3). Both the single-position and whole-goal ceremonies run through here,
 * so the two can never drift into different arithmetic.
 *
 * Why per-position matters: `computeExitFee` applies the $0.25 floor PER
 * position, so stopping three small positions really does cost three floors.
 * A total computed on the summed gross would understate the true cost, and N
 * network fees would vanish behind one line. Both are exactly the fee-truth
 * breakage G7 exists to prevent.
 */
function composeStop(
  state: LedgerState,
  positions: { positionId: string; strategyId: string }[],
  feeFor: (positionId: string) => number
): StopPreview | null {
  const lines: ExitLine[] = [];
  let gross = new Decimal(0);
  let exitFee = new Decimal(0);
  let networkFee = new Decimal(0);
  for (const position of positions) {
    const preview = previewExit(state, position.positionId, feeFor(position.positionId));
    if (!preview) continue;
    lines.push({
      positionId: position.positionId,
      strategyId: position.strategyId,
      ...preview,
    });
    gross = gross.plus(preview.gross);
    exitFee = exitFee.plus(preview.exitFee);
    networkFee = networkFee.plus(preview.networkFee);
  }
  if (lines.length === 0) return null;
  return {
    lines,
    gross: gross.toFixed(2),
    exitFee: exitFee.toFixed(2),
    networkFee: networkFee.toFixed(2),
    /* `5.403`: the composed total mirrors `previewExit` — the money that comes
       back is the summed gross; the fee totals stay itemized information. */
    net: gross.toFixed(2),
  };
}

/**
 * Preview stopping ONE position — the ceremony's single-position case. Returns
 * the same shape as the goal-level preview so the surface never branches on
 * which entry point opened it. Null when the position is closed or unknown.
 */
export function previewPositionStop(
  state: LedgerState,
  positionId: string,
  networkFeeLocal: number
): StopPreview | null {
  const position = state.positions.find((p) => p.positionId === positionId && p.open);
  if (!position) return null;
  return composeStop(state, [position], () => networkFeeLocal);
}

/**
 * Preview stopping EVERY open position of a goal (G7, board §3.3): the
 * goal-level stop is a COMPOSITION of position exits, never a replacement
 * primitive — and the itemization is the point, not decoration.
 *
 * `feeFor` resolves each position's network fee (the caller owns market/gas
 * access — the same seam `previewExit` uses). Returns null when nothing is
 * open, so the surface can say so instead of rendering a zeroed ceremony.
 */
export function previewGoalStop(
  state: LedgerState,
  goalId: string,
  feeFor: (positionId: string) => number
): StopPreview | null {
  return composeStop(state, openPositionsOf(state, goalId), feeFor);
}

/**
 * Stop every open position of a goal — N `StrategyExited` events under ONE
 * correlationId (one user decision); the money returns to the GOAL as cash.
 * Decision: `decideStopGoalStrategies`.
 */
export function stopGoalStrategies(goalId: string, feeFor: (positionId: string) => number): void {
  applyDecision(decideStopGoalStrategies({ goalId }, { feeFor }, browserContext));
}
