/**
 * C2-S G8 (`5.907`; plan C2-S §6.8): the narrow legend is real text in ResultMoment and hidden
 * from assistive technology in ComparisonTable (its values are already in the chart sentence).
 * Checked through the accessibility tree (role queries honour aria-hidden), on the real callers:
 * dropping `legend="values"` from ComparisonTable, or passing it from ResultMoment, fails here.
 *
 * @vitest-environment happy-dom
 */
import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, within } from '@testing-library/react';
import { createIntl, createIntlCache } from 'react-intl';

const flat = () => {
  const file = path.resolve(process.cwd(), '../../packages/i18n/translations/en/landing-b2c.json');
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
      { locale: 'en', messages: flat(), onError: () => {} },
      createIntlCache()
    );
    return { formatMessage: intl.formatMessage, locale: 'en' };
  },
}));
vi.mock('@/components/Providers', () => ({ useLocale: () => ({ locale: 'en' }) }));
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

import { ComparisonTable } from '@/components/Sections/ComparisonTable';
import { ResultMoment } from '@/components/Sections/ResultMoment';

afterEach(cleanup);

const chartRoot = (container: HTMLElement) =>
  container.querySelector<HTMLElement>('[data-chart="divergence"]')!;

describe('the narrow legend through each caller (accessibility tree)', () => {
  it('should expose the legend names as real text in ResultMoment, after the chart sentence', () => {
    const { container } = render(
      <ResultMoment
        eyebrow="e"
        headlineValue={1}
        headlineFormatter={String}
        cta={{ headline: 'h', label: 'Join', href: '/#waitlist', toolSlug: 'idle-cash' }}
        chart={{
          ariaLabel: 'diBoaS ends higher than the bank.',
          series: [
            { id: 'bank', label: 'Bank', values: [1, 1.1], variant: 'muted' },
            { id: 'diboas', label: 'diBoaS', values: [1, 1.5], variant: 'primary' },
          ],
          formatValue: (n: number) => n.toFixed(2),
        }}
      />
    );
    const root = chartRoot(container);
    expect(
      within(root).getByRole('img', { name: 'diBoaS ends higher than the bank.' })
    ).toBeTruthy();
    expect(
      within(root)
        .getAllByRole('listitem')
        .map((li) => li.textContent)
    ).toEqual(['diBoaS', 'Bank']);
  });

  it('should keep the fee table legend (with its values) out of the accessibility tree', () => {
    const { container } = render(<ComparisonTable enableAnalytics={false} embedded />);
    const root = chartRoot(container);
    expect(within(root).getByRole('img').getAttribute('aria-label')).toMatch(/diBoaS:/);
    expect(within(root).queryAllByRole('listitem')).toHaveLength(0);
    // The values are still in the markup for sighted readers on a narrow chart.
    expect(root.querySelectorAll('ul li').length).toBeGreaterThanOrEqual(2);
    expect(root.querySelector('ul')!.textContent).toMatch(/\d/);
  });
});
