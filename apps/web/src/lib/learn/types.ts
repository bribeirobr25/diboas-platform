/**
 * Learn Center domain types.
 *
 * Phase 1 refactor (learn redesign plan, 2026-07-15): the registry is the
 * single source of truth for the 7-talk "Basics" series and the extra talks (docs #465). Adding a talk is one
 * registry entry + its translation namespace (+ a PAGE_SEO_CONFIG entry when
 * it goes live); the invariants test makes every sync point fail loudly.
 */

import type { PanelTool } from '@/lib/tools/panels';
import type { ToolKey } from '@/lib/tools/types';
import type { SupportedLocale } from '@diboas/i18n/config';
import type { LessonSourceId } from './sources';

export type LessonId =
  | 'compound-interest'
  | 'money-objective'
  | 'pay-yourself-first'
  | 'ten-percent'
  | 'seventy-percent'
  | 'clearing-debt'
  | 'putting-it-together'
  | 'where-saving-can-come-from'
  | 'saving-at-your-pace'
  | 'received-money'
  | 'money-paths';

/**
 * 'live' renders a page and appears in the sitemap/index; 'announced' is
 * visible only as a non-interactive card on the index (D-2 weekly drip;
 * announced slugs 404).
 */
export type LessonStatus = 'live' | 'announced';

export interface VideoSourceConfig {
  sources: Array<{ src: string; type: 'video/mp4' | 'application/x-mpegURL' }>;
  poster: string;
  captions: Array<{
    locale: SupportedLocale;
    src: string;
    srcLang: string;
    label: string;
  }>;
}

/**
 * The topics the area "Conversations" groups its talks by (docs #393): three for the seven numbered talks, and
 * `practice` ("From conversation to practice") for the extra ones (docs #465, plan L26).
 */
export type LessonGroup = 'growth' | 'space' | 'debt' | 'practice';

/** The Beat-3 tool slot (plan L30): a panel, a link to a live tool page, or nothing yet. */
export type Beat3Tool = PanelTool | { link: ToolKey } | 'none';

/** The paragraph a talk shows as its worked example (docs #413): which part, which list, which one. */
export interface LessonExample {
  beat: 'beat1' | 'beat2' | 'beat3';
  list: 'body' | 'intro';
  index: number;
}

/** What the threeBeat variant composes for a given talk. */
export interface LessonBlocks {
  /** Beat-2 media: Talk 1 renders the CalculatorVignettes table. */
  beat2Media?: 'calculatorVignettes';
  /**
   * Beat-3 tool (docs #415): a panel that opens in place; or, for a talk whose tool has no panel, a quiet text link to
   * a live tool page (`{ link }`); or `'none'` when the talk's tool is not live yet. With no tool the page shows the
   * talk's `beat3.introNoTool` paragraphs instead of `beat3.intro` (plan L30, docs #482).
   */
  beat3Tool: Beat3Tool;
  /**
   * A quiet related link after the Beat-3 tool to another live calculator, with the talk's `beat3.relatedToolLink`
   * text (Talk 6 → calculator 12, docs #481 §8). Never a second panel.
   */
  relatedTool?: ToolKey;
  /**
   * A free resource of Money Tools, by its registry id, linked quietly after Beat 3's closing paragraphs with the talk's
   * `beat3.resourceLink` text (docs #482: the workbook of docs #480). The page resolves the id on the server, so the
   * client never imports the registry; an id the registry does not have renders no link.
   */
  resource?: string;
  /** The paragraph framed as the worked example. Talk 1 has none: its table and calculator are it. */
  example?: LessonExample;
  /**
   * Graded quiz: correct-option indexes (0-based), one per graded question
   * (Phase 3, RV-4). One source of truth for ALL locales; i18n carries only
   * display strings (`quiz.qN.question` + until-exhausted `quiz.qN.options`).
   * Option order is fixed by the approved talk docs; translators must never
   * reorder options. Absent = the talk renders no quiz.
   */
  quiz?: { correctIndexes: readonly number[] };
}

export interface LessonMetadata {
  id: LessonId;
  /** URL slug under /learn/ */
  slug: string;
  /** Translation namespace this lesson loads (learn-<slug> convention). */
  namespace: string;
  status: LessonStatus;
  /** Lesson template variant. */
  variant: 'threeBeat';
  /**
   * `core`: one of the seven numbered talks on the spine. `extra`: an optional talk outside it (docs #465), unnumbered,
   * never with `prev`/`next`, linked to its partner by `pair`.
   */
  kind: 'core' | 'extra';
  /** Topic group in the area "Conversations"; groups are contiguous along the spine. */
  group: LessonGroup;
  /** "Sources and further reading", in display order. */
  sources: readonly LessonSourceId[];
  /** Read-time estimate; feeds analytics + schema.org timeRequired. */
  readTimeMinutes: number;
  /**
   * Per-talk hero illustration (/assets/learn/talk-0N-hero.webp). Optional
   * until the generated assets land; LessonHero falls back to its default.
   */
  illustration?: string;
  /** The banner's vertical focus in the illustration, in percent from the top (docs #465); centred if unset. */
  illustrationFocusY?: number;
  /** Self-hosted video config (existing path); populated when a recording lands. */
  video?: VideoSourceConfig;
  /**
   * YouTube-nocookie recordings (Phase 3 Slice B, D-1), keyed by locale. A
   * locale without an id renders the illustration hero (no facade, no broken
   * embed). Precedence when both exist: self-hosted `video` wins (RV-6).
   */
  youtube?: Partial<Record<SupportedLocale, string>>;
  /** ISO date of the FIRST recording's publish (feeds VideoObject uploadDate; never invented). */
  youtubePublishedAt?: string;
  /** Series spine. Undefined prev = first talk; undefined next = last talk. Core talks only. */
  prev?: LessonId;
  next?: LessonId;
  /** An extra talk's partner on either side (docs #465: A then B). */
  pair?: { prev?: LessonId; next?: LessonId };
  blocks: LessonBlocks;
}
