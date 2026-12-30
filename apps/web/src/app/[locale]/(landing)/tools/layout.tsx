/**
 * /tools shared layout: the market data every tools route reads. The (landing) parent layout provides the navigation,
 * cookie consent and so on. The "Money tools by Adelaide" strip that stood here is gone (docs #456, LUX-10 to LUX-12);
 * each page now clears the fixed header itself.
 */

import { notFound } from 'next/navigation';
import { isValidLocale, type SupportedLocale } from '@diboas/i18n/server';
import { MarketDataContextProvider } from '@/components/Providers';
import { marketDataService, toClientSnapshot } from '@/lib/market-data';

interface ToolsLayoutProps {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}

export default async function ToolsLayout({ children, params }: ToolsLayoutProps) {
  const { locale: localeParam } = await params;
  const locale = localeParam as SupportedLocale;
  if (!isValidLocale(locale)) {
    notFound();
  }

  // A8 fix (2026-05-23): pre-fetch the snapshot server-side so every tool page renders with
  // the server's data on first paint. C2-S G4: the provider receives it WITHOUT the monthly
  // series (see below); the browser computes every tool figure from the calibrated constants.
  const snapshot = await marketDataService.get();

  return (
    // C2-S G4 (finding 13): the monthly series stay on the server; the browser computes the
    // tools' figures from the calibrated constants and asset history loads its own chunk.
    <MarketDataContextProvider initialSnapshot={toClientSnapshot(snapshot)}>
      {children}
    </MarketDataContextProvider>
  );
}
