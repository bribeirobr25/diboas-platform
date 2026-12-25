/**
 * The talk page's order and its always-present parts (docs #393), for all seven talks.
 *
 * @vitest-environment happy-dom
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { analyticsService } from '@/lib/analytics';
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
  }: React.PropsWithChildren<{ href: string; onClick?: () => void }>) => (
    <a href={href} onClick={onClick}>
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

import { LessonThreeBeat } from '../variants/LessonThreeBeat';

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
const paragraphs = (namespace: string) =>
  ['beat1.body', 'beat2.intro', 'beat2.outro', 'beat3.intro', 'beat3.wrap'].flatMap((list) =>
    [0, 1, 2, 3, 4].map((i) => `${namespace}.${list}.${i}`)
  );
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
    // Before the tool, not after it.
    const tool = container.querySelector(TOOL);
    expect(tool).not.toBeNull();
    expect(
      line[0].compareDocumentPosition(tool as Element) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
  });

  it('should keep the quiz, sources and ending outside the tool part, in that order', () => {
    const { container } = render(<LessonThreeBeat lesson={lesson} enableAnalytics={false} />);
    const beat3 = container.querySelector('#beat3') as Element;
    const quiz = container.querySelector('fieldset') as Element;
    const sources = screen.getByText('learn.redesign.reading.sources');
    const explore = screen.getByText(
      lesson.id === 'putting-it-together'
        ? 'learn-putting-it-together.beat3.closingTitle'
        : 'learn.redesign.reading.explore'
    );
    const button = screen.getByText(`${lesson.namespace}.beat3.cta.primary`);
    const nav = container.querySelector('nav[aria-label="learn.talkNav.label"]') as Element;
    const practice = screen.getByText('learn.redesign.reading.practice');
    const back = screen.getAllByText('learn.redesign.reading.back')[1];
    // The optional Practice link is the last thing (docs #413).
    const order = [beat3, quiz, sources, explore, button, nav, back, practice];
    for (const el of order.slice(1)) expect(beat3.contains(el)).toBe(false);
    for (let i = 1; i < order.length; i += 1)
      expect(
        order[i - 1].compareDocumentPosition(order[i]) & Node.DOCUMENT_POSITION_FOLLOWING
      ).toBeTruthy();
    const urls = [...container.querySelectorAll('a[hreflang="en"]')].map((a) =>
      a.getAttribute('href')
    );
    expect(urls).toEqual(lesson.sources.map((id) => LESSON_SOURCES[id]));
  });

  it('should offer the way back at the top and the end, telling the two apart', () => {
    render(<LessonThreeBeat lesson={lesson} />);
    const links = screen.getAllByText('learn.redesign.reading.back');
    expect(links).toHaveLength(2);
    for (const link of links) {
      expect(link.closest('a')?.getAttribute('href')).toBe('/learn/conversations');
      fireEvent.click(link);
    }
    const sent = track.mock.calls
      .map(([event]) => event.parameters)
      .filter((p) => p?.target === 'all-talks')
      .map((p) => p?.position);
    expect(sent).toEqual(['top', 'end']);
  });

  it('should say beside the Practice link that it uses play money', () => {
    render(<LessonThreeBeat lesson={lesson} enableAnalytics={false} />);
    const link = screen.getByText('learn.redesign.reading.practice');
    expect(link.nextElementSibling?.textContent).toBe('learn.redesign.reading.practiceNote');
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
    const ids = paragraphs(lesson.namespace);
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

  it('should lead the end button to the part that holds the tool', () => {
    const { container } = render(<LessonThreeBeat lesson={lesson} enableAnalytics={false} />);
    const target = screen
      .getByText(`${lesson.namespace}.beat3.cta.primary`)
      .closest('a')
      ?.getAttribute('href');
    expect(target).toMatch(/^#/);
    expect(container.querySelector(target as string)?.contains(container.querySelector(TOOL))).toBe(
      true
    );
  });

  it('should open its calculator in place, count that once, and count leaving for the tool page', async () => {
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
  });

  it('should lead back to the talk before and on to the talk after', () => {
    const { container } = render(<LessonThreeBeat lesson={lesson} />);
    const at = SERIES.indexOf(lesson.slug);
    const links = [...container.querySelectorAll('nav[aria-label="learn.talkNav.label"] a')];
    const expected = [SERIES[at - 1], SERIES[at + 1]].flatMap((s) => (s ? [`/learn/${s}`] : []));
    if (at === SERIES.length - 1) expected.push('/tools');
    expect(links.map((a) => a.getAttribute('href'))).toEqual(expected);
    track.mockClear();
    for (const link of links) fireEvent.click(link);
    expect(track.mock.calls.map(([event]) => event.parameters?.target)).toEqual([
      ...(at > 0 ? ['prev-talk'] : []),
      at === SERIES.length - 1 ? 'tools' : 'next-talk',
    ]);
  });

  it('should watch the block with the end button, after the quiz and sources, for "finished"', () => {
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
    render(<LessonThreeBeat lesson={lesson} />);
    const button = screen.getByText(`${lesson.namespace}.beat3.cta.primary`).closest('a');
    // The link watches itself for prefetching; the page watches the block around it.
    const group = watched.filter((el) => el !== button && el.contains(button));
    expect(group).toHaveLength(1);
    expect(group[0].querySelector('fieldset, nav')).toBeNull();
    expect(group[0].contains(screen.getByText('learn.redesign.reading.practice'))).toBe(false);
  });

  it('should give only the last talk the link to every tool', () => {
    render(<LessonThreeBeat lesson={lesson} enableAnalytics={false} />);
    const hub = screen.queryByText(new RegExp(`${lesson.namespace}\\.beat3\\.cta\\.toolsHub`));
    expect(Boolean(hub)).toBe(!lesson.next);
  });
});
