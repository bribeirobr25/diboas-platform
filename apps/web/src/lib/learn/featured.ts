/**
 * The featured stories of the Learn start page (docs #412): up to five, chosen by hand, the same in every language.
 * To renew them, add a list on top with its first day; how and when: private docs, lanes/webapp/LEARN_WORK.md.
 * Server only.
 */
import { goldEvents } from '@/lib/gold-history/data';
import { crisesTimeline } from '@/lib/financial-crises/data';
import { paymentTimeline } from '@/lib/payment-history/data';
import { getStory } from '@/lib/stories/registry';
import type { LibraryStoryId } from './library';

export interface FeaturedList {
  /** First day, in UTC. */
  from: string;
  stories: readonly LibraryStoryId[];
}

export const FEATURED: readonly FeaturedList[] = [
  {
    from: '2027-03-10',
    stories: [
      'financial-crises',
      'hyperinflation-history',
      'phone-banking',
      'payment-history',
      'dollar-role-scenarios',
    ],
  },
  {
    from: '2027-02-24',
    stories: [
      'payment-history',
      'hyperinflation-history',
      'phone-banking',
      'stablecoins',
      'gold-history',
    ],
  },
  {
    from: '2027-02-10',
    stories: [
      'payment-history',
      'phone-banking',
      'stablecoins',
      'dollar-role-scenarios',
      'gold-history',
    ],
  },
  {
    from: '2027-01-27',
    stories: [
      'payment-history',
      'stablecoins',
      'dollar-role-scenarios',
      'gold-history',
      'monetary-reforms',
    ],
  },
  {
    from: '2027-01-13',
    stories: [
      'payment-history',
      'dollar-role-scenarios',
      'gold-history',
      'monetary-reforms',
      'franklin-compound-interest',
    ],
  },
  {
    from: '2026-12-30',
    stories: [
      'gold-history',
      'dollar-role-scenarios',
      'monetary-reforms',
      'franklin-compound-interest',
      'germany-hyperinflation-1923',
    ],
  },
  {
    from: '2026-12-25',
    stories: [
      'gold-history',
      'monetary-reforms',
      'franklin-compound-interest',
      'growth-is-not-a-straight-line',
      'germany-hyperinflation-1923',
    ],
  },
];

const MOST = 5;

/** The newest list whose first day has come; none before the first. */
export function featuredFor(now: Date, lists = FEATURED): readonly LibraryStoryId[] {
  const today = now.toISOString().slice(0, 10);
  const due = lists.filter((list) => list.from <= today);
  const newest = due.reduce<FeaturedList | undefined>(
    (best, list) => (!best || list.from > best.from ? list : best),
    undefined
  );
  return [...new Set(newest?.stories ?? [])].slice(0, MOST);
}

export interface FeaturedPicture {
  file: string;
  width: number;
  height: number;
  /** The holder's own wording. A drawing made for the page has none: `label` says that it is one. */
  credit?: string;
  /** Its language, where the wording is not English. */
  language?: string;
  licence?: string;
  /** Keys of its description, its label, its licence's name and the note on changes. */
  alt: string;
  label?: string;
  licenceName?: string;
  changes?: string;
}

/** The picture a story already shows, or none. */
export function featuredPicture(id: LibraryStoryId): FeaturedPicture | null {
  if (id === 'gold-history') {
    const event = goldEvents.find((e) => e.id === 'egypt-gold-jewellery');
    if (event?.image.kind !== 'original') return null;
    const { file, width, height, credit } = event.image;
    return { file, width, height, credit, alt: `gold-history.stories.${event.id}.imageAlt` };
  }
  if (id === 'payment-history' || id === 'financial-crises') {
    const { events } = id === 'payment-history' ? paymentTimeline : crisesTimeline;
    const { id: story, image } = events[0];
    const { file, width, height } = image;
    const alt = `${id}.stories.${story}.imageAlt`;
    return { file, width, height, alt, label: 'story-timeline.ui.illustration' };
  }
  if (id === 'bitcoin-history') return null;
  const story = getStory(id);
  const photo = story.photos?.find((p) => typeof p.place === 'string');
  if (!photo) return null;
  const { file, width, height, credit, language, licence } = photo;
  const texts = `${story.messages}.photos.${photo.id}`;
  return {
    file,
    width,
    height,
    credit,
    language,
    alt: `${texts}.alt`,
    ...(licence
      ? { licence, licenceName: 'stories.ui.licence', changes: `${texts}.changes` }
      : null),
  };
}
