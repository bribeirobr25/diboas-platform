import type { ReactNode } from 'react';
import type { SupportedLocale } from '@diboas/i18n/server';
import { MinimalFooter } from '@/components/Layout/Footer/MinimalFooter';
import { PageI18nProvider } from '@/components/Providers';
import { StructuredData } from '@/components/SEO/StructuredData';
import { B2C_FOOTER_DISCLOSURES, B2C_FOOTER_NAV } from '@/config/landing-b2c';
import { SectionErrorBoundary } from '@/lib/errors/SectionErrorBoundary';
import { loadPageNamespaces } from '@/lib/i18n/pageNamespaceLoader';
import { SEOMetadataFactory } from '@/lib/seo';
import { timelinePath } from '@/lib/timelines/metadata';
import type { TimelineNamespace } from '@/lib/timelines/types';

interface TimelineRouteProps {
  locale: SupportedLocale;
  namespace: TimelineNamespace;
  /** The timeline's own client component, which brings its data. */
  children: ReactNode;
}

/**
 * The server half of a timeline page. The (landing) layout renders the header; this adds the breadcrumbs, the timeline
 * and the footer. Texts are loaded on the server and passed once through PageI18nProvider.
 */
export async function TimelineRoute({ locale, namespace, children }: TimelineRouteProps) {
  const pageMessages = await loadPageNamespaces(locale, [
    namespace,
    'story-timeline',
    'learn',
    'landing-b2c',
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
    <PageI18nProvider pageMessages={pageMessages}>
      <StructuredData data={[breadcrumbs]} />
      <div className="main-page-wrapper">
        <SectionErrorBoundary
          sectionId={namespace}
          sectionType="StoryTimeline"
          enableReporting
          context={{ page: `learn/${namespace}` }}
        >
          {children}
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
