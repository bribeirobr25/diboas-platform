import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { isValidLocale, type SupportedLocale } from '@diboas/i18n/server';
import { MarketDataContextProvider, PageI18nProvider } from '@/components/Providers';
import { StructuredData } from '@/components/SEO/StructuredData';
import { MinimalFooter } from '@/components/Layout/Footer/MinimalFooter';
import { GoldHistoryPage } from '@/components/Pages/GoldHistory';
import { SectionErrorBoundary } from '@/lib/errors/SectionErrorBoundary';
import { loadPageNamespaces } from '@/lib/i18n/pageNamespaceLoader';
import { generateGoldHistoryMetadata, GOLD_HISTORY_PATH } from '@/lib/gold-history/metadata';
import { marketDataService, toClientSnapshot } from '@/lib/market-data';
import { SEOMetadataFactory } from '@/lib/seo';
import { loadPanelMessages } from '@/lib/tools/panelMessages';
import { B2C_FOOTER_NAV, B2C_FOOTER_DISCLOSURES } from '@/config/landing-b2c';
import type { LocalePageProps } from '@/types/page';

// Per-request, like /learn: the root layout reads the locale header for <html lang> (V3, 2026-05-08).
export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: LocalePageProps): Promise<Metadata> {
  const { locale } = await params;
  return generateGoldHistoryMetadata((isValidLocale(locale) ? locale : 'en') as SupportedLocale);
}

/**
 * "Gold: the story of a metal people value" (docs #392). The (landing) layout renders the header; this page adds the
 * timeline and the footer. Texts are loaded on the server and passed once through PageI18nProvider.
 */
export default async function GoldHistoryRoute({ params }: LocalePageProps) {
  const { locale: localeParam } = await params;
  if (!isValidLocale(localeParam)) notFound();
  const locale = localeParam as SupportedLocale;
  const [pageMessages, panelMessages, snapshot] = await Promise.all([
    loadPageNamespaces(locale, ['gold-history', 'story-timeline', 'learn', 'landing-b2c']),
    loadPanelMessages(locale, 'currency-depreciation'),
    marketDataService.get(),
  ]);
  const breadcrumbs = SEOMetadataFactory.generateBreadcrumbs(
    [
      { name: pageMessages['learn.nav.home'] ?? 'Home', url: '/' },
      { name: pageMessages['learn.nav.label'] ?? 'Learn', url: '/learn' },
      {
        name: pageMessages['gold-history.page.title'] ?? 'Gold: the story of a metal people value',
        url: GOLD_HISTORY_PATH,
      },
    ],
    locale
  );
  return (
    <PageI18nProvider pageMessages={{ ...pageMessages, ...panelMessages }}>
      <StructuredData data={[breadcrumbs]} />
      <div className="main-page-wrapper">
        <SectionErrorBoundary
          sectionId="gold-history"
          sectionType="GoldHistoryPage"
          enableReporting
          context={{ page: 'learn/gold-history' }}
        >
          {/* For the calculator of 1944 and 1971. */}
          <MarketDataContextProvider initialSnapshot={toClientSnapshot(snapshot)}>
            <GoldHistoryPage />
          </MarketDataContextProvider>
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
