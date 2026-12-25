import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { isValidLocale, type SupportedLocale } from '@diboas/i18n/server';
import { GoldHistoryPage } from '@/components/Pages/GoldHistory';
import { TimelineRoute } from '@/components/Pages/StoryTimeline/TimelineRoute';
import { generateTimelineMetadata } from '@/lib/timelines/metadata';
import type { LocalePageProps } from '@/types/page';

// Per-request, like /learn: the root layout reads the locale header for <html lang> (V3, 2026-05-08).
export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: LocalePageProps): Promise<Metadata> {
  const { locale } = await params;
  return generateTimelineMetadata(
    'gold-history',
    (isValidLocale(locale) ? locale : 'en') as SupportedLocale
  );
}

/** "Gold: the story of a metal people value" (docs #392). */
export default async function GoldHistoryRoute({ params }: LocalePageProps) {
  const { locale } = await params;
  if (!isValidLocale(locale)) notFound();
  return (
    <TimelineRoute
      locale={locale as SupportedLocale}
      namespace="gold-history"
      panelTool="currency-depreciation"
    >
      <GoldHistoryPage />
    </TimelineRoute>
  );
}
