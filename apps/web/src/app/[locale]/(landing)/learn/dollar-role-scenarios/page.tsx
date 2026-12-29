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
    'dollar-role-scenarios',
    (isValidLocale(locale) ? locale : 'en') as SupportedLocale
  );
}

/** "What if the dollar's role in the world changed?" (docs #419). */
export default async function DollarRoleRoute({ params }: LocalePageProps) {
  const { locale } = await params;
  return <StoryPage id="dollar-role-scenarios" locale={locale} />;
}
