/** Search and share texts of a story: its own `title` and `description`, with `PAGE_SEO_CONFIG` as the English fallback. */
import type { Metadata } from 'next';
import type { SupportedLocale } from '@diboas/i18n/server';
import { loadPageNamespaces } from '@/lib/i18n/pageNamespaceLoader';
import { buildLearnMetadata } from '@/lib/learn/lessonMetadata';
import { PAGE_SEO_CONFIG } from '@/lib/seo/constants';
import { getStory, type StoryId } from './registry';

export async function generateStoryMetadata(
  id: StoryId,
  locale: SupportedLocale
): Promise<Metadata> {
  const story = getStory(id);
  const messages = await loadPageNamespaces(locale, ['stories']);
  const fallback = PAGE_SEO_CONFIG[`learn/${id}`];
  return buildLearnMetadata({
    locale,
    path: story.path,
    ogImagePath: `/api/og/${story.ogType}`,
    fallbackTitle: fallback.title,
    fallbackDescription: fallback.description,
    seo: {
      title: messages[`${story.messages}.title`],
      description: messages[`${story.messages}.description`],
    },
  });
}
