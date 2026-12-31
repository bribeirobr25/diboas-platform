/**
 * The talk page's order and its always-present parts (docs #393), for all seven talks.
 *
 * @vitest-environment happy-dom
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { analyticsService } from '@/lib/analytics';
import { PRACTICE_APP_URL } from '@/config/practiceApp';
import { LESSONS, LESSON_SOURCES } from '@/lib/learn';

const { stub } = vi.hoisted(() => ({ stub: { messages: {} as Record<string, string> } }));
vi.mock('@diboas/i18n/client', () => ({
  useTranslation: () => ({
    locale: 'en',
    messages: stub.messages,
    // The id, except for a text written with marks.
    formatMessage: ({ id }: { id: string }) =>
      stub.messages[id]?.includes('*') ? stub.messages[id] : id,
  }),
}));
vi.mock('@/lib/analytics', () => ({ analyticsService: { track: vi.fn() } }));
vi.mock('@/components/UI/LocaleLink', () => ({
  LocaleLink: ({
    href,
    children,
    onClick,
    prefetch,
    'aria-label': name,
  }: React.PropsWithChildren<{
    href: string;
    onClick?: () => void;
    prefetch?: boolean;
    'aria-label'?: string;
  }>) => (
    <a href={href} onClick={onClick} aria-label={name} data-prefetch={String(prefetch)}>
      {children}
    </a>
  ),
}));
vi.mock(
  '@/components/Sections/CompoundInterestCalculator/variants/CalculatorDefault/CalculatorVignettes',
  () => ({ CalculatorVignettes: () => null })
);
vi.mock('@/components/Sections/MoneyJobsCalculator/MoneyJobsContextual', () => ({
  MoneyJobsContextual: () => <div data-testid="calculator" />,
}));
vi.mock('@/components/Sections/CompoundInterestCalculator', () => ({
  CompoundInterestCalculator: () => <div data-testid="calculator" />,
}));
vi.mock('@/components/Sections/PaymentPathsCalculator', () => ({
  PaymentPathsCalculator: () => <div data-testid="calculator" />,
}));

import { LessonThreeBeat } from '../variants/LessonThreeBeat';
import { beat3LinkTool, beat3Panel, hasBeat3Tool } from '@/lib/learn/beat3Tool';

const talks = Object.values(LESSONS);
/** The order of the series, written out. */
const SERIES = [
  'compound-interest',
  'money-objective',
  'pay-yourself-first',
  'ten-percent',
  'seventy-percent',
  'clearing-debt',
  'putting-it-together',
];
/** The two extra talks (docs #465), by hand: A leads on to B, B back to A; never on the series. */
const EXTRA_ROW: Record<string, [prev: string | null, next: string | null]> = {
  'where-saving-can-come-from': [null, 'saving-at-your-pace'],
  'saving-at-your-pace': ['where-saving-can-come-from', null],
  // The second pair (docs #482): C leads on to D, D back to C; never across to A or B.
  'received-money': [null, 'money-paths'],
  'money-paths': ['received-money', null],
};
/** A talk's neighbours: the series for the seven, the pair for the extra two. */
const row = (slug: string): [string | null, string | null] => {
  if (EXTRA_ROW[slug]) return EXTRA_ROW[slug];
  const at = SERIES.indexOf(slug);
  return [at > 0 ? SERIES[at - 1] : null, at < SERIES.length - 1 ? SERIES[at + 1] : null];
};
/** Without a tool (plan L30), Beat 3 shows `introNoTool` instead of `intro`. */
const paragraphs = (namespace: string, withTool = true) =>
  [
    'beat1.body',
    'beat2.intro',
    'beat2.outro',
    withTool ? 'beat3.intro' : 'beat3.introNoTool',
    'beat3.wrap',
  ].flatMap((list) => [0, 1, 2, 3, 4].map((i) => `${namespace}.${list}.${i}`));
