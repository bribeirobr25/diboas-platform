/** Period buttons: navigation anchors only; every record stays in one chronological sequence. */
import type { TimelineEvent } from './types';

export interface Period {
  id: string;
  /** The label as shown; `null` means the translated "Future" label. */
  label: string | null;
  eventId: string;
}

export const PERIODS: readonly Period[] = [
  { id: 'origins', label: '2008–2012', eventId: 'bitcoin-domain' },
  { id: 'first-halving', label: '2012–2016', eventId: 'new-issuance-is-cut-in-half' },
  { id: 'second-halving', label: '2016–2024', eventId: 'the-second-halving' },
  { id: 'fourth-halving', label: '2024–2028', eventId: 'the-fourth-halving' },
  { id: 'future', label: null, eventId: 'fifth-halving' },
];

/** The period whose anchor is the last one at or before `index`. */
export function periodForIndex(
  events: readonly Pick<TimelineEvent, 'id'>[],
  index: number
): Period {
  return PERIODS.reduce((active, period) => {
    const anchor = events.findIndex((e) => e.id === period.eventId);
    return anchor >= 0 && index >= anchor ? period : active;
  }, PERIODS[0]);
}
