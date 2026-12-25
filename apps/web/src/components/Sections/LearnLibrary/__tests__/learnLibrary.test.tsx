/**
 * The Learn start page and its two areas with their real texts (docs #412).
 *
 * @vitest-environment happy-dom
 */
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { IntlProvider } from 'react-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadPageNamespaces } from '@/lib/i18n/pageNamespaceLoader';
import { loadLibrary } from '@/lib/learn/libraryTexts';

/** What the router still says while the address is already newer. */
let late: string | undefined;
vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(late ?? window.location.search),
}));
vi.mock('@/components/UI/LocaleLink', () => ({
  LocaleLink: ({
    href,
    prefetch: _,
    children,
    ...a
  }: React.ComponentProps<'a'> & { prefetch?: boolean }) => (
    <a
      href={href}
      aria-label={a['aria-label']}
      aria-current={a['aria-current']}
      onClick={(e) => e.preventDefault()}
    >
      {children}
    </a>
  ),
}));
vi.mock('@/lib/analytics', () => ({ analyticsService: { track: vi.fn() } }));

import { analyticsService } from '@/lib/analytics';
import { LearnArea, LearnStart } from '..';

const { entries, featured, browserMessages } = await loadLibrary('en', new Date('2026-12-25'));
const talks = await loadPageNamespaces('en', ['learn']);
const visit = (search: string) => window.history.replaceState(null, '', `/en/learn${search}`);
const page = (children: React.ReactNode) => (
  <IntlProvider locale="en" messages={{ ...talks, ...browserMessages }}>
    {children}
  </IntlProvider>
);
const start = (own = featured, list = entries) =>
  page(<LearnStart title="Money" intro="Intro" entries={list} featured={own} />);
const many = Array.from({ length: 14 }, (_, i) => ({
  ...entries[0],
  id: `x${i}`,
  title: `Interest ${i}`,
}));
const field = () => screen.getByRole<HTMLInputElement>('searchbox', { name: 'Search Learn' });
const type = (value: string) => fireEvent.change(field(), { target: { value } });
const cards = () => within(results()).getAllByRole('link');
const results = () => screen.getByRole('region', { name: 'Results' });
const show = () => screen.getByRole('region', { name: 'Featured stories' });
const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms));

beforeEach(() => {
  late = undefined;
  vi.useFakeTimers();
  visit('');
  // This DOM loads no picture: it must not count as one that failed.
  vi.spyOn(HTMLImageElement.prototype, 'complete', 'get').mockReturnValue(false);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.mocked(analyticsService.track).mockClear();
});

describe('the start page', () => {
  it('should show three areas with their number, three entries each and the way to all', () => {
    render(start());
    const seen = ['Conversations', 'Stories', 'Money Tools'].map((name) => {
      const area = within(screen.getByRole('region', { name }));
      const links = area.getAllByRole('link').map((a) => a.getAttribute('href'));
      return [area.getByText(/^\d+ /).textContent, ...links];
    });
    expect(seen).toEqual([
      [
        '7 conversations',
        '/learn/compound-interest',
        '/learn/money-objective',
        '/learn/pay-yourself-first',
        '/learn/conversations',
      ],
      [
        '6 stories',
        '/learn/bitcoin-history',
        '/learn/gold-history',
        '/learn/monetary-reforms',
        '/learn/stories',
      ],
      [
        '11 calculators',
        '/tools/goal-savings',
        '/tools/compound-interest',
        '/tools/money-jobs',
        '/tools?view=calculators',
      ],
    ]);
    // Public addresses: other sites link to them.
    for (const id of ['conversations', 'stories', 'tools'])
      expect(document.getElementById(id)?.tagName).toBe('SECTION');
  });

  it('should join the areas with one row that says where the reader is', () => {
    render(start());
    const row = within(screen.getByRole('navigation', { name: 'Learn sections' }));
    expect(row.getAllByRole('link').map((a) => [a.textContent, a.getAttribute('href')])).toEqual([
      ['Overview', '/learn'],
      ['Conversations', '/learn/conversations'],
      ['Stories', '/learn/stories'],
      ['Money Tools', '/tools?view=calculators'],
    ]);
    expect(row.getByRole('link', { current: 'page' }).textContent).toBe('Overview');
  });

  it('should count one visit, and never a search', () => {
    const { rerender } = render(start());
    rerender(start());
    type('gold');
    wait(5000);
    expect(analyticsService.track).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(vi.mocked(analyticsService.track).mock.calls)).not.toContain('gold');
  });
});

