/**
 * The button that opens a calculator in place (gate TOOL-PANEL-1, docs #415).
 *
 * @vitest-environment happy-dom
 */
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { load, broken } = vi.hoisted(() => ({ load: vi.fn(), broken: { now: false } }));
vi.mock('@diboas/i18n/client', () => ({
  useTranslation: () => ({
    locale: 'es',
    formatMessage: ({ id }: { id: string }) => id.replace('tools-shared.contextual.', ''),
  }),
}));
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
/** happy-dom cannot replay a crash inside React; this stands for the boundary after one. */
vi.mock('@/lib/errors/SectionErrorBoundary', () => ({
  SectionErrorBoundary: ({
    children,
    fallback: Fallback,
  }: React.PropsWithChildren<{ fallback: React.ComponentType }>) =>
    broken.now ? <Fallback /> : <>{children}</>,
}));
vi.mock('../panelTools', () => ({ PANEL_TOOLS: { 'goal-savings': load } }));

import { ToolPanel } from '..';

/** Each request for the tool's code, answered when the test says so. */
let answers: { ok: () => void; fail: () => void }[];
const Tool = ({ locale }: { locale: string }) => <input aria-label={`tool ${locale}`} />;
const button = () => screen.getByRole('button', { name: 'open.goal-savings' });
const settle = (fn: () => void) => act(async () => fn());

