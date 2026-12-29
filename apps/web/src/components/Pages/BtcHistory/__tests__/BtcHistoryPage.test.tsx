// @vitest-environment happy-dom
/**
 * The page in every language (plan P18, D-A19): it renders with no missing or malformed message (the provider throws on
 * any), shows the first story with all 125 ruler tabs, opens the archive with every story and finds one by search, and
 * opens a story's dialog and closes it again.
 */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { IntlProvider } from 'react-intl';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SUPPORTED_LOCALES } from '@diboas/i18n/server';
import { events } from '@/lib/btc-history/data';
import { BtcHistoryPage } from '../BtcHistoryPage';
import { btcMessages } from './messages';

function renderPage(locale: string) {
  return render(
    <IntlProvider
      locale={locale}
      messages={btcMessages(locale)}
      onError={(err) => {
        throw err;
      }}
    >
      <BtcHistoryPage />
    </IntlProvider>
  );
}

beforeEach(() => {
  history.replaceState(null, '', '/en/learn/bitcoin-history');
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
    this.setAttribute('open', '');
  };
});
afterEach(cleanup);

describe('BtcHistoryPage', () => {
  it.each(SUPPORTED_LOCALES)(
    'should render the first story and every ruler tab in %s',
    (locale) => {
      renderPage(locale);
      expect(screen.getByRole('heading', { level: 1 })).toBeTruthy();
      expect(document.getElementById('history-title')?.textContent).toBeTruthy();
      expect(screen.getAllByRole('tab')).toHaveLength(events.length);
      expect(document.querySelector('[role="tab"][aria-selected="true"]')?.id).toBe(
        `event-tab-${events[0].id}`
      );
    }
  );

  it('should open the archive with every story and narrow it by search', () => {
    renderPage('en');
    act(() => {
      fireEvent.click(
        document.querySelector('.cinema-toolbar button[aria-haspopup="dialog"]') as Element
      );
    });
    expect(document.querySelector('dialog.archive-dialog[open]')).toBeTruthy();
    expect(document.querySelectorAll('.archive-row')).toHaveLength(events.length);
    const search = document.querySelector('.archive-filters input') as HTMLInputElement;
    act(() => {
      fireEvent.change(search, { target: { value: 'taproot' } });
    });
    const rows = document.querySelectorAll('.archive-row');
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.length).toBeLessThan(events.length);
    expect(document.querySelectorAll('.archive-row h3')).toHaveLength(0);
    // Safari draws its own menus 25 px high whatever their `min-height`; CI has no Safari.
    const menus = [...document.querySelectorAll('.archive-filters select')];
    expect(menus.map((menu) => menu.className)).toEqual(['select-base', 'select-base']);
  });

  it('should open the current story and close it again', () => {
    renderPage('en');
    act(() => {
      fireEvent.click(document.querySelector('.cinema-object.is-current') as Element);
    });
    expect(
      document.querySelector('dialog.evidence-room[open] #evidence-room-title')?.textContent
    ).toBe(document.getElementById('history-title')?.textContent);
    expect(location.hash).toBe(`#story-${events[0].id}`);
    expect(document.title).toContain('| diBoaS');
  });

  it('should never skip a heading level, on the page, in a story and in the archive', () => {
    const skips = (root: ParentNode) => {
      const levels = [...root.querySelectorAll('h1,h2,h3,h4,h5,h6')].map((h) =>
        Number(h.tagName[1])
      );
      return levels.filter((l, i) => i > 0 && l > levels[i - 1] + 1);
    };
    renderPage('en');
    expect(document.querySelectorAll('h1')).toHaveLength(1);
    expect(skips(document)).toEqual([]);
    act(() => {
      fireEvent.click(document.querySelector('.cinema-object.is-current') as Element);
    });
    const story = document.querySelector('dialog.evidence-room[open]') as HTMLElement;
    expect(story.querySelector('h2')).toBeTruthy();
    expect(skips(story)).toEqual([]);
    cleanup();
    history.replaceState(null, '', '/en/learn/bitcoin-history');
    renderPage('en');
    act(() => {
      fireEvent.click(
        document.querySelector('.cinema-toolbar button[aria-haspopup="dialog"]') as Element
      );
    });
    const archive = document.querySelector('dialog.archive-dialog[open]') as HTMLElement;
    expect(archive.querySelector('h2')).toBeTruthy();
    expect(skips(archive)).toEqual([]);
  });
});
