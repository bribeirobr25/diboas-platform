/**
 * Address and metadata of a story timeline: its catalogue's own `page.searchTitle` (tab and search), `page.title`
 * (shared link) and `page.description`, with the `PAGE_SEO_CONFIG` entry as the English fallback (timelineSeo.test.ts
 * keeps the two equal).
 */
import type { Metadata } from 'next';
import { loadMessages, type SupportedLocale } from '@diboas/i18n/server';
import { buildLearnMetadata } from '@/lib/learn/lessonMetadata';
import { PAGE_SEO_CONFIG } from '@/lib/seo/constants';
import type { TimelineNamespace } from './types';

export const timelinePath = (namespace: TimelineNamespace) => `/learn/${namespace}` as const;

export async function generateTimelineMetadata(
  namespace: TimelineNamespace,
  locale: SupportedLocale
): Promise<Metadata> {
  const messages = await loadMessages(locale, namespace);
  const page = (messages?.page ?? {}) as {
    title?: string;
    searchTitle?: string;
    description?: string;
  };
  const fallback = PAGE_SEO_CONFIG[`learn/${namespace}`];
  return buildLearnMetadata({
    locale,
    path: timelinePath(namespace),
    ogType: `learn-${namespace}`,
    fallbackTitle: fallback.title,
    fallbackDescription: fallback.description,
    seo: { title: page.searchTitle, ogTitle: page.title, description: page.description },
  });
}
