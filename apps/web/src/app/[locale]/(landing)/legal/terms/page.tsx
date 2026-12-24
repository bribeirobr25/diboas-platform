import { notFound } from 'next/navigation';
import { isValidLocale, type SupportedLocale, loadMessages } from '@diboas/i18n/server';
import { SEOMetadataFactory } from '@/lib/seo';
import { StructuredData } from '@/components/SEO/StructuredData';
import { ROUTES } from '@/config/routes';
import type { Metadata } from 'next';
import { PageI18nProvider } from '@/components/Providers';
import { loadPageNamespaces } from '@/lib/i18n/pageNamespaceLoader';
import { TermsOfUseContent } from '@/components/Legal';
import { SectionErrorBoundary } from '@/lib/errors/SectionErrorBoundary';
import { MinimalFooter } from '@/components/Layout/Footer/MinimalFooter';
import { B2C_FOOTER_NAV, B2C_FOOTER_DISCLOSURES } from '@/config/landing-b2c';
import { LocalePageProps } from '@/types/page';
import { pageTitle } from '@/lib/seo/pageTitle';
import { ogImagePath } from '@/lib/og';

export const dynamic = 'auto';

export async function generateMetadata({ params }: LocalePageProps): Promise<Metadata> {
  const { locale } = await params;
  const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'https://diboas.com';

  // Load translations for SEO metadata
  const messages = await loadMessages(locale as SupportedLocale, 'legal/terms');
  const seo = messages?.seo || {};

  // The layout's template appends "| diBoaS" to the page title; the share title carries the brand itself.
  const title = seo.title || 'Terms of Use';
  const ogTitle = `${title} | diBoaS`;
  const description =
    seo.description ||
    'Terms of Use for the diBoaS pre-launch website. Clear rules, serious commitments.';

  return {
    title: pageTitle(title),
    description,
    alternates: {
      canonical: `${baseUrl}/${locale}/legal/terms`,
      languages: {
        en: `${baseUrl}/en/legal/terms`,
        de: `${baseUrl}/de/legal/terms`,
        es: `${baseUrl}/es/legal/terms`,
        'pt-br': `${baseUrl}/pt-BR/legal/terms`,
        'x-default': `${baseUrl}/en/legal/terms`,
      },
    },
    openGraph: {
      title: ogTitle,
      description,
      type: 'website',
      locale: locale,
      url: `${baseUrl}/${locale}/legal/terms`,
      siteName: 'diBoaS',
      images: [
        {
          url: `${baseUrl}${ogImagePath('legal-terms', locale as SupportedLocale)}`,
          width: 1200,
          height: 630,
          alt: ogTitle,
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title: ogTitle,
      description,
      images: [`${baseUrl}${ogImagePath('legal-terms', locale as SupportedLocale)}`],
    },
    robots: {
      index: true,
      follow: true,
    },
  };
}

export default async function LegalTermsPage({ params }: LocalePageProps) {
  const { locale: localeParam } = await params;
  const locale = localeParam as SupportedLocale;

  if (!isValidLocale(locale)) {
    notFound();
  }

  // Load legal/terms namespace
  const pageMessages = await loadPageNamespaces(locale, ['legal/terms', 'landing-b2c']);

  const breadcrumbData = SEOMetadataFactory.generateBreadcrumbs(
    [
      // Crumb names from the catalogues, never English literals (5.766).
      { name: pageMessages['landing-b2c.seo.jsonLd.breadcrumbHome'] ?? 'Home', url: '/' },
      { name: pageMessages['legal/terms.seo.title'] ?? 'Terms of Use', url: ROUTES.LEGAL.TERMS },
    ],
    locale
  );

  return (
    <PageI18nProvider pageMessages={pageMessages}>
      <StructuredData data={[breadcrumbData]} />
      <main className="main-page-wrapper">
        <SectionErrorBoundary
          sectionId="terms-of-use-content"
          sectionType="LegalContent"
          enableReporting={true}
          context={{ page: 'legal/terms', locale }}
        >
          <TermsOfUseContent />
        </SectionErrorBoundary>
        <MinimalFooter
          taglineKey="landing-b2c.footer.tagline"
          navLinks={B2C_FOOTER_NAV}
          disclosureKeys={B2C_FOOTER_DISCLOSURES}
        />
      </main>
    </PageI18nProvider>
  );
}
