/**
 * The workbook's download link: a plain link that also reports the press, with nothing about the reader.
 *
 * @vitest-environment happy-dom
 */
import { expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';

const track = vi.hoisted(() => vi.fn());
vi.mock('@/lib/analytics', () => ({ analyticsService: { track } }));

import { DownloadLink } from '../DownloadLink';

it('should be a download link and report resource, file language and variant when pressed', () => {
  render(
    <DownloadLink
      href="/assets/x.pdf"
      label="Download fillable PDF"
      resource="adelaide-money-workbook"
      resourceLanguage="de"
      variant="digital"
      describedBy="facts"
      className="c"
    />
  );
  const link = screen.getByRole('link', { name: 'Download fillable PDF' });
  expect(link.getAttribute('href')).toBe('/assets/x.pdf');
  expect(link.hasAttribute('download')).toBe(true);
  expect(link.getAttribute('aria-describedby')).toBe('facts');
  expect(track).not.toHaveBeenCalled();
  fireEvent.click(link);
  expect(track.mock.calls).toEqual([
    [
      {
        name: 'tools_resource_download_clicked',
        parameters: {
          resource: 'adelaide-money-workbook',
          resource_language: 'de',
          variant: 'digital',
        },
      },
    ],
  ]);
});
