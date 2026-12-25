/**
 * /market and tool-CTA guards from the 2026-11-11 visual pass and its
 * five-reviewer audit (PR #897). Gate rows: MKT-AXIS-1, MKT-LAYOUT-1,
 * CTA-WAITLIST-1 in docs/tech/engineering-gates.md.
 *
 *   * The gauge needle ran from the centre and crossed the score readout for
 *     every mid-range score; it is now a pointer at the arc.
 *   * The history chart spaced run days evenly and showed no dates (5.176 (c));
 *     it is now date-scaled with month labels formatted on the server.
 *   * The view tabs sat in a narrower 48rem box, 120px right of the content.
 *   * "Join the waitlist" opened the top of the home page, not the form — on
 *     the market band and on four tool results.
 *   * The methodology note was a six-line 64px headline, and on the umbrella
 *     and the backdrop it claimed the page lists signals and their points.
 *     Since 2026-11-11 the band holds one source note and the two disclaimers
 *     (founder decision: no methodology section, no analytics product).
 *
 * @vitest-environment happy-dom
 */
import { readFileSync } from 'node:fs';
import { stripComments } from '@diboas/test-support';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from '@testing-library/react';

vi.mock('@/components/Providers', () => ({ useLocale: () => ({ locale: 'en' }) }));
vi.mock('@diboas/i18n/client', () => ({
  useTranslation: () => ({ formatMessage: ({ id }: { id: string }) => id }),
}));

import { RegimeScore } from '../RegimeScore';
import { HistoricalRegimeChart } from '../HistoricalRegimeChart/HistoricalRegimeChart';
import { historicalMonthLabels } from '@/lib/market/presentationState';
import { historicalMonthTicks, monthLabelGap } from '@/lib/market/historyAxis';
import { MarketCtaBand } from '@/components/Market/MarketCtaBand/MarketCtaBand';
import { MarketViewSwitcher } from '@/app/[locale]/(landing)/market/MarketViewSwitcher';
import type { HistoricalRegimes } from '@/lib/analytics-sdk/types';

afterEach(cleanup);

const SRC = join(__dirname, '../../..');
const MARKET_DIR = join(SRC, 'app/[locale]/(landing)/market');
const read = (path: string) => readFileSync(join(SRC, path), 'utf8');

describe('RegimeScore pointer', () => {
  it.each([0, 7, 14])(
    'should keep the pointer at the arc, clear of the score readout, when the score is %i',
    (score) => {
      const { container } = render(
        <RegimeScore data={{ score, max_score: 14, regime_code: 'NEUTRAL_MIXED' }} ariaLabel="s" />
      );
      const line = container.querySelector('svg g line')!;
      // Pivot (200, 200), arc radius 160, 22-unit track. The readout sits in the
      // bowl: the pointer's inner end stays at least 100 units from the pivot.
      const inner = 200 - Number(line.getAttribute('y1'));
      const outer = 200 - Number(line.getAttribute('y2'));
      expect(inner).toBeGreaterThanOrEqual(100);
      expect(outer).toBeGreaterThan(inner);
      expect(outer).toBeLessThan(160 - 11 + 1); // reaches, but stays inside, the track
      expect(container.querySelector('svg g circle')).toBeNull(); // no hub under the readout
    }
  );
});

