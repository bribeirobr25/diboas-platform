import { notFound } from 'next/navigation';
import { isValidLocale, type SupportedLocale } from '@diboas/i18n/server';
import { PageI18nProvider } from '@/components/Providers';
import { loadPageNamespaces } from '@/lib/i18n/pageNamespaceLoader';
import { StructuredData } from '@/components/SEO/StructuredData';
import { SEOMetadataFactory } from '@/lib/seo';
import { LearnStart } from '@/components/Sections/LearnLibrary';
import { MinimalFooter } from '@/components/Layout/Footer/MinimalFooter';
import { ScrollToHash } from '@/components/Layout/ScrollToHash';
import { generateLearnIndexMetadata } from '@/lib/learn/lessonMetadata';
import { loadLibrary } from '@/lib/learn/libraryTexts';
import { B2C_FOOTER_NAV, B2C_FOOTER_DISCLOSURES } from '@/config/landing-b2c';
import type { Metadata } from 'next';
import type { LocalePageProps } from '@/types/page';

// V3 (audit/2026-05-08 visual review): force-dynamic so the root
// layout's `headers().get('x-locale')` lookup runs per request rather
// than once at build time. Otherwise prerender caches `<html lang="en">`
// for every locale variant.
export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: LocalePageProps): Promise<Metadata> {
  const { locale } = await params;
  const validLocale = (isValidLocale(locale) ? locale : 'en') as SupportedLocale;
  return generateLearnIndexMetadata(validLocale);
}

export default async function LearnPage({ params }: LocalePageProps) {
  const { locale: localeParam } = await params;
  const locale = localeParam as SupportedLocale;

  if (!isValidLocale(locale)) {
    notFound();
  }

  // 'landing-b2c' for the shared MinimalFooter's texts. The other catalogues stay on the server (docs #412).
  const [{ messages, browserMessages, entries, featured }, footerMessages] = await Promise.all([
    loadLibrary(locale),
    loadPageNamespaces(locale, ['landing-b2c']),
  ]);
  const breadcrumbs = SEOMetadataFactory.generateBreadcrumbs(
    [
      { name: messages['learn.nav.home'], url: '/' },
      { name: messages['learn.nav.label'], url: '/learn' },
    ],
    locale
  );

  return (
    <PageI18nProvider pageMessages={{ ...footerMessages, ...browserMessages }}>
      <StructuredData data={[breadcrumbs]} />
      <ScrollToHash />

      <div className="main-page-wrapper">
        <LearnStart
          title={messages['learn.index.h1']}
          intro={messages['learn.index.subhead']}
          entries={entries}
          featured={featured}
        />

        <MinimalFooter
          taglineKey="landing-b2c.footer.tagline"
          navLinks={B2C_FOOTER_NAV}
          disclosureKeys={B2C_FOOTER_DISCLOSURES}
        />
      </div>
    </PageI18nProvider>
  );
}
