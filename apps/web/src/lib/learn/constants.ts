/**
 * Learn Center analytics events.
 *
 * Naming follows the existing platform pattern: snake_case, feature-prefixed.
 * Event payloads always include locale + timestamp per the analytics
 * integration guide (docs/tech/analytics-integration.md).
 *
 * Phase 0 (learn redesign plan, 2026-07-15):
 * - ROADMAP_CARD_VIEWED replaced ROADMAP_CARD_CLICKED (impression, not a fake
 *   button; a11y fix B-2).
 * - TOOL_DEEPLINK_CLICKED: the lesson -> tool edge of the funnel (B-4): the first opening of the
 *   calculator in the talk (`inline: true`), or a link to a tool's page (docs #415).
 * - LESSON_COMPLETED KPI definition: the lesson counts as completed when the
 *   row back and on at its end becomes >=50% visible, once per mount.
 *
 * Phase 1: READ_TIME_MINUTES moved into the lesson registry entries
 * (lesson.readTimeMinutes); BEAT_PARAGRAPH_COUNTS retired in favor of
 * until-exhausted array reading (lib/learn/i18nArrays.ts).
 *
 * Redesign (docs #393, 2026-12-24):
 * - BEAT_VIEWED keeps its definition (>=50% of the part visible), but `beat3` no longer holds the
 *   quiz, sources and ending, so in most talks it can now reach 50% on a phone. Expect a step up
 *   from that date; it is not a change in reading. Talk 1's `beat3` holds the calculator and is
 *   still too tall to count on a phone.
 * - LESSON_COMPLETED keeps its definition (>=50% of the end-of-content button group visible). Since
 *   docs #413 (2026-12-24) the optional Practice link stands below that group, so the group is
 *   shorter and the event fires about 42px earlier in the scroll.
 * - CTA_SECONDARY_CLICKED with target `all-talks` carries `position` (`top` | `end`).
 *
 * New look (docs #456 LUX-04, founder 2026-12-29): the end button, the Practice link and the tools link of the last
 * talk are gone; quiz, share and sources are folded. LESSON_COMPLETED now watches the row back and on, which stands
 * about 860px higher in a talk with a quiz: counts before and after 2026-12-29 are not compared.
 */

export const LESSON_EVENTS = {
  INDEX_VIEWED: 'learn_index_viewed',
  LESSON_VIEWED: 'learn_lesson_viewed',
  BEAT_VIEWED: 'learn_beat_viewed',
  LESSON_COMPLETED: 'learn_lesson_completed',
  ROADMAP_CARD_VIEWED: 'learn_roadmap_card_viewed',
  CTA_SECONDARY_CLICKED: 'learn_cta_secondary_clicked',
  TOOL_DEEPLINK_CLICKED: 'learn_tool_deeplink_clicked',
  // Phase 3 (Slice A). QUIZ_SUBMITTED fires ONCE per mount when the last
  // graded answer lands; payload carries correctCount only (never the
  // per-question answers: non-sensitive by design).
  QUIZ_SUBMITTED: 'learn_quiz_submitted',
  SHARE_COPIED: 'learn_share_copied',
  // Phase 3 (Slice B). Watch-time completion is deliberately NOT tracked
  // (needs the IFrame API; YouTube Studio owns that KPI).
  VIDEO_STARTED: 'learn_video_started',
  VIDEO_ERROR: 'learn_video_error',
} as const;

export type LessonEventName = (typeof LESSON_EVENTS)[keyof typeof LESSON_EVENTS];
