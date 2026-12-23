/**
 * MARKET-ORDER-1: the three /market pages, rendered whole from the published data, keep the order
 * the founder approved (docs #368, PR L; plan §5.1): the story first, then the score in sight, then
 * why, what we watch, your life, and only then the evidence. It checks the page a reader gets, not
 * the source: one main heading, no skipped level, the notes beside the score, no score number where
 * the view has none, and the invitation the same every week.
 *
 * @vitest-environment happy-dom
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { IntlProvider } from 'react-intl';
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SupportedLocale } from '@diboas/i18n/server';
import type { AnalyticsInitialData } from '@/lib/analytics-sdk/types';

vi.mock('next/headers', () => ({ headers: async () => new Headers() }));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: () => {}, replace: () => {}, prefetch: () => {} }),
  usePathname: () => '/en/market',
  useSearchParams: () => new URLSearchParams(),
  useParams: () => ({}),
}));
const change = vi.hoisted(() => ({ data: (d: unknown) => d }));
vi.mock('@/lib/analytics-sdk/mock-client.server', async (original) => {
  const real = await original<typeof import('@/lib/analytics-sdk/mock-client.server')>();
  return {
    ...real,
    fetchInitialAnalyticsData: async (...args: Parameters<typeof real.fetchInitialAnalyticsData>) =>
      change.data(await real.fetchInitialAnalyticsData(...args)),
  };
});

import { LocaleProvider } from '@/components/Providers';
import { MarketViewShell } from '@/app/[locale]/(landing)/market/MarketViewShell';
import { UmbrellaView } from '@/app/[locale]/(landing)/market/UmbrellaView';
import { conditionWordSuffix, regimeLabelMap } from '../presentationState';
import { MARKET_VIEWS, MM2_SCORE_FRAGMENT } from '../viewRegistry';

const LOCALES: SupportedLocale[] = ['en', 'pt-BR', 'es', 'de'];
type Page = 'overview' | 'bitcoin' | 'backdrop';
const PAGES: Page[] = ['overview', 'bitcoin', 'backdrop'];

/** The data the last page was made from. */
let shown: AnalyticsInitialData;
/** Its structured page trail (Home, Adelaide Market, ...). */
let crumbs = '';
const same = (d: unknown) => d;
afterEach(() => {
  cleanup();
  change.data = same;
});

async function show(
  page: Page,
  locale: SupportedLocale = 'en',
  edit?: (d: AnalyticsInitialData) => void
) {
  change.data = (d) => {
    const copy = structuredClone(d) as AnalyticsInitialData;
    edit?.(copy);
    shown = copy;
    return copy;
  };
  const element =
    page === 'overview'
      ? await UmbrellaView({ locale })
      : await MarketViewShell({ locale, view: MARKET_VIEWS[page] });
  // The site's layout supplies the shared words (the App button); here their keys are enough.
  const { container } = render(
    <IntlProvider locale={locale} messages={{}} onError={() => {}}>
      <LocaleProvider initialLocale={locale}>{element}</LocaleProvider>
    </IntlProvider>
  );
  // A copy: React still owns the rendered nodes.
  const copy = container.cloneNode(true) as HTMLElement;
  crumbs = [...copy.querySelectorAll('script')]
    .map((s) => s.textContent ?? '')
    .filter((s) => s.includes('BreadcrumbList'))
    .join();
  copy.querySelectorAll('script, footer').forEach((n) => n.remove());
  return copy;
}
/** A text of the catalogue, read from the file itself. */
function word(locale: SupportedLocale, file: string, key: string): string {
  const dir = join(__dirname, '../../../../../../packages/i18n/translations', locale);
  const json = JSON.parse(readFileSync(join(dir, `${file}.json`), 'utf8'));
  const found = key.split('.').reduce((node, k) => node?.[k], json);
  expect(typeof found, `${locale}/${file}:${key}`).toBe('string');
  return found;
}
/** In the page for everybody: in no fold, not hidden, and with something to read. */
const inSight = (el: Element | null | undefined) =>
  Boolean(el?.textContent?.trim() && !el.closest('details, [hidden], [aria-hidden="true"]'));
const CONDITIONS = { 'MAC-01': 'dollar', 'MAC-02': 'rates', 'MAC-03': 'liquidity' } as const;
/** The card sentences of the published edition, read from the files themselves. */
function publishedCards(locale: SupportedLocale) {
  const read = (f: string) =>
    JSON.parse(readFileSync(join(__dirname, '../../../../data/market/shared', f), 'utf8'));
  const macro = read('signals.json').groups.find(
    (g: { id: string }) => g.id === 'macro_environment'
  );
  return {
    bitcoin: read('regime.json').summary[locale].story.card as string[],
    backdrop: macro.state_view.story[locale].card as string[],
  };
}
const steps = (c: Element) =>
  [...c.querySelectorAll('[data-market-step]')].map((s) => s.getAttribute('data-market-step'));
