/**
 * Lesson registry.
 *
 * Single source of truth for the talks: the 7-talk "Basics" series and the four extra talks (docs #465, #482): slugs, namespaces,
 * status (D-2 weekly drip: flip 'announced' -> 'live' per release), the
 * series spine (prev/next), read times, and per-talk block composition.
 *
 * Phase-4 batch model (2026-07-16): all 7 talks' JSONs, namespaces, loader
 * entries, and quiz blocks are ALREADY landed while 'announced'. Going live
 * with a talk = flip its status + add its PAGE_SEO_CONFIG entry (2 edits). `__tests__/registryInvariants.test.ts` fails loudly on any missing
 * sync point. Tool hrefs were taken from the approved talk docs and are owned
 * here now (approved scripts: private docs repo, docs/domains/learn/scripts/talk-0N.md).
 */

import type { LessonId, LessonMetadata } from './types';

export const LESSONS: Readonly<Record<LessonId, LessonMetadata>> = {
  'compound-interest': {
    id: 'compound-interest',
    slug: 'compound-interest',
    namespace: 'learn-compound-interest',
    status: 'live',
    variant: 'threeBeat',
    kind: 'core',
    group: 'growth',
    sources: ['s1', 's2', 's3'],
    readTimeMinutes: 5,
    // Founder-generated Talk-1 still (2026-07-16; master in diboas-media: learn/real-talk/talk1/),
    // as WebP, which the live site makes smaller (LEARN-PICS-1); also the facade's thumbnail fallback.
    illustration: '/assets/learn/talk-01-hero.webp',
    video: undefined, // D-1: YouTube facade lands in Phase 3; self-hosted config stays supported
    next: 'money-objective',
    blocks: {
      beat2Media: 'calculatorVignettes',
      beat3Tool: 'compound-lesson',
      // Approved Talk-1 quiz (docs §5): Q1 correct = (b), Q2 correct = (a).
      quiz: { correctIndexes: [1, 0] },
    },
  },
  'money-objective': {
    id: 'money-objective',
    slug: 'money-objective',
    namespace: 'learn-money-objective',
    status: 'live',
    variant: 'threeBeat',
    kind: 'core',
    group: 'growth',
    sources: ['s4', 's6'],
    readTimeMinutes: 5,
    illustration: '/assets/learn/talk-02-hero.webp',
    prev: 'compound-interest',
    next: 'pay-yourself-first',
    blocks: {
      beat3Tool: 'goal-savings',
      example: { beat: 'beat3', list: 'intro', index: 0 },
      // Approved quiz (docs SS Quiz): correct answers cross-checked 4/4 locales.
      quiz: { correctIndexes: [1, 1] },
    },
  },
  'pay-yourself-first': {
    id: 'pay-yourself-first',
    slug: 'pay-yourself-first',
    namespace: 'learn-pay-yourself-first',
    status: 'live',
    variant: 'threeBeat',
    kind: 'core',
    group: 'space',
    sources: ['s4', 's5', 's6'],
    readTimeMinutes: 5,
    illustration: '/assets/learn/talk-03-hero.webp',
    prev: 'money-objective',
    next: 'ten-percent',
    blocks: {
      beat3Tool: 'money-jobs',
      example: { beat: 'beat2', list: 'intro', index: 0 },
      // Approved quiz (docs SS Quiz): correct answers cross-checked 4/4 locales.
      quiz: { correctIndexes: [1, 1] },
    },
  },
  'ten-percent': {
    id: 'ten-percent',
    slug: 'ten-percent',
    namespace: 'learn-ten-percent',
    status: 'live',
    variant: 'threeBeat',
    kind: 'core',
    group: 'space',
    sources: ['s9', 's1', 's6', 's2'],
    readTimeMinutes: 5,
    illustration: '/assets/learn/talk-04-hero.webp',
    prev: 'pay-yourself-first',
    next: 'seventy-percent',
    blocks: {
      beat3Tool: 'compound-interest',
      example: { beat: 'beat3', list: 'intro', index: 1 },
      // Approved quiz (docs SS Quiz): correct answers cross-checked 4/4 locales.
      quiz: { correctIndexes: [1, 1] },
    },
  },
  'seventy-percent': {
    id: 'seventy-percent',
    slug: 'seventy-percent',
    namespace: 'learn-seventy-percent',
    status: 'live',
    variant: 'threeBeat',
    kind: 'core',
    group: 'space',
    sources: ['s4', 's5'],
    readTimeMinutes: 5,
    illustration: '/assets/learn/talk-05-hero.webp',
    prev: 'ten-percent',
    next: 'clearing-debt',
    blocks: {
      beat3Tool: 'money-jobs',
      example: { beat: 'beat2', list: 'intro', index: 1 },
      // Approved quiz (docs SS Quiz): correct answers cross-checked 4/4 locales.
      quiz: { correctIndexes: [1, 1] },
    },
  },
  'clearing-debt': {
    id: 'clearing-debt',
    slug: 'clearing-debt',
    namespace: 'learn-clearing-debt',
    status: 'live',
    variant: 'threeBeat',
    kind: 'core',
    group: 'debt',
    sources: ['s7', 's8', 's4'],
    readTimeMinutes: 5,
    illustration: '/assets/learn/talk-06-hero.webp',
    prev: 'seventy-percent',
    next: 'putting-it-together',
    blocks: {
      beat3Tool: 'budget-example',
      // A quiet link after the budget example to calculator 12 (docs #481 §8, plan L29 B3): no second calculator.
      relatedTool: 'payment-paths',
      example: { beat: 'beat1', list: 'body', index: 1 },
      // Approved quiz (docs SS Quiz): correct answers cross-checked 4/4 locales.
      quiz: { correctIndexes: [1, 0] },
    },
  },
  'putting-it-together': {
    id: 'putting-it-together',
    slug: 'putting-it-together',
    namespace: 'learn-putting-it-together',
    status: 'live',
    variant: 'threeBeat',
    kind: 'core',
    group: 'debt',
    sources: ['s1', 's2', 's4', 's5'],
    readTimeMinutes: 5,
    illustration: '/assets/learn/talk-07-hero.webp',
    prev: 'clearing-debt',
    blocks: {
      beat3Tool: 'money-jobs',
      example: { beat: 'beat2', list: 'intro', index: 0 },
      // Approved quiz (docs SS Quiz): correct answers cross-checked 4/4 locales.
      quiz: { correctIndexes: [1, 1] },
    },
  },
  // Two optional talks outside the spine (docs #465, plan L26): unnumbered, in their own group, A then B.
  'where-saving-can-come-from': {
    id: 'where-saving-can-come-from',
    slug: 'where-saving-can-come-from',
    namespace: 'learn-where-saving-can-come-from',
    status: 'live',
    variant: 'threeBeat',
    kind: 'extra',
    group: 'practice',
    sources: ['s4'],
    readTimeMinutes: 5,
    illustration: '/assets/learn/talk-saving-space-hero.webp',
    // The faces and the hands at the pizza stay in the wide, low banner (handoff: keep subjects and action).
    illustrationFocusY: 35,
    pair: { next: 'saving-at-your-pace' },
    blocks: {
      beat3Tool: 'money-jobs',
      example: { beat: 'beat2', list: 'intro', index: 0 },
      // Approved quiz (docs #465): Q1 (b) the difference, Q2 (b) not yet saved, in all four locales.
      quiz: { correctIndexes: [1, 1] },
    },
  },
  'saving-at-your-pace': {
    id: 'saving-at-your-pace',
    slug: 'saving-at-your-pace',
    namespace: 'learn-saving-at-your-pace',
    status: 'live',
    variant: 'threeBeat',
    kind: 'extra',
    group: 'practice',
    sources: ['s4', 's6'],
    readTimeMinutes: 5,
    illustration: '/assets/learn/talk-saving-pace-hero.webp',
    // The two faces stay in the banner.
    illustrationFocusY: 24,
    pair: { prev: 'where-saving-can-come-from' },
    blocks: {
      beat3Tool: 'goal-savings',
      example: { beat: 'beat2', list: 'intro', index: 2 },
      // Approved quiz (docs #465): Q1 (a) 600, Q2 (c) revisit, in all four locales.
      quiz: { correctIndexes: [0, 2] },
    },
  },
  // Two more optional talks, C then D (docs #482, plan L30 v3; owner decision D and BAR's approval of the package).
  // A second pair: C <-> D, never linked across to A/B in this release.
  'received-money': {
    id: 'received-money',
    slug: 'received-money',
    namespace: 'learn-received-money',
    status: 'live',
    variant: 'threeBeat',
    kind: 'extra',
    group: 'practice',
    sources: ['s4', 's5', 's6'],
    readTimeMinutes: 5,
    illustration: '/assets/learn/talk-received-money-hero.webp',
    // The two faces stay in the banner (the 3:2 master cropped to 16:9 from y = 60; L30 v3 §4).
    illustrationFocusY: 26,
    pair: { next: 'money-paths' },
    blocks: {
      // The Emergency Fund tool has no panel: a quiet link to its live page after Beat 3's explanation.
      beat3Tool: { link: 'emergency-fund' },
      // The third workbook (docs #480), linked after Beat 3 once it was live (plan L34 PR 2, #482's link text).
      resource: 'one-amount-different-paths',
      example: { beat: 'beat2', list: 'intro', index: 0 },
      // Approved quiz (docs #482): Q1 (a) 3,000, Q2 (b) wait to confirm, in all four locales.
      quiz: { correctIndexes: [0, 1] },
    },
  },
  'money-paths': {
    id: 'money-paths',
    slug: 'money-paths',
    namespace: 'learn-money-paths',
    status: 'live',
    variant: 'threeBeat',
    kind: 'extra',
    group: 'practice',
    sources: ['s4', 's8', 's2'],
    readTimeMinutes: 5,
    illustration: '/assets/learn/talk-money-paths-hero.webp',
    // The two faces stay in the banner (the 3:2 master cropped to 16:9 from y = 80; L30 v3 §4).
    illustrationFocusY: 26,
    pair: { prev: 'received-money' },
    blocks: {
      // Calculator 12 (plan L29) opens here in its panel (B3, after its page went live); the page's own tool sentence
      // replaces #482's paper-and-calculator fallback.
      beat3Tool: 'payment-paths',
      // The third workbook (docs #480), as in talk C.
      resource: 'one-amount-different-paths',
      example: { beat: 'beat2', list: 'intro', index: 0 },
      // Approved quiz (docs #482): Q1 (b) 600, Q2 (b) it depends, in all four locales.
      quiz: { correctIndexes: [1, 1] },
    },
  },
};

