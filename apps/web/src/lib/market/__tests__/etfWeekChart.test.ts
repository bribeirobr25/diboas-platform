/**
 * The ETF bars' finished rows (plan MP-12, part B), with the real catalogue texts in all four
 * languages. Synthetic figures only: no committed weekly data is read.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ETF_PROVIDERS } from '../../../../scripts/market-refresh/etf-daily/providers.mjs';
import type { EtfWeekFlows } from '@/lib/analytics-sdk/types';
import { ETF_FLOW_PROVIDERS } from '../constants';
import { etfWeekChartModel } from '../etfWeekChart';

const LOCALES = ['en', 'pt-BR', 'es', 'de'] as const;
type Locale = (typeof LOCALES)[number];
const texts = (l: Locale) =>
  JSON.parse(
    readFileSync(
      join(__dirname, '../../../../../../packages/i18n/translations', l, 'market.json'),
      'utf8'
    )
  ).dashboard.etfWeek;

const weekTo = (friday: string, millions: (number | null)[], provider = 'cryptoetf') => {
  const days = millions.flatMap((m, i) =>
    m === null
      ? []
      : [
          {
            session: new Date(Date.parse(friday) - (4 - i) * 86_400_000).toISOString().slice(0, 10),
            net_usd: Math.round(m * 1_000_000),
          },
        ]
  );
  const net_usd = days.reduce((sum, d) => sum + d.net_usd, 0);
  return { week_end: friday, provider, net_usd, days } satisfies EtfWeekFlows;
};
const model = (l: Locale, flows: EtfWeekFlows) => etfWeekChartModel(flows, l, texts(l));
const plainSpaces = (s: string) => s.replace(/[\u00A0\u2009\u202F]/g, ' ');

const OUT = weekTo('2026-11-06', [-100, -50.5, 25.2, 0, -200]);

describe('the rows', () => {
  it('should give each day its side, its signed amount and a bar in proportion to the largest', () => {
    const { rows } = model('en', OUT);
    expect(rows.map((r) => [r.day, r.amount, r.direction, r.width])).toEqual([
      ['November 2', '-100.0', 'out', 50],
      ['November 3', '-50.5', 'out', 25.3],
      ['November 4', '+25.2', 'in', 12.6],
      ['November 5', '0.0', null, 0],
      ['November 6', '-200.0', 'out', 100],
    ]);
  });

  it('should draw no bar and no sign for a day that displays as zero, even in a zero week', () => {
    const { rows, total } = model('en', weekTo('2026-11-06', [0.04, -0.04, 0, 0, 0]));
    for (const r of rows) expect(r).toMatchObject({ amount: '0.0', direction: null, width: 0 });
    expect(total).toBe('Over the week, about as much went in as came out.');
  });

  it('should measure the bars from the displayed values, not the raw ones', () => {
    const { rows } = model('en', weekTo('2026-11-06', [0.14, 0.26, 0, 0, 0]));
    expect(rows.slice(0, 2).map((r) => [r.amount, r.width])).toEqual([
      ['+0.1', 33.3],
      ['+0.3', 100],
    ]);
  });

  it('should round a half the same way on both sides', () => {
    const { rows } = model('en', weekTo('2026-11-06', [0.05, -0.05, 0, 0, 0]));
    expect(rows.slice(0, 2).map((r) => r.amount)).toEqual(['+0.1', '-0.1']);
  });

  it('should show days that add up to the total shown', () => {
    const flows = weekTo('2026-11-06', [-293.2, -250.7, -281.6, -89.4, 12.6]);
    const { rows, total } = model('en', flows);
    const sum = rows.reduce((s, r) => s + Number(r.amount), 0);
    expect(total).toContain(`$${Math.abs(sum).toFixed(1)} million`);
  });
});

describe('the texts, filled', () => {
  it.each([
    ['en', 'Over the week, $325.3 million more came out than went in.'],
    ['pt-BR', 'Na semana, saíram US$ 325,3 milhões a mais do que entraram.'],
    ['es', 'En la semana salieron 325,3 millones de dólares más de los que entraron.'],
    ['de', 'In der Woche floss unterm Strich mehr Geld heraus als hinein: 325,3 Mio. US-Dollar.'],
  ] as const)('should state a week of money out in %s', (l, want) => {
    expect(plainSpaces(model(l, OUT).total)).toBe(want);
  });

  it('should stay in millions above a billion, and use the other sentence for money in', () => {
    const big = weekTo('2026-11-06', [800, 800, 40, 0, 3.1]);
    expect(model('en', big).total).toBe(
      'Over the week, $1,643.1 million more went in than came out.'
    );
    expect(plainSpaces(model('es', big).total)).toContain('1643,1 millones de dólares');
  });

  it('should say "milhão" in Portuguese for less than two', () => {
    const small = weekTo('2026-11-06', [1.2, 0, 0, 0, 0]);
    expect(model('pt-BR', small).total).toContain('US$ 1,2 milhão');
    expect(model('pt-BR', OUT).total).toContain('milhões');
  });

  it('should name the closed days and count the open ones', () => {
    const two = weekTo('2026-12-25', [1, 1, 1, null, null]);
    expect(model('en', two).shortWeek).toBe(
      'The US stock market was closed on December 24 and December 25, so that week had 3 trading days.'
    );
    expect(model('es', two).shortWeek).toContain(
      'estuvo cerrada el 24 de diciembre y el 25 de diciembre, así'
    );
    expect(model('de', two).shortWeek).toContain('war am 24. Dezember und 25. Dezember geschl');
    expect(model('en', OUT).shortWeek).toBeNull();
  });

  it('should span Monday to Friday, also over New Year and with a closed Friday', () => {
    const title = (l: Locale) =>
      plainSpaces(model(l, weekTo('2027-01-01', [1, 1, 1, 1, null])).title);
    expect(title('en')).toMatch(/December 28, 2026 – January 1, 2027$/);
    expect(title('de')).toMatch(/28\. Dezember 2026 – 1\. Januar 2027$/);
  });

  it('should call only the main provider’s figures its own estimates', () => {
    expect(model('en', OUT).source).toBe(
      "Source: CryptoETF.today. These are the provider's estimates, not figures published by the funds."
    );
    expect(model('en', { ...OUT, provider: 'sosovalue' }).source).toBe('Source: SoSoValue.');
  });

  it('should name every provider the pipeline can publish, as the pipeline does', () => {
    const names = Object.entries(ETF_PROVIDERS as Record<string, { label: string }>).map(
      ([id, p]) => [id, p.label]
    );
    expect(Object.entries(ETF_FLOW_PROVIDERS).map(([id, p]) => [id, p.name])).toEqual(names);
  });

  it.each(LOCALES)('should leave no slot open in %s', (l) => {
    for (const flows of [OUT, weekTo('2026-12-25', [1, 1, 1, 1, null], 'sosovalue')])
      expect(JSON.stringify(model(l, flows))).not.toMatch(/\{\w+\}/);
  });
});
