// @vitest-environment happy-dom
/**
 * What every story timeline's controls and names lead to (gate TIMELINES-1): each id a control or a label names exists
 * once; Previous, Next, related stories, tools, sources and originals lead where they say; the archive finds a story by
 * its place and by its hidden words; and the keyboard's focus moves with the ruler.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ComponentType } from 'react';
import { IntlProvider } from 'react-intl';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { flattenMessages } from '@diboas/i18n/server';
import { crisesTimeline } from '@/lib/financial-crises/data';
import { goldTimeline } from '@/lib/gold-history/data';
import { paymentTimeline } from '@/lib/payment-history/data';
import { loadPanelMessages } from '@/lib/tools/panelMessages';

vi.mock('@/components/UI/LocaleLink', () => ({
  LocaleLink: ({ href, children }: React.PropsWithChildren<{ href: string }>) => (
    <a href={href}>{children}</a>
  ),
}));

import { FinancialCrisesPage } from '../../FinancialCrises/FinancialCrisesPage';
import { GoldHistoryPage } from '../../GoldHistory/GoldHistoryPage';
import { PaymentHistoryPage } from '../../PaymentHistory/PaymentHistoryPage';

const TIMELINES = [
  { namespace: 'gold-history', timeline: goldTimeline, Page: GoldHistoryPage },
  { namespace: 'payment-history', timeline: paymentTimeline, Page: PaymentHistoryPage },
  { namespace: 'financial-crises', timeline: crisesTimeline, Page: FinancialCrisesPage },
];
it('should know every timeline there is', () => {
  const lib = path.resolve(__dirname, '../../../../lib');
  const found = readdirSync(lib).filter((d) => existsSync(path.join(lib, d, 'timeline.json')));
  expect(TIMELINES.map((t) => t.namespace).sort()).toEqual(found.sort());
});

/** By hand: the button that opens a story's calculator. */
const CALCULATORS = {
  currency: 'Try: Currency Depreciation',
  inflation: 'Try: Inflation Impact',
} as const;
const messages = (namespace: string) =>
  Object.assign(
    {},
    ...[namespace, 'story-timeline', 'learn'].map((ns) =>
      flattenMessages(
        JSON.parse(
          readFileSync(
            path.resolve(
              __dirname,
              `../../../../../../../packages/i18n/translations/en/${ns}.json`
            ),
            'utf8'
          )
        ),
        ns
      )
    )
  ) as Record<string, string>;
const renderAt = (namespace: string, Page: ComponentType, hash = '') => {
  history.replaceState(null, '', `/en/learn/${namespace}${hash}`);
  render(
    <IntlProvider
      locale="en"
      messages={{ ...messages(namespace), ...panelTexts }}
      onError={(err) => {
        throw err;
      }}
    >
      <Page />
    </IntlProvider>
  );
};
/** Every id that a name, a description or a control points at, and how often it exists. */
const namedIds = () =>
  [...document.querySelectorAll('[aria-labelledby], [aria-describedby], [aria-controls]')].flatMap(
    (el) =>
      ['aria-labelledby', 'aria-describedby', 'aria-controls'].flatMap((attribute) =>
        (el.getAttribute(attribute) ?? '')
          .split(/\s+/)
          .filter(Boolean)
          .map((id) => `${attribute}=${id}: ${document.querySelectorAll(`[id="${id}"]`).length}`)
      )
  );

