/**
 * Social-card (OpenGraph + Twitter) metadata helper.
 *
 * SEO-6: the OG art templates in `lib/og/templates` are render-ready and already
 * referenced by the sitemap's `images:` field, but several routes (every
 * `/tools/*`, the `/tools` landing, `/market`) never emitted them as page
 * `<head>` meta — so social crawlers (LinkedIn / X / WhatsApp / Facebook) got
 * cardless shares. This helper emits `openGraph.images` (1200×630) + a Twitter
 * `summary_large_image` card pointing at `/api/og/<ogKey>`, in one place.
 */

import type { Metadata } from 'next';
import type { SupportedLocale } from '@diboas/i18n/server';
import type { OGPageType } from '@/lib/og';
import { shareImages } from '@/lib/og/shareImages';
import { getTwitterMeta } from './twitter';

export async function socialCardMetadata(
  ogKey: OGPageType,
  title: string,
  description: string,
  locale: SupportedLocale
): Promise<Pick<Metadata, 'openGraph' | 'twitter'>> {
  const images = await shareImages(ogKey, locale);
  return {
    openGraph: {
      title,
      description,
      type: 'website',
      locale,
      images: images.openGraph,
    },
    twitter: getTwitterMeta(title, description, images.twitter),
  };
}
