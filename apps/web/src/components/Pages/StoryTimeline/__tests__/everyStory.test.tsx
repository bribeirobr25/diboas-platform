// @vitest-environment happy-dom
/**
 * Every story of every timeline in every language: no missing or malformed message (the provider throws on any), an
 * honest label for drawings and real pictures, its sources and its way to a Learn article.
 */
import { cleanup, render, screen, within } from '@testing-library/react';
import { readdirSync, existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import type { ComponentType, PropsWithChildren } from 'react';
import { IntlProvider } from 'react-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flattenMessages, SUPPORTED_LOCALES, type SupportedLocale } from '@diboas/i18n/server';
import { crisesTimeline } from '@/lib/financial-crises/data';
import { goldTimeline } from '@/lib/gold-history/data';
import { paymentTimeline } from '@/lib/payment-history/data';
import { loadPanelMessages } from '@/lib/tools/panelMessages';
import type { PanelTool } from '@/lib/tools/panels';

vi.mock('@/components/UI/LocaleLink', () => ({
  LocaleLink: ({ href, children }: PropsWithChildren<{ href: string }>) => (
    <a href={href}>{children}</a>
  ),
}));

import { FinancialCrisesPage } from '../../FinancialCrises/FinancialCrisesPage';
import { GoldHistoryPage } from '../../GoldHistory/GoldHistoryPage';
import { TimelineRoute } from '../TimelineRoute';
import { PaymentHistoryPage } from '../../PaymentHistory/PaymentHistoryPage';

/** By hand, `panels`: the calculators inside its stories, whose words the page brings along. */
const TIMELINES: {
  namespace: string;
  timeline: typeof goldTimeline;
  Page: ComponentType;
  panels: PanelTool[];
}[] = [
  {
    namespace: 'financial-crises',
    timeline: crisesTimeline,
    Page: FinancialCrisesPage,
    panels: [],
  },
  {
    namespace: 'gold-history',
    timeline: goldTimeline,
    Page: GoldHistoryPage,
    panels: ['inflation-impact', 'currency-depreciation'],
  },
  { namespace: 'payment-history', timeline: paymentTimeline, Page: PaymentHistoryPage, panels: [] },
];
/** By hand: the address and the title a reader must be given. */
const ARTICLES = {
  'monetary-reforms': {
    href: '/learn/monetary-reforms',
    title: 'learn.stories.monetary-reforms.title',
  },
  'bitcoin-history': { href: '/learn/bitcoin-history', title: 'learn.bitcoinHistory.title' },
};
const WEB = path.resolve(__dirname, '../../../../..');
const messages = (namespace: string, locale: string) =>
  Object.assign(
    {},
    ...[namespace, 'story-timeline', 'learn'].map((ns) =>
      flattenMessages(
        JSON.parse(
          readFileSync(
            path.join(WEB, `../../packages/i18n/translations/${locale}/${ns}.json`),
            'utf8'
          )
        ),
        ns
      )
    )
  ) as Record<string, string>;
const open = (namespace: string, hash: string) =>
  history.replaceState(null, '', `/en/learn/${namespace}${hash}`);
const renderPage = (Page: ComponentType, locale: string, texts: Record<string, string>) =>
  render(
    <IntlProvider
      locale={locale}
      messages={texts}
      onError={(err) => {
        throw err;
      }}
    >
      <Page />
    </IntlProvider>
  );

beforeEach(() => {
  vi.spyOn(HTMLImageElement.prototype, 'complete', 'get').mockReturnValue(false);
  Element.prototype.scrollIntoView = vi.fn();
  Element.prototype.scrollTo = vi.fn() as never;
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

it('should know every timeline there is', () => {
  const lib = path.join(WEB, 'src/lib');
  expect(
    readdirSync(lib)
      .filter((d) => existsSync(path.join(lib, d, 'timeline.json')))
      .sort()
  ).toEqual(TIMELINES.map((t) => t.namespace));
});

describe.each(TIMELINES)('$namespace', ({ namespace, timeline, Page, panels }) => {
  it('should send exactly the words of the calculators in its stories, in every language', async () => {
    for (const locale of SUPPORTED_LOCALES) {
      const { props } = await TimelineRoute({ locale, timeline, children: null });
      const sent = Object.keys(props.pageMessages).filter((id) => id.startsWith('tools-'));
      const needed = await Promise.all(panels.map((panel) => loadPanelMessages(locale, panel)));
      expect(sent.sort(), locale).toEqual(Object.keys(Object.assign({}, ...needed)).sort());
    }
  });

  it.each(SUPPORTED_LOCALES)(
    `should render every story of ${namespace} and its ways on without a broken message in %s`,
    async (locale) => {
      const m = messages(namespace, locale);
      const words = Object.assign(
        {},
        ...(await Promise.all(
          panels.map((panel) => loadPanelMessages(locale as SupportedLocale, panel))
        ))
      );
      for (const e of timeline.events) {
        open(namespace, `#story-${e.id}`);
        renderPage(Page, locale, { ...m, ...words });
        const dialog = await screen.findByRole('dialog');
        const text = dialog.textContent ?? '';
        for (const field of ['title', 'lead', 'whatHappened', 'whyItMatters', 'limits'])
          expect(text, `${e.id}.${field}`).toContain(m[`${namespace}.stories.${e.id}.${field}`]);
        for (const term of e.terms) expect(text).toContain(m[`${namespace}.glossary.${term}`]);
        for (const s of e.sources) expect(text).toContain(s.name);
        // A drawing says it is not historical; every other picture never does, and shows its caption, then the line
        // Bitcoin History writes: the credit and licence of a photograph, or "AI generated" (plan L25).
        const drawn = m['story-timeline.ui.illustration'];
        if (e.image.kind === 'drawing') expect(text).toContain(drawn);
        else {
          expect(text).not.toContain(drawn);
          expect(text).toContain(m[`${namespace}.stories.${e.id}.caption`]);
          if (e.image.kind === 'illustration')
            expect(text).toContain(m['story-timeline.ui.aiGenerated']);
          else {
            expect(text).toContain(e.image.credit);
            expect(text).toContain(e.image.license.replace(/\.$/, ''));
          }
        }
        expect(within(dialog).getByRole('img').getAttribute('alt')).toBe(
          m[`${namespace}.stories.${e.id}.imageAlt`]
        );
        const article = e.article ? ARTICLES[e.article] : null;
        const ways = within(dialog)
          .getAllByRole('link')
          .map((a) => [a.getAttribute('href'), a.textContent]);
        if (article) expect(ways).toContainEqual([article.href, m[article.title]]);
        else
          for (const { href } of Object.values(ARTICLES))
            expect(JSON.stringify(ways)).not.toContain(href);
        // Behind the dialog the timeline says when, where, how sure and what; the note on advice stands in the dialog.
        const shown = document.getElementById('timeline-current')?.textContent ?? '';
        for (const field of ['dateLabel', 'place', 'title', 'lead'])
          expect(shown, `${e.id}.${field}`).toContain(m[`${namespace}.stories.${e.id}.${field}`]);
        expect(shown).toContain(
          m[e.record === 'report' ? 'story-timeline.ui.report' : 'story-timeline.ui.historical']
        );
        expect(shown.includes(m['story-timeline.ui.approximate'])).toBe(e.approximate === true);
        expect(document.body.textContent).toContain(m['story-timeline.ui.disclaimer']);
        // The stage behind the dialog carries the same label or caption.
        expect(document.querySelector('#timeline-caption')?.textContent).toBe(
          e.image.kind === 'drawing' ? drawn : m[`${namespace}.stories.${e.id}.caption`]
        );
        cleanup();
      }
    },
    20_000
  );
});
