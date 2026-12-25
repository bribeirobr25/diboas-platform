/**
 * The button that opens a calculator in place (gate TOOL-PANEL-1, docs #415).
 *
 * @vitest-environment happy-dom
 */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { load } = vi.hoisted(() => ({ load: vi.fn() }));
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
  it('should stay closed, ask for no code, and lead to the tool page without scripts', () => {
    const { container } = render(<ToolPanel tool="goal-savings" />);
    expect(button().getAttribute('aria-expanded')).toBe('false');
    expect(button().hasAttribute('aria-controls')).toBe(false);
    // Hidden by the site's own rule for controls that do nothing without scripts.
    expect(button().className).toContain('needs-scripts');
    expect(container.querySelector('noscript')).not.toBeNull();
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

  it('should always offer the tool page in the open panel, and say when the reader leaves', async () => {
    const onLeave = vi.fn();
    render(<ToolPanel tool="goal-savings" onLeave={onLeave} />);
    fireEvent.click(button());
    for (const answer of ['ok', 'fail'] as const) {
      const link = screen.getAllByRole('link', { name: 'fullTool' }).at(-1) as HTMLElement;
      expect(link.getAttribute('href'), answer).toBe('/tools/goal-savings');
      fireEvent.click(link);
    }
    expect(onLeave).toHaveBeenCalledTimes(2);
  });

  it('should say that it did not load, and ask for the code again', async () => {
    render(<ToolPanel tool="goal-savings" />);
    fireEvent.click(button());
    await settle(answers[0].fail);
    expect(screen.getByRole('status').textContent).toBe('error');
    fireEvent.click(screen.getByRole('button', { name: 'retry' }));
    expect(screen.getByRole('status').textContent).toBe('loading');
    expect(load).toHaveBeenCalledTimes(2);
    await settle(answers[1].ok);
    expect(screen.getByLabelText('tool es')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'retry' })).toBeNull();
  });

  it('should stop waiting after 15 seconds, and ignore an answer that comes later', async () => {
    render(<ToolPanel tool="goal-savings" />);
    fireEvent.click(button());
    await settle(() => vi.advanceTimersByTime(14_999));
    expect(screen.getByRole('status').textContent).toBe('loading');
    await settle(() => vi.advanceTimersByTime(1));
    expect(screen.getByRole('status').textContent).toBe('error');
    fireEvent.click(screen.getByRole('button', { name: 'retry' }));
    await settle(answers[0].fail);
    expect(screen.getByRole('status').textContent).toBe('loading');
    await settle(answers[1].ok);
    // The time limit of an answered request is over with it.
    await settle(() => vi.advanceTimersByTime(60_000));
    expect(screen.getByLabelText('tool es')).toBeTruthy();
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
});
