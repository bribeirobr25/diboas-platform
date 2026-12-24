import type { Metadata } from 'next';
import { isValidLocale, type SupportedLocale } from '@diboas/i18n/server';
import { StoryPage } from '@/components/Pages/StoryArticle';
import { generateStoryMetadata } from '@/lib/stories/metadata';
import type { LocalePageProps } from '@/types/page';

// Per-request, like /learn: the root layout reads the locale header for <html lang> (V3, 2026-05-08).
export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: LocalePageProps): Promise<Metadata> {
  const { locale } = await params;
  return generateStoryMetadata(
    'germany-hyperinflation-1923',
    (isValidLocale(locale) ? locale : 'en') as SupportedLocale
  );
}

/** "When tomorrow's groceries cost more" (docs #391). */
export default async function GermanyHyperinflationRoute({ params }: LocalePageProps) {
  const { locale } = await params;
  return <StoryPage id="germany-hyperinflation-1923" locale={locale} />;
}
