import type { Metadata, Viewport } from 'next';
import { headers } from 'next/headers';
import { Inter, Geist, Space_Grotesk, Fraunces, IBM_Plex_Mono } from 'next/font/google';
import { BRAND_CONFIG } from '@/config/brand';
import { UI_LAYOUT_CONSTANTS } from '@/config/ui-constants';
import { WebVitalsTracker } from '@/components/Performance/WebVitalsTracker';
import { MonitoringInit } from '@/components/Performance/MonitoringInit';
import { PostHogProvider, GoogleAnalyticsLoader } from '@/components/Providers';
import { buildGa4ConsentBootstrap } from '@/lib/analytics/ga4ConsentBootstrap';
import './globals.css';

const GA_MEASUREMENT_ID = process.env.NEXT_PUBLIC_GA_ID;

const inter = Inter({
  variable: '--font-inter',
  subsets: ['latin'],
  display: 'swap',
  preload: true,
  adjustFontFallback: true,
  fallback: ['system-ui', 'arial'],
});

const geist = Geist({
  variable: '--font-geist',
  subsets: ['latin'],
  display: 'swap',
  preload: true,
  fallback: ['system-ui', 'arial'],
});

// Space Grotesk — display/heading face for the cinematic redesign.
// Self-hosted at build time via next/font (GDPR/CSP-safe; no runtime Google Fonts).
const spaceGrotesk = Space_Grotesk({
  variable: '--font-space-grotesk',
  subsets: ['latin'],
  display: 'swap',
  preload: true,
  weight: ['500', '600', '700'],
  fallback: ['system-ui', 'arial'],
  adjustFontFallback: true,
});

// Fraunces (serif) + IBM Plex Mono — the editorial typeface system for /market
// ("Adelaide Market"), replicating 02-editorial-motion. Self-hosted via next/font.
// Not preloaded: only /market uses them, so they load on-demand for that route.
const fraunces = Fraunces({
  variable: '--font-fraunces',
  subsets: ['latin'],
  display: 'swap',
  axes: ['opsz'],
  style: ['normal', 'italic'],
  fallback: ['Georgia', 'serif'],
});

const ibmPlexMono = IBM_Plex_Mono({
  variable: '--font-ibm-plex-mono',
  subsets: ['latin'],
  display: 'swap',
  weight: ['400', '500', '600'],
  fallback: ['ui-monospace', 'monospace'],
});

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  // Light only (P15 D2, 5.1073): the website has no dark theme, so the browser chrome and
  // the page's colour scheme stay light whatever the OS setting. Guard: DARK-1.
  themeColor: '#ffffff',
  colorScheme: 'only light',
};

