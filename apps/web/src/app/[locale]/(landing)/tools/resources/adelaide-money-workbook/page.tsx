import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { isValidLocale, type SupportedLocale } from '@diboas/i18n/server';
import { MinimalFooter } from '@/components/Layout/Footer/MinimalFooter';
import { ToolsWorkbook } from '@/components/Pages/ToolsWorkbook';
import { PageI18nProvider } from '@/components/Providers';
import { StructuredData } from '@/components/SEO/StructuredData';
import { B2C_FOOTER_DISCLOSURES, B2C_FOOTER_NAV } from '@/config/landing-b2c';
import { ROUTES } from '@/config/routes';
import { SectionErrorBoundary } from '@/lib/errors/SectionErrorBoundary';
import { loadPageNamespaces } from '@/lib/i18n/pageNamespaceLoader';
import { SEOMetadataFactory } from '@/lib/seo';
import { generateWorkbookMetadata } from '@/lib/tools-resources/metadata';
import { WORKBOOK } from '@/lib/tools-resources/registry';
import type { LocalePageProps } from '@/types/page';

// The root layout reads the request's language for <html lang>.
export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: LocalePageProps): Promise<Metadata> {
  const { locale } = await params;
  return generateWorkbookMetadata((isValidLocale(locale) ? locale : 'en') as SupportedLocale);
}

export default async function WorkbookPage({ params }: LocalePageProps) {
  const { locale: localeParam } = await params;
  if (!isValidLocale(localeParam)) notFound();
  const locale = localeParam as SupportedLocale;

  // Only the footer's texts go to the browser; the page's own are rendered here.
  const [messages, footerMessages] = await Promise.all([
    loadPageNamespaces(locale, ['tools-resources', 'tools-shared', 'learn', 'common']),
    loadPageNamespaces(locale, ['landing-b2c']),
  ]);
  const breadcrumbs = SEOMetadataFactory.generateBreadcrumbs(
    [
      { name: messages['learn.nav.home'], url: ROUTES.HOME },
      { name: messages['tools-shared.landing.hero.kicker'], url: ROUTES.TOOLS },
      { name: messages['tools-resources.workbook.name'], url: WORKBOOK.path },
    ],
    locale
  );

  return (
    <PageI18nProvider pageMessages={footerMessages}>
      <StructuredData data={[breadcrumbs]} />
      <SectionErrorBoundary
        sectionId="tools-workbook"
        sectionType="ToolsWorkbook"
        enableReporting
        context={{ page: WORKBOOK.path }}
      >
        <ToolsWorkbook locale={locale} messages={messages} />
      </SectionErrorBoundary>
      <MinimalFooter
        taglineKey="landing-b2c.footer.tagline"
        navLinks={B2C_FOOTER_NAV}
        disclosureKeys={B2C_FOOTER_DISCLOSURES}
      />
    </PageI18nProvider>
  );
}
