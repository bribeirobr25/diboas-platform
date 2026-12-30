import type { Metadata } from 'next';
import { isValidLocale, type SupportedLocale } from '@diboas/i18n/server';
import { ResourcePage } from '@/components/Pages/ToolsWorkbook';
import { generateResourceMetadata } from '@/lib/tools-resources/metadata';
import { CHALLENGE_A_PLAN_TO_GET_THERE } from '@/lib/tools-resources/registry';
import type { LocalePageProps } from '@/types/page';

// The root layout reads the request's language for <html lang>.
export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: LocalePageProps): Promise<Metadata> {
  const { locale } = await params;
  return generateResourceMetadata(
    CHALLENGE_A_PLAN_TO_GET_THERE,
    (isValidLocale(locale) ? locale : 'en') as SupportedLocale
  );
}

export default async function APlanToGetTherePage({ params }: LocalePageProps) {
  const { locale } = await params;
  return <ResourcePage resource={CHALLENGE_A_PLAN_TO_GET_THERE} localeParam={locale} />;
}
