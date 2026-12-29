import { notFound } from 'next/navigation';
import { isValidLocale, loadMessages, type SupportedLocale } from '@diboas/i18n/server';
import { SEOMetadataFactory } from '@/lib/seo';
import { StructuredData } from '@/components/SEO/StructuredData';
import { PageI18nProvider } from '@/components/Providers';
import { loadPageNamespaces } from '@/lib/i18n/pageNamespaceLoader';
import { HeroSection, FAQAccordion } from '@/components/Sections';
import { SectionErrorBoundary } from '@/lib/errors/SectionErrorBoundary';
import { MinimalFooter } from '@/components/Layout/Footer/MinimalFooter';
import { B2C_FOOTER_NAV, B2C_FOOTER_DISCLOSURES } from '@/config/landing-b2c';
import { HELP_HERO_CONFIG, HELP_TOPIC_IDS, HELP_TOPIC_CONFIGS } from '@/config/landing-help';
import { FAQ_TOPICS, buildFAQStructuredData, resolveAnswerSlots } from '@/config/faqRegistry';
import { marketDataService } from '@/lib/market-data';
import { buildAllFeeValues } from '@/lib/market-data/feeComparisonValues';
import { Logger } from '@/lib/monitoring/Logger';
import type { Metadata } from 'next';
import type { LocalePageProps } from '@/types/page';
import { pageTitle } from '@/lib/seo/pageTitle';
import { shareImages } from '@/lib/og/shareImages';

export const dynamic = 'auto';

/**
 * Generate metadata for the Help page
 */
export async function generateMetadata({ params }: LocalePageProps): Promise<Metadata> {
  const { locale } = await params;
  const validLocale = isValidLocale(locale) ? (locale as SupportedLocale) : 'en';
  const siteUrl = process.env.NEXT_PUBLIC_BASE_URL || 'https://diboas.com';

  const messages = await loadMessages(validLocale, 'landing-help');
  const seo = messages?.seo || {};

  // The layout's template appends "| diBoaS" to the page title; the share title carries the brand itself.
  const title = seo.title || 'Help Center';
  const ogTitle = `${title} | diBoaS`;
  const description = seo.description || 'Find answers to common questions about diBoaS.';

  const images = await shareImages('help', validLocale);
  return {
    title: pageTitle(title),
    description,
    alternates: {
      canonical: `${siteUrl}/${validLocale}/help`,
      languages: {
        en: `${siteUrl}/en/help`,
        de: `${siteUrl}/de/help`,
        es: `${siteUrl}/es/help`,
        'pt-br': `${siteUrl}/pt-BR/help`,
        'x-default': `${siteUrl}/en/help`,
      },
    },
    openGraph: {
      title: ogTitle,
      description,
      type: 'website',
      images: images.openGraph,
    },
    twitter: {
      card: 'summary_large_image',
      site: '@diboasfi',
      creator: '@bribeiro_br',
      title: ogTitle,
      description,
      images: images.twitter,
    },
    robots: {
      index: true,
      follow: true,
    },
  };
}

/**
 * Help Page
 *
 * 3-section layout:
 * 1. Hero — title + subtitle
 * 2. FAQ Topics — collapsible accordion sections grouped by topic
 * 3. Footer — MinimalFooter with B2C disclosures
 */
