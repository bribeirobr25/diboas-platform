/**
 * The Learn start page and its two areas with their real texts (docs #412).
 *
 * @vitest-environment happy-dom
 */
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { IntlProvider } from 'react-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadPageNamespaces } from '@/lib/i18n/pageNamespaceLoader';
import { loadLibrary } from '@/lib/learn/libraryTexts';

vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(window.location.search),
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
const visit = (search: string) =>
  window.history.replaceState({ __NA: true }, '', `/en/learn${search}`);
/** What the page's own history entry keeps. */
const kept = () => window.history.state?.learnQuestion;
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
        '12 stories',
        '/learn/bitcoin-history',
        '/learn/gold-history',
        '/learn/payment-history',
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

  it('should count each kind by itself', () => {
    const talks = entries.filter((e) => e.kind === 'talk').slice(1);
    const stories = entries.filter((e) => e.kind === 'story').slice(2);
    const tools = entries.filter((e) => e.kind === 'tool');
    render(start(featured, [...talks, ...stories, ...tools]));
    for (const text of ['6 conversations', '10 stories', '11 calculators'])
      expect(screen.getByText(text)).toBeTruthy();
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
    // Read aloud when it changes.
    expect(show().querySelector('[aria-live="polite"]')?.textContent).toBe(
      'Story 2 of 5: When countries change their money'
    );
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

  it('should call a drawing a drawing, and serve it as it is', async () => {
    const { featured: later } = await loadLibrary('en', new Date('2027-01-13'));
    render(start(later));
    expect(heading()).toBe('How money began to arrive in seconds');
    const named = show().querySelector('figure')?.getAttribute('aria-describedby');
    expect(document.getElementById(String(named))?.textContent).toBe(
      'Original editorial illustration (not a historical image)'
    );
    // The image service refuses SVG files.
    expect(within(show()).getByRole('img').getAttribute('src')).toMatch(
      /^[^?]*\/assets\/payment-history\/spei\.svg$/
    );
    // "Explore the timeline", as for Gold.
    expect(within(show()).getAllByText('Explore the timeline').length).toBeGreaterThan(0);
  });

  it('should credit every picture and name the licence and the changes where there is one', () => {
    render(start());
    expect(within(show()).getByRole('img').getAttribute('alt')).toBe(
      'Pectoral and necklace containing gold and coloured stones'
    );
    // All credits have one place, so the box keeps its height; one of them can be seen, and the picture names it.
    const credits = () => [...show().querySelectorAll('[id^="credit-"]')];
    const seen = () => credits().filter((p) => !p.className);
    const named = () => show().querySelector('figure')?.getAttribute('aria-describedby');
    expect(credits()).toHaveLength(3);
    expect(seen()).toHaveLength(1);
    expect(seen()[0].textContent).toMatch(/^Image: The Metropolitan/);
    expect(named()).toBe(seen()[0].id);
    for (let i = 0; i < 4; i += 1) next();
    expect(seen()).toHaveLength(1);
    const credit = seen()[0];
    expect(named()).toBe(credit.id);
    expect(credit.textContent).toMatch(/Bundesarchiv.*CC BY-SA 3\.0 Germany.*not changed by us/);
    expect(credit.querySelector('a')?.getAttribute('href')).toContain('creativecommons.org');
    expect(credit.querySelector('span')?.lang).toBe('de');
    // "Not changed by us": the file itself, not a copy the server makes.
    expect(within(show()).getByRole('img').getAttribute('src')).toMatch(/\/assets\/(?!.*url=)/);
    back();
    // The example with invented numbers has no picture: a sign, no empty frame and no description.
    expect(within(show()).queryByRole('img')).toBeNull();
    expect(show().querySelector('figure')).toBeNull();
    expect(seen()).toEqual([]);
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
  it('should answer while the reader types, under the stories, and keep the words out of the address', () => {
    const write = vi.spyOn(window.history, 'replaceState');
    const push = vi.spyOn(window.history, 'pushState');
    render(start());
    type('gold');
    expect(cards()[0].textContent).toMatch(/^Interactive timelineGold/);
    // The field must not jump away under the finger: what stands above it stays.
    expect(show()).toBeTruthy();
    expect(document.getElementById('stories')).toBeNull();
    expect(kept()).toBeUndefined();
    wait(500);
    expect(kept()).toBe('q=gold');
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(document.activeElement).toBe(field());
    expect(document.getElementById('stories')).toBeTruthy();
    wait(500);
    expect(kept()).toBe('');
    expect(push).not.toHaveBeenCalled();
    // Google Analytics reports every call that changes the address.
    expect(write.mock.calls.filter(([, , url]) => url !== undefined)).toEqual([]);
    expect(window.location.href).toMatch(/\/en\/learn$/);
  });

  it('should move a question out of the address, and leave the rest of it', () => {
    visit('?utm_source=x&q=gold&topic=&page=1#tools');
    render(start());
    expect(field().value).toBe('gold');
    expect(results()).toBeTruthy();
    expect(kept()).toBe('q=gold');
    expect(window.location.search + window.location.hash).toBe('?utm_source=x#tools');
  });

  it('should bring the question back with the page, and follow Back', () => {
    window.history.replaceState({ learnQuestion: 'q=gold', __NA: true }, '', '/en/learn');
    render(start());
    expect(field().value).toBe('gold');
    window.history.replaceState({ learnQuestion: 'topic=debt', __NA: true }, '');
    fireEvent.popState(window);
    expect(field().value).toBe('');
    expect(screen.getByRole<HTMLSelectElement>('combobox', { name: 'Topic' }).value).toBe('debt');
  });

  it("should keep the router's own fields in the entry", () => {
    window.history.replaceState({ __NA: true, tree: 1 }, '', '/en/learn?q=gold');
    render(start());
    type('golden');
    wait(500);
    expect(window.history.state).toEqual({ __NA: true, tree: 1, learnQuestion: 'q=golden' });
  });

  it('should take over a word typed before the scripts were ready', () => {
    const box = document.body.appendChild(document.createElement('div'));
    box.innerHTML = renderToString(start());
    box.querySelector<HTMLInputElement>('input[type=search]')!.value = 'gold';
    render(start(), { container: box, hydrate: true });
    expect(cards()[0].textContent).toMatch(/^Interactive timelineGold/);
    box.remove();
  });

  it('should write before a link is followed, and never into the entry of another page', () => {
    const { unmount } = render(start());
    type('gold');
    fireEvent.click(cards()[0]);
    expect(kept()).toBe('q=gold');
    type('golden');
    // Back: the address is already the next page's while this one is still shown.
    window.history.replaceState({ __NA: true }, '', '/en/learn/stories');
    wait(500);
    fireEvent.click(cards()[0]);
    unmount();
    wait(5000);
    expect(window.history.state).toEqual({ __NA: true });
  });

  it('should keep the question after a jump inside the page, once Next knows the new entry', () => {
    render(start());
    type('gold');
    wait(500);
    window.history.pushState(null, '', '#main-content');
    fireEvent.popState(window);
    expect(field().value).toBe('gold');
    fireEvent.click(cards()[0]);
    expect(window.history.state).toBeNull();
    window.history.replaceState({ __NA: true }, '');
    wait(500);
    expect(kept()).toBe('q=gold');
  });

  it('should begin anew with a link to this page itself, not with a jump inside it', () => {
    render(
      <>
        {start()}
        <a href="/en/learn">Learn</a>
        <a href="#tools">Tools</a>
      </>
    );
    type('gold');
    fireEvent.click(screen.getByRole('link', { name: 'Tools' }));
    expect(field().value).toBe('gold');
    fireEvent.click(screen.getByRole('link', { name: 'Learn' }));
    expect(field().value).toBe('');
  });

  it('should keep the words when a topic is chosen, and begin with the first page after every change', () => {
    visit('?q=interest&page=2');
    render(start(featured, many));
    const topic = screen.getByRole<HTMLSelectElement>('combobox', { name: 'Topic' });
    expect(within(results()).getByText('Page 2 of 2')).toBeTruthy();
    type('interes');
    expect(within(results()).getByText('Page 1 of 2')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
    fireEvent.change(topic, { target: { value: 'debt' } });
    expect([field().value, topic.value]).toEqual(['interes', 'debt']);
    expect(within(results()).getByText('Page 1 of 2')).toBeTruthy();
    expect(field().maxLength).toBe(80);
  });

  it('should be kept when the page is left at once, by a reload for example', () => {
    render(start());
    type('gold');
    fireEvent(window, new Event('pagehide'));
    expect(kept()).toBe('q=gold');
  });

  it('should say how many a topic alone brings', () => {
    render(start());
    fireEvent.change(screen.getByRole('combobox', { name: 'Topic' }), {
      target: { value: 'buying' },
    });
    wait(900);
    expect(screen.getByRole('status').textContent).toMatch(/^\d+ results?$/);
  });

  it('should lead to the results when it is sent, without loading a page', () => {
    render(start());
    type('gold');
    const sent = fireEvent.submit(screen.getByRole('search'));
    expect(sent).toBe(false);
    expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Results' }));
    expect([window.location.search, kept()]).toEqual(['', 'q=gold']);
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

  it('should turn pages, keep the question and lead to the beginning of the page', () => {
    visit('?q=interest&page=2');
    render(start(featured, many));
    expect(cards()).toHaveLength(2);
    expect(within(results()).getByText('Page 2 of 2')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Next page' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Previous page' }));
    expect(within(results()).getByText('Page 1 of 2')).toBeTruthy();
    expect(field().value).toBe('interest');
    expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Results' }));
    cleanup();
    visit('?q=interest&page=99');
    render(start(featured, many));
    expect(within(results()).getByText('Page 2 of 2')).toBeTruthy();
  });

  it('should send its page and its clearing with the form when there are no scripts', () => {
    visit('?q=interest');
    render(start(featured, many));
    const sent = (name: string) => {
      const button = screen.getByRole<HTMLButtonElement>('button', { name });
      return [button.type, button.form, button.name, button.value];
    };
    const form = screen.getByRole('search');
    expect(sent('Next page')).toEqual(['submit', form, 'page', '2']);
    expect(sent('Clear filters')).toEqual(['submit', form, 'clear', '1']);
  });

  it('should offer digital money, with Bitcoin and the stablecoins', () => {
    visit('?topic=digital');
    render(start());
    const found = within(screen.getByRole('region', { name: 'Results' })).getAllByRole('heading', {
      level: 3,
    });
    expect(found.map((h) => h.textContent)).toEqual([
      'Bitcoin: The Human Story',
      'What are stablecoins?',
    ]);
  });

  it('should pass over a topic it does not offer', () => {
    // Only a topic with two entries or more is offered.
    const alone = entries.filter((e) => e.id !== 'stablecoins');
    visit('?topic=digital');
    render(start(featured, alone));
    expect(screen.queryByRole('region', { name: 'Results' })).toBeNull();
    // Also after Back, where the form was drawn before the topic came.
    window.history.replaceState({ learnQuestion: 'topic=digital', __NA: true }, '');
    fireEvent.popState(window);
    expect(screen.queryByRole('region', { name: 'Results' })).toBeNull();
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
    ).toEqual([...Array(4).fill('Explore the timeline'), ...Array(8).fill('Read the story')]);
    expect(screen.queryByRole('search')).toBeNull();
  });
});
