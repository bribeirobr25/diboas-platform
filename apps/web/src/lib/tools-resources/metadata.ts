/** Search and share texts of a workbook's page, with a share picture in the reader's language (docs #427, #460). */
import type { Metadata } from 'next';
import { SUPPORTED_LOCALES, type SupportedLocale } from '@diboas/i18n/server';
import { loadPageNamespaces } from '@/lib/i18n/pageNamespaceLoader';
import { seoService } from '@/lib/seo';
import { PAGE_SEO_CONFIG, SEO_DEFAULTS } from '@/lib/seo/constants';
import { getTwitterMeta } from '@/lib/seo/twitter';
import type { Resource } from './registry';
import { resourceSeo } from './texts';

export async function generateResourceMetadata(
  resource: Resource,
  locale: SupportedLocale
): Promise<Metadata> {
  const messages = await loadPageNamespaces(locale, ['tools-resources']);
  const fallback = PAGE_SEO_CONFIG[`tools/resources/${resource.id}`];
  const seo = resourceSeo(resource, messages);
  const title = seo.title ?? fallback.title;
  const description = seo.description ?? fallback.description;
  const url = seoService.generateCanonicalUrl(resource.path, locale);
  const image = `${SEO_DEFAULTS.siteUrl}${resource.editions[locale].shareImage}`;

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      type: 'website',
      locale,
      url,
      images: [{ url: image, width: 1200, height: 630, alt: title }],
    },
    twitter: getTwitterMeta(title, description, [{ url: image, alt: title }]),
    alternates: {
      canonical: url,
      languages: {
        ...Object.fromEntries(
          SUPPORTED_LOCALES.map((l) => [l, seoService.generateCanonicalUrl(resource.path, l)])
        ),
        'x-default': seoService.generateCanonicalUrl(resource.path, 'en'),
      },
    },
  };
}
