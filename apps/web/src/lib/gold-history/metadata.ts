/**
 * Metadata for /learn/gold-history: the catalogue's own `page.searchTitle` (tab and search), `page.title` (shared
 * link) and `page.description`, with the `PAGE_SEO_CONFIG` entry as the English fallback (goldHistorySeo.test.ts keeps the two equal).
 */
import type { Metadata } from 'next';
import { loadMessages, type SupportedLocale } from '@diboas/i18n/server';
import { PAGE_SEO_CONFIG } from '@/lib/seo/constants';
import { buildLearnMetadata } from '@/lib/learn/lessonMetadata';

export const GOLD_HISTORY_SEO_KEY = 'learn/gold-history';
export const GOLD_HISTORY_PATH = '/learn/gold-history';
export const GOLD_HISTORY_OG_TYPE = 'learn-gold-history';

export async function generateGoldHistoryMetadata(locale: SupportedLocale): Promise<Metadata> {
  const messages = await loadMessages(locale, 'gold-history');
  const page = (messages?.page ?? {}) as {
    title?: string;
    searchTitle?: string;
    description?: string;
  };
  const fallback = PAGE_SEO_CONFIG[GOLD_HISTORY_SEO_KEY];
  return buildLearnMetadata({
    locale,
    path: GOLD_HISTORY_PATH,
    ogType: GOLD_HISTORY_OG_TYPE,
    fallbackTitle: fallback.title,
    fallbackDescription: fallback.description,
    seo: { title: page.searchTitle, ogTitle: page.title, description: page.description },
  });
}
