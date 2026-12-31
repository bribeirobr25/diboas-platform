import { notFound } from 'next/navigation';
import { isValidLocale, type SupportedLocale } from '@diboas/i18n/server';
import { PageI18nProvider, MarketDataContextProvider } from '@/components/Providers';
import { loadPageNamespaces } from '@/lib/i18n/pageNamespaceLoader';
import { marketDataService, toClientSnapshot } from '@/lib/market-data';
import { StructuredData } from '@/components/SEO/StructuredData';
import { SEOMetadataFactory } from '@/lib/seo';
import { LessonFactory } from '@/components/Sections/Lesson';
import { resourcePath } from '@/lib/tools-resources/registry';
import { MinimalFooter } from '@/components/Layout/Footer/MinimalFooter';
import { ScrollToHash } from '@/components/Layout/ScrollToHash';
import { buildLessonStructuredData, getLessonBySlug, getActiveLessons } from '@/lib/learn';
import { generateLessonMetadata } from '@/lib/learn/lessonMetadata';
import { beat3Panel } from '@/lib/learn/beat3Tool';
import { loadPanelMessages } from '@/lib/tools/panelMessages';
import { PANELS } from '@/lib/tools/panels';
import { B2C_FOOTER_NAV, B2C_FOOTER_DISCLOSURES } from '@/config/landing-b2c';
import type { Metadata } from 'next';

// V3 (audit/2026-05-08 visual review): force-dynamic so the root
// layout's `headers().get('x-locale')` lookup runs per request rather
// than once at build time. Otherwise prerender caches `<html lang="en">`
// for every locale variant. (D-4: the static-rendering rework is a
// separate platform task; keep this until then.)
export const dynamic = 'force-dynamic';

// Unknown and announced slugs answer 404, in dev and in production (NO-SCRIPT-1 checks the production build). It was a
// 200 while a `loading.tsx` stood above the pages: the spinner had been sent before `notFound()` was reached (5.1169).
export const dynamicParams = false;

export function generateStaticParams() {
  return getActiveLessons().map((lesson) => ({ lesson: lesson.slug }));
}

interface LessonPageProps {
  params: Promise<{ locale: string; lesson: string }>;
}

export async function generateMetadata({ params }: LessonPageProps): Promise<Metadata> {
  const { locale, lesson: slug } = await params;
  const validLocale = (isValidLocale(locale) ? locale : 'en') as SupportedLocale;
  const lesson = getLessonBySlug(slug);
  if (!lesson || lesson.status !== 'live') {
    // Real 404 status in production (see the mechanism note above).
    notFound();
  }
  return generateLessonMetadata(lesson.id, validLocale);
}

/**
 * Dynamic talk page (Phase 1 refactor, learn redesign plan 2026-07-15).
 * Replaces the per-lesson page files: the registry decides which slugs
 * exist, which namespaces load, and which calculator opens in place: its words and
 * the market snapshot (A8 priming, without the monthly series) come along. Announced talks 404 until their
 * status flips to 'live' (D-2 weekly drip).
 */
export default async function LessonPage({ params }: LessonPageProps) {
  const { locale: localeParam, lesson: slug } = await params;
  const locale = localeParam as SupportedLocale;

  if (!isValidLocale(locale)) {
    notFound();
  }

  const lesson = getLessonBySlug(slug);
  if (!lesson || lesson.status !== 'live') {
    notFound();
  }

  // V1 (audit/2026-05-08): 'landing-b2c' so the shared MinimalFooter's keys
  // resolve.
  const namespaces = [
    'learn',
    lesson.namespace,
    'landing-b2c',
    // P-4 audit fix (2026-07-16): the quiz share-icon row reads
    // share.platform.* aria-labels; without this namespace three of them
    // render raw key ids.
    'share',
  ];
  // A talk whose tool is a link, or not live yet, loads no panel (plan L30).
  const tool = beat3Panel(lesson);
  const [ownMessages, panelMessages, snapshot] = await Promise.all([
    loadPageNamespaces(locale, namespaces),
    tool ? loadPanelMessages(locale, tool) : Promise.resolve<Record<string, string>>({}),
    tool && PANELS[tool].needsMarketData ? marketDataService.get() : null,
  ]);
  const pageMessages = { ...ownMessages, ...panelMessages };

  const lessonTitle = pageMessages[`${lesson.namespace}.lesson.h1`] ?? lesson.slug;
  // Phase 2: every live talk's namespace carries seo.description (the old
  // learn.lessons.* card keys retired with the TalkArc).
  const lessonDescription = pageMessages[`${lesson.namespace}.seo.description`] ?? '';

  // B-3 (learn redesign plan, 2026-07-15): breadcrumb names localized via the
  // learn namespace (wires the previously-dead `learn.nav.label`, F-8).
  const breadcrumbData = SEOMetadataFactory.generateBreadcrumbs(
    [
      { name: pageMessages['learn.nav.home'] ?? 'Home', url: '/' },
      { name: pageMessages['learn.nav.label'] ?? 'Learn', url: '/learn' },
      { name: lessonTitle, url: `/learn/${lesson.slug}` },
    ],
    locale
  );

  // Phase 3 Slice B (G-5): VideoObject only when this locale has a recording
  // AND the registry carries a real publish date (never invented).
  const youtubeId = lesson.youtube?.[locale];
  const videoArg =
    youtubeId && lesson.youtubePublishedAt
      ? {
          embedUrl: `https://www.youtube-nocookie.com/embed/${youtubeId}`,
          thumbnailUrl: `https://diboas.com${lesson.illustration ?? '/assets/navigation/learn-banner.avif'}`,
          uploadDate: lesson.youtubePublishedAt,
        }
      : undefined;

  const lessonStructuredData = buildLessonStructuredData({
    lessonId: lesson.id,
    locale,
    title: lessonTitle,
    description: lessonDescription,
    teaches: pageMessages[`${lesson.namespace}.seo.teaches`],
    video: videoArg,
  });

  const structuredDataItems = lessonStructuredData
    ? [breadcrumbData, lessonStructuredData]
    : [breadcrumbData];

  const content = (
    <>
      <StructuredData data={structuredDataItems} />
      <ScrollToHash />

      <div className="main-page-wrapper">
        {/* A talk's link to a free resource resolves here, on the server (plan L34 §9.3). */}
        <LessonFactory lessonId={lesson.id} resourceHref={resourcePath(lesson.blocks.resource)} />

        <MinimalFooter
          taglineKey="landing-b2c.footer.tagline"
          navLinks={B2C_FOOTER_NAV}
          disclosureKeys={B2C_FOOTER_DISCLOSURES}
        />
      </div>
    </>
  );

  return (
    <PageI18nProvider pageMessages={pageMessages}>
      {snapshot ? (
        <MarketDataContextProvider initialSnapshot={toClientSnapshot(snapshot)}>
          {content}
        </MarketDataContextProvider>
      ) : (
        content
      )}
    </PageI18nProvider>
  );
}
