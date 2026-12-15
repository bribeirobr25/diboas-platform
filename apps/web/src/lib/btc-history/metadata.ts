/**
 * Metadata for /learn/bitcoin-history (plan P18, D-A11): btc-history's own localized `page.title` and
 * `page.description` (the texts its standalone site uses for the same purpose), with the `PAGE_SEO_CONFIG` entry as
 * the English fallback. btcHistorySeo.test.ts keeps the two equal and every locale within the SEO bounds.
 */
import type { Metadata } from 'next';
import { loadMessages, type SupportedLocale } from '@diboas/i18n/server';
import { PAGE_SEO_CONFIG } from '@/lib/seo/constants';
import { buildLearnMetadata } from '@/lib/learn/lessonMetadata';

export const BTC_HISTORY_SEO_KEY = 'learn/bitcoin-history';
export const BTC_HISTORY_PATH = '/learn/bitcoin-history';
export const BTC_HISTORY_OG_TYPE = 'learn-bitcoin-history';

export async function generateBtcHistoryMetadata(locale: SupportedLocale): Promise<Metadata> {
  const ui = await loadMessages(locale, 'btc-history-ui');
  const page = (ui?.page ?? {}) as { title?: string; description?: string };
  const fallback = PAGE_SEO_CONFIG[BTC_HISTORY_SEO_KEY];
  return buildLearnMetadata({
    locale,
    path: BTC_HISTORY_PATH,
    ogImagePath: `/api/og/${BTC_HISTORY_OG_TYPE}`,
    fallbackTitle: fallback.title,
    fallbackDescription: fallback.description,
    seo: { title: page.title, description: page.description },
  });
}
