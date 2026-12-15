/**
 * The synced btc-history data, typed, plus the lists the page derives from it. The data files are written only by
 * `scripts/btc-history/sync.mjs` and guarded by BTC-SYNC-1; counts are derived here, never hard-coded (D-A17).
 */
import timelineJson from './data/timeline.json';
import imagesJson from './data/images.json';
import type { ImageRecord, ImagesData, TimelineData, TimelineEvent, TimelineSource } from './types';

export const timeline = timelineJson as TimelineData;
export const imagesData = imagesJson as ImagesData;

export const events: readonly TimelineEvent[] = timeline.events;
export const eventIds: readonly string[] = events.map((e) => e.id);
export const historical = events.filter((e) => e.kind === 'history');
export const milestones = events.filter((e) => e.kind === 'milestone');
export const proposals = events.filter((e) => e.kind === 'proposal');

const sourcesById = new Map<string, TimelineSource>(timeline.sources.map((s) => [s.id, s]));
/** The cited source of a story. Every id resolves (content.test.ts). */
export function sourceById(id: string): TimelineSource {
  const source = sourcesById.get(id);
  if (!source) throw new Error(`Unknown btc-history source ${id}`);
  return source;
}

/** The image record of a story. Every story has one (content.test.ts); a missing one falls to the section boundary. */
export function imageFor(art: number): ImageRecord {
  const image = imagesData.images[String(art)];
  if (!image) throw new Error(`Missing reviewed timeline image: ${art}`);
  return image;
}

/** Distinct years in chronological order, for the archive's year filter. */
export const years: readonly string[] = [...new Set(events.map((e) => e.year))];
/** The covered span as shown: the first historical year to the cutoff year. */
export const period = `${historical[0].year}–${timeline.metadata.cutoff.slice(0, 4)}`;