const track = vi.mocked(analyticsService.track);
/** The button that opens the calculator. */
const TOOL = '#beat3 button[aria-expanded]';
/** By hand: the calculator that opens inside a talk, and its page (docs #415). */
const PANELS: Record<string, [button: string, href: string]> = {
  'compound-interest': ['compound-lesson', '/tools/compound-interest'],
  'money-objective': ['goal-savings', '/tools/goal-savings'],
  'pay-yourself-first': ['money-jobs', '/tools/money-jobs'],
  'ten-percent': ['compound-interest', '/tools/compound-interest'],
  'seventy-percent': ['money-jobs', '/tools/money-jobs'],
  // The talk about debt calls it a budget example (docs #415).
  'clearing-debt': ['budget-example', '/tools/money-jobs'],
  'putting-it-together': ['money-jobs', '/tools/money-jobs'],
  'where-saving-can-come-from': ['money-jobs', '/tools/money-jobs'],
  'saving-at-your-pace': ['goal-savings', '/tools/goal-savings'],
  // Talk D opens calculator 12 (plan L29 B3).
  'money-paths': ['payment-paths', '/tools/payment-paths'],
};

describe.each(talks.map((t) => [t.id, t] as const))('talk page · %s', (_id, lesson) => {
  beforeEach(() => {
    track.mockClear();
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        observe() {}
        disconnect() {}
        unobserve() {}
      }
    );
  });

  it('should show the shared disclosure once, inside the part that holds the tool', () => {
    const { container } = render(<LessonThreeBeat lesson={lesson} enableAnalytics={false} />);
    const line = screen.getAllByText('learn.redesign.reading.disclosure');
    expect(line).toHaveLength(1);
    expect(container.querySelector('#beat3')?.contains(line[0])).toBe(true);
    // Before the tool, not after it: the panel's button, or the link to the tool page (plan L30).
    if (!hasBeat3Tool(lesson)) return;
    const tool = container.querySelector(beat3Panel(lesson) ? TOOL : '#beat3 a[href^="/tools/"]');
    expect(tool).not.toBeNull();
    expect(
      line[0].compareDocumentPosition(tool as Element) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
  });

  it('should fold quiz, share and sources outside the tool part, closed, then end with one row (docs #456 LUX-04)', () => {
    const { container } = render(<LessonThreeBeat lesson={lesson} enableAnalytics={false} />);
    const beat3 = container.querySelector('#beat3') as Element;
    const folds = [...container.querySelectorAll('details')];
    expect(folds.map((d) => d.querySelector('summary h2')?.textContent)).toEqual([
      'learn.quiz.title',
      'learn.talkNav.share',
      'learn.redesign.reading.sources',
    ]);
    for (const fold of folds) expect(fold.open).toBe(false);
    const nav = container.querySelector('nav[aria-label="learn.talkNav.label"]') as Element;
    const order = [beat3, ...folds, nav];
    for (const el of order.slice(1)) expect(beat3.contains(el)).toBe(false);
    for (let i = 1; i < order.length; i += 1)
      expect(
        order[i - 1].compareDocumentPosition(order[i]) & Node.DOCUMENT_POSITION_FOLLOWING
      ).toBeTruthy();
    expect(nav.nextElementSibling).toBeNull();
    const urls = [...container.querySelectorAll('a[hreflang="en"]')].map((a) =>
      a.getAttribute('href')
    );
    expect(urls).toEqual(lesson.sources.map((id) => LESSON_SOURCES[id]));
  });
  it('should offer the way back at the top, and at the end where a neighbour is missing', () => {
    render(<LessonThreeBeat lesson={lesson} />);
    const top = screen.getAllByText('learn.redesign.reading.back');
    expect(top).toHaveLength(1);
    expect(top[0].closest('a')?.getAttribute('href')).toBe('/learn/conversations');
    fireEvent.click(top[0]);
    const end = screen.queryAllByText('learn.talkNav.all');
    const [before, after] = row(lesson.slug);
    expect(end).toHaveLength(before && after ? 0 : 1);
    for (const link of end) {
      expect(link.closest('a')?.getAttribute('href')).toBe('/learn/conversations');
      fireEvent.click(link);
    }
    const sent = track.mock.calls
      .map(([event]) => event.parameters)
      .filter((p) => p?.target === 'all-talks')
      .map((p) => p?.position);
    expect(sent).toEqual(['top', ...end.map(() => 'end')]);
  });
  it('should offer no Practice promotion at the end of a talk (founder 2026-12-29)', () => {
    const { container } = render(<LessonThreeBeat lesson={lesson} enableAnalytics={false} />);
    expect([...container.querySelectorAll('a')].map((a) => a.getAttribute('href'))).not.toContain(
      PRACTICE_APP_URL
    );
  });
  it('should frame only the paragraph the registry names as the worked example', () => {
    // Five paragraphs in every list, so a wrong list or index shows.
    stub.messages = Object.fromEntries(paragraphs(lesson.namespace).map((id) => [id, 'x']));
    const { container } = render(<LessonThreeBeat lesson={lesson} enableAnalytics={false} />);
    stub.messages = {};
    const { example } = lesson.blocks;
    const frames = [...container.querySelectorAll('[data-lesson-example]')];
    expect(frames.map((f) => [...f.querySelectorAll('p')].map((p) => p.textContent))).toEqual(
      example
        ? [
            [
              'learn.redesign.reading.exampleCaption',
              `${lesson.namespace}.${example.beat}.${example.list}.${example.index}`,
            ],
          ]
        : []
    );
    if (!example) return;
    expect(frames[0].closest(`#${example.beat}`)).not.toBeNull();
    // Named by its caption, so a screen reader says where the example begins and ends.
    expect(screen.getByRole('group', { name: 'learn.redesign.reading.exampleCaption' })).toBe(
      frames[0]
    );
  });

  it('should show every paragraph once, in order, with bold words and without raw marks', () => {
    const ids = paragraphs(lesson.namespace, hasBeat3Tool(lesson));
    stub.messages = Object.fromEntries(ids.map((id) => [id, 'x']));
    const plain = render(<LessonThreeBeat lesson={lesson} enableAnalytics={false} />);
    const shown = [...plain.container.querySelectorAll('p')].map((p) => p.textContent ?? '');
    expect(shown.filter((text) => ids.includes(text))).toEqual(ids);
    plain.unmount();

    stub.messages = Object.fromEntries(
      ids.map((id) => [id, '**faltam R$ 400** <i>no tag</i> 50 €'])
    );
    const { container } = render(<LessonThreeBeat lesson={lesson} enableAnalytics={false} />);
    stub.messages = {};
    const marked = [...container.querySelectorAll('p')].filter((p) =>
      p.textContent?.includes('no tag')
    );
    expect(marked.map((p) => p.innerHTML)).toEqual(
      ids.map(() => '<strong>faltam R$&nbsp;400</strong> &lt;i&gt;no tag&lt;/i&gt; 50&nbsp;€')
    );
  });

  it.runIf(beat3Panel(lesson))(
    'should open its calculator in place, count that once, and count leaving for the tool page',
    async () => {
      const { container } = render(<LessonThreeBeat lesson={lesson} />);
      const button = container.querySelector('#beat3 button[aria-expanded]');
      const [name, href] = PANELS[lesson.id];
      expect(button?.textContent).toBe(`tools-shared.contextual.open.${name}`);
      expect(screen.queryByTestId('calculator')).toBeNull();
      track.mockClear();
      fireEvent.click(button as Element);
      await screen.findByTestId('calculator');
      fireEvent.click(button as Element);
      fireEvent.click(button as Element);
      const leave = await screen.findByText('tools-shared.contextual.fullTool');
      expect(leave.getAttribute('href')).toBe(href);
      fireEvent.click(leave);
      const tool = href.replace('/tools/', '');
      expect(
        track.mock.calls.map(([event]) => [
          event.name,
          event.parameters?.lessonId,
          event.parameters?.tool,
          event.parameters?.inline,
        ])
      ).toEqual([
        ['learn_tool_deeplink_clicked', lesson.id, tool, true],
        ['learn_tool_deeplink_clicked', lesson.id, tool, undefined],
      ]);
    }
  );

  it('should show a quiet related link to calculator 12 in Talk 6 only, counted as leaving for it', () => {
    render(<LessonThreeBeat lesson={lesson} />);
    const related = screen.queryByText(`${lesson.namespace}.beat3.relatedToolLink`);
    if (lesson.blocks.relatedTool === undefined) {
      expect(related).toBeNull();
      return;
    }
    expect(lesson.id).toBe('clearing-debt');
    const link = related!.closest('a')!;
    expect(link.getAttribute('href')).toBe('/tools/payment-paths');
    expect(link.getAttribute('data-prefetch') ?? 'false').toBe('false');
    track.mockClear();
    fireEvent.click(link);
    // Counted for calculator 12, not for Talk 6's own budget panel (B3 audit).
    expect(
      track.mock.calls.map(([e]) => [e.name, e.parameters?.tool, e.parameters?.inline])
    ).toEqual([['learn_tool_deeplink_clicked', 'payment-paths', undefined]]);
  });

  it('should show the paper fallback, not the tool sentence, if the talk had no tool (no talk does today)', () => {
    // No talk is 'none' since talk D opened calculator 12 (plan L29 B3): the path is pinned on a copy of each talk.
    const without = {
      ...lesson,
      blocks: { ...lesson.blocks, beat3Tool: 'none' as const, relatedTool: undefined },
    };
    const fallback = paragraphs(lesson.namespace, false);
    stub.messages = Object.fromEntries(
      [...fallback, ...paragraphs(lesson.namespace, true)].map((id) => [id, 'x'])
    );
    const { container } = render(<LessonThreeBeat lesson={without} enableAnalytics={false} />);
    stub.messages = {};
    const shown = [...container.querySelectorAll('p')].map((p) => p.textContent ?? '');
    expect(shown.filter((text) => fallback.includes(text))).toEqual(fallback);
    expect(shown.filter((text) => text.includes('.beat3.intro.'))).toEqual([]);
    expect(container.querySelector(TOOL)).toBeNull();
    expect(container.querySelector('#beat3 a[href^="/tools/"]')).toBeNull();
  });

  it.runIf(beat3LinkTool(lesson))(
    'should link quietly to its live tool page instead of a panel, and count leaving for it',
    () => {
      const { container } = render(<LessonThreeBeat lesson={lesson} />);
      expect(container.querySelector(TOOL)).toBeNull();
      const link = container.querySelector('#beat3 a[href^="/tools/"]');
      expect(link?.getAttribute('href')).toBe(`/tools/${beat3LinkTool(lesson)}`);
      expect(link?.textContent).toBe(`${lesson.namespace}.beat3.toolLink`);
      // A secondary link does not preload its page (implementation-notes: prefetch hygiene; audit of #1207).
      expect(link?.getAttribute('data-prefetch')).toBe('false');
      track.mockClear();
      fireEvent.click(link as Element);
      expect(
        track.mock.calls.map(([e]) => [e.name, e.parameters?.tool, e.parameters?.inline])
      ).toEqual([['learn_tool_deeplink_clicked', beat3LinkTool(lesson), undefined]]);
    }
  );

  it.runIf(!hasBeat3Tool(lesson))(
    'should offer no tool while its tool is not live, and keep the tagline and the question',
    () => {
      const { container } = render(<LessonThreeBeat lesson={lesson} enableAnalytics={false} />);
      expect(container.querySelector(TOOL)).toBeNull();
      expect(container.querySelector('#beat3 a[href^="/tools/"]')).toBeNull();
      const text = container.querySelector('#beat3')?.textContent ?? '';
      expect(text).toContain(`${lesson.namespace}.beat3.toolTagline`);
      expect(text).toContain(`${lesson.namespace}.beat3.afterTool`);
    }
  );

  it('should lead back to the talk before and on to the talk after, in one row, naming them for the ear', () => {
    const { container } = render(<LessonThreeBeat lesson={lesson} />);
    const [before, after] = row(lesson.slug);
    const links = [...container.querySelectorAll('nav[aria-label="learn.talkNav.label"] a')];
    expect(links.map((a) => a.getAttribute('href'))).toEqual([
      before ? `/learn/${before}` : '/learn/conversations',
      after ? `/learn/${after}` : '/learn/conversations',
    ]);
    // Each named with its own label and the exact neighbour's title; "All talks" needs no title.
    const idOf = (slug: string) => talks.find((t) => t.slug === slug)!.id;
    expect(links.map((a) => a.getAttribute('aria-label'))).toEqual([
      before ? `learn.talkNav.previous: learn.arc.${idOf(before)}.title` : null,
      after ? `learn.talkNav.next: learn.arc.${idOf(after)}.title` : null,
    ]);
    track.mockClear();
    for (const link of links) fireEvent.click(link);
    expect(track.mock.calls.map(([event]) => event.parameters?.target)).toEqual([
      before ? 'prev-talk' : 'all-talks',
      after ? 'next-talk' : 'all-talks',
    ]);
  });
  it('should watch the row back and on, after the folded parts, for "finished"', () => {
    const watched: Element[] = [];
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        observe(el: Element) {
          watched.push(el);
        }
        disconnect() {}
        unobserve() {}
      }
    );
    const { container } = render(<LessonThreeBeat lesson={lesson} />);
    const nav = container.querySelector('nav[aria-label="learn.talkNav.label"]') as Element;
    const group = watched.filter((el) => el.contains(nav) && el !== nav && el.tagName === 'DIV');
    expect(group).toHaveLength(1);
    expect(group[0].querySelector('details, fieldset')).toBeNull();
  });

  it('should count "finished" once, when the row comes into view, however often it is seen', () => {
    let seen: ((entries: Partial<IntersectionObserverEntry>[]) => void) | undefined;
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(callback: (entries: Partial<IntersectionObserverEntry>[]) => void) {
          seen = callback;
        }
        observe() {}
        disconnect() {}
        unobserve() {}
      }
    );
    render(<LessonThreeBeat lesson={lesson} />);
    track.mockClear();
    seen!([{ isIntersecting: false }]);
    expect(track).not.toHaveBeenCalled();
    seen!([{ isIntersecting: true }]);
    seen!([{ isIntersecting: true }]);
    expect(track.mock.calls.map(([e]) => [e.name, e.parameters?.lessonId])).toEqual([
      ['learn_lesson_completed', lesson.id],
    ]);
  });
});