describe('the featured stories', () => {
  // All texts are in the page, one place for all; which one can be seen is style (proven in learn.spec.ts).
  const heading = () =>
    show().querySelector('[class*="text"]:not([class*="textHidden"]):not([class*="texts"]) h3')
      ?.textContent;
  const next = () => fireEvent.click(within(show()).getByRole('button', { name: 'Next story' }));
  const back = () =>
    fireEvent.click(within(show()).getByRole('button', { name: 'Previous story' }));

  it('should change only by hand, one at a time, round and round, and say so', () => {
    render(start());
    expect(heading()).toBe('Gold: the story of a metal people value');
    wait(60_000);
    expect(heading()).toBe('Gold: the story of a metal people value');
    next();
    expect(heading()).toBe('When countries change their money');
    expect(
      within(show()).getByText('Story 2 of 5: When countries change their money')
    ).toBeTruthy();
    back();
    back();
    expect(heading()).toBe("When tomorrow's groceries cost more");
    next();
    expect(heading()).toBe('Gold: the story of a metal people value');
  });

  it('should go to a story by its name', () => {
    render(start());
    const names = within(show()).getByRole('list');
    fireEvent.click(
      within(names).getByRole('button', { name: 'A gift designed to outlive its giver' })
    );
    expect(heading()).toBe('A gift designed to outlive its giver');
    const current = within(names)
      .getAllByRole('button')
      .filter((b) => b.getAttribute('aria-current') === 'true');
    expect(current.map((b) => b.textContent)).toEqual(['A gift designed to outlive its giver']);
  });

  it('should credit every picture and name the licence and the changes where there is one', () => {
    render(start());
    expect(within(show()).getByRole('img').getAttribute('alt')).toBe(
      'Pectoral and necklace containing gold and coloured stones'
    );
    expect(show().querySelector('figcaption')?.textContent).toMatch(/^Image: The Metropolitan/);
    for (let i = 0; i < 4; i += 1) next();
    const credit = show().querySelector('figcaption')!;
    expect(credit.textContent).toMatch(/Bundesarchiv.*CC BY-SA 3\.0 Germany.*not changed by us/);
    expect(credit.querySelector('a')?.getAttribute('href')).toContain('creativecommons.org');
    back();
    // The example with invented numbers has no picture: a sign, no empty frame and no description.
    expect(within(show()).queryByRole('img')).toBeNull();
    expect(show().querySelector('figcaption')).toBeNull();
  });

  it('should show no arrows and no list for one story, and nothing at all for none', () => {
    const { rerender } = render(start(featured.slice(0, 1)));
    expect(within(show()).queryAllByRole('button')).toEqual([]);
    rerender(start([]));
    expect(screen.queryByRole('region', { name: 'Featured stories' })).toBeNull();
    rerender(start([{ id: 'not-a-story', picture: null, timeline: false }]));
    expect(screen.queryByRole('region', { name: 'Featured stories' })).toBeNull();
  });
});

