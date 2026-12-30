import type { Metadata } from 'next';
import { isValidLocale, type SupportedLocale } from '@diboas/i18n/server';
import { ResourcePage } from '@/components/Pages/ToolsWorkbook';
import { generateResourceMetadata } from '@/lib/tools-resources/metadata';
import { CHALLENGE_FOUR_WEEKS_TO_GET_STARTED } from '@/lib/tools-resources/registry';
import type { LocalePageProps } from '@/types/page';

// The root layout reads the request's language for <html lang>.
export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: LocalePageProps): Promise<Metadata> {
  const { locale } = await params;
  return generateResourceMetadata(
    CHALLENGE_FOUR_WEEKS_TO_GET_STARTED,
    (isValidLocale(locale) ? locale : 'en') as SupportedLocale
  );
}

export default async function FourWeeksToGetStartedPage({ params }: LocalePageProps) {
  const { locale } = await params;
  return <ResourcePage resource={CHALLENGE_FOUR_WEEKS_TO_GET_STARTED} localeParam={locale} />;
}
