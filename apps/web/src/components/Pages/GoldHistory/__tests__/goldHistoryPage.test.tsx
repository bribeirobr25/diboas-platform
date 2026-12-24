// @vitest-environment happy-dom
/**
 * The gold timeline in every language: it renders with no missing or malformed message (the provider throws on any),
 * labels drawings and real pictures honestly, and its dialogs open, move and close with focus where it belongs.
 */
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { IntlProvider } from 'react-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flattenMessages, SUPPORTED_LOCALES } from '@diboas/i18n/server';
import { goldEvents } from '@/lib/gold-history/data';

vi.mock('@/components/UI/LocaleLink', () => ({
  LocaleLink: ({ href, children }: React.PropsWithChildren<{ href: string }>) => (
    <a href={href}>{children}</a>
  ),
}));

import { GoldHistoryPage } from '../GoldHistoryPage';

const messages = (locale: string) =>
  flattenMessages(
    JSON.parse(
      readFileSync(
        path.resolve(
          __dirname,
          `../../../../../../../packages/i18n/translations/${locale}/gold-history.json`
        ),
        'utf8'
      )
    ),
    'gold-history'
  ) as Record<string, string>;
const en = messages('en');
const open = (hash = '') => history.replaceState(null, '', `/en/learn/gold-history${hash}`);
const renderPage = (locale = 'en') =>
  render(
    <IntlProvider
      locale={locale}
      messages={messages(locale)}
      onError={(err) => {
        throw err;
      }}
    >
      <GoldHistoryPage />
    </IntlProvider>
  );
const read = () => document.querySelector<HTMLElement>('.cinema-object.is-current') as HTMLElement;
const title = (id: string) => en[`gold-history.stories.${id}.title`];

