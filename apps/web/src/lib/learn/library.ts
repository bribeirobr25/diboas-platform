/**
 * Everything the Learn area leads to (docs #412): the talks, all stories and the tools, in display order, each with its
 * topic. The one list behind the start page, its search and `/learn/stories`; library.test.ts
 * compares it with the talks, the tools and the page folders. Server only: it is not in the `lib/learn` barrel, which
 * browser code reads.
 */
import { ROUTES } from '@/config/routes';
import { STORY_CARDS } from '@/lib/stories/cards';
import { SHIPPED_TOOLS } from '@/lib/tools';
import type { LibraryTopic } from './find';
import { getExtraLessons, getSeriesLessons } from './registry';
import type { LessonId } from './types';

export type LibraryKind = 'talk' | 'story' | 'tool';
type LessonOrToolId = string;

const TALK_TOPICS: Record<LessonId, LibraryTopic> = {
  'compound-interest': 'debt',
  'money-objective': 'planning',
  'pay-yourself-first': 'saving',
  'ten-percent': 'planning',
  'seventy-percent': 'planning',
  'clearing-debt': 'debt',
  'putting-it-together': 'planning',
  // The extra talks (docs #465): A saving, B planning.
  'where-saving-can-come-from': 'saving',
  'saving-at-your-pace': 'planning',
  // C planning, D debt (plan L30).
  'received-money': 'planning',
  'money-paths': 'debt',
};
const TOOL_TOPICS: Record<(typeof SHIPPED_TOOLS)[number], LibraryTopic> = {
  'money-jobs': 'planning',
  'payment-paths': 'debt',
  'compound-interest': 'debt',
  retirement: 'saving',
  'goal-savings': 'planning',
  'inflation-impact': 'buying',
  'currency-depreciation': 'buying',
  'emergency-fund': 'saving',
  'time-to-target': 'planning',
  'card-fees': 'payments',
  'idle-cash': 'saving',
  'asset-history': 'saving',
};
const STORY_TOPICS = {
  'bitcoin-history': 'digital',
  'gold-history': 'buying',
  'payment-history': 'payments',
  'financial-crises': 'debt',
  'monetary-reforms': 'buying',
  'franklin-compound-interest': 'debt',
  'growth-is-not-a-straight-line': 'saving',
  'hyperinflation-history': 'buying',
  'germany-hyperinflation-1923': 'buying',
  'dollar-role-scenarios': 'buying',
  stablecoins: 'digital',
  'phone-banking': 'payments',
} as const satisfies Record<string, LibraryTopic>;

export type LibraryStoryId = keyof typeof STORY_TOPICS;

export interface LibraryItem {
  kind: LibraryKind;
  id: LessonOrToolId;
  href: string;
  topic: LibraryTopic;
}
export interface LibraryStory extends LibraryItem {
  kind: 'story';
  id: LibraryStoryId;
  /** Where its card texts are in the `learn` catalogue. */
  texts: string;
  /** A timeline to explore, not an article to read. Said here, never guessed from the address. */
  timeline: boolean;
}

/** The four timelines first, then the articles. */
export const LIBRARY_STORIES: readonly LibraryStory[] = [
  {
    id: 'bitcoin-history' as const,
    href: ROUTES.LEARN_BITCOIN_HISTORY,
    texts: 'learn.bitcoinHistory',
    timeline: true,
  },
  {
    id: 'gold-history' as const,
    href: ROUTES.LEARN_GOLD_HISTORY,
    texts: 'learn.goldHistory',
    timeline: true,
  },
  {
    id: 'payment-history' as const,
    href: ROUTES.LEARN_PAYMENT_HISTORY,
    texts: 'learn.paymentHistory',
    timeline: true,
  },
  {
    id: 'financial-crises' as const,
    href: ROUTES.LEARN_FINANCIAL_CRISES,
    texts: 'learn.financialCrises',
    timeline: true,
  },
  ...STORY_CARDS.map(({ id, href }) => ({
    id,
    href,
    texts: `learn.stories.${id}`,
    timeline: false,
  })),
].map((story) => ({ ...story, kind: 'story', topic: STORY_TOPICS[story.id] }));

export const LIBRARY: readonly LibraryItem[] = [
  // The seven numbered talks in order, then the extra ones (docs #465).
  ...[...getSeriesLessons(), ...getExtraLessons()]
    .filter((talk) => talk.status === 'live')
    .map((talk) => ({
      kind: 'talk' as const,
      id: talk.id,
      href: `/learn/${talk.slug}`,
      topic: TALK_TOPICS[talk.id],
    })),
  ...LIBRARY_STORIES,
  ...SHIPPED_TOOLS.map((id) => ({
    kind: 'tool' as const,
    id,
    href: `/tools/${id}`,
    topic: TOOL_TOPICS[id],
  })),
];
