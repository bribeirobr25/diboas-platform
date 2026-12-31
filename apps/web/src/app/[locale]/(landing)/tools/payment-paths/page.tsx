import { notFound } from 'next/navigation';
import { isValidLocale, type SupportedLocale } from '@diboas/i18n/server';
import { PageI18nProvider } from '@/components/Providers';
import { loadPageNamespaces } from '@/lib/i18n/pageNamespaceLoader';
import { StructuredData } from '@/components/SEO/StructuredData';
import { ToolPage } from '@/components/Sections/ToolPage';
import { PaymentPathsCalculator } from '@/components/Sections/PaymentPathsCalculator';
import { MinimalFooter } from '@/components/Layout/Footer/MinimalFooter';
import { B2C_FOOTER_NAV, B2C_FOOTER_DISCLOSURES } from '@/config/landing-b2c';
import { buildToolStructuredData } from '@/lib/tools';
import { toolMetadata } from '@/lib/tools/metadata';
import type { LocalePageProps } from '@/types/page';

export const dynamic = 'force-dynamic';
export const generateMetadata = toolMetadata('payment-paths');

export default async function PaymentPathsToolPage({ params }: LocalePageProps) {
  const { locale: localeParam } = await params;
  const locale = localeParam as SupportedLocale;
  if (!isValidLocale(locale)) notFound();

  // The shared disclaimer describes projections and US-dollar scenarios, not this tool: it is neither shown here nor
  // sent to the browser with the page's texts (live check of #1205: it was in the page source, unseen).
  const { 'tools-shared.disclaimer': _otherToolsDisclaimer, ...pageMessages } =
    await loadPageNamespaces(locale, ['tools-payment-paths', 'tools-shared', 'landing-b2c']);

  const structuredData = buildToolStructuredData({
    toolKey: 'payment-paths',
    locale,
    name:
      pageMessages['tools-payment-paths.seo.title'] ??
      'Pay now or in installments? Free calculator',
    description:
      pageMessages['tools-payment-paths.seo.description'] ??
      'Free payment comparison calculator from diBoaS.',
  });

  return (
    <PageI18nProvider pageMessages={pageMessages}>
      <StructuredData data={[structuredData]} />
      {/* Its own disclaimer only: the shared one describes projections and US-dollar scenarios (plan L29 §4). */}
      <ToolPage
        toolKey="payment-paths"
        locale={locale}
        pageMessages={pageMessages}
        sharedDisclaimer={false}
      >
        <PaymentPathsCalculator />
      </ToolPage>
      <MinimalFooter
        taglineKey="landing-b2c.footer.tagline"
        navLinks={B2C_FOOTER_NAV}
        disclosureKeys={B2C_FOOTER_DISCLOSURES}
      />
    </PageI18nProvider>
  );
}
