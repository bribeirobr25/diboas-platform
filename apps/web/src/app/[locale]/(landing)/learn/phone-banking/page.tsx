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
    'phone-banking',
    (isValidLocale(locale) ? locale : 'en') as SupportedLocale
  );
}

/** "When the bank fit in your phone" (docs #418). */
export default async function PhoneBankingRoute({ params }: LocalePageProps) {
  const { locale } = await params;
  return <StoryPage id="phone-banking" locale={locale} />;
}
