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
    formatMessage: ({ id }: { id: string }) => id,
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
vi.mock('@/components/Sections/CompoundInterestCalculator', () => ({
  CompoundInterestCalculator: () => <div data-testid="calculator" />,
  CalculatorVignettes: () => null,
}));

import { LessonThreeBeat } from '../variants/LessonThreeBeat';

const talks = Object.values(LESSONS);
const track = vi.mocked(analyticsService.track);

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
    const tool =
      container.querySelector('[data-testid="calculator"]') ??
      container.querySelector('#beat3 a[href*="/tools"]');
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
      expect(link.closest('a')?.getAttribute('href')).toBe('/learn');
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
    stub.messages = Object.fromEntries(
      ['beat1.body', 'beat2.intro', 'beat2.outro', 'beat3.intro', 'beat3.wrap'].flatMap((list) =>
        [0, 1, 2, 3, 4].map((i) => [`${lesson.namespace}.${list}.${i}`, 'x'])
      )
    );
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
    if (example) expect(frames[0].closest(`#${example.beat}`)).not.toBeNull();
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
    expect(group[0].querySelector('fieldset')).toBeNull();
    expect(group[0].contains(screen.getByText('learn.redesign.reading.practice'))).toBe(false);
  });

  it('should give only the last talk the link to every tool', () => {
    render(<LessonThreeBeat lesson={lesson} enableAnalytics={false} />);
    const hub = screen.queryByText(new RegExp(`${lesson.namespace}\\.beat3\\.cta\\.toolsHub`));
    expect(Boolean(hub)).toBe(!lesson.next);
  });
});
