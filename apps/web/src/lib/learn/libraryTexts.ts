/** The Learn area's texts, put together on the server: the browser gets the entries, never the catalogues behind them. */
import type { SupportedLocale } from '@diboas/i18n/server';
import { loadPageNamespaces } from '@/lib/i18n/pageNamespaceLoader';
import type { LibraryEntry } from './find';
import { featuredFor, featuredPicture, type FeaturedPicture } from './featured';
import { LIBRARY, LIBRARY_STORIES, type LibraryItem } from './library';
import { getSeriesLessons } from './registry';
import { SHIPPED_TOOLS } from '@/lib/tools';

export interface FeaturedStory {
  id: string;
  /** Its description and notes are in the page's language, its credit in the holder's. */
  picture: FeaturedPicture | null;
  timeline: boolean;
}

type Messages = Record<string, string>;

/** Parts of `learn-library` the browser needs; the search words travel inside the entries. */
const FOR_THE_BROWSER =
  /^learn-library\.(nav|title|intro|all|count|pageIntro|search|pages|topics|featured|smallWords)\b/;

const storyOf = (id: string) => LIBRARY_STORIES.find((story) => story.id === id)!;

function toEntry(item: LibraryItem, m: Messages): LibraryEntry {
  const own = (key: string) => m[`learn-library.${key}`] ?? '';
  const words = `${own(`words.${item.kind}.${item.id}`)} ${own(`kindWords.${item.kind}`)}`;
  const base = { kind: item.kind, id: item.id, href: item.href, topic: item.topic, words };
  if (item.kind === 'talk') {
    const at = getSeriesLessons().findIndex((talk) => talk.id === item.id);
    const minutes = String(getSeriesLessons()[at].readTimeMinutes);
    const badge = m['learn.arc.badge'].replace('{n}', String(at + 1));
    return {
      ...base,
      title: m[`learn.arc.${item.id}.title`],
      body: m[`learn.arc.${item.id}.line`],
      label: `${badge} · ${m['learn.arc.readTime'].replace('{minutes}', minutes)}`,
    };
  }
  if (item.kind === 'tool')
    return {
      ...base,
      title: m[`tools-${item.id}.landing.cardTitle`],
      body: own(`toolLines.${item.id}`),
      label: own('title.tools'),
    };
  const { texts, timeline } = storyOf(item.id);
  return {
    ...base,
    ...(timeline ? { timeline } : {}),
    title: m[`${texts}.title`],
    body: m[`${texts}.body`],
    label: m[`${texts}.kicker`],
  };
}

export async function loadLibrary(locale: SupportedLocale, now = new Date()) {
  const [messages, pictures] = await Promise.all([
    loadPageNamespaces(locale, [
      'learn-library',
      'learn',
      ...SHIPPED_TOOLS.map((tool) => `tools-${tool}`),
    ]),
    loadPageNamespaces(locale, [
      'stories',
      'gold-history',
      'payment-history',
      'financial-crises',
      'story-timeline',
    ]),
  ]);
  const featured = featuredFor(now).map((id): FeaturedStory => {
    const picture = featuredPicture(id);
    const text = (key?: string) => (key ? pictures[key] : undefined);
    return {
      id,
      timeline: storyOf(id).timeline,
      picture: picture && {
        ...picture,
        alt: pictures[picture.alt],
        label: text(picture.label),
        licenceName: text(picture.licenceName),
        changes: text(picture.changes),
      },
    };
  });
  return {
    messages,
    entries: LIBRARY.map((item) => toEntry(item, messages)),
    featured,
    browserMessages: Object.fromEntries(
      Object.entries(messages).filter(([key]) => FOR_THE_BROWSER.test(key))
    ),
  };
}
