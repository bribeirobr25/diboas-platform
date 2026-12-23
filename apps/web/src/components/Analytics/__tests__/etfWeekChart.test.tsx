// @vitest-environment happy-dom
/** What the ETF bars say without the picture (plan MP-12, part B; gate A11Y-MKT-1). */
import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { SignalGroup } from '@/lib/analytics-sdk/types';
import type { EtfWeekChartModel } from '@/lib/market/etfWeekChart';
import { EtfWeekChart } from '../EtfWeekChart';
import { SignalCardsGrid } from '../SignalCardsGrid';

const chart: EtfWeekChartModel = {
  title: 'Title',
  total: 'Total',
  rows: [
    { session: '2026-11-02', day: 'Nov 2', amount: '-10.0', direction: 'out', width: 100 },
    { session: '2026-11-03', day: 'Nov 3', amount: '+5.0', direction: 'in', width: 50 },
    { session: '2026-11-04', day: 'Nov 4', amount: '0.0', direction: null, width: 0 },
  ],
  shortWeek: 'Short',
  source: 'Source',
  labels: { day: 'Day', moreOut: 'More out', moreIn: 'More in', difference: 'Difference' },
};

describe('EtfWeekChart', () => {
  it('should be a table that names its week, its columns and each day', () => {
    render(<EtfWeekChart chart={chart} />);
    const table = screen.getByRole('table', { name: /Title\s*Total/ });
    expect(within(table).getByRole('columnheader', { name: 'Day' })).toBeTruthy();
    expect(within(table).getByRole('columnheader', { name: 'Difference' })).toBeTruthy();
    expect(
      within(table)
        .getAllByRole('rowheader')
        .map((h) => h.textContent)
    ).toEqual(['Nov 2', 'Nov 3', 'Nov 4']);
  });

  it('should say each direction in words, and hide the bars from assistive tech', () => {
    const { container } = render(<EtfWeekChart chart={chart} />);
    const cells = [...container.querySelectorAll('td')].map((td) => {
      const copy = td.cloneNode(true) as HTMLElement;
      copy.querySelectorAll('[aria-hidden="true"]').forEach((el) => el.remove());
      return copy.textContent;
    });
    expect(cells).toEqual(['More out: -10.0', 'More in: +5.0', '0.0']);
  });

  it('should keep the bars out of the accessibility tree, and show the two notes', () => {
    const { container } = render(<EtfWeekChart chart={chart} />);
    const halves = [...container.querySelectorAll('[data-side]')];
    expect(halves).toHaveLength(6);
    expect(halves.every((h) => h.closest('[aria-hidden="true"]'))).toBe(true);
    expect(screen.getByText('Short')).toBeTruthy();
    expect(screen.getByText('Source')).toBeTruthy();
  });

  it('should draw each bar on its own side at its width, and none for zero', () => {
    const { container } = render(<EtfWeekChart chart={chart} />);
    const bars = [...container.querySelectorAll('td')].map((td) =>
      [...td.querySelectorAll('[data-side]')].map(
        (half) => (half.firstElementChild as HTMLElement | null)?.style.width ?? null
      )
    );
    expect(bars).toEqual([
      ['100%', null],
      [null, '50%'],
      [null, null],
    ]);
  });
});

describe('the signal rows', () => {
  const signal = (id: string) => ({
    id,
    title: id,
    summary: `${id} sentence`,
    state: 'INACTIVE',
    points_awarded: 0,
    max_points: 2,
    last_updated_at: '2026-11-10T00:00:00Z',
  });
  const group = {
    id: 'g',
    category: 'ETF',
    title: 'Group',
    status: 'WEAK',
    points_awarded: 0,
    max_points: 2,
    summary: 'Group sentence',
    signals: [signal('ETF-01'), signal('OTHER')],
  } as unknown as SignalGroup;

  it('should put the bars under their own signal only, and nothing without them', () => {
    const props = { groups: [group], unavailableLabel: 'Unavailable' };
    const { container, rerender } = render(
      <SignalCardsGrid {...props} signalContent={{ 'ETF-01': <EtfWeekChart chart={chart} /> }} />
    );
    const [etf, other] = container.querySelectorAll('li');
    expect(etf.querySelector('table')).not.toBeNull();
    expect(other.querySelector('table')).toBeNull();
    rerender(<SignalCardsGrid {...props} />);
    expect(container.querySelector('table')).toBeNull();
  });
});
