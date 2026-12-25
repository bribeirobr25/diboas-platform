/**
 * Lesson registry.
 *
 * Single source of truth for the 7-talk "Basics" series: slugs, namespaces,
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
    group: 'growth',
    sources: ['s1', 's2', 's3'],
    readTimeMinutes: 5,
    // Founder-generated Talk-1 still (2026-07-16; master in diboas-media: learn/real-talk/talk1/),
    // optimized to AVIF via sharp; also the facade's thumbnail fallback.
    illustration: '/assets/learn/talk-01-hero.avif',
    video: undefined, // D-1: YouTube facade lands in Phase 3; self-hosted config stays supported
    next: 'money-objective',
    blocks: {
      beat2Media: 'calculatorVignettes',
      beat3Tool: { kind: 'embeddedCalculator' },
      extraNamespaces: ['tools-shared'], // UsdEquivalentBadge inside the embedded calculator
      needsMarketData: true, // A8: prime the market snapshot before render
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
    group: 'growth',
    sources: ['s4', 's6'],
    readTimeMinutes: 5,
    illustration: '/assets/learn/talk-02-hero.avif',
    prev: 'compound-interest',
    next: 'pay-yourself-first',
    blocks: {
      beat3Tool: { kind: 'toolPanel', tool: 'goal-savings' },
      extraNamespaces: ['tools-shared', 'learn-compound-interest'], // the words of the calculator in the panel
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
    group: 'space',
    sources: ['s4', 's5', 's6'],
    readTimeMinutes: 5,
    illustration: '/assets/learn/talk-03-hero.avif',
    prev: 'money-objective',
    next: 'ten-percent',
    blocks: {
      beat3Tool: { kind: 'toolCard', href: '/tools/money-jobs' },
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
    group: 'space',
    sources: ['s9', 's1', 's6', 's2'],
    readTimeMinutes: 5,
    illustration: '/assets/learn/talk-04-hero.avif',
    prev: 'pay-yourself-first',
    next: 'seventy-percent',
    blocks: {
      beat3Tool: { kind: 'toolCard', href: '/tools/compound-interest' },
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
    group: 'space',
    sources: ['s4', 's5'],
    readTimeMinutes: 5,
    illustration: '/assets/learn/talk-05-hero.avif',
    prev: 'ten-percent',
    next: 'clearing-debt',
    blocks: {
      beat3Tool: { kind: 'toolCard', href: '/tools/money-jobs' },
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
    group: 'debt',
    sources: ['s7', 's8', 's4'],
    readTimeMinutes: 5,
    illustration: '/assets/learn/talk-06-hero.avif',
    prev: 'seventy-percent',
    next: 'putting-it-together',
    blocks: {
      beat3Tool: { kind: 'toolCard', href: '/tools/money-jobs' },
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
    group: 'debt',
    sources: ['s1', 's2', 's4', 's5'],
    readTimeMinutes: 5,
    illustration: '/assets/learn/talk-07-hero.avif',
    prev: 'clearing-debt',
    blocks: {
      beat3Tool: { kind: 'toolCard', href: '/tools/money-jobs' },
      example: { beat: 'beat2', list: 'intro', index: 0 },
      ownClosingTitle: true,
      // Approved quiz (docs SS Quiz): correct answers cross-checked 4/4 locales.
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
 * The 7 talks in series order, walked along the prev/next spine from the head
 * (the talk with no `prev`). Phase 2: the TalkArc renders this, so series
 * order is derived from the spine, never from object-key order or a
 * hand-numbered list. The `lessons` param exists for test fixtures; the
 * invariants test guarantees the real registry walks completely.
 */
export function getSeriesLessons(
  lessons: Readonly<Partial<Record<LessonId, LessonMetadata>>> = LESSONS
): LessonMetadata[] {
  const all = Object.values(lessons).filter(Boolean) as LessonMetadata[];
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
