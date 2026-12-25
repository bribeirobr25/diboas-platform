import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { isValidLocale, type SupportedLocale } from '@diboas/i18n/server';
import { FinancialCrisesPage } from '@/components/Pages/FinancialCrises';
import { TimelineRoute } from '@/components/Pages/StoryTimeline/TimelineRoute';
import { crisesTimeline } from '@/lib/financial-crises/data';
import { generateTimelineMetadata } from '@/lib/timelines/metadata';
import type { LocalePageProps } from '@/types/page';

// Per-request, like /learn: the root layout reads the locale header for <html lang> (V3, 2026-05-08).
export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: LocalePageProps): Promise<Metadata> {
  const { locale } = await params;
  return generateTimelineMetadata(
    'financial-crises',
    (isValidLocale(locale) ? locale : 'en') as SupportedLocale
  );
}

/** "When money stopped flowing" (docs #422). */
export default async function FinancialCrisesRoute({ params }: LocalePageProps) {
  const { locale } = await params;
  if (!isValidLocale(locale)) notFound();
  return (
    <TimelineRoute locale={locale as SupportedLocale} timeline={crisesTimeline}>
      <FinancialCrisesPage />
    </TimelineRoute>
  );
}
