/** Status and year labels as catalogue keys (btc-history's `statusLabel` and `yearLabel`). */
import type { TimelineEvent } from './types';
import { uiKey } from './keys';

export const UNDATED = 'Undated';

/** The status label key of a record: milestone, proposal, developing or historical. */
export function statusKey(e: Pick<TimelineEvent, 'kind' | 'developing'>): string {
  if (e.kind === 'milestone') return uiKey('status.milestone');
  if (e.kind === 'proposal') return uiKey('status.proposal');
  return uiKey(e.developing ? 'status.developing' : 'status.historical');
}

/** A year as shown: numbers and "≈2028" as they are; "Undated" is translated by the caller through this key. */
export const isUndated = (year: string) => year === UNDATED;
export const UNDATED_KEY = 'btc-history-ui.years.undated';
