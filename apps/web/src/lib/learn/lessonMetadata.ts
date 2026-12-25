/**
 * Per-lesson metadata builders.
 *
 * V2 (audit/2026-05-08 visual review): localized via `loadMessages` so
 * non-English Learn pages get correctly-translated `<title>` and
 * `<meta description>` (was English-only before, regardless of URL
 * locale). Pattern matches `apps/web/src/app/[locale]/(landing)/security/page.tsx`
 * and the other locale-aware pages.
 *
 * The page-level OG image comes from `/api/og/<key>?locale=<locale>`; canonical +
 * hreflang alternates are computed from the URL.
 */

import type { Metadata } from 'next';
import { flattenMessages, loadMessages, type SupportedLocale } from '@diboas/i18n/server';
import { fillScenarioCopy } from '@/lib/compound-interest/scenarioCopy';
import { SEO_DEFAULTS, PAGE_SEO_CONFIG } from '@/lib/seo/constants';
import { getLesson } from './registry';
import type { OGPageType } from '@/lib/og';
import { shareImages } from '@/lib/og/shareImages';

const SITE_URL = SEO_DEFAULTS.siteUrl;
// Root layout's `metadata.title.template` already appends ` | diBoaS`
// to every page title — we hand back the bare localized title so the
// template renders `Foo | diBoaS`, not `Foo | diBoaS | diBoaS`.

export interface LearnSeoFields {
  title?: string;
  description?: string;
  ogTitle?: string;
  ogDescription?: string;
}

function buildAlternates(path: string, currentLocale: SupportedLocale) {
  const localePath = (l: string) => `${SITE_URL}/${l}${path}`;
  return {
    canonical: localePath(currentLocale),
    languages: {
      en: localePath('en'),
      de: localePath('de'),
      es: localePath('es'),
      'pt-br': localePath('pt-BR'),
      'x-default': localePath('en'),
    },
  };
}

export async function buildLearnMetadata(args: {
  locale: SupportedLocale;
  path: string;
  ogType: OGPageType;
  fallbackTitle: string;
  fallbackDescription: string;
  seo: LearnSeoFields;
}): Promise<Metadata> {
  const { locale, path, ogType, fallbackTitle, fallbackDescription, seo } = args;
  const title = seo.title || fallbackTitle;
  const description = seo.description || fallbackDescription;
  const images = await shareImages(ogType, locale);
  const ogTitle = seo.ogTitle || title;
  const ogDescription = seo.ogDescription || description;

  return {
    // Bare title — root layout's titleTemplate appends ` | diBoaS`.
    title,
    description,
    openGraph: {
      title: ogTitle,
      description: ogDescription,
      type: 'article',
      locale,
      url: `${SITE_URL}/${locale}${path}`,
      images: images.openGraph,
    },
    twitter: {
      card: 'summary_large_image',
      site: '@diboasfi',
      creator: '@bribeiro_br',
      title: ogTitle,
      description: ogDescription,
      images: images.twitter,
    },
    alternates: buildAlternates(path, locale),
  };
}

export async function generateLessonMetadata(
  lessonId: string,
  locale: SupportedLocale
): Promise<Metadata> {
  const lesson = getLesson(lessonId);
  if (!lesson) {
    return {};
  }

  const messages = await loadMessages(locale, lesson.namespace);
  // The talk's own catalogue is read directly here, so its scenario slots are filled here too —
  // the same fill as `loadPageNamespaces` (5.730, 9th audit: search text would show the slot).
  const seo = fillScenarioCopy(
    flattenMessages((messages?.seo ?? {}) as Record<string, string>),
    locale
  ) as LearnSeoFields;

  // Phase 1: fallbacks come from the lesson's own PAGE_SEO_CONFIG entry
  // (registry invariant: every live lesson has one), never from hardcoded
  // lesson-01 strings. Each talk has its own picture (lib/og/templates.tsx).
  const seoConfig = (PAGE_SEO_CONFIG as Record<string, { title?: string; description?: string }>)[
    `learn/${lesson.slug}`
  ];

  return buildLearnMetadata({
    locale,
    path: `/learn/${lesson.slug}`,
    ogType: `learn-${lesson.slug}` as OGPageType,
    fallbackTitle: seoConfig?.title ?? 'Learn',
    fallbackDescription: seoConfig?.description ?? '',
    // `seo.title` is written for search; a shared link keeps the talk's own title, the one on
    // its picture (docs #413).
    seo: { ...seo, ogTitle: messages?.lesson?.h1 ?? seo.title },
  });
}

export async function generateLearnIndexMetadata(locale: SupportedLocale): Promise<Metadata> {
  const messages = await loadMessages(locale, 'learn');
  const seo = (messages?.seo ?? {}) as LearnSeoFields;

  return buildLearnMetadata({
    locale,
    path: '/learn',
    ogType: 'learn',
    fallbackTitle: PAGE_SEO_CONFIG.learn.title,
    fallbackDescription: PAGE_SEO_CONFIG.learn.description,
    seo,
  });
}

/** The two area pages (docs #412). The shared link says the area's name, as its picture does. */
export async function generateLearnAreaMetadata(
  area: 'conversations' | 'stories',
  locale: SupportedLocale
): Promise<Metadata> {
  const own = flattenMessages(await loadMessages(locale, 'learn-library')) as Record<
    string,
    string
  >;
  const fallback = PAGE_SEO_CONFIG[`learn/${area}`];
  return buildLearnMetadata({
    locale,
    path: `/learn/${area}`,
    ogType: `learn-${area}`,
    fallbackTitle: fallback.title,
    fallbackDescription: fallback.description,
    seo: {
      title: own[`seo.${area}.title`],
      description: own[`seo.${area}.description`],
      ogTitle: own[`title.${area}`],
    },
  });
}
