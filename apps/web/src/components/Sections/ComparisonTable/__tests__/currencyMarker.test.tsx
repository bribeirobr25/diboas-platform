/**
 * 5.1041 · the home comparison table marks its diBoaS figure with its currency exactly when the
 * figure is hedged (HEDGE-PRED-1's rule), in the founder's words (2026-11-28): "em dólares",
 * "en dólares", "in US-Dollar"; en's figure is in dollars and carries no marker. It used to be
 * a pt-BR-only literal, so es and de showed a hedged euro figure unmarked.
 *
 * Rendered with the real landing-b2c catalogue for each locale; the market data is the
 * reviewed constants (never the pipeline-written series).
 *
 * @vitest-environment happy-dom
 */
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { render } from '@testing-library/react';
import { createIntl, createIntlCache } from 'react-intl';

const state = vi.hoisted(() => ({ locale: 'en' as string }));
const flat = (locale: string) => {
  const file = path.resolve(
    process.cwd(),
    `../../packages/i18n/translations/${locale}/landing-b2c.json`
  );
  const out: Record<string, string> = {};
  const walk = (o: Record<string, unknown>, p: string) => {
    for (const [k, v] of Object.entries(o)) {
      if (typeof v === 'string') out[`${p}${k}`] = v;
      else if (v && typeof v === 'object') walk(v as Record<string, unknown>, `${p}${k}.`);
    }
  };
  walk(JSON.parse(fs.readFileSync(file, 'utf8')), 'landing-b2c.');
  return out;
};

vi.mock('@diboas/i18n/client', () => ({
  useTranslation: () => {
    const intl = createIntl(
      { locale: state.locale, messages: flat(state.locale), onError: () => {} },
      createIntlCache()
    );
    return { formatMessage: intl.formatMessage, locale: state.locale };
  },
}));
vi.mock('@/components/Providers', () => ({ useLocale: () => ({ locale: state.locale }) }));
vi.mock('@/lib/analytics', () => ({ analyticsService: { track: () => {} } }));
vi.mock('@/hooks/useImpressionTracking', () => ({
  useImpressionTracking: () => ({ current: null }),
}));
vi.mock('@/hooks/useMarketData', async () => {
  const { FALLBACK_MARKET_DATA } = await vi.importActual<
    typeof import('@/lib/market-data/constants')
  >('@/lib/market-data/constants');
  return {
    useMarketData: () => ({ data: FALLBACK_MARKET_DATA, isStale: false, source: 'fallback' }),
  };
});

import { ComparisonTable } from '../ComparisonTable';

const MARKER: Record<string, string | null> = {
  en: null,
  'pt-BR': 'em dólares',
  es: 'en dólares',
  de: 'in US-Dollar',
};

describe('5.1041: the diBoaS figure carries its currency marker exactly when it is hedged', () => {
  it.each(Object.keys(MARKER))('%s', (locale) => {
    state.locale = locale;
    const { container, unmount } = render(<ComparisonTable />);
    const text = container.textContent ?? '';
    const marker = MARKER[locale];
    if (marker) expect(text).toContain(marker);
    else {
      // No marker at all: neither another locale's words nor en's own (never-shown) text.
      for (const m of Object.values(MARKER)) if (m) expect(text).not.toContain(m);
      expect(text).not.toContain(flat(locale)['landing-b2c.comparison.diboasCurrencyMarker']);
    }
    expect(text).not.toContain('diboasCurrencyMarker'); // the key always resolves
    unmount();
  });

  it('should hold the founder-approved words', () => {
    for (const [locale, marker] of Object.entries(MARKER)) {
      if (!marker) continue;
      expect(flat(locale)['landing-b2c.comparison.diboasCurrencyMarker']).toBe(marker);
    }
  });
});