export const metadata: Metadata = {
  title: {
    template: `${UI_LAYOUT_CONSTANTS.TITLE_TEMPLATE} | ${BRAND_CONFIG.NAME}`,
    default: `${BRAND_CONFIG.NAME} - ${BRAND_CONFIG.TAGLINE}`,
  },
  // V2 (audit/2026-05-08 visual review): the root-level `description`
  // here was rendering as a SECOND `<meta name="description">` tag in
  // every locale, BEFORE the per-page localized description. Search
  // crawlers picked up the first (English brand default), making every
  // localized page appear as English to Google. Page-level
  // generateMetadata already provides a description for each route, so
  // removing this root default has no fallback impact for production
  // pages.
  manifest: '/manifest.json',
  icons: {
    // Browser-tab favicon rebuilt from the official palm-"B" monogram (2026-07-13,
    // F-BRAND): the prior /favicon.avif baked in the "diBoaS" wordmark, illegible at
    // 16-32px. .ico (multi-res) + PNG set are the legible monogram.
    icon: [
      { url: '/favicon.ico', sizes: 'any' },
      { url: '/icons/favicon-32x32.png', type: 'image/png', sizes: '32x32' },
      { url: '/icons/favicon-16x16.png', type: 'image/png', sizes: '16x16' },
    ],
    shortcut: '/favicon.ico',
    apple: '/icons/apple-touch-icon.png',
  },
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const headersList = await headers();
  const nonce = headersList.get('x-nonce') ?? undefined;
  // Phase 2 L1 (audit/2026-05-08): expose x-request-id to the client
  // Logger via a meta tag, so Sentry/Logger events on the client can
  // be correlated back to the originating server request.
  const requestId = headersList.get('x-request-id') ?? undefined;
  // V3 (audit/2026-05-08 visual review): middleware sets `x-locale`
  // based on the URL prefix; we read it here so SSR `<html lang>`
  // matches the actual locale being served. Was previously hard-coded
  // to DEFAULT_LOCALE, which gave Google + screen readers `en` for
  // every locale. Falls back to DEFAULT_LOCALE for the root redirect
  // and for any request middleware didn't tag.
  const htmlLang = headersList.get('x-locale') ?? UI_LAYOUT_CONSTANTS.DEFAULT_LOCALE;

  return (
    <html
      lang={htmlLang}
      className={`${inter.variable} ${geist.variable} ${spaceGrotesk.variable} ${fraunces.variable} ${ibmPlexMono.variable}`}
      suppressHydrationWarning
    >
      <head>
        <meta charSet="utf-8" />
        {/*
          V2 (audit/2026-05-08 visual review): hardcoded `<meta name="description">`
          removed — Next.js's metadata API renders one from
          `export const metadata.description` below, plus per-page overrides
          from each route's `generateMetadata`. Having both produced two
          `<meta name="description">` tags in the rendered HTML, with the
          hardcoded brand default winning over the localized per-page text.
        */}
        {requestId && <meta name="x-request-id" content={requestId} />}
        {/* Google Fonts removed for GDPR compliance - using next/font/google self-hosted */}
        {/* vitals.vercel-analytics.com preconnect removed (PSI 2026-07-17):
            Vercel Analytics is not in the stack — web-vitals report to GA4.
            GTM/GA preconnects stay: their scripts are consent-gated, so PSI's
            cold-load trace flags them as "unused", but they cut connection
            setup for every consented visitor. */}
        <link rel="preconnect" href="https://www.googletagmanager.com" crossOrigin="anonymous" />
        <link
          rel="preconnect"
          href="https://region1.google-analytics.com"
          crossOrigin="anonymous"
        />
        <link rel="dns-prefetch" href="https://diboas.com" />
        <link rel="dns-prefetch" href="https://cdn.diboas.com" />
        <script
          type="application/ld+json"
          nonce={nonce}
          suppressHydrationWarning
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              '@context': 'https://schema.org',
              '@type': 'Organization',
              name: 'diBoaS',
              url: 'https://diboas.com',
              logo: 'https://diboas.com/assets/logos/logo-icon-monogram.avif',
            }),
          }}
        />
        {/* Google Analytics 4 with Consent Mode */}
        {GA_MEASUREMENT_ID && (
          <>
            <script
              nonce={nonce}
              suppressHydrationWarning
              dangerouslySetInnerHTML={{
                // Consent Mode v2 bootstrap (default denied; the stored choice and the banner's
                // window event). Built from COOKIE_CONFIG so its key and version never drift (W-D1).
                __html: buildGa4ConsentBootstrap({ measurementId: GA_MEASUREMENT_ID }),
              }}
            />
            {/* GA4 script (gtag/js) loads only AFTER consent — defers ~67 KB.
                The inline Consent Mode v2 bootstrap above keeps the contract
                with Google (default-denied + DOM-event listener for that
                pre-hydration script). The script-loading gate is here in a
                React component subscribing to applicationEventBus. */}
            <GoogleAnalyticsLoader measurementId={GA_MEASUREMENT_ID!} nonce={nonce} />
          </>
        )}
      </head>
      <body className={UI_LAYOUT_CONSTANTS.BODY_BASE_CLASS} suppressHydrationWarning>
        <PostHogProvider>
          <MonitoringInit />
          <WebVitalsTracker
            debug={process.env.NODE_ENV === 'development'}
            sampleRate={process.env.NODE_ENV === 'production' ? 0.1 : 0.1}
          />
          {children}
        </PostHogProvider>
      </body>
    </html>
  );
}