beforeEach(() => {
  open();
  // happy-dom loads nothing and calls every picture complete with no width, which is what a broken one looks like.
  vi.spyOn(HTMLImageElement.prototype, 'complete', 'get').mockReturnValue(false);
  Element.prototype.scrollIntoView = vi.fn();
  Element.prototype.scrollTo = vi.fn() as never;
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('GoldHistoryPage', () => {
  it.each(SUPPORTED_LOCALES)(
    'should render every story, its dialog and the archive without a broken message in %s',
    async (locale) => {
      const m = messages(locale);
      for (const e of goldEvents) {
        open(`#story-${e.id}`);
        renderPage(locale);
        const dialog = await screen.findByRole('dialog');
        const text = dialog.textContent ?? '';
        for (const field of ['title', 'lead', 'whatHappened', 'whyItMatters', 'limits'])
          expect(text, `${e.id}.${field}`).toContain(m[`gold-history.stories.${e.id}.${field}`]);
        for (const term of e.terms) expect(text).toContain(m[`gold-history.glossary.${term}`]);
        for (const s of e.sources) expect(text).toContain(s.name);
        // A drawing says it is not historical; a real picture never does, and shows its caption and credit.
        const drawn = m['gold-history.ui.illustration'];
        if (e.image.kind === 'drawing') expect(text).toContain(drawn);
        else {
          expect(text).not.toContain(drawn);
          expect(text).toContain(m[`gold-history.stories.${e.id}.caption`]);
          expect(text).toContain(e.image.credit);
        }
        expect(within(dialog).getByRole('img').getAttribute('alt')).toBe(
          m[`gold-history.stories.${e.id}.imageAlt`]
        );
        cleanup();
      }
    }
  );

  it('should show the first story, 22 ruler tabs and a disabled Previous at the start', () => {
    renderPage();
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(
      en['gold-history.page.title']
    );
    expect(screen.getByRole('heading', { level: 2 }).textContent).toBe(title(goldEvents[0].id));
    expect(screen.getAllByRole('tab')).toHaveLength(22);
    const [previous, next] = document.querySelectorAll<HTMLButtonElement>(
      '.cinema-navigation button'
    );
    expect(previous.disabled).toBe(true);
    fireEvent.click(next);
    expect(screen.getByRole('heading', { level: 2 }).textContent).toBe(title(goldEvents[1].id));
  });

  it('should end with the closing sentence and a disabled Next', () => {
    open('#event-gold-reserves-report-2026');
    renderPage();
    expect(screen.getByText(en['gold-history.ui.end'])).toBeTruthy();
    expect(
      [...document.querySelectorAll<HTMLButtonElement>('.cinema-navigation button')][1].disabled
    ).toBe(true);
  });

  it('should jump to the first story of a period and move by keyboard on the ruler', () => {
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: en['gold-history.periods.monetary'] }));
    expect(screen.getByRole('heading', { level: 2 }).textContent).toBe(title('uk-leaves-gold'));
    const tab = () => document.querySelector('[role="tab"][aria-selected="true"]') as Element;
    fireEvent.keyDown(tab(), { key: 'End' });
    expect(tab().id).toBe('gold-tab-gold-reserves-report-2026');
    fireEvent.keyDown(tab(), { key: 'Home' });
    expect(tab().id).toBe('gold-tab-egypt-gold-jewellery');
  });

  it('should show the first story for an address it does not know', () => {
    open('#story-not-a-story');
    renderPage();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('heading', { level: 2 }).textContent).toBe(title(goldEvents[0].id));
  });

  it('should open a story, move inside it, name it in the tab and return focus when closed', async () => {
    document.title = 'Page';
    renderPage();
    read().focus();
    fireEvent.click(read());
    const dialog = screen.getByRole('dialog');
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(document.title).toBe(`${title(goldEvents[0].id)} | diBoaS`);
    fireEvent.click(within(dialog).getByText(title(goldEvents[1].id)));
    expect(document.title).toBe(`${title(goldEvents[1].id)} | diBoaS`);
    expect(document.activeElement?.id).toBe('gold-story-title');
    act(() => {
      fireEvent.keyDown(document, { key: 'Escape' });
    });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(document.title).toBe('Page');
    // The shared hooks find this page by these names: the Read button is the current story's button.
    expect(document.querySelectorAll('#history .cinema-object.is-current')).toHaveLength(1);
    expect(document.activeElement).toBe(read());
  });

  it('should link 1944 and 1971 to each other', async () => {
    open('#story-bretton-woods');
    renderPage();
    const link = async (id: string) =>
      within(await screen.findByRole('dialog')).getByRole('button', {
        name: new RegExp(`^\\d{4}: ${title(id)}`),
      });
    fireEvent.click(await link('gold-window-1971'));
    expect(screen.getByRole('dialog').textContent).toContain(title('gold-window-1971'));
    expect(await link('bretton-woods')).toBeTruthy();
  });

  it('should say when the link could not be copied', async () => {
    open('#story-witwatersrand');
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: vi.fn().mockRejectedValue(new Error('denied')) },
    });
    renderPage();
    fireEvent.click(await screen.findByText(en['gold-history.ui.copy']));
    expect(await screen.findByText(en['gold-history.ui.copyError'])).toBeTruthy();
  });

  it('should search and filter the archive, explain an empty result and keep the filters', async () => {
    renderPage();
    const explore = screen.getByRole('button', { name: en['gold-history.ui.explore'] });
    fireEvent.click(explore);
    const rows = () => document.querySelectorAll('[data-id]');
    expect(rows()).toHaveLength(22);
    const box = screen.getByRole('searchbox');
    fireEvent.change(box, { target: { value: 'Mansa Musa' } });
    expect([...rows()].map((r) => r.getAttribute('data-id'))).toEqual(['mali-gold-trade']);
    fireEvent.change(box, { target: { value: 'zzzz' } });
    expect(rows()).toHaveLength(0);
    expect(screen.getByText(en['gold-history.ui.emptyHint'])).toBeTruthy();
    fireEvent.click(screen.getByText(en['gold-history.ui.reset']));
    fireEvent.change(screen.getAllByRole('combobox')[1], { target: { value: 'reserves' } });
    expect(rows()).toHaveLength(goldEvents.filter((e) => e.topic === 'reserves').length);
    fireEvent.click(screen.getByLabelText(en['gold-history.ui.back']));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    fireEvent.click(explore);
    expect(rows()).toHaveLength(goldEvents.filter((e) => e.topic === 'reserves').length);
  });

  it('should notice a picture that had already failed before the page was ready', () => {
    vi.spyOn(HTMLImageElement.prototype, 'complete', 'get').mockReturnValue(true);
    vi.spyOn(HTMLImageElement.prototype, 'naturalWidth', 'get').mockReturnValue(0);
    vi.spyOn(HTMLImageElement.prototype, 'currentSrc', 'get').mockReturnValue('/broken.avif');
    renderPage();
    expect(screen.getByTestId('gold-picture-missing')).toBeTruthy();
  });

  it('should show the description in place of a picture that cannot be loaded', () => {
    renderPage();
    fireEvent.error(screen.getByRole('img'));
    expect(screen.getByTestId('gold-picture-missing').textContent).toBe(
      en[`gold-history.stories.${goldEvents[0].id}.imageAlt`]
    );
    const next = document.querySelectorAll('.cinema-navigation button')[1];
    fireEvent.click(next);
    expect(screen.queryByTestId('gold-picture-missing')).toBeNull();
  });
});
