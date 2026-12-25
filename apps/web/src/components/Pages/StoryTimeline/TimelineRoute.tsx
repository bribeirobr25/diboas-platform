import type { ReactNode } from 'react';
import type { SupportedLocale } from '@diboas/i18n/server';
import { MinimalFooter } from '@/components/Layout/Footer/MinimalFooter';
import { MarketDataContextProvider, PageI18nProvider } from '@/components/Providers';
import { StructuredData } from '@/components/SEO/StructuredData';
import { B2C_FOOTER_DISCLOSURES, B2C_FOOTER_NAV } from '@/config/landing-b2c';
import { SectionErrorBoundary } from '@/lib/errors/SectionErrorBoundary';
import { loadPageNamespaces } from '@/lib/i18n/pageNamespaceLoader';
import { marketDataService, toClientSnapshot } from '@/lib/market-data';
import { SEOMetadataFactory } from '@/lib/seo';
import { timelinePath } from '@/lib/timelines/metadata';
import type { TimelineNamespace } from '@/lib/timelines/types';
import { loadPanelMessages } from '@/lib/tools/panelMessages';
import { PANELS, type PanelTool } from '@/lib/tools/panels';

interface TimelineRouteProps {
  locale: SupportedLocale;
  namespace: TimelineNamespace;
  /** The timeline's own client component, which brings its data. */
  children: ReactNode;
  /** The calculator that opens inside some of its stories: the page brings its words and the rates it starts with. */
  panelTool?: PanelTool;
}

/**
 * The server half of a timeline page. The (landing) layout renders the header; this adds the breadcrumbs, the timeline
 * and the footer. Texts are loaded on the server and passed once through PageI18nProvider.
 */
export async function TimelineRoute({
  locale,
  namespace,
  children,
  panelTool,
}: TimelineRouteProps) {
  const [pageMessages, panelMessages, snapshot] = await Promise.all([
    loadPageNamespaces(locale, [namespace, 'story-timeline', 'learn', 'landing-b2c']),
    panelTool ? loadPanelMessages(locale, panelTool) : null,
    panelTool && PANELS[panelTool].needsMarketData ? marketDataService.get() : null,
  ]);
  const breadcrumbs = SEOMetadataFactory.generateBreadcrumbs(
    [
      { name: pageMessages['learn.nav.home'] ?? 'Home', url: '/' },
      { name: pageMessages['learn.nav.label'] ?? 'Learn', url: '/learn' },
      { name: pageMessages[`${namespace}.page.title`] ?? 'Story', url: timelinePath(namespace) },
    ],
    locale
  );
  return (
    <PageI18nProvider pageMessages={{ ...pageMessages, ...panelMessages }}>
      <StructuredData data={[breadcrumbs]} />
      <div className="main-page-wrapper">
        <SectionErrorBoundary
          sectionId={namespace}
          sectionType="StoryTimeline"
          enableReporting
          context={{ page: `learn/${namespace}` }}
        >
          {snapshot ? (
            <MarketDataContextProvider initialSnapshot={toClientSnapshot(snapshot)}>
              {children}
            </MarketDataContextProvider>
          ) : (
            children
          )}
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
