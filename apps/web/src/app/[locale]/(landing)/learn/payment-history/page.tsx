import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { isValidLocale, type SupportedLocale } from '@diboas/i18n/server';
import { PaymentHistoryPage } from '@/components/Pages/PaymentHistory';
import { TimelineRoute } from '@/components/Pages/StoryTimeline/TimelineRoute';
import { paymentTimeline } from '@/lib/payment-history/data';
import { generateTimelineMetadata } from '@/lib/timelines/metadata';
import type { LocalePageProps } from '@/types/page';

// Per-request, like /learn: the root layout reads the locale header for <html lang> (V3, 2026-05-08).
export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: LocalePageProps): Promise<Metadata> {
  const { locale } = await params;
  return generateTimelineMetadata(
    'payment-history',
    (isValidLocale(locale) ? locale : 'en') as SupportedLocale
  );
}

/** "How money began to arrive in seconds" (docs #421). */
export default async function PaymentHistoryRoute({ params }: LocalePageProps) {
  const { locale } = await params;
  if (!isValidLocale(locale)) notFound();
  return (
    <TimelineRoute locale={locale as SupportedLocale} timeline={paymentTimeline}>
      <PaymentHistoryPage />
    </TimelineRoute>
  );
}
