// @vitest-environment happy-dom
/**
 * Every story and image text btc-history ships is read by this page, and every one it reads exists (plan P18, D-A4b,
 * BTC-INVARIANTS-1). The site-wide catalogueReachability ratchet cannot see this: it treats a template head such as
 * `btc-history-stories.events.` as reading every key beneath it. Two checks:
 *   1. the exact key set, in every language: the stories catalogue holds `storyKeys()` of every story in timeline.json
 *      and nothing else; the images catalogue holds only IMAGE_FIELDS of images a story shows, and every shown image
 *      has the text its alt is made from. A story dropped upstream, or a field added there, fails here.
 *   2. the reads, in English: rendering the page and opening the archive reads every one of those keys (a read log on
 *      the message table). A field the page stops reading fails here. Rendering a read text is the page tests' job.
 * The interface catalogue stays with the site-wide ratchet.
 */
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { IntlProvider } from 'react-intl';
import { afterEach, describe, expect, it } from 'vitest';
import { SUPPORTED_LOCALES } from '@diboas/i18n/server';
import { events, imageFor } from '@/lib/btc-history/data';
import { IMAGE_FIELDS, imageKey, storyKeys } from '@/lib/btc-history/keys';
import { BtcHistoryPage } from '../BtcHistoryPage';
import { btcMessages } from './messages';

const STORIES = 'btc-history-stories.';
const IMAGES = 'btc-history-images.';
const shownArts = [...new Set(events.map((e) => e.art))];
const expectedStoryKeys = new Set(events.flatMap(storyKeys));
const allowedImageKeys = new Set(shownArts.flatMap((a) => IMAGE_FIELDS.map((f) => imageKey(a, f))));

const keysUnder = (messages: Record<string, string>, prefix: string) =>
  Object.keys(messages).filter((k) => k.startsWith(prefix));

afterEach(cleanup);

describe('btc-history catalogue reachability (D-A4b)', () => {
  it.each(SUPPORTED_LOCALES)(
    'should hold exactly the story and image keys the page reads in %s',
    (locale) => {
      const messages = btcMessages(locale);
      const stories = new Set(keysUnder(messages, STORIES));
      expect(
        [...stories].filter((k) => !expectedStoryKeys.has(k)),
        'unread story keys'
      ).toEqual([]);
      expect(
        [...expectedStoryKeys].filter((k) => !stories.has(k)),
        'missing story keys'
      ).toEqual([]);
      const images = keysUnder(messages, IMAGES);
      expect(
        images.filter((k) => !allowedImageKeys.has(k)),
        'unread image keys'
      ).toEqual([]);
      // TimelineImage builds a documentary image's alt from its caption and note, every other image's from alt.
      const hasAltSource = (a: number) =>
        imageFor(a).registry === 'documentary'
          ? Boolean(messages[imageKey(a, 'caption')] && messages[imageKey(a, 'note')])
          : Boolean(messages[imageKey(a, 'alt')]);
      expect(
        shownArts.filter((a) => !hasAltSource(a)),
        'images without alt text'
      ).toEqual([]);
    }
  );

  it('should read every story and image key when the page renders and the archive opens', () => {
    history.replaceState(null, '', '/en/learn/bitcoin-history');
    HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
      this.setAttribute('open', '');
    };
    const table = btcMessages('en');
    const read = new Set<string>();
    const messages = new Proxy(table, {
      get(target, key) {
        if (typeof key === 'string') read.add(key);
        return Reflect.get(target, key);
      },
    });
    render(
      <IntlProvider
        locale="en"
        messages={messages}
        onError={(err) => {
          throw err;
        }}
      >
        <BtcHistoryPage />
      </IntlProvider>
    );
    act(() => {
      fireEvent.click(
        document.querySelector('.cinema-toolbar button[aria-haspopup="dialog"]') as Element
      );
    });
    expect(document.querySelectorAll('.archive-row')).toHaveLength(events.length);
    const shipped = [...keysUnder(table, STORIES), ...keysUnder(table, IMAGES)];
    expect(shipped.length).toBeGreaterThan(events.length * 5);
    expect(shipped.filter((k) => !read.has(k))).toEqual([]);
  });
});
