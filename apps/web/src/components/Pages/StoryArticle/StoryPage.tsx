import { notFound } from 'next/navigation';
import { isValidLocale, type SupportedLocale } from '@diboas/i18n/server';
import { MinimalFooter } from '@/components/Layout/Footer/MinimalFooter';
import { MarketDataContextProvider, PageI18nProvider } from '@/components/Providers';
import { ToolPanel } from '@/components/Sections/ToolPanel';
import { StructuredData } from '@/components/SEO/StructuredData';
import { B2C_FOOTER_DISCLOSURES, B2C_FOOTER_NAV } from '@/config/landing-b2c';
import { ROUTES } from '@/config/routes';
import { SectionErrorBoundary } from '@/lib/errors/SectionErrorBoundary';
import { loadPageNamespaces } from '@/lib/i18n/pageNamespaceLoader';
import { marketDataService, toClientSnapshot } from '@/lib/market-data';
import { SEOMetadataFactory } from '@/lib/seo';
import { STORY_NAMESPACES } from '@/lib/stories/namespaces';
import { getStory, storyTool, type StoryId } from '@/lib/stories/registry';
import type { StoryTool } from '@/lib/stories/types';
import { loadPanelMessages } from '@/lib/tools/panelMessages';
import { PANELS } from '@/lib/tools/panels';
import { StoryArticle } from './StoryArticle';

/** A story sends no texts to the browser; its calculator brings its own, and the market data it starts with. */
async function StoryToolPanel({
  tool,
  notCalculated,
  locale,
}: StoryTool & { locale: SupportedLocale }) {
  const [messages, snapshot] = await Promise.all([
    loadPanelMessages(locale, tool),
    PANELS[tool].needsMarketData ? marketDataService.get() : null,
  ]);
  const panel = <ToolPanel tool={tool} notCalculated={notCalculated} />;
  return (
    <PageI18nProvider pageMessages={messages}>
      {snapshot ? (
        <MarketDataContextProvider initialSnapshot={toClientSnapshot(snapshot)}>
          {panel}
        </MarketDataContextProvider>
      ) : (
        panel
      )}
    </PageI18nProvider>
  );
}

/**
 * The page around a Learn story. The article is rendered on the server from its texts, so its catalogue never goes to
 * the client provider or the page's scripts; only the footer's texts do.
 */
export async function StoryPage({ id, locale: localeParam }: { id: StoryId; locale: string }) {
  if (!isValidLocale(localeParam)) notFound();
  const locale = localeParam as SupportedLocale;
  const story = getStory(id);
  const tool = storyTool(story);
  const [messages, footerMessages] = await Promise.all([
    loadPageNamespaces(locale, [...STORY_NAMESPACES]),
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
          <StoryArticle
            story={story}
            messages={messages}
            locale={locale}
            toolPanel={
              tool ? (
                <StoryToolPanel
                  tool={tool.tool}
                  notCalculated={tool.notCalculated}
                  locale={locale}
                />
              ) : null
            }
          />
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
