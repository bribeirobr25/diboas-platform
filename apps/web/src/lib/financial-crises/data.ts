/** Typed access to the timeline of financial crises (docs #422). The order of `timeline.json` is the order on the page. */
import { defineTimeline } from '@/lib/timelines/define';
import type { TimelineEvent } from '@/lib/timelines/types';
import { events, reviewedAt } from './timeline.json';

// The cast still lets the compiler refuse a field of the wrong kind; the content test holds the rest.
export const crisesTimeline = defineTimeline('financial-crises', {
  reviewedAt,
  events: events as TimelineEvent[],
});
