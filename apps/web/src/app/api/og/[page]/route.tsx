/**
 * Dynamic OG Image Generation API
 *
 * The picture a shared page shows, with the page's own title: /api/og/<page>?locale=de.
 * The pages are listed in lib/og/templates.tsx. An address without a language (shared before
 * 5.1169) or with an unknown one speaks English; an unknown page gets the plain diBoaS picture.
 */

import { ImageResponse } from 'next/og';
import { isValidLocale } from '@diboas/i18n/server';
import { getOGTemplate, isValidPageType } from '@/lib/og';
import { getPictureTitle } from '@/lib/og/pageTitle';
import { checkRateLimit, getClientIP, createRateLimitHeaders } from '@/lib/security/rateLimiter';
import { RATE_LIMIT_CONFIG } from '@/config/env';
import { Logger } from '@/lib/monitoring/Logger';

// Not on the edge: the title is read from the page's catalogue, which does not belong in an edge bundle.
export const runtime = 'nodejs';

export async function GET(request: Request, { params }: { params: Promise<{ page: string }> }) {
  try {
    // Rate limiting
    const clientIP = getClientIP(request);
    // Its own key: the two OG routes no longer share one counter per visitor (5.939).
    const rateLimitResult = await checkRateLimit(
      `og-page:${clientIP}`,
      RATE_LIMIT_CONFIG.lenient.limit,
      RATE_LIMIT_CONFIG.lenient.windowMs
    );
    if (!rateLimitResult.success) {
      return new Response('Too Many Requests', {
        status: 429,
        headers: createRateLimitHeaders(rateLimitResult),
      });
    }

    const { page } = await params;

    // Validate page type
    const pageType = isValidPageType(page) ? page : 'default';

    const language = new URL(request.url).searchParams.get('locale') ?? '';
    const locale = isValidLocale(language) ? language : 'en';
    const template = getOGTemplate(pageType, await getPictureTitle(pageType, locale));

    return new ImageResponse(template, {
      width: 1200,
      height: 630,
      headers: {
        'Cache-Control': 'public, max-age=86400',
      },
    });
  } catch (error) {
    Logger.error(
      '[og/[page]] OG image generation failed',
      {},
      error instanceof Error ? error : new Error(String(error))
    );
    return new Response('Failed to generate OG image', { status: 500 });
  }
}
