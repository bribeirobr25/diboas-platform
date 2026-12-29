import type { Metadata } from 'next';
import { isValidLocale, type SupportedLocale } from '@diboas/i18n/server';
import { LearnAreaPage } from '@/components/Sections/LearnLibrary/LearnAreaPage';
import { generateLearnAreaMetadata } from '@/lib/learn/lessonMetadata';
import type { LocalePageProps } from '@/types/page';

// Per-request, like /learn: the root layout reads the locale header for <html lang> (V3, 2026-05-08).
export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: LocalePageProps): Promise<Metadata> {
  const { locale } = await params;
  return generateLearnAreaMetadata(
    'conversations',
    (isValidLocale(locale) ? locale : 'en') as SupportedLocale
  );
}

export default async function LearnConversationsPage({ params }: LocalePageProps) {
  const { locale } = await params;
  return <LearnAreaPage view="conversations" locale={locale} />;
}
