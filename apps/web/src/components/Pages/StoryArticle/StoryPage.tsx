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
import { getStory, type StoryId } from '@/lib/stories/registry';
import { StoryArticle } from './StoryArticle';

/**
 * The page around a Learn story. The article is rendered on the server from its texts, so its catalogue never goes to
 * the client provider or the page's scripts; only the footer's texts do.
 */
export async function StoryPage({ id, locale: localeParam }: { id: StoryId; locale: string }) {
  if (!isValidLocale(localeParam)) notFound();
  const locale = localeParam as SupportedLocale;
  const story = getStory(id);
  const [messages, footerMessages] = await Promise.all([
    loadPageNamespaces(locale, ['stories', 'learn']),
    loadPageNamespaces(locale, ['landing-b2c']),
  ]);
  const breadcrumbs = SEOMetadataFactory.generateBreadcrumbs(
    [
      { name: messages['learn.nav.home'] ?? 'Home', url: '/' },
      { name: messages['learn.nav.label'] ?? 'Learn', url: ROUTES.LEARN },
      { name: messages[`${story.messages}.title`], url: story.path },
    ],
    locale
  );
  return (
    <PageI18nProvider pageMessages={footerMessages}>
      <StructuredData data={[breadcrumbs]} />
      <div className="main-page-wrapper">
        <SectionErrorBoundary
          sectionId={`story-${id}`}
          sectionType="StoryArticle"
          enableReporting
          context={{ page: story.path }}
        >
          <StoryArticle story={story} messages={messages} locale={locale} />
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