describe('the extra talks (docs #465)', () => {
  it('should carry the extra badge, never a number, and the seven keep theirs', () => {
    for (const lesson of talks) {
      const { container, unmount } = render(
        <LessonThreeBeat lesson={lesson} enableAnalytics={false} />
      );
      const text = container.textContent ?? '';
      if (lesson.kind === 'extra') {
        expect(text, lesson.id).toContain('learn.arc.extraBadge');
        expect(text, lesson.id).not.toContain('learn.arc.badge');
      } else expect(text, lesson.id).not.toContain('learn.arc.extraBadge');
      unmount();
    }
  });

  it('should show "All talks" once, not twice, when an extra talk has no live partner', () => {
    const alone = { ...talks.find((t) => t.id === 'where-saving-can-come-from')!, pair: undefined };
    const { container } = render(<LessonThreeBeat lesson={alone} enableAnalytics={false} />);
    const links = [...container.querySelectorAll('nav[aria-label="learn.talkNav.label"] a')];
    expect(links.map((a) => a.getAttribute('href'))).toEqual(['/learn/conversations']);
  });
});

describe('the link to a free resource (plan L34 §9.3, docs #482)', () => {
  const PATH = '/tools/resources/one-amount-different-paths';
  const withResource = talks.filter((t) => t.blocks.resource);

  it('should name the third workbook in talks C and D only', () => {
    expect(withResource.map((t) => [t.id, t.blocks.resource])).toEqual([
      ['received-money', 'one-amount-different-paths'],
      ['money-paths', 'one-amount-different-paths'],
    ]);
  });

  it.each(withResource.map((t) => [t.id, t] as const))(
    'should link quietly to it after the closing paragraphs in %s, with no event and no preload',
    (_id, lesson) => {
      const { container } = render(<LessonThreeBeat lesson={lesson} resourceHref={PATH} />);
      const link = container.querySelector(`#beat3 a[href="${PATH}"]`);
      expect(link?.textContent).toBe(`${lesson.namespace}.beat3.resourceLink`);
      expect(link?.getAttribute('data-prefetch')).toBe('false');
      // After the wrap: the last link of Beat 3's text.
      const beat3Links = [...container.querySelectorAll('#beat3 a')];
      expect(beat3Links.at(-1)).toBe(link);
      vi.mocked(analyticsService.track).mockClear();
      fireEvent.click(link as Element);
      expect(vi.mocked(analyticsService.track)).not.toHaveBeenCalled();
    }
  );

  it('should render no link when the page resolved none', () => {
    const lesson = withResource[0];
    const { container } = render(<LessonThreeBeat lesson={lesson} resourceHref={null} />);
    expect(container.querySelector('#beat3 a[href*="/tools/resources/"]')).toBeNull();
  });
});