export default async function HelpPage({ params }: LocalePageProps) {
  const { locale: localeParam } = await params;
  const locale = localeParam as SupportedLocale;

  if (!isValidLocale(locale)) {
    notFound();
  }

  // common + waitlist already provided by landing layout
  const pageMessages = await loadPageNamespaces(locale, ['landing-help', 'landing-b2c', 'faq']);

  const breadcrumbData = SEOMetadataFactory.generateBreadcrumbs(
    [
      // Crumb names from the catalogues, never English literals (5.766).
      { name: pageMessages['landing-b2c.seo.jsonLd.breadcrumbHome'] ?? 'Home', url: '/' },
      { name: pageMessages['landing-help.seo.title'] ?? 'Help Center', url: '/help' },
    ],
    locale
  );

  // FAQPage JSON-LD is derived from the canonical `faq.json` answers (E10 fix,
  // 2026-07-13). The previous builder read `landing-help.topics.*.questions.*` —
  // a path that never existed AND, critically, was accessed as a nested object
  // when `loadPageNamespaces` returns a FLATTENED `Record<string,string>` (keys
  // like `faq.items.isBank.question`), so `mainEntity` always shipped empty. We
  // now read those flattened keys directly for every id in FAQ_TOPICS (topic
  // order), across all 4 locales — resolved strings, not translation keys.
  // Fee slots resolved with the values FAQAccordion shows on the page (5.1077).
  const feeValues = buildAllFeeValues(marketDataService.getSync().platformFees, locale);
  const faqMainEntity = Object.values(FAQ_TOPICS)
    .flat()
    .map((id) => {
      const answer = pageMessages[`faq.items.${id}.answer`];
      let resolved: string | undefined;
      try {
        resolved = answer && resolveAnswerSlots(answer, feeValues.get(`faq.items.${id}.answer`));
      } catch (error) {
        // R-10: an unresolved slot drops this entry from the structured data; the page still renders.
        Logger.error(
          'FAQ structured data: an answer slot has no value',
          { id },
          error instanceof Error ? error : undefined
        );
      }
      return { question: pageMessages[`faq.items.${id}.question`], answer: resolved };
    })
    .filter((q): q is { question: string; answer: string } => !!q.question && !!q.answer);

  const faqStructuredData = buildFAQStructuredData(faqMainEntity);

  return (
    <PageI18nProvider pageMessages={pageMessages}>
      <StructuredData data={[breadcrumbData, faqStructuredData]} />

      <div className="main-page-wrapper">
        {/* Section 1: Hero */}
        <SectionErrorBoundary
          sectionId="hero-section-help"
          sectionType="HeroSection"
          enableReporting={true}
          context={{ page: 'help', variant: 'fullBackground' }}
        >
          <div data-section-id="hero-section-help">
            <HeroSection
              variant="fullBackground"
              config={HELP_HERO_CONFIG}
              enableAnalytics={true}
              priority={true}
            />
          </div>
        </SectionErrorBoundary>

        {/* Section 2: FAQ Topics
            Perf F.1.b (2026-05-22): each topic wrapper carries
            `content-visibility: auto` + `contain-intrinsic-size` so off-screen
            FAQ accordions skip layout/paint until scrolled into view, while
            preserving the reserved height (prevents CLS on scroll-in).
            In-page find (Ctrl-F) + anchor-link scrolling both continue to
            work — content remains in the DOM and is indexable; modern browsers
            (Chrome 100+, Firefox 125+) materialize hidden content on match.
            The 700px height estimate covers the largest topic (moneySafety,
            10 items × ~60px collapsed + heading); over-estimating is safer
            than under-estimating per the CSS Containment spec. */}
        {HELP_TOPIC_IDS.map((topicId) => (
          <SectionErrorBoundary
            key={topicId}
            sectionId={`faq-${topicId}-section-help`}
            sectionType="FAQAccordion"
            enableReporting={true}
            context={{ page: 'help', topic: topicId }}
          >
            <div
              id={topicId
                .replace(/([A-Z])/g, '-$1')
                .toLowerCase()
                .replace(/^-/, '')}
              data-section-id={`faq-${topicId}-section-help`}
              style={{
                contentVisibility: 'auto',
                containIntrinsicSize: '1px 700px',
              }}
            >
              <FAQAccordion config={HELP_TOPIC_CONFIGS[topicId]} />
            </div>
          </SectionErrorBoundary>
        ))}
      </div>

      {/* Section 4: Footer */}
      <MinimalFooter
        taglineKey="landing-b2c.footer.tagline"
        navLinks={B2C_FOOTER_NAV}
        disclosureKeys={B2C_FOOTER_DISCLOSURES}
      />
    </PageI18nProvider>
  );
}