describe('the search', () => {
  it('should answer while the reader types, in place of the rest, and write the address after a pause', () => {
    const push = vi.spyOn(window.history, 'pushState');
    render(start());
    type('gold');
    expect(cards()[0].textContent).toMatch(/^Interactive timelineGold/);
    expect(screen.queryByRole('region', { name: 'Featured stories' })).toBeNull();
    expect(document.getElementById('stories')).toBeNull();
    expect(window.location.search).toBe('');
    wait(500);
    expect(window.location.pathname + window.location.search).toBe('/en/learn?q=gold');
    expect(push).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(document.activeElement).toBe(field());
    expect(show()).toBeTruthy();
    wait(500);
    expect(window.location.search).toBe('');
  });

  it('should begin with the question in the address, and follow Back', () => {
    visit('?q=gold');
    const { rerender } = render(start());
    expect(field().value).toBe('gold');
    expect(results()).toBeTruthy();
    visit('?topic=debt');
    rerender(start());
    expect(field().value).toBe('');
    expect(screen.getByRole<HTMLSelectElement>('combobox', { name: 'Topic' }).value).toBe('debt');
  });

  it('should not lose what is typed when its own address arrives late', () => {
    const { rerender } = render(start());
    type('gol');
    wait(500);
    type('gold');
    wait(500);
    late = '?q=gol';
    rerender(start());
    expect(field().value).toBe('gold');
    expect(window.location.search).toBe('?q=gold');
  });

  it('should have the right address before a link is followed, and never write after leaving', () => {
    const { unmount } = render(start());
    type('gold');
    fireEvent.click(cards()[0]);
    expect(window.location.search).toBe('?q=gold');
    type('golden');
    unmount();
    window.history.replaceState(null, '', '/en/learn/gold-history');
    wait(5000);
    expect(window.location.pathname + window.location.search).toBe('/en/learn/gold-history');
  });

  it('should lead to the results when it is sent, without loading a page', () => {
    render(start());
    type('gold');
    const sent = fireEvent.submit(screen.getByRole('search'));
    expect(sent).toBe(false);
    expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Results' }));
    expect(window.location.search).toBe('?q=gold');
  });

  it('should be a form that works without scripts', () => {
    render(start());
    const form = screen.getByRole<HTMLFormElement>('search');
    expect([form.method, form.getAttribute('action')]).toEqual(['get', null]);
    expect(within(form).getByRole('button', { name: 'Search' }).getAttribute('type')).toBe(
      'submit'
    );
    // Safari ignores a height on its own menus (25 px); only the site's menu style gives a finger enough. CI has no Safari.
    expect(within(form).getByRole('combobox').className).toContain('select-base');
  });

  it('should say how many it found once the typing stops', () => {
    render(start());
    type('g');
    type('gold');
    wait(300);
    expect(screen.getByRole('status').textContent).toBe('');
    wait(600);
    expect(screen.getByRole('status').textContent).toMatch(/^\d+ results?$/);
  });

  it('should show the areas again under a search without results', () => {
    render(start());
    type('xyzzy');
    expect(
      within(results()).getByText('No results found. Try another word or topic.')
    ).toBeTruthy();
    expect(within(results()).queryAllByRole('link')).toEqual([]);
    expect(document.getElementById('stories')).toBeTruthy();
  });

  it('should turn pages with links that keep the question', () => {
    visit('?q=interest&page=2');
    render(start(featured, many));
    expect(cards().map((a) => a.textContent)).toHaveLength(3);
    expect(within(results()).getByText('Page 2 of 2')).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Next page' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Previous page' }).getAttribute('href')).toBe(
      '/learn?q=interest'
    );
    cleanup();
    visit('?q=interest&page=99');
    render(start(featured, many));
    expect(within(results()).getByText('Page 2 of 2')).toBeTruthy();
  });
});

describe('the two areas', () => {
  const stories = entries.filter((e) => e.kind === 'story');

  it('should show the seven talks under their three subjects, one heading level below the title', () => {
    render(page(<LearnArea view="conversations" entries={entries.slice(0, 7)} />));
    expect(screen.getAllByRole('heading', { level: 1 }).map((h) => h.textContent)).toEqual([
      'Conversations',
    ]);
    expect(screen.getAllByRole('heading', { level: 2 })).toHaveLength(3);
    expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(7);
    expect(screen.getAllByRole('list').map((l) => (l as HTMLOListElement).start)).toEqual([
      1, 3, 6,
    ]);
    expect(screen.getByRole('link', { current: 'page' }).textContent).toBe('Conversations');
  });

  it('should show every story with what it is and where it leads', () => {
    render(page(<LearnArea view="stories" entries={stories} />));
    const list = screen.getAllByRole('heading', { level: 2 }).map((h) => h.closest('a')!);
    expect(list.map((a) => a.getAttribute('href'))).toEqual(stories.map((s) => s.href));
    expect(
      list.map((a) => a.textContent!.match(/(Explore the timeline|Read the story) $/)?.[1])
    ).toEqual([...Array(2).fill('Explore the timeline'), ...Array(4).fill('Read the story')]);
    expect(screen.queryByRole('search')).toBeNull();
  });

  it('should get a search of its own when it holds more than twelve', () => {
    render(page(<LearnArea view="stories" entries={many} />));
    expect(screen.getByRole('search')).toBeTruthy();
    expect(cards()).toHaveLength(13);
    expect(screen.queryByRole('button', { name: 'Clear filters' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Next page' }).getAttribute('href')).toBe(
      '/learn/stories?page=2'
    );
  });
});
