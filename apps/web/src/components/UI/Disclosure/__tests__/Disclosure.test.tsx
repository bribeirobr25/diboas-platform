/**
 * The closed part of a talk or story (docs #456): it opens for an address that points inside it, in every browser, and
 * a malformed address never breaks the page.
 *
 * @vitest-environment happy-dom
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Disclosure } from '../Disclosure';

const box = (container: HTMLElement) => container.querySelector('details') as HTMLDetailsElement;
const part = () => (
  <Disclosure id="sources-title" title="Sources">
    <p id="source-2" tabIndex={-1}>
      A source
    </p>
  </Disclosure>
);
const go = (hash: string) => {
  window.history.replaceState(null, '', `/en/learn/x${hash}`);
  window.dispatchEvent(new HashChangeEvent('hashchange'));
};

afterEach(() => {
  cleanup();
  window.history.replaceState(null, '', '/');
  vi.restoreAllMocks();
});

describe('Disclosure', () => {
  it('should be closed at first, its heading inside the summary', () => {
    const { container } = render(part());
    expect(box(container).open).toBe(false);
    expect(container.querySelector('summary > h2#sources-title')?.textContent).toBe('Sources');
  });

  it('should open when the page is opened at an address inside it, and move the focus there', () => {
    window.history.replaceState(null, '', '/en/learn/x#source-2');
    const { container } = render(part());
    expect(box(container).open).toBe(true);
    expect(document.activeElement?.id).toBe('source-2');
  });

  it('should open when the address changes to something inside it, and not for anything else', () => {
    const { container } = render(part());
    act(() => go('#elsewhere'));
    expect(box(container).open).toBe(false);
    act(() => go('#source-2'));
    expect(box(container).open).toBe(true);
  });

  it.each(['#%', '#100%', '#%E0%A4%A', '#%25%'])(
    'should keep the page whole for the malformed address %s',
    (hash) => {
      window.history.replaceState(null, '', `/en/learn/x${hash}`);
      const { container } = render(part());
      expect(box(container).open).toBe(false);
      expect(() => act(() => go(hash))).not.toThrow();
      expect(container.querySelector('p')?.textContent).toBe('A source');
    }
  );

  it('should stop listening when it leaves the page', () => {
    const add = vi.spyOn(window, 'addEventListener');
    const remove = vi.spyOn(window, 'removeEventListener');
    const { unmount } = render(part());
    const listener = add.mock.calls.find(([type]) => type === 'hashchange')?.[1];
    expect(listener).toBeTypeOf('function');
    unmount();
    expect(remove).toHaveBeenCalledWith('hashchange', listener);
  });

  it('should print what it holds, also when closed', () => {
    const css = readFileSync(path.resolve(__dirname, '../Disclosure.module.css'), 'utf8');
    const print = css.slice(css.indexOf('@media print'));
    expect(print).toMatch(/\.box::details-content \{[^}]*display: block;/);
  });
});
