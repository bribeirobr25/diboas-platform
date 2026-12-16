import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { isValidLocale, type SupportedLocale } from '@diboas/i18n/server';
import { PageI18nProvider } from '@/components/Providers';
import { StructuredData } from '@/components/SEO/StructuredData';
import { MinimalFooter } from '@/components/Layout/Footer/MinimalFooter';
import { BtcHistoryPage } from '@/components/Pages/BtcHistory';
import { SectionErrorBoundary } from '@/lib/errors/SectionErrorBoundary';
import { loadPageNamespaces } from '@/lib/i18n/pageNamespaceLoader';
import { BTC_HISTORY_PATH, generateBtcHistoryMetadata } from '@/lib/btc-history/metadata';
import { IMAGES_NS, STORIES_NS, UI_NS } from '@/lib/btc-history/keys';
import { SEOMetadataFactory } from '@/lib/seo';
import { B2C_FOOTER_NAV, B2C_FOOTER_DISCLOSURES } from '@/config/landing-b2c';
import type { LocalePageProps } from '@/types/page';

// Per-request, like /learn: the root layout reads the locale header for <html lang> (V3, 2026-05-08).
export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: LocalePageProps): Promise<Metadata> {
  const { locale } = await params;
  return generateBtcHistoryMetadata((isValidLocale(locale) ? locale : 'en') as SupportedLocale);
}

/**
 * "Bitcoin: The Human Story" — btc-history's interactive timeline (plan P18). The (landing) layout renders the header;
 * this page adds the timeline and the footer. Text comes from the three btc-history catalogues, `learn` (breadcrumb
 * labels) and `landing-b2c` (footer), loaded on the server and passed once through PageI18nProvider.
 */
export default async function BitcoinHistoryPage({ params }: LocalePageProps) {
  const { locale: localeParam } = await params;
  if (!isValidLocale(localeParam)) notFound();
  const locale = localeParam as SupportedLocale;
  const pageMessages = await loadPageNamespaces(locale, [
    UI_NS,
    STORIES_NS,
    IMAGES_NS,
    'learn',
    'landing-b2c',
  ]);
  const breadcrumbs = SEOMetadataFactory.generateBreadcrumbs(
    [
      { name: pageMessages['learn.nav.home'] ?? 'Home', url: '/' },
      { name: pageMessages['learn.nav.label'] ?? 'Learn', url: '/learn' },
      {
        name: pageMessages['btc-history-ui.page.title'] ?? 'Bitcoin: The Human Story',
        url: BTC_HISTORY_PATH,
      },
    ],
    locale
  );
  return (
    <PageI18nProvider pageMessages={pageMessages}>
      <StructuredData data={[breadcrumbs]} />
      <div className="main-page-wrapper">
        <SectionErrorBoundary
          sectionId="btc-history"
          sectionType="BtcHistoryPage"
          enableReporting
          context={{ page: 'learn/bitcoin-history' }}
        >
          <BtcHistoryPage />
        </SectionErrorBoundary>
        <MinimalFooter
          taglineKey="landing-b2c.footer.tagline"
          navLinks={B2C_FOOTER_NAV}
          disclosureKeys={B2C_FOOTER_DISCLOSURES}
        />
      </div>
    </PageI18nProvider>
  );
}
