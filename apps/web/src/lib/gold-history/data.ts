/** Typed access to the gold timeline. The order of `timeline.json` is the order on the page. */
import { defineTimeline } from '@/lib/timelines/define';
import data from './timeline.json';

export const goldTimeline = defineTimeline('gold-history', data);
export const goldEvents = goldTimeline.events;
export const goldEventIds = goldTimeline.eventIds;
