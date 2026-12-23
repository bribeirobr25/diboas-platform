/**
 * The ETF bars' finished rows (plan MP-12, part B): every date and amount formatted once, on the
 * server and in UTC, so the browser receives text and widths and never the figures' record.
 *
 * Amounts are always millions of US dollars with one decimal. That is the main provider's own
 * precision, so its days add up to the total shown; the backup's finer figures can differ from it by
 * rounding. Each bar follows the displayed value, not the raw one.
 */
import type { EtfWeekFlows } from '@/lib/analytics-sdk/types';
import { ETF_FLOW_PROVIDERS } from './constants';
import { dayList } from './presentationState';

/** The translated texts, with their `{slots}` (catalogue `dashboard.etfWeek`). */
export interface EtfWeekTexts {
  title: string;
  amount: string;
  /** The same for a value the language counts as one ("US$ 1,2 milhão"). */
  amountOne: string;
  totalOut: string;
  totalIn: string;
  totalEven: string;
  day: string;
  moreOut: string;
  moreIn: string;
  difference: string;
  shortWeek: string;
  source: string;
  sourceEstimates: string;
}

export interface EtfWeekRow {
  session: string;
  day: string;
  amount: string;
  /** Null when the displayed amount is zero: no bar and no direction. */
  direction: 'out' | 'in' | null;
  /** Bar length, per cent of its half. */
  width: number;
}

export interface EtfWeekChartModel {
  title: string;
  total: string;
  rows: EtfWeekRow[];
  shortWeek: string | null;
  source: string;
  labels: Pick<EtfWeekTexts, 'day' | 'moreOut' | 'moreIn' | 'difference'>;
}

const DAY_MS = 86_400_000;
const fill = (text: string, slot: string, value: string) => text.replace(`{${slot}}`, () => value);
/** Millions to one decimal, as displayed; a half rounds the same way in and out. */
const tenths = (usd: number) => (Math.sign(usd) * Math.round(Math.abs(usd) / 100_000)) / 10;

export function etfWeekChartModel(
  flows: EtfWeekFlows,
  locale: string,
  texts: EtfWeekTexts
): EtfWeekChartModel {
  const date = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', timeZone: 'UTC' });
  const decimals = { minimumFractionDigits: 1, maximumFractionDigits: 1 } as const;
  const plain = new Intl.NumberFormat(locale, decimals);
  const signed = new Intl.NumberFormat(locale, { ...decimals, signDisplay: 'exceptZero' });

  const friday = Date.parse(flows.week_end);
  const weekdays = [4, 3, 2, 1, 0].map((n) => new Date(friday - n * DAY_MS));
  const open = new Set(flows.days.map((d) => d.session));
  const closed = weekdays.filter((d) => !open.has(d.toISOString().slice(0, 10)));

  const total = tenths(flows.net_usd);
  const size = Math.abs(total);
  const one = new Intl.PluralRules(locale, decimals).select(size) === 'one';
  const amount = fill(one ? texts.amountOne : texts.amount, 'value', plain.format(size));
  const sentence = total === 0 ? texts.totalEven : total < 0 ? texts.totalOut : texts.totalIn;

  const shown = flows.days.map((d) => tenths(d.net_usd));
  const largest = Math.max(...shown.map(Math.abs));
  const provider = ETF_FLOW_PROVIDERS[flows.provider];

  return {
    title: fill(texts.title, 'range', date.formatRange(weekdays[0], weekdays[4])),
    total: fill(sentence, 'amount', amount),
    rows: flows.days.map((d, i) => ({
      session: d.session,
      day: date.format(new Date(d.session)),
      amount: signed.format(shown[i]),
      direction: shown[i] === 0 ? null : shown[i] < 0 ? 'out' : 'in',
      width: shown[i] === 0 ? 0 : Math.round((Math.abs(shown[i]) / largest) * 1000) / 10,
    })),
    shortWeek: closed.length
      ? fill(
          fill(
            texts.shortWeek,
            'days',
            dayList(
              closed.map((d) => date.format(d)),
              locale
            )
          ),
          'count',
          String(flows.days.length)
        )
      : null,
    source: fill(
      provider.estimates ? texts.sourceEstimates : texts.source,
      'provider',
      provider.name
    ),
    labels: {
      day: texts.day,
      moreOut: texts.moreOut,
      moreIn: texts.moreIn,
      difference: texts.difference,
    },
  };
}