/** The calculator that opens in a story brings its own words. */
let panelTexts: Record<string, string> = {};
beforeAll(async () => {
  panelTexts = {
    ...(await loadPanelMessages('en', 'currency-depreciation')),
    ...(await loadPanelMessages('en', 'inflation-impact')),
  };
});
beforeEach(() => {
  vi.spyOn(HTMLImageElement.prototype, 'complete', 'get').mockReturnValue(false);
  Element.prototype.scrollIntoView = vi.fn();
  Element.prototype.scrollTo = vi.fn() as never;
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe.each(TIMELINES)('the ways through $namespace', ({ namespace, timeline, Page }) => {
  const m = messages(namespace);
  const ui = (key: string) => m[`story-timeline.ui.${key}`];
  const title = (id: string) => m[`${namespace}.stories.${id}.title`];
  const { events } = timeline;
  // The archive is read at once, without waiting: happy-dom announces an address a page replaced, browsers do not, and
  // the page would close its archive.

  it('should name only ids that exist once, on the page and in both dialogs', async () => {
    renderAt(namespace, Page);
    const page = namedIds();
    expect(page).toContain('aria-labelledby=timeline-title: 1');
    expect(page).toContain('aria-controls=timeline-current: 1');
    expect(page.filter((line) => !line.endsWith(': 1'))).toEqual([]);
    expect(screen.getByRole('tabpanel').getAttribute('aria-labelledby')).toBe(
      screen.getByRole('heading', { level: 2 }).id
    );

    fireEvent.click(screen.getByRole('button', { name: ui('explore') }));
    const archive = screen.getByRole('dialog', { name: ui('explore') });
    expect(within(archive).getByRole('heading', { level: 2 }).textContent).toBe(ui('explore'));
    expect(namedIds().filter((line) => !line.endsWith(': 1'))).toEqual([]);
    cleanup();

    renderAt(namespace, Page, `#story-${events[0].id}`);
    await screen.findByRole('dialog', { name: title(events[0].id) });
    expect(namedIds().filter((line) => !line.endsWith(': 1'))).toEqual([]);
  });

  it('should take the focus along on the ruler, and never show a year below zero', () => {
    renderAt(namespace, Page);
    const tabs = screen.getAllByRole('tab');
    expect(tabs).toHaveLength(events.length);
    tabs.forEach((tab, i) => {
      expect(tab.textContent, events[i].id).toContain(String(Math.abs(events[i].year)));
      expect(tab.textContent, events[i].id).not.toMatch(/[-\u2212\u2010-\u2013]\s?\d/);
      expect(tab.getAttribute('aria-label')).toContain(title(events[i].id));
    });
    tabs[0].focus();
    for (const [key, at] of [
      ['ArrowRight', 1],
      ['ArrowRight', 2],
      ['ArrowLeft', 1],
      ['End', events.length - 1],
      ['Home', 0],
    ] as const) {
      fireEvent.keyDown(document.activeElement as Element, { key });
      expect(document.activeElement, key).toBe(tabs[at]);
      expect(tabs[at].getAttribute('aria-selected'), key).toBe('true');
    }
  });

  it('should lead from every story to the stories, tools, sources and originals it names', async () => {
    for (const [i, e] of events.entries()) {
      renderAt(namespace, Page, `#story-${e.id}`);
      const dialog = await screen.findByRole('dialog', { name: title(e.id) });
      const links = within(dialog)
        .getAllByRole('link')
        .map((a) => [a.getAttribute('href'), a.textContent]);
      for (const s of e.sources) expect(links, e.id).toContainEqual([s.url, s.name]);
      // A calculator opens right there, after the explanation and before the sources, and no link leads away to it.
      expect(links.filter(([to]) => to?.startsWith('/tools/'))).toEqual([]);
      const [opens, ...more] = within(dialog).queryAllByRole('button', { name: /^Try: / });
      expect(opens?.textContent, `${e.id}: calculator`).toBe(e.tool && CALCULATORS[e.tool]);
      expect(more).toEqual([]);
      if (opens) {
        const order = [m[`${namespace}.stories.${e.id}.limits`], opens.textContent, ui('sources')];
        const at = order.map((words) => dialog.textContent!.indexOf(words!));
        expect(at).toEqual([...at].sort((a, b) => a - b));
      }
      const buttons = within(dialog)
        .getAllByRole('button')
        .map((b) => b.textContent ?? '');
      expect(
        buttons.filter((b) => / ?\d+[^:]*: /.test(b)).map((b) => b.replace(/^[^:]*: /, '')),
        `${e.id}: related stories`
      ).toEqual(e.related.map(title));
      // The line under the picture, as Bitcoin History writes it (plan L25): author · licence · original source.
      const figure = within(dialog).getByRole('figure').textContent ?? '';
      if (e.image.kind === 'original' || e.image.kind === 'photo') {
        expect(figure, e.id).toContain(`${e.image.credit} · ${e.image.license.replace(/\.$/, '')}`);
        expect(links, e.id).toContainEqual([e.image.source, ui('originalSource')]);
        if (e.image.licenseUrl)
          expect(links, e.id).toContainEqual([e.image.licenseUrl, e.image.license]);
        // A licence without a page is plain text: no link carries its words (the old check compared addresses to words).
        else
          expect(
            links.map(([, name]) => name),
            e.id
          ).not.toContain(e.image.license.replace(/\.$/, ''));
      } else if (e.image.kind === 'illustration') {
        expect(figure, e.id).toContain(ui('aiGenerated'));
        expect(
          links.map(([, name]) => name),
          e.id
        ).not.toContain(ui('originalSource'));
      }
      const steps = { previous: events[i - 1], next: events[i + 1] };
      for (const [way, to] of Object.entries(steps)) {
        const button = within(dialog)
          .getAllByRole('button')
          .find((b) => b.querySelector('small')?.textContent?.trim() === ui(way));
        expect(button?.querySelector('span')?.textContent, `${e.id}: ${way}`).toBe(
          to && title(to.id)
        );
      }
      expect(dialog.textContent?.includes(m[`${namespace}.page.end`]), e.id).toBe(!steps.next);
      cleanup();
    }
  }, 20_000);

  it('should open the story that Previous and Next name', async () => {
    renderAt(namespace, Page, `#story-${events[1].id}`);
    const press = (way: string) =>
      fireEvent.click(
        within(screen.getByRole('dialog'))
          .getAllByRole('button')
          .find((b) => b.querySelector('small')?.textContent?.trim() === ui(way)) as HTMLElement
      );
    await screen.findByRole('dialog', { name: title(events[1].id) });
    press('previous');
    await screen.findByRole('dialog', { name: title(events[0].id) });
    press('next');
    await screen.findByRole('dialog', { name: title(events[1].id) });
    press('next');
    await screen.findByRole('dialog', { name: title(events[2].id) });
  });

  it('should end the archive with the note on advice and the day it was checked, whatever the search finds', () => {
    renderAt(namespace, Page);
    fireEvent.click(screen.getByRole('button', { name: ui('explore') }));
    const archive = screen.getByRole('dialog', { name: ui('explore') });
    const ending = () => {
      const notes = [...archive.querySelectorAll('p')];
      return notes[notes.length - 1]?.textContent ?? '';
    };
    const [before] = ui('reviewed').split('{date}');
    for (const words of ['', 'zzzz-nothing-matches-this']) {
      fireEvent.change(within(archive).getByLabelText(ui('search')), { target: { value: words } });
      expect(ending(), `search "${words}"`).toContain(ui('disclaimer'));
      expect(ending(), `search "${words}"`).toContain(before.trim());
      expect(ending(), `search "${words}"`).toContain(timeline.reviewedAt.slice(0, 4));
    }
  });

  it('should find every story by its place and by a word only the search knows, and filter by the right list', () => {
    renderAt(namespace, Page);
    fireEvent.click(screen.getByRole('button', { name: ui('explore') }));
    const archive = screen.getByRole('dialog', { name: ui('explore') });
    const rows = () =>
      [...archive.querySelectorAll('[data-id]')].map((row) => row.getAttribute('data-id'));
    const find = (words: string) => {
      fireEvent.change(within(archive).getByLabelText(ui('search')), { target: { value: words } });
      return rows();
    };
    let hidden = 0;
    for (const e of events) {
      const field = (name: string) => m[`${namespace}.stories.${e.id}.${name}`] ?? '';
      const [place] = field('place').match(/[\p{L}]+/u) ?? [];
      expect(find(String(place)), `${e.id}: ${place}`).toContain(e.id);
      const told = Object.entries(m)
        .filter(
          ([key]) => key.startsWith(`${namespace}.stories.${e.id}.`) && !key.endsWith('keywords')
        )
        .map(([, text]) => text.toLowerCase())
        .join(' ');
      const secret = field('keywords')
        .split(/,\s*/)
        .find((word) => !told.includes(word.toLowerCase()));
      if (!secret) continue;
      hidden += 1;
      expect(find(secret), `${e.id}: ${secret}`).toContain(e.id);
    }
    expect(hidden, 'stories with a word only the search knows').toBeGreaterThan(2);
    const options = (label: string) =>
      [...(within(archive).getByLabelText(label) as HTMLSelectElement).options]
        .slice(1)
        .map((o) => [o.value, o.textContent]);
    expect(options(ui('filterPeriod'))).toEqual(
      timeline.periods.map((p) => [p, m[`${namespace}.periods.${p}`]])
    );
    expect(options(ui('filterTopic'))).toEqual(
      timeline.topics.map((x) => [x, m[`${namespace}.topics.${x}`]])
    );
  });

  it('should bring the story chosen in the archive into view', async () => {
    renderAt(namespace, Page);
    fireEvent.click(screen.getByRole('button', { name: ui('explore') }));
    const archive = screen.getByRole('dialog', { name: ui('explore') });
    // "Read the story" stands far below the window.
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(
      new DOMRect(0, 5000, 100, 40)
    );
    fireEvent.click(archive.querySelector(`[data-id="${events[2].id}"]`) as HTMLElement);
    await waitFor(() => {
      const shown = vi.mocked(Element.prototype.scrollIntoView).mock.contexts;
      expect(shown).toContain(document.getElementById('timeline-current'));
    });
    expect(screen.getByRole('heading', { level: 2 }).textContent).toBe(title(events[2].id));
  });
});
