/**
 * Catalogue keys the page reads, in one place. btcHistoryReachability.test.tsx (D-A4b, BTC-INVARIANTS-1) uses them to
 * prove that the story and image catalogues hold exactly the keys the page reads; the interface catalogue is covered by
 * the site-wide catalogueReachability ratchet.
 */
import type { TimelineEvent } from './types';

export const UI_NS = 'btc-history-ui';
export const STORIES_NS = 'btc-history-stories';
export const IMAGES_NS = 'btc-history-images';

/** The per-story text fields every story carries (`assumption` only where `hasAssumption`). */
export const STORY_FIELDS = ['title', 'summary', 'lead', 'date', 'keywords'] as const;
export const OPTIONAL_STORY_FIELDS = ['assumption'] as const;
/** The per-image text fields an image may carry; each is optional in the catalogue. */
export const IMAGE_FIELDS = ['alt', 'caption', 'note', 'credit', 'license'] as const;

export type StoryField = (typeof STORY_FIELDS)[number] | (typeof OPTIONAL_STORY_FIELDS)[number];
export type ImageField = (typeof IMAGE_FIELDS)[number];

// The namespaces are spelled out in each template (not `${UI_NS}`): catalogueReachability.test.ts reads a template head
// that holds the namespace and one more segment as reading every key beneath it (rule 3).
export const uiKey = (key: string) => `btc-history-ui.${key}`;
export const storyKey = (id: string, field: StoryField) =>
  `btc-history-stories.events.${id}.${field}`;
export const sectionKey = (id: string, key: string) =>
  `btc-history-stories.events.${id}.sections.${key}`;
export const imageKey = (art: number, field: ImageField) =>
  `btc-history-images.images.${art}.${field}`;
export const topicKey = (key: string) => `btc-history-ui.topics.${key}`;
export const headingKey = (key: string) => `btc-history-ui.headings.${key}`;
export const imageLabelKey = (key: string) => `btc-history-ui.imageLabels.${key}`;
export const pathNameKey = (id: string) => `btc-history-ui.paths.${id}.name`;
export const pathQuestionKey = (id: string) => `btc-history-ui.paths.${id}.question`;

/** Every story-catalogue key one story needs. */
export function storyKeys(e: TimelineEvent): string[] {
  return [
    ...STORY_FIELDS.map((f) => storyKey(e.id, f)),
    ...(e.hasAssumption ? [storyKey(e.id, 'assumption')] : []),
    ...e.sectionKeys.map((k) => sectionKey(e.id, k)),
  ];
}
