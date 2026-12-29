/** Builds a timeline's definition from its data file, once per module: `useTimelineHistory` keeps `eventIds` as an effect dependency. */
import type { TimelineDefinition, TimelineEvent, TimelineNamespace } from './types';

const unique = (values: string[]) => [...new Set(values)];

export function defineTimeline(
  namespace: TimelineNamespace,
  { reviewedAt, events }: { reviewedAt: string; events: readonly TimelineEvent[] }
): TimelineDefinition {
  return {
    namespace,
    events,
    eventIds: events.map((e) => e.id),
    periods: unique(events.map((e) => e.period)),
    topics: unique(events.map((e) => e.topic)),
    reviewedAt,
  };
}

/** The index of the first story of a period (what a period shortcut selects). */
export const firstOfPeriod = ({ events }: TimelineDefinition, period: string) =>
  events.findIndex((e) => e.period === period);