const step = (c: Element, name: string) => c.querySelector(`[data-market-step="${name}"]`);
const isBefore = (a: Element | null, b: Element | null) =>
  Boolean(a && b && a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
const gauge = (c: Element) => c.querySelector('[role="img"], [role="meter"], svg[aria-label]');

describe.each(LOCALES)('MARKET-ORDER-1 in %s', (locale) => {
  it.each(PAGES)('should have one main heading and skip no level on %s', async (page) => {
    const c = await show(page, locale);
    const levels = [...c.querySelectorAll('h1, h2, h3, h4, h5, h6')].map((h) =>
      Number(h.tagName[1])
    );
    expect(levels.filter((l) => l === 1)).toHaveLength(1);
    expect(levels[0]).toBe(1);
    levels.slice(1).forEach((l, i) => expect(l - levels[i]).toBeLessThanOrEqual(1));
    for (const h of c.querySelectorAll('h1, h2, h3')) expect(h.textContent?.trim()).not.toBe('');
  });

  it('should tell Bitcoin in the approved order, with the score in sight', async () => {
    const c = await show('bitcoin', locale);
    expect(steps(c)).toEqual(['happened', 'reading', 'why', 'watching', 'life']);
    const reading = step(c, 'reading')!;
    expect(gauge(reading)).not.toBeNull();
    expect(reading.closest('details')).toBeNull();
    expect(gauge(reading)!.closest('details')).toBeNull();
    // The word of the score and how sure we are of it, as in sight as the number.
    const band = regimeLabelMap((k) => word(locale, 'market', k))[shown.regime!.regime_code];
    const pills = [...reading.querySelectorAll('[class*="pills"] > *')];
    expect(pills.some((p) => inSight(p) && p.textContent === band)).toBe(true);
    expect(inSight(reading.querySelector('[data-confidence]'))).toBe(true);
    const groups = c.querySelector('details[data-market-value="btc_structure"]');
    const memo = c.querySelector('details[data-market-event="market_memo_opened"]');
    expect(isBefore(step(c, 'life'), groups)).toBe(true);
    expect(isBefore(groups, memo)).toBe(true);
    const order = [...c.querySelectorAll('[data-market-event="market_signal_group_opened"]')];
    expect(order.at(-1)?.getAttribute('data-market-value')).toBe('institutional_demand');
    expect(c.querySelectorAll('details details')).toHaveLength(0);
  });

  it('should tell the market conditions in the approved order, without a score', async () => {
    const c = await show('backdrop', locale);
    expect(steps(c)).toEqual(['happened', 'why', 'watching', 'life']);
    expect(isBefore(step(c, 'life'), c.querySelector('[data-backdrop-conditions]'))).toBe(true);
    expect(c.textContent).not.toMatch(MM2_SCORE_FRAGMENT);
    expect(c.querySelectorAll('details details')).toHaveLength(0);
    // Each closed row gives the condition's own word and its figure.
    const macro = shown.signals!.signal_groups.find((g) => g.id === 'macro_environment')!;
    for (const [id, key] of Object.entries(CONDITIONS)) {
      const sig = macro.signals!.find((s) => s.id === id)!;
      const row = c.querySelector(`details[data-market-value="${id}"] > summary`)!;
      const suffix = conditionWordSuffix(sig.state);
      const at = suffix === 'unavailable' ? suffix : `${key}.${suffix}`;
      expect(row.querySelector('[class*="conditionState"]')?.textContent).toBe(
        word(locale, 'market-backdrop', `conditions.${at}`)
      );
      const figure = sig.state_view?.figure ?? undefined;
      expect(row.querySelector('[class*="conditionFigure"]')?.textContent).toBe(figure);
    }
  });

  it('should open the overview with the two cards, without a score number', async () => {
    const c = await show('overview', locale);
    const cards = [...c.querySelectorAll('li[class*="umbrellaCard"]')];
    expect(cards).toHaveLength(2);
    expect(isBefore(cards[1], step(c, 'why'))).toBe(true);
    expect(c.textContent).not.toMatch(MM2_SCORE_FRAGMENT);
    // Each card tells the week of its own page, whole.
    const [bitcoin, backdrop] = cards.map((card) => card.textContent ?? '');
    const stories = publishedCards(locale);
    for (const line of stories.bitcoin) expect(bitcoin).toContain(line);
    for (const line of stories.backdrop) expect(backdrop).toContain(line);
    // Each link says where it goes, in its own few words.
    for (const [i, slug] of (['bitcoin', 'backdrop'] as const).entries()) {
      const link = cards[i].querySelector('a')!;
      expect(link.getAttribute('href')).toMatch(new RegExp(`/market/${slug}$`));
      expect(link.textContent).toBe(word(locale, 'market', `umbrella.links.${slug}`));
    }
    // Under the words: the band and its direction, and the three conditions.
    const band = regimeLabelMap((k) => word(locale, 'market', k))[shown.regime!.regime_code];
    const metas = cards.map((card) => card.querySelector('[class*="CardMeta"]')?.textContent);
    expect(metas[0]?.startsWith(band)).toBe(true);
    expect(metas[1]?.split(' · ')).toHaveLength(3);
    const [date, line] = [c.querySelector('time'), c.querySelector('[class*="standfirst"]')];
    expect(isBefore(date, line)).toBe(true);
  });

  it('should give each page its own name, its date, the legal note and a trail in its language', async () => {
    const names = [];
    for (const page of PAGES) {
      const c = await show(page, locale);
      names.push(c.querySelector('h1')?.textContent);
      expect(inSight(c.querySelector('time'))).toBe(true);
      const note = shown.productDisclaimer!.text;
      const legal = [...c.querySelectorAll('p, div, aside')].filter(
        (e) => e.textContent?.trim() === (note[locale] ?? note.en).trim()
      );
      expect(legal.some(inSight)).toBe(true);
      const home = word(locale, 'landing-b2c', 'seo.jsonLd.breadcrumbHome');
      expect(crumbs).toContain(`"name":"${home}"`);
      cleanup();
    }
    expect(names[0]).toBe('Adelaide Market');
    expect(new Set(names).size).toBe(3);
  });
});

/** Where each everyday example stands, and its catalogue text (docs #368, PR E). */
const EXAMPLES = {
  goal: ['bitcoin', 'market-bitcoin', ['goalTitle', 'goal']],
  fund: ['bitcoin', 'market-bitcoin', ['fundTitle', 'fund']],
  dollar: ['backdrop', 'market-backdrop', ['dollar']],
  rates: ['backdrop', 'market-backdrop', ['loan', 'bankTitle', 'bank', 'ratesNote']],
  liquidity: ['backdrop', 'market-backdrop', ['money']],
} as const;
const flat = (s: string | null | undefined) => (s ?? '').replace(/\s+/g, '');

describe.each(LOCALES)('MARKET-ORDER-1: the everyday examples in %s', (locale) => {
  it('should stand whole in their own place, once, and on one page only', async () => {
    for (const page of PAGES) {
      const c = await show(page, locale);
      const here = Object.entries(EXAMPLES).filter(([, [on]]) => on === page);
      const found = [...c.querySelectorAll('[data-market-example]')];
      expect(found.map((e) => e.getAttribute('data-market-example'))).toEqual(
        here.map(([id]) => id)
      );
      for (const [i, [id, [, file, keys]]] of here.entries()) {
        const text = flat(found[i].textContent);
        const at = keys.map((k) => text.indexOf(flat(word(locale, file, `examples.${k}`))));
        expect(at, id).not.toContain(-1);
        // Each paragraph on its own, under a real heading.
        const paragraphs = keys
          .filter((k) => !k.endsWith('Title'))
          .flatMap((k) => word(locale, file, `examples.${k}`).split('\n\n').map(flat));
        expect(
          [...found[i].querySelectorAll('p')].map((p) => flat(p.textContent)),
          id
        ).toEqual(paragraphs);
        expect(found[i].querySelectorAll('h3, h4'), id).toHaveLength(id === 'rates' ? 2 : 1);
        // The rates note says "neither of the two": it only makes sense after both.
        expect(at, id).toEqual([...at].sort((a, b) => a - b));
        // "R$" and its amount stay on one line.
        expect(found[i].textContent, id).not.toMatch(/[$€] \d|\d €/);
      }
      cleanup();
    }
  });

  it('should be closed at first, with no fold inside a fold', async () => {
    const bitcoin = await show('bitcoin', locale);
    const goal = bitcoin.querySelector('details[data-market-example="goal"]');
    expect(goal?.hasAttribute('open')).toBe(false);
    expect(goal?.hasAttribute('data-market-event')).toBe(false);
    expect(step(bitcoin, 'life')?.contains(goal)).toBe(true);
    const fund = bitcoin.querySelector('[data-market-example="fund"]');
    const row = fund?.closest('details');
    expect(row?.getAttribute('data-market-value')).toBe('institutional_demand');
    const bars = row!.querySelector('[data-market-etf-week]');
    if (bars) expect(isBefore(fund!, bars)).toBe(true);
    // The row starts open exactly when it holds the bars, and says so to the event tracker.
    expect(row!.hasAttribute('open')).toBe(Boolean(bars));
    expect(row!.hasAttribute('data-market-starts-open')).toBe(Boolean(bars));
    cleanup();
    const backdrop = await show('backdrop', locale);
    for (const [id, key] of Object.entries(CONDITIONS)) {
      const example = backdrop.querySelector(`[data-market-example="${key}"]`);
      const fold = example?.closest('details');
      expect(fold?.getAttribute('data-market-value')).toBe(id);
      expect(fold?.hasAttribute('open')).toBe(false);
      // The week's reading and what the measure is come first.
      expect(example!.nextElementSibling).toBeNull();
      // Three equal headings: a screen reader hears whose each one is.
      expect(example?.querySelector('h4 .sr-only')?.textContent).toContain(
        word(locale, 'market-backdrop', `conditions.${key}.title`)
      );
    }
  });

  it('should say that its numbers are made up, wherever it has any', () => {
    const invented = { en: 'made up', 'pt-BR': 'inventados', es: 'inventadas', de: 'erfunden' };
    for (const [, file, keys] of Object.values(EXAMPLES))
      for (const k of keys) {
        const text = word(locale, file, `examples.${k}`);
        if (/[€$]|dólar|Dollar|euros?\b/.test(text) && /\d/.test(text))
          expect(text, k).toContain(invented[locale as keyof typeof invented]);
      }
    expect(word(locale, 'market-bitcoin', 'examples.goal')).toMatch(
      /not a suggestion|Não é uma sugestão|No es una sugerencia|kein Vorschlag/
    );
  });
});

describe('MARKET-ORDER-1: other weeks', () => {
  it('should keep the fund example, and the row closed, in a week without the bars', async () => {
    const c = await show('bitcoin', 'en', (d) => {
      delete d.etfWeekFlows;
    });
    const row = c.querySelector('[data-market-example="fund"]')!.closest('details')!;
    expect(row.querySelector('[data-market-etf-week]')).toBeNull();
    expect(row.hasAttribute('open')).toBe(false);
  });

  it('should keep the invitation the same, and silent about the score, whatever the week says', async () => {
    const texts = [];
    for (const code of ['HOSTILE', 'VERY_FAVORABLE']) {
      const c = await show('bitcoin', 'en', (d) => Object.assign(d.regime!, { regime_code: code }));
      texts.push(c.querySelector('[data-section-id="market-cta"]')?.textContent);
      cleanup();
    }
    expect(texts[0]).toBe(texts[1]);
    expect(texts[0]).toContain('no real money moves');
    expect(texts[0]).not.toMatch(/score|bitcoin|hostile|favorable|points/i);
  });

  it('should say beside the score how sure we are now, and why when we are not', async () => {
    const c = await show('bitcoin', 'en', (d) => {
      d.regime!.summary.confidence_level = 'HIGH'; // what the edition said when it was made
      Object.assign(d.dataStatus!, {
        overall_confidence: 'LOW',
        low_confidence_causes: { past_stale: [], unavailable: ['FRED:DGS10', 'FRED:M2SL'] },
      });
    });
    const reading = step(c, 'reading')!;
    expect(reading.querySelector('[data-confidence]')?.getAttribute('data-confidence')).toBe('low');
    expect(inSight(reading.querySelector('[data-market-low-reason]'))).toBe(true);
  });

  it('should tell the direction of the week on the overview, without a number', async () => {
    const at = (last: number) => (d: AnalyticsInitialData) => {
      d.regime!.coverage = { suspended: [], past_pauses: [] } as never;
      const [a, b] = d.historical!.snapshots.slice(-2);
      Object.assign(d.historical!, { synthetic_seed: false });
      d.historical!.snapshots = [
        { ...a, score: 5 },
        { ...b, score: last },
      ];
    };
    for (const [last, words] of [
      [7, 'improved this week'],
      [3, 'eased this week'],
    ] as const) {
      expect((await show('overview', 'en', at(last))).textContent).toContain(words);
      cleanup();
    }
  });

  it('should keep the missing-data note beside the score', async () => {
    const c = await show('bitcoin', 'en', (d) => {
      d.regime!.coverage = {
        suspended: [{ signal_id: 'ETF-01', points: 2, since: '2026-10-19' }],
        past_pauses: [],
      } as never;
    });
    expect(inSight(step(c, 'reading')?.querySelector('[data-market-coverage-note]'))).toBe(true);
  });

  it('should show the summary, and no empty section, for an edition from before the story', async () => {
    const old = (d: AnalyticsInitialData) => {
      if (d.regime) delete d.regime.summary.story;
      for (const g of d.signals?.signal_groups ?? []) delete g.state_view?.story;
    };
    const bitcoin = await show('bitcoin', 'en', old);
    expect(steps(bitcoin)).toEqual(['happened', 'reading', 'why', 'life']);
    expect(step(bitcoin, 'happened')?.querySelectorAll('p')).toHaveLength(1);
    expect(bitcoin.textContent).not.toContain('Coin Metrics reference price');
    cleanup();
    expect(steps(await show('backdrop', 'en', old))).toEqual(['happened', 'why', 'life']);
    cleanup();
    expect((await show('overview', 'en', old)).textContent).not.toMatch(MM2_SCORE_FRAGMENT);
  });

  it('should name the source of the price exactly when a price is told', async () => {
    const withDay = (price_day: string | null) => (d: AnalyticsInitialData) => {
      d.regime!.summary.story!.price_day = price_day;
    };
    const line = (c: Element) => [...c.querySelectorAll('[data-market-price-source]')];
    const [told, ...more] = line(await show('bitcoin', 'en', withDay('2026-12-18')));
    expect(told.textContent).toContain(
      'Coin Metrics reference price in US dollars, Friday, December 18, 2026'
    );
    expect(more).toEqual([]);
    expect(told.closest('section')?.textContent).toContain('Data sources'); // with the others
    cleanup();
    expect((await show('bitcoin', 'en', withDay(null))).textContent).not.toContain('Coin Metrics');
    cleanup();
    // Also where the panel of sources is missing, and on the overview, whose card tells the price.
    const noPanel = (d: AnalyticsInitialData) => {
      withDay('2026-12-18')(d);
      d.dataStatus = null;
    };
    expect((await show('bitcoin', 'en', noPanel)).textContent).toContain('Coin Metrics');
    cleanup();
    const overview = await show('overview', 'en', withDay('2026-12-18'));
    expect(overview.textContent).toContain('Coin Metrics reference price');
    cleanup();
    expect((await show('overview', 'en', withDay(null))).textContent).not.toContain('Coin Metrics');
  });

  it('should say so when a page has none of the data it is made of (5.684)', async () => {
    const outage = 'Live data is temporarily unavailable';
    const noSignals = (d: AnalyticsInitialData) => void (d.signals = null);
    const noRegime = (d: AnalyticsInitialData) => void (d.regime = null);
    expect((await show('backdrop', 'en', noSignals)).textContent).toContain(outage);
    cleanup();
    const undated = await show('backdrop', 'en', noRegime);
    expect(undated.textContent).not.toContain(outage);
    expect(undated.querySelector('time')).not.toBeNull(); // the date does not hang on the score
    cleanup();
    expect((await show('bitcoin', 'en', noRegime)).textContent).toContain(outage);
    cleanup();
    const both = (d: AnalyticsInitialData) => (noRegime(d), noSignals(d));
    expect((await show('overview', 'en', both)).textContent).toContain(outage);
    cleanup();
    const partial = await show('bitcoin', 'en', noSignals);
    expect(partial.textContent).toContain('Some data sources are delayed');
    // The memo comes with the score, not with the measures.
    expect(partial.querySelector('[data-market-event="market_memo_opened"]')).not.toBeNull();
  });
});

describe('MM2_SCORE_FRAGMENT finds the total without its noun (5.634)', () => {
  it.each([
    '12 of 14',
    'de 3 para 2 de 14',
    'von 3 auf 2 von 14',
    '2/14',
    '{score} of {max}',
    '2 of 3 points',
    '12 out of 14',
    '2 of 3 pointsThe dollar', // a page's text runs its blocks together
    '2 de los 14',
    '2 von insgesamt 14',
    '2 dos 14 pontos',
    '1 de 1 punto',
    '1 von 3 Punkte',
  ])('should find it in "%s"', (text) => expect(text).toMatch(MM2_SCORE_FRAGMENT));
  it.each([
    '1 of the last 4 full weeks',
    '18 de dezembro',
    '3 of 14 trading days',
    '3 von 14 Tagen',
    '10 de 14 de noviembre',
    '11/14/2026',
    'cayó un 3%, de 14.500 a 14.000',
    '10%, von 14.000',
  ])('should leave "%s" alone', (text) => expect(text).not.toMatch(MM2_SCORE_FRAGMENT));
});