export function getLesson(id: string): LessonMetadata | undefined {
  return (LESSONS as Readonly<Record<string, LessonMetadata>>)[id];
}

export function getLessonBySlug(slug: string): LessonMetadata | undefined {
  return Object.values(LESSONS).find((l) => l.slug === slug);
}

export function getActiveLessons(): LessonMetadata[] {
  return Object.values(LESSONS).filter((l) => l.status === 'live');
}

export function getAnnouncedLessons(): LessonMetadata[] {
  return Object.values(LESSONS).filter((l) => l.status === 'announced');
}

/**
 * The 7 numbered talks in series order (never the extra ones), walked along the prev/next spine from the head
 * (the talk with no `prev`). Phase 2: the TalkArc renders this, so series
 * order is derived from the spine, never from object-key order or a
 * hand-numbered list. The `lessons` param exists for test fixtures; the
 * invariants test guarantees the real registry walks completely.
 */
export function getSeriesLessons(
  lessons: Readonly<Partial<Record<LessonId, LessonMetadata>>> = LESSONS
): LessonMetadata[] {
  // The extra talks (docs #465) are never on the spine.
  const all = (Object.values(lessons).filter(Boolean) as LessonMetadata[]).filter(
    (l) => l.kind !== 'extra'
  );
  const head = all.find((l) => !l.prev);
  if (!head) return [];

  const ordered: LessonMetadata[] = [];
  const seen = new Set<LessonId>();
  let current: LessonMetadata | undefined = head;
  while (current && !seen.has(current.id)) {
    ordered.push(current);
    seen.add(current.id);
    current = current.next ? lessons[current.next] : undefined;
  }
  return ordered;
}

