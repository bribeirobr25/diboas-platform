/**
 * The end row of a talk or story (docs #456): back on the left, on on the right, each link named by its own label and
 * where it leads; the two stack when larger letters no longer fit them; nothing of it on paper.
 *
 * @vitest-environment happy-dom
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/components/UI/LocaleLink', () => ({
  LocaleLink: ({ href, children, ...rest }: React.ComponentProps<'a'> & { prefetch?: boolean }) => (
    <a href={href} aria-label={rest['aria-label']} className={rest.className}>
      {children}
    </a>
  ),
}));

import { PairedNav } from '../PairedNav';

afterEach(cleanup);
const css = readFileSync(path.resolve(__dirname, '../PairedNav.module.css'), 'utf8');

describe('PairedNav', () => {
  it('should lead back on the left and on on the right, each named "label: title"', () => {
    render(
      <PairedNav
        label="Talks"
        left={{ href: '/learn/a', label: 'Previous talk', title: 'Talk A' }}
        right={{ href: '/learn/c', label: 'Next talk', title: 'Talk C' }}
      />
    );
    const links = screen.getAllByRole('link');
    expect(
      links.map((a) => [a.getAttribute('href'), a.getAttribute('aria-label'), a.textContent])
    ).toEqual([
      ['/learn/a', 'Previous talk: Talk A', 'Previous talk'],
      ['/learn/c', 'Next talk: Talk C', 'Next talk'],
    ]);
    expect(screen.getByRole('navigation', { name: 'Talks' })).toBeTruthy();
    // No text hidden inside the link: it would be read with a stray space before the colon.
    expect(document.querySelector('nav .sr-only')).toBeNull();
  });

  it('should leave a link without a title its visible label as its name', () => {
    render(
      <PairedNav
        label="Talks"
        left={{ href: '/learn/conversations', label: 'All talks' }}
        right={{ href: '/learn/b', label: 'Next talk', title: 'Talk B' }}
      />
    );
    expect(screen.getAllByRole('link')[0].hasAttribute('aria-label')).toBe(false);
  });

  it('should stack the two links when larger letters no longer fit them, by a width in em', () => {
    expect(css).toMatch(
      /\.nav \{[^}]*grid-template-columns: repeat\(auto-fit, minmax\(min\(100%, [\d.]+em\), 1fr\)\);/
    );
    expect(css).toMatch(/\.label \{[^}]*overflow-wrap: anywhere;/);
  });

  it('should not be printed', () => {
    expect(css.slice(css.indexOf('@media print'))).toMatch(/\.nav \{\s*display: none;/);
  });
});
