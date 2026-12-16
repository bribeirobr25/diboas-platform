// @vitest-environment happy-dom
/**
 * What the founder removed from the diBoaS page on 2026-12-15 stays removed (plan P18 §14; DR-2026-11-25 amendment;
 * register 5.1126): the record-boundary bar, the caption bar under the carousel, the bar under the ruler with its
 * pause and browse buttons, the story dialog's image-type label and its date-precision line. The founder's disclosure
 * ruling is pinned too: every AI-made image keeps "AI generated" in the dialog's credit line. The provider throws on
 * a missing message, so a removed text the page still reads fails here (the sync leaves those texts out).
 */
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { IntlProvider } from 'react-intl';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SUPPORTED_LOCALES } from '@diboas/i18n/server';
import { events, imageFor } from '@/lib/btc-history/data';
import { fragmentFor } from '@/lib/btc-history/navigation';
import { BtcHistoryPage } from '../BtcHistoryPage';
import { btcMessages } from './messages';

/** The timeline section's children, in order: a bar put back under any class name changes this list. */
const SECTION = [
  'cinema-toolbar',
  'cinema-heading',
  'cinema-stage',
  'cinema-navigation',
  'new-chronology',
];
/** The dialog's left column: the image, the topic, "Reviewed {date}"; no label, no precision line. */
const ROOM_OBJECT = ['DIV.room-art', 'SPAN.event-topic', 'P'];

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

/** AI-made by the image's own record (its type), not by the credit's rule (no source page), so a lost page is caught. */
const isAi = (art: number) => {
  const image = imageFor(art);
  return (
    image.registry === 'pilot' || (image.registry === 'complete' && image.type === 'generated')
  );
};

beforeEach(() => {
  history.replaceState(null, '', '/en/learn/bitcoin-history');
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
    this.setAttribute('open', '');
  };
});
afterEach(cleanup);

describe('the founder-removed parts of the btc-history page (5.1126)', () => {
  it.each(SUPPORTED_LOCALES)(
    'should render the timeline without the removed bars in %s',
    (locale) => {
      renderPage(locale);
      const section = document.querySelector('section.history-cinema') as HTMLElement;
      expect(document.getElementById('history-title')?.textContent).toBeTruthy();
      expect([...section.children].map((c) => c.classList[0])).toEqual(SECTION);
      for (const gone of ['.era-boundary', '.cinema-caption', '.timeline-meta', '.motion-control'])
        expect(document.querySelector(gone), gone).toBeNull();
    }
  );

  it("should count the AI-made images the founder's disclosure ruling covers", () => {
    expect(events.filter((e) => isAi(e.art))).toHaveLength(42);
  });

  it('should show only the review date beside every story image, and "AI generated" for every AI image', () => {
    renderPage('en');
    act(() => {
      fireEvent.click(document.querySelector('.cinema-object.is-current') as Element);
    });
    const seen = { ai: 0, sourced: 0 };
    for (let i = 0; i < events.length; i += 1) {
      const story = document.querySelector('dialog.evidence-room[open]') as HTMLElement;
      const e = events.find((ev) => fragmentFor(ev.id, 'story') === location.hash);
      expect(e, location.hash).toBeTruthy();
      const id = (e as (typeof events)[number]).id;
      const room = story.querySelector('.room-object') as HTMLElement;
      expect(
        [...room.children].map((c) => [c.tagName, ...c.classList].slice(0, 2).join('.')),
        id
      ).toEqual(ROOM_OBJECT);
      expect(room.lastElementChild?.textContent, id).toMatch(/^Reviewed \d{1,2} \w+ \d{4}$/);
      expect(story.textContent, id).not.toMatch(/precision of the evidence/i);
      const credit = story.querySelector('.documentary-credit')?.textContent ?? '';
      if (isAi((e as (typeof events)[number]).art)) {
        expect(credit, id).toBe('AI generated');
        seen.ai += 1;
      } else {
        expect(credit, id).toContain('Original source');
        seen.sourced += 1;
      }
      const next = story.querySelector('.related-stories button');
      if (!next) break;
      act(() => {
        fireEvent.click(next);
      });
    }
    expect(seen).toEqual({ ai: 42, sourced: events.length - 42 });
  }, 60_000);
});
