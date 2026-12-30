import type { Metadata } from 'next';
import { isValidLocale, type SupportedLocale } from '@diboas/i18n/server';
import { ResourcePage } from '@/components/Pages/ToolsWorkbook';
import { generateResourceMetadata } from '@/lib/tools-resources/metadata';
import { SAVING_SPACE_WORKBOOK } from '@/lib/tools-resources/registry';
import type { LocalePageProps } from '@/types/page';

// The root layout reads the request's language for <html lang>.
export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: LocalePageProps): Promise<Metadata> {
  const { locale } = await params;
  return generateResourceMetadata(
    SAVING_SPACE_WORKBOOK,
    (isValidLocale(locale) ? locale : 'en') as SupportedLocale
  );
}

export default async function SavingSpaceWorkbookPage({ params }: LocalePageProps) {
  const { locale } = await params;
  return <ResourcePage resource={SAVING_SPACE_WORKBOOK} localeParam={locale} />;
}
