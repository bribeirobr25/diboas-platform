/** Typed access to the gold timeline. The order of `timeline.json` is the order on the page. */
import data from './timeline.json';
import type { GoldEvent, GoldPeriod, GoldTopic } from './types';

export const goldEvents = data.events as GoldEvent[];
/** A module constant: `useTimelineHistory` keeps it as an effect dependency. */
export const goldEventIds: readonly string[] = goldEvents.map((e) => e.id);
export const goldReviewedAt = data.reviewedAt;

const unique = <T>(values: T[]): T[] => [...new Set(values)];
export const goldPeriods: GoldPeriod[] = unique(goldEvents.map((e) => e.period));
export const goldTopics: GoldTopic[] = unique(goldEvents.map((e) => e.topic));

/** The index of the first story of a period (what a period shortcut selects). */
export const firstOfPeriod = (period: GoldPeriod) =>
  goldEvents.findIndex((e) => e.period === period);