beforeEach(() => {
  vi.useFakeTimers();
  answers = [];
  load.mockReset().mockImplementation(
    () =>
      new Promise((resolve, reject) => {
        answers.push({ ok: () => resolve(Tool), fail: () => reject(new Error('offline')) });
      })
  );
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('ToolPanel', () => {
  it('should be a link to the tool page until the scripts run, with the same words', () => {
    const html = document.createElement('div');
    html.innerHTML = renderToString(<ToolPanel tool="goal-savings" />);
    expect(html.querySelector('button')).toBeNull();
    const link = html.querySelector('a')!;
    expect(link.getAttribute('href')).toBe('/tools/goal-savings');
    expect(link.textContent).toBe('open.goal-savings');
    // A reader who already stands on it stays there when it becomes the button.
    document.body.append(html);
    link.focus();
    act(() => void hydrateRoot(html, <ToolPanel tool="goal-savings" />));
    expect(document.activeElement).toBe(button());
    expect(html.querySelector('a')).toBeNull();
    html.remove();
  });

  it('should stay closed and ask for no code', () => {
    render(<ToolPanel tool="goal-savings" />);
    expect(document.activeElement).toBe(document.body);
    expect(button().getAttribute('aria-expanded')).toBe('false');
    expect(button().hasAttribute('aria-controls')).toBe(false);
    expect(screen.queryByRole('region')).toBeNull();
    expect(load).not.toHaveBeenCalled();
  });

  it('should open in place: the button keeps the focus and names the part below it', async () => {
    const onOpen = vi.fn();
    render(<ToolPanel tool="goal-savings" onOpen={onOpen} />);
    button().focus();
    fireEvent.click(button());
    expect(document.activeElement).toBe(button());
    const region = screen.getByRole('region', { name: 'open.goal-savings' });
    expect(button().getAttribute('aria-controls')).toBe(region.id);
    expect(button().getAttribute('aria-expanded')).toBe('true');
    expect(region.textContent).toContain('lead');
    expect(screen.getByRole('status').textContent).toBe('loading');
    await settle(answers[0].ok);
    expect(screen.getByLabelText('tool es')).toBeTruthy();
    expect(screen.getByRole('status').textContent).toBe('');
    expect(document.activeElement).toBe(button());
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['open', (answer: { ok: () => void }) => answer.ok()],
    ['failed', (answer: { fail: () => void }) => answer.fail()],
  ] as const)(
    'should offer the tool page when %s, and say when the reader leaves',
    async (_, end) => {
      const onLeave = vi.fn();
      render(<ToolPanel tool="goal-savings" onLeave={onLeave} />);
      fireEvent.click(button());
      await settle(() => end(answers[0]));
      expect(screen.queryByText('loading')).toBeNull();
      const link = within(screen.getByRole('region')).getByRole('link', { name: 'fullTool' });
      expect(link.getAttribute('href')).toBe('/tools/goal-savings');
      fireEvent.click(link);
      expect(onLeave).toHaveBeenCalledTimes(1);
    }
  );

  it('should stay open when the opening click was a double click', () => {
    render(<ToolPanel tool="goal-savings" />);
    fireEvent.click(button(), { detail: 1 });
    fireEvent.click(button(), { detail: 2 });
    expect(button().getAttribute('aria-expanded')).toBe('true');
    fireEvent.click(button(), { detail: 1 });
    expect(button().getAttribute('aria-expanded')).toBe('false');
  });

  it('should say it in the language of the page when the calculator breaks', async () => {
    broken.now = true;
    render(<ToolPanel tool="goal-savings" />);
    fireEvent.click(button());
    await settle(answers[0].ok);
    expect(screen.getByRole('alert').textContent).toBe('error');
    broken.now = false;
  });

  it('should say that it did not load, and ask for the code again', async () => {
    render(<ToolPanel tool="goal-savings" />);
    fireEvent.click(button());
    await settle(answers[0].fail);
    expect(screen.getByRole('status').textContent).toBe('error');
    screen.getByRole('button', { name: 'retry' }).focus();
    fireEvent.click(screen.getByRole('button', { name: 'retry' }));
    expect(document.activeElement).toBe(button());
    expect(screen.getByRole('status').textContent).toBe('loading');
    expect(load).toHaveBeenCalledTimes(2);
    await settle(answers[1].ok);
    expect(screen.getByLabelText('tool es')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'retry' })).toBeNull();
  });

  it('should stop waiting after 15 seconds, and still welcome an answer that comes later', async () => {
    render(<ToolPanel tool="goal-savings" />);
    fireEvent.click(button());
    await settle(() => vi.advanceTimersByTime(14_999));
    expect(screen.getByRole('status').textContent).toBe('loading');
    await settle(() => vi.advanceTimersByTime(1));
    expect(screen.getByRole('status').textContent).toBe('error');
    screen.getByRole('button', { name: 'retry' }).focus();
    await settle(answers[0].ok);
    expect(screen.getByLabelText('tool es')).toBeTruthy();
    // "Try again" went away under the reader: the place is the panel's button, not the top of the page.
    expect(document.activeElement).toBe(button());
    // The time limit of an answered request is over with it.
    await settle(() => vi.advanceTimersByTime(60_000));
    expect(screen.getByLabelText('tool es')).toBeTruthy();
  });

  it('should ask for a new page when the request stays without an answer twice', async () => {
    const reload = vi.fn();
    vi.stubGlobal('location', { ...window.location, reload });
    render(<ToolPanel tool="goal-savings" />);
    fireEvent.click(button());
    await settle(() => vi.advanceTimersByTime(15_000));
    fireEvent.click(screen.getByRole('button', { name: 'retry' }));
    expect(screen.getByRole('status').textContent).toBe('loading');
    // The first request failing now is old news.
    await settle(answers[0].fail);
    expect(screen.getByRole('status').textContent).toBe('loading');
    await settle(() => vi.advanceTimersByTime(15_000));
    expect(reload).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'retry' }));
    expect(reload).toHaveBeenCalledTimes(1);
    vi.unstubAllGlobals();
  });

  it('should close from both ends, forget what was typed, and give the focus back', async () => {
    render(<ToolPanel tool="goal-savings" />);
    for (const close of ['open.goal-savings', 'close']) {
      fireEvent.click(button());
      await settle(answers.at(-1)!.ok);
      const input = screen.getByLabelText<HTMLInputElement>('tool es');
      expect(input.value).toBe('');
      fireEvent.change(input, { target: { value: '999' } });
      input.focus();
      const closer = screen.getByRole('button', { name: close });
      closer.focus();
      fireEvent.click(closer);
      expect(screen.queryByRole('region')).toBeNull();
      expect(document.activeElement).toBe(button());
      await settle(() => vi.advanceTimersByTime(400));
    }
  });

  it('should let the second click of a double click on "Close" do nothing', async () => {
    const below = vi.fn();
    render(
      <>
        <ToolPanel tool="goal-savings" />
        <button onClick={below}>next talk</button>
      </>
    );
    fireEvent.click(button());
    await settle(answers[0].ok);
    fireEvent.click(screen.getByRole('button', { name: 'close' }));
    fireEvent.click(screen.getByText('next talk'));
    expect(below).not.toHaveBeenCalled();
    await settle(() => vi.advanceTimersByTime(350));
    fireEvent.click(screen.getByText('next talk'));
    expect(below).toHaveBeenCalledTimes(1);
  });

  it('should leave nothing behind when the page goes away', async () => {
    const below = vi.fn();
    const { unmount } = render(<ToolPanel tool="goal-savings" />);
    fireEvent.click(button());
    await settle(answers[0].ok);
    fireEvent.click(screen.getByRole('button', { name: 'close' }));
    unmount();
    render(<button onClick={below}>new page</button>);
    fireEvent.click(screen.getByText('new page'));
    expect(below).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  describe('on the way back from the complete tool', () => {
    /** The button is found 900 px down; the page is moved so that it stands a third down the window. */
    const comeBack = async () => {
      cleanup();
      const scrollBy = vi.spyOn(window, 'scrollBy').mockImplementation(() => undefined);
      vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({ top: 900 } as DOMRect);
      render(<ToolPanel tool="goal-savings" />);
      await settle(() => vi.advanceTimersByTime(50));
      const moves = scrollBy.mock.calls.map(([to]) => to);
      vi.restoreAllMocks();
      return moves;
    };
    const there = { top: 900 - window.innerHeight / 3, behavior: 'instant' };
    const leaveFor = (inside?: 'dialog') => {
      cleanup();
      history.replaceState({ __NA: true }, '');
      render(
        <div role={inside}>
          <ToolPanel tool="goal-savings" />
        </div>
      );
      fireEvent.click(button());
      fireEvent.click(screen.getByRole('link', { name: 'fullTool' }));
    };
    afterEach(() => history.replaceState(null, ''));

    it('should put the button in sight, once, also after the browser moved the page itself', async () => {
      leaveFor();
      expect(history.state).toMatchObject({ __NA: true });
      expect(await comeBack()).toEqual([there, there]);
      expect(await comeBack()).toEqual([]);
    });

    it('should not move a page the reader did not leave there', async () => {
      leaveFor();
      history.replaceState({ __NA: true }, '');
      expect(await comeBack()).toEqual([]);
    });

    it('should leave a story window alone, which keeps its own place', async () => {
      leaveFor('dialog');
      expect(await comeBack()).toEqual([]);
    });
  });
});