describe('history chart time axis', () => {
  const snapshot = (date: string, score = 5) => ({
    date: `${date}T00:00:00Z`,
    score,
    regime_code: 'NEUTRAL_MIXED' as const,
  });
  const regimeLabels = {
    VERY_FAVORABLE: 'a',
    CONSTRUCTIVE: 'b',
    NEUTRAL_MIXED: 'c',
    DEFENSIVE: 'd',
    HOSTILE: 'e',
  };
  const renderChart = (snapshots: ReturnType<typeof snapshot>[]) => {
    const data = { snapshots } as Pick<HistoricalRegimes, 'snapshots'>;
    return render(
      <HistoricalRegimeChart
        maxScore={14}
        data={data}
        range="1Y"
        ariaLabel="h"
        tableLabels={{ date: 'd', score: 's', regime: 'r' }}
        regimeLabels={regimeLabels}
        dateLabels={{}}
        monthLabels={historicalMonthLabels(snapshots, 'en')}
      />
    ).container;
  };
  const xs = (c: HTMLElement) =>
    [...c.querySelectorAll('circle')].map((n) => Number(n.getAttribute('cx')));
  const texts = (c: HTMLElement) =>
    [...c.querySelectorAll('svg text')].map((n) => n.textContent ?? '');
  const plot = { left: 40, right: 696 };

  it('should place points by date when runs are a day apart', () => {
    const c = renderChart([snapshot('2026-07-11'), snapshot('2026-07-12'), snapshot('2026-08-10')]);
    const [a, b, z] = xs(c);
    // 1 day of a 30-day span, not half the width (the index axis put it there).
    expect((b! - a!) / (z! - a!)).toBeCloseTo(1 / 30, 5);
    expect(texts(c)).toEqual(expect.arrayContaining(['Jul', 'Aug']));
  });

  it('should plot in date order when the snapshots arrive out of order', () => {
    const c = renderChart([snapshot('2026-07-11'), snapshot('2026-11-09'), snapshot('2026-11-02')]);
    const points = xs(c);
    expect([...points].sort((p, q) => p - q)).toEqual(points);
    expect(Math.max(...points)).toBeLessThanOrEqual(plot.right);
  });

  it('should centre the point and label its month when there is a single snapshot or one day', () => {
    for (const set of [
      [snapshot('2026-07-11')],
      [snapshot('2026-07-11'), snapshot('2026-07-11')],
    ]) {
      const c = renderChart(set);
      expect(new Set(xs(c))).toEqual(new Set([368]));
      expect(texts(c)).toContain('Jul');
    }
  });

  it('should label the last month when a short window crosses into a new month', () => {
    const c = renderChart([
      snapshot('2026-07-31'),
      snapshot('2026-08-07'),
      snapshot('2026-08-14'),
      snapshot('2026-08-28'),
    ]);
    expect(texts(c)).toContain('Aug');
  });

  it('should hide the 12 label on phones when it sits under 14', () => {
    const c = renderChart([snapshot('2026-07-11'), snapshot('2026-08-10')]);
    const crowded = [...c.querySelectorAll('svg text')]
      .filter((n) => /axisLabelCrowded/.test(n.getAttribute('class') ?? ''))
      .map((n) => n.textContent);
    expect(crowded).toEqual(['12']);
    const css = read('components/Analytics/HistoricalRegimeChart/HistoricalRegimeChart.module.css');
    const phone = css.slice(css.indexOf('@media (max-width: 640px)'));
    expect(phone).toMatch(/\.axisLabel\s*\{[^}]*font-size:\s*var\(--font-size-2xl\)/);
    expect(phone).toMatch(/\.axisLabelCrowded\s*\{[^}]*display:\s*none/);
  });

  it('should draw the line by its own length when it animates', () => {
    const c = renderChart([snapshot('2026-07-11'), snapshot('2026-08-10')]);
    expect(c.querySelector('path')!.getAttribute('pathLength')).toBe('1');
    const css = read('components/Analytics/HistoricalRegimeChart/HistoricalRegimeChart.module.css');
    expect(css).toMatch(/\.pathAnimated\s*\{[^}]*stroke-dasharray:\s*1;/);
  });

  it('should keep the first and last month and thin the rest to the gap when the window is long', () => {
    const dates = Array.from({ length: 40 }, (_, i) =>
      new Date(Date.UTC(2026, 6 + i, 15)).toISOString()
    );
    const start = Date.parse(dates[0]!);
    const span = Date.parse(dates[dates.length - 1]!) - start;
    const ticks = historicalMonthTicks(dates, (t) => 40 + ((t - start) / span) * 656, plot);
    expect(ticks[0]!.key).toBe('2026-07');
    expect(ticks[ticks.length - 1]!.key).toBe(dates[dates.length - 1]!.slice(0, 7));
    for (let i = 1; i < ticks.length; i++) {
      expect(ticks[i]!.x - ticks[i - 1]!.x).toBeGreaterThanOrEqual(64);
    }
    expect(ticks[ticks.length - 1]!.anchor).toBe('end');
  });

  it('should return no ticks, not loop, when a date cannot be read', () => {
    expect(historicalMonthTicks(['2026-07-11T00:00:00Z', 'not a date'], (t) => t, plot)).toEqual(
      []
    );
    expect(historicalMonthTicks(['2026-7-11', '2026-11-09'], (t) => t, plot)).toEqual([]);
  });

  it('should add the year to every label when the snapshots span twelve months', () => {
    const labels = historicalMonthLabels(
      [{ date: '2026-07-11T00:00:00Z' }, { date: '2027-07-05T00:00:00Z' }],
      'en'
    );
    expect(labels['2026-07']).toBe('Jul 26');
    expect(labels['2027-07']).toBe('Jul 27');
    expect(new Set(Object.values(labels)).size).toBe(Object.keys(labels).length);
    expect(monthLabelGap(labels)).toBeGreaterThan(64);
  });

  it('should format one label per month across a year boundary when the span is short', () => {
    const labels = historicalMonthLabels(
      [{ date: '2026-12-20T06:00:00Z' }, { date: '2027-02-02T06:00:00Z' }],
      'pt-BR'
    );
    expect(Object.keys(labels)).toEqual(['2026-12', '2027-01', '2027-02']);
    expect(labels['2027-01']).toMatch(/^jan/i);
  });
});