/**
 * The next talk in the spine ONLY if it is live (D-2 drip: talk pages link
 * forward only to published talks; otherwise the CTA falls back to the
 * honest "more talks are on the way" line).
 */
export function getNextLiveLesson(
  lesson: LessonMetadata,
  lessons: Readonly<Partial<Record<LessonId, LessonMetadata>>> = LESSONS
): LessonMetadata | undefined {
  const next = lesson.next ? lessons[lesson.next] : undefined;
  return next?.status === 'live' ? next : undefined;
}

/**
 * The previous talk in the spine ONLY if it is live (Phase 3 mirror of
 * getNextLiveLesson: a prev link to an announced talk would 404).
 */
export function getPrevLiveLesson(
  lesson: LessonMetadata,
  lessons: Readonly<Partial<Record<LessonId, LessonMetadata>>> = LESSONS
): LessonMetadata | undefined {
  const prev = lesson.prev ? lessons[lesson.prev] : undefined;
  return prev?.status === 'live' ? prev : undefined;
}

/**
 * The extra talks (docs #465) in registry order, A then B, live or announced, as getSeriesLessons returns the numbered
 * ones: an announced extra talk shows as a coming card, and callers that need live talks filter by status.
 */
export function getExtraLessons(
  lessons: Readonly<Partial<Record<LessonId, LessonMetadata>>> = LESSONS
): LessonMetadata[] {
  return (Object.values(lessons).filter(Boolean) as LessonMetadata[]).filter(
    (l) => l.kind === 'extra'
  );
}

/** An extra talk's partner on one side, ONLY if it is live (as getNextLiveLesson does for the spine). */
export function getPairedLiveLesson(
  lesson: LessonMetadata,
  side: 'prev' | 'next',
  lessons: Readonly<Partial<Record<LessonId, LessonMetadata>>> = LESSONS
): LessonMetadata | undefined {
  const id = lesson.pair?.[side];
  const other = id ? lessons[id] : undefined;
  // Only another live extra talk: a pairing never leads into the numbered series.
  return other?.status === 'live' && other.kind === 'extra' ? other : undefined;
}
