import { notFound } from 'next/navigation';
import { isValidLocale, type SupportedLocale } from '@diboas/i18n/server';
import { MinimalFooter } from '@/components/Layout/Footer/MinimalFooter';
import { PageI18nProvider } from '@/components/Providers';
import { StructuredData } from '@/components/SEO/StructuredData';
import { B2C_FOOTER_DISCLOSURES, B2C_FOOTER_NAV } from '@/config/landing-b2c';
import { ROUTES } from '@/config/routes';
import { loadPageNamespaces } from '@/lib/i18n/pageNamespaceLoader';
import { buildLearnListStructuredData } from '@/lib/learn';
import { loadLibrary } from '@/lib/learn/libraryTexts';
import { SEOMetadataFactory } from '@/lib/seo';
import { LearnArea } from './LearnArea';

/** The page around one Learn area, rendered on the server. Only the conversations need the talks' own texts. */
export async function LearnAreaPage({
  view,
  locale: localeParam,
}: {
  view: 'conversations' | 'stories';
  locale: string;
}) {
  if (!isValidLocale(localeParam)) notFound();
  const locale = localeParam as SupportedLocale;
  const [{ messages, browserMessages, entries }, pageMessages] = await Promise.all([
    loadLibrary(locale),
    loadPageNamespaces(
      locale,
      view === 'conversations' ? ['landing-b2c', 'learn'] : ['landing-b2c']
    ),
  ]);
  const own = entries.filter((e) => e.kind === (view === 'conversations' ? 'talk' : 'story'));
  const name = messages[`learn-library.title.${view}`];
  const path = view === 'conversations' ? ROUTES.LEARN_CONVERSATIONS : ROUTES.LEARN_STORIES;
  const breadcrumbs = SEOMetadataFactory.generateBreadcrumbs(
    [
      { name: messages['learn.nav.home'], url: '/' },
      { name: messages['learn.nav.label'], url: ROUTES.LEARN },
      { name, url: path },
    ],
    locale
  );
  return (
    <PageI18nProvider pageMessages={{ ...pageMessages, ...browserMessages }}>
      <StructuredData
        data={[breadcrumbs, buildLearnListStructuredData({ locale, name, items: own })]}
      />
      <div className="main-page-wrapper">
        <LearnArea view={view} entries={own} />
        <MinimalFooter
          taglineKey="landing-b2c.footer.tagline"
          navLinks={B2C_FOOTER_NAV}
          disclosureKeys={B2C_FOOTER_DISCLOSURES}
        />
      </div>
    </PageI18nProvider>
  );
}