describe('market page layout and links', () => {
  // P19 B2 (founder 2026-12-15): the band opens the App; the home waitlist it used to reach is hidden.
  it('should send the market band\'s main link to the App, labelled "Open the App"', () => {
    const { container } = render(
      <MarketCtaBand
        locale="en"
        cadence="c"
        headline="h"
        body="b"
        shareLabel="s"
        shareCopied="sc"
        shareUrl="https://example.test"
        shareText="t"
        shareTitle="tt"
      />
    );
    const links = [...container.querySelectorAll('a')];
    expect(links).toHaveLength(1);
    expect(links[0]!.textContent).toBe('common.navigation.openApp');
    expect(links[0]!.getAttribute('href')).toBe('https://app.diboas.com');
  });

  it.each([
    'components/Sections/AssetHistoryCalculator/variants/Default/Default.tsx',
    'components/Sections/CurrencyDepreciationCalculator/CurrencyDepreciationCalculator.tsx',
  ])('should send the result CTA to the App with no signup label when the tool is %s', (file) => {
    // P19 B2: these two result cards opened the home waitlist, which the founder hid.
    const src = stripComments(read(file), file);
    expect(src).toMatch(/href: PRACTICE_APP_URL/);
    expect(src).not.toMatch(/#waitlist/);
    expect(src).not.toMatch(/toolSlug:/);
  });

  it.each([
    ['components/Sections/IdleCashCalculator/IdleCashCalculator.tsx', 'idle-cash'],
    ['components/Sections/CardFeesCalculator/CardFeesCalculator.tsx', 'card-fees'],
  ])(
    'should send the result CTA to the waitlist form with its tool label when the tool is %s',
    (file, slug) => {
      const src = stripComments(read(file), file);
      const hrefs = [...src.matchAll(/href: '(\/[^']*#waitlist)'/g)].map((m) => m[1]);
      expect(hrefs.length).toBeGreaterThan(0);
      // No `?source=` (nothing ever read it; market clean-up W-C): the label rides `toolSlug`.
      for (const href of hrefs) expect(href).not.toMatch(/\?source=/);
      expect(src).toMatch(new RegExp(`toolSlug: '${slug}'`));
    }
  );

  it('should put the view tabs in the page column when rendered', () => {
    const { container } = render(
      <MarketViewSwitcher activeSlug="bitcoin" labelFor={(v) => v.slug} navLabel="views" />
    );
    const list = container.querySelector('ul')!;
    expect(list.parentElement!.tagName).not.toBe('NAV'); // wrapped in the page Container
    const css = readFileSync(join(MARKET_DIR, 'page.module.css'), 'utf8');
    const block = css.match(/\.viewSwitcherList\s*\{[^}]*\}/)![0];
    expect(block).not.toMatch(/max-width|margin:\s*0 auto/);
  });

  it('should hold the source note and both disclaimers, and nothing else, in the band on every view', () => {
    const css = readFileSync(join(MARKET_DIR, 'page.module.css'), 'utf8');
    for (const file of ['MarketViewShell.tsx', 'UmbrellaView.tsx']) {
      const src = readFileSync(join(MARKET_DIR, file), 'utf8');
      const start = src.indexOf('<section className={styles.method}>');
      expect(start, file).toBeGreaterThan(0);
      // Comments do not render; strip them so they can explain the band without failing it.
      const band = src
        .slice(start, src.indexOf('</section>', start))
        .replace(/\{\/\*[\s\S]*?\*\/\}/g, '');
      const note = band.indexOf(
        "t('dashboard.dataSource', 'All data comes from diBoaS Analytics.')"
      );
      const product = band.indexOf('<ProductDisclaimer');
      const host = band.indexOf('<HostRegulatoryDisclaimer');
      expect(
        [note, product, host].every((i) => i > 0),
        file
      ).toBe(true);
      expect(note < product && product < host, file).toBe(true);
      // No heading, lead, link, "coming soon" or "Powered by" (founder 2026-11-11, item 5).
      expect(band, file).not.toMatch(/<h2|<a |methodology|Methodology|PoweredBy|comingSoon|href=/);
    }
    expect(css).toMatch(/\.method \.dataSource\s*\{[^}]*color:\s*var\(--editorial-paper\)/);
    // A small block, not the old editorial band: token padding, no clamp().
    expect(css).toMatch(/\.method \{[^}]*padding:\s*var\(--spacing-4xl\) 0;/);
    expect(css).not.toMatch(/methodHead|methodTitle|methodLead|eyebrowDark/);
  });

  it('should carry the source note word for word in every locale', () => {
    const NOTES: Record<string, string> = {
      en: 'All data comes from diBoaS Analytics.',
      'pt-BR': 'Todos os dados vêm do diBoaS Analytics.',
      es: 'Todos los datos provienen de diBoaS Analytics.',
      de: 'Alle Daten stammen von diBoaS Analytics.',
    };
    const BITCOIN_NOTES: Record<string, string> = {
      en: 'The scores on this page are calculated by diBoaS Analytics.',
      'pt-BR': 'As notas desta página são calculadas pelo diBoaS Analytics.',
      es: 'Las puntuaciones de esta página las calcula diBoaS Analytics.',
      de: 'Die Werte auf dieser Seite werden von diBoaS Analytics berechnet.',
    };
    const viewNote = (locale: string, ns: string): unknown =>
      JSON.parse(
        readFileSync(
          join(__dirname, `../../../../../../packages/i18n/translations/${locale}/${ns}.json`),
          'utf8'
        )
      ).dashboard?.dataSource;
    for (const [locale, note] of Object.entries(NOTES)) {
      const json = JSON.parse(
        readFileSync(
          join(__dirname, `../../../../../../packages/i18n/translations/${locale}/market.json`),
          'utf8'
        )
      ) as { dashboard: Record<string, string> };
      expect(json.dashboard.dataSource, locale).toBe(note);
      // The Bitcoin view names an outside source, so its own namespace has its own note
      // (founder 2026-12-23). The other views show no such source and keep the first sentence.
      expect(viewNote(locale, 'market-bitcoin'), locale).toBe(BITCOIN_NOTES[locale]);
      expect(viewNote(locale, 'market-backdrop'), locale).toBeUndefined();
      for (const gone of [
        'methodologyTitle',
        'methodologyLead',
        'methodologyLinkLabel',
        'methodologyComingSoon',
        'poweredByLabel',
        'poweredByProduct',
        'comingSoon',
      ]) {
        expect(json.dashboard, `${locale} ${gone}`).not.toHaveProperty(gone);
      }
    }
  });
});
