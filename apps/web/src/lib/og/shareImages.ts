/**
 * The picture tags of a page for the social networks: the address, the size, and as alternative text the words that
 * stand on the picture, in the reader's language.
 */
import type { SupportedLocale } from '@diboas/i18n/server';
import { SEO_DEFAULTS } from '@/lib/seo/constants';
import { ogImagePath } from './address';
import { getPictureTitle } from './pageTitle';
import type { OGPageType } from './templates';

export async function shareImages(page: OGPageType, locale: SupportedLocale) {
  const url = `${SEO_DEFAULTS.siteUrl}${ogImagePath(page, locale)}`;
  const alt = await getPictureTitle(page, locale);
  return {
    openGraph: [{ url, width: 1200, height: 630, alt }],
    twitter: [{ url, alt }],
  };
}
