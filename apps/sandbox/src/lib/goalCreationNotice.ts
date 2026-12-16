import type { LedgerState } from '@diboas/banking';
type Notice = { goalId: string; projected: string; ratio: number; partial: boolean };
let pending: { session: LedgerState; notice: Notice } | undefined;
export function announceGoal(session: LedgerState, notice: Notice) {
  pending = { session, notice };
}
export function readGoalNotice(session: LedgerState) {
  const item = pending;

  return item?.session === session && session.goals.some((g) => g.goalId === item.notice.goalId)
    ? item.notice
    : null;
}
export function clearGoalNotice() {
  pending = undefined;
}
