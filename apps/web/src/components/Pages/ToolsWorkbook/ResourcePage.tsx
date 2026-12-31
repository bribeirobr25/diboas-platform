/**
 * The whole page of a free resource, shared by every resource route (docs #427, #460, #480, #458 to #462), so none can drift: breadcrumbs, the
 * page itself and the footer. Only the footer's texts go to the browser; the page's own are rendered here.
 */
import { notFound } from 'next/navigation';
import { isValidLocale, type SupportedLocale } from '@diboas/i18n/server';
import { MinimalFooter } from '@/components/Layout/Footer/MinimalFooter';
import { PageI18nProvider } from '@/components/Providers';
import { StructuredData } from '@/components/SEO/StructuredData';
import { B2C_FOOTER_DISCLOSURES, B2C_FOOTER_NAV } from '@/config/landing-b2c';
import { ROUTES } from '@/config/routes';
import { SectionErrorBoundary } from '@/lib/errors/SectionErrorBoundary';
import { loadPageNamespaces } from '@/lib/i18n/pageNamespaceLoader';
import { SEOMetadataFactory } from '@/lib/seo';
import type { Resource } from '@/lib/tools-resources/registry';
import { resourceHeading } from '@/lib/tools-resources/texts';
import { ToolsWorkbook } from './ToolsWorkbook';

export async function ResourcePage({
  resource,
  localeParam,
}: {
  resource: Resource;
  localeParam: string;
}) {
  if (!isValidLocale(localeParam)) notFound();
  const locale = localeParam as SupportedLocale;

  const [messages, footerMessages] = await Promise.all([
    loadPageNamespaces(locale, ['tools-resources', 'tools-shared', 'learn', 'common']),
    loadPageNamespaces(locale, ['landing-b2c']),
  ]);
  const { title, subtitle, separator } = resourceHeading(resource, messages);
  const breadcrumbs = SEOMetadataFactory.generateBreadcrumbs(
    [
      { name: messages['learn.nav.home'], url: ROUTES.HOME },
      { name: messages['tools-shared.landing.hero.kicker'], url: ROUTES.TOOLS },
      // The first workbook's crumb has always been its whole name; a question stands alone.
      { name: separator === ': ' ? `${title}: ${subtitle}` : title, url: resource.path },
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
        context={{ page: resource.path }}
      >
        <ToolsWorkbook resource={resource} locale={locale} messages={messages} />
      </SectionErrorBoundary>
      <MinimalFooter
        taglineKey="landing-b2c.footer.tagline"
        navLinks={B2C_FOOTER_NAV}
        disclosureKeys={B2C_FOOTER_DISCLOSURES}
      />
    </PageI18nProvider>
  );
}
