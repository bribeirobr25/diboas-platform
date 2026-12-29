/**
 * The catalogues a Learn story's article is rendered from, on the server: its own texts, Learn's, and the timelines'
 * shared words for the line under a picture (plan L25). The page and its tests read this one list.
 */
export const STORY_NAMESPACES = ['stories', 'learn', 'story-timeline'] as const;
