// @vitest-environment happy-dom
/**
 * The gold timeline in every language: it renders with no missing or malformed message (the provider throws on any),
 * labels drawings and real pictures honestly, and its dialogs open, move and close with focus where it belongs.
 */
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { IntlProvider } from 'react-intl';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { flattenMessages, SUPPORTED_LOCALES } from '@diboas/i18n/server';
import { analyticsService } from '@/lib/analytics';
import { goldEvents, goldTimeline } from '@/lib/gold-history/data';
import { loadPanelMessages } from '@/lib/tools/panelMessages';

vi.mock('@/lib/analytics', () => ({ analyticsService: { track: vi.fn() } }));
vi.mock('@/components/UI/LocaleLink', () => ({
  LocaleLink: ({ href, children }: React.PropsWithChildren<{ href: string }>) => (
    <a href={href}>{children}</a>
  ),
}));

import { GoldHistoryPage } from '../GoldHistoryPage';
import { TimelinePicture } from '../../StoryTimeline/TimelinePicture';
import type { TimelineStory } from '../../StoryTimeline/useTimelineText';

const messages = (locale: string) =>
  Object.assign(
    {},
    ...['gold-history', 'story-timeline', 'learn'].map((ns) =>
      flattenMessages(
        JSON.parse(
          readFileSync(
            path.resolve(
              __dirname,
              `../../../../../../../packages/i18n/translations/${locale}/${ns}.json`
            ),
            'utf8'
          )
        ),
        ns
      )
    )
  ) as Record<string, string>;
const en = messages('en');
const open = (hash = '') => history.replaceState(null, '', `/en/learn/gold-history${hash}`);
const renderPage = (locale = 'en') =>
  render(
    <IntlProvider
      locale={locale}
      messages={{ ...messages(locale), ...panelTexts[locale] }}
      onError={(err) => {
        throw err;
      }}
    >
      <GoldHistoryPage />
    </IntlProvider>
  );
const read = () => document.querySelector<HTMLElement>('.cinema-object.is-current') as HTMLElement;
const stage = () => [...document.querySelectorAll<HTMLElement>('#timeline-stage .cinema-object')];
const title = (id: string) => en[`gold-history.stories.${id}.title`];

/** The calculator of 1944 and 1971 brings its own words. */
const panelTexts: Record<string, Record<string, string>> = {};
beforeAll(async () => {
  for (const l of SUPPORTED_LOCALES)
    panelTexts[l] = await loadPanelMessages(l, 'currency-depreciation');
});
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
        const drawn = m['story-timeline.ui.illustration'];
        if (e.image.kind === 'drawing') expect(text).toContain(drawn);
        else {
          expect(text).not.toContain(drawn);
          expect(text).toContain(m[`gold-history.stories.${e.id}.caption`]);
          expect(text).toContain(e.image.credit);
          expect(text).toContain(e.image.license);
        }
        expect(within(dialog).getByRole('img').getAttribute('alt')).toBe(
          m[`gold-history.stories.${e.id}.imageAlt`]
        );
        // Behind the dialog the timeline says when, where, how sure and what, and the note on advice stands below it.
        const shown = document.getElementById('timeline-current')?.textContent ?? '';
        for (const field of ['dateLabel', 'place', 'title', 'lead'])
          expect(shown, `${e.id}.${field}`).toContain(m[`gold-history.stories.${e.id}.${field}`]);
        expect(shown).toContain(
          m[e.record === 'report' ? 'story-timeline.ui.report' : 'story-timeline.ui.historical']
        );
        expect(shown.includes(m['story-timeline.ui.approximate'])).toBe(e.approximate === true);
        expect(document.body.textContent).toContain(m['story-timeline.ui.disclaimer']);
        // The stage behind the dialog carries the same label or caption.
        expect(document.querySelector('#timeline-caption')?.textContent).toBe(
          e.image.kind === 'drawing' ? drawn : m[`gold-history.stories.${e.id}.caption`]
        );
        cleanup();
      }
    },
    20_000
  );

  it.each([
    ['en', '24 December 2026'],
    ['pt-BR', '24 de dezembro de 2026'],
    ['es', '24 de diciembre de 2026'],
    ['de', '24. Dezember 2026'],
  ])('should say below the timeline and in a story when it was last checked, in %s', (l, day) => {
    open('#story-mali-gold-trade');
    renderPage(l);
    expect(goldTimeline.reviewedAt).toBe('2026-12-24');
    const note = messages(l)['story-timeline.ui.reviewed'].replace('{date}', day);
    expect(screen.getByRole('dialog').textContent).toContain(note);
    expect(screen.getAllByText(note, { exact: false }).length).toBeGreaterThanOrEqual(2);
  });

  it('should name its steps, the next story and every number on the ruler', () => {
    renderPage();
    const steps = document.querySelector('.cinema-navigation') as HTMLElement;
    const names = () =>
      [...steps.querySelectorAll('button')].map((b) => b.getAttribute('aria-label'));
    expect(names()).toEqual(['Previous story', 'Next story']);
    expect(steps.textContent).toBe(`Story 1 of 22Next story: ${title('lydia-gold-coin')}`);
    expect(
      screen.getAllByRole('tab').map((tab) => tab.querySelector('small')?.textContent)
    ).toEqual(Array.from({ length: 22 }, (_, i) => `${i < 9 ? '0' : ''}${i + 1}`));
    fireEvent.click(screen.getAllByRole('tab')[21]);
    expect(steps.textContent).toBe(`Story 22 of 22${en['gold-history.page.end']}`);
  });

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
    expect(screen.getByText(en['gold-history.page.end'])).toBeTruthy();
    expect(
      [...document.querySelectorAll<HTMLButtonElement>('.cinema-navigation button')][1].disabled
    ).toBe(true);
  });

  it('should jump to the first story of a period and move by keyboard on the ruler', () => {
    renderPage();
    fireEvent.click(
      screen.getByRole('button', { name: 'Agreements: International monetary arrangements' })
    );
    expect(screen.getByRole('heading', { level: 2 }).textContent).toBe(title('uk-leaves-gold'));
    const tab = () => document.querySelector('[role="tab"][aria-selected="true"]') as Element;
    fireEvent.keyDown(tab(), { key: 'End' });
    expect(tab().id).toBe('timeline-tab-gold-reserves-report-2026');
    fireEvent.keyDown(tab(), { key: 'Home' });
    expect(tab().id).toBe('timeline-tab-egypt-gold-jewellery');
  });

  it('should show the first story for an address it does not know', () => {
    open('#story-not-a-story');
    renderPage();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('heading', { level: 2 }).textContent).toBe(title(goldEvents[0].id));
  });

  it("should keep a story's title in the tab when the page writes its own later", async () => {
    document.title = '';
    open(`#story-${goldEvents[0].id}`);
    renderPage();
    const shown = `${title(goldEvents[0].id)} | diBoaS`;
    expect(document.title).toBe(shown);
    // React takes over the page's head after a shared link has opened its story.
    document.title = 'Page';
    await waitFor(() => expect(document.title).toBe(shown));
    act(() => {
      fireEvent.keyDown(document, { key: 'Escape' });
    });
    await waitFor(() => expect(document.title).toBe('Page'));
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
    expect(document.activeElement?.id).toBe('timeline-story-title');
    act(() => {
      fireEvent.keyDown(document, { key: 'Escape' });
    });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(document.title).toBe('Page');
    // The shared hooks find this page by these names: the Read button is the current story's button.
    expect(document.querySelectorAll('#history .cinema-object.is-current')).toHaveLength(1);
    expect(document.activeElement).toBe(read());
  });

  it('should copy an address that opens the same story', async () => {
    open('#story-witwatersrand');
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
    renderPage();
    fireEvent.click(await screen.findByText(en['story-timeline.ui.copy']));
    await screen.findAllByText(en['story-timeline.ui.copied']);
    const url = new URL(writeText.mock.calls[0][0]);
    cleanup();
    open(url.hash);
    renderPage();
    expect((await screen.findByRole('dialog')).textContent).toContain(title('witwatersrand'));
    expect(url.pathname).toBe('/en/learn/gold-history');
  });

  it('should count the stories from one', () => {
    renderPage();
    const counter = () => document.querySelector('.cinema-navigation small')?.textContent;
    expect(counter()).toBe('Story 1 of 22');
    fireEvent.click(document.querySelectorAll('.cinema-navigation button')[1]);
    expect(counter()).toBe('Story 2 of 22');
  });

  it('should start another story at its top', () => {
    renderPage();
    fireEvent.click(read());
    const body = document.querySelector('[role="dialog"] article')?.parentElement as HTMLElement;
    body.scrollTop = 400;
    fireEvent.click(within(screen.getByRole('dialog')).getByText(title(goldEvents[1].id)));
    expect(body.scrollTop).toBe(0);
  });

  it('should link to tools that exist', async () => {
    const tools = { currency: 'currency-depreciation', inflation: 'inflation-impact' };
    for (const e of goldEvents.filter((x) => x.tool)) {
      open(`#story-${e.id}`);
      renderPage();
      const slug = tools[e.tool as keyof typeof tools];
      const dialog = await screen.findByRole('dialog');
      if (e.tool === 'currency')
        fireEvent.click(within(dialog).getByRole('button', { name: 'Try: Currency Depreciation' }));
      const links = [...dialog.querySelectorAll('a')];
      expect(links.map((a) => a.getAttribute('href'))).toContain(`/tools/${slug}`);
      expect(
        existsSync(
          path.resolve(__dirname, `../../../../app/[locale]/(landing)/tools/${slug}/page.tsx`)
        )
      ).toBe(true);
      cleanup();
    }
  });

  it('should name the year of its own story beside the calculator, and count nobody who opens it', async () => {
    const withCalculator = goldEvents.filter((e) => e.tool === 'currency');
    expect(withCalculator.map((e) => e.id)).toEqual(['bretton-woods', 'gold-window-1971']);
    for (const [i, year] of ['1944', '1971'].entries()) {
      open(`#story-${withCalculator[i].id}`);
      renderPage();
      const dialog = await screen.findByRole('dialog');
      fireEvent.click(within(dialog).getByRole('button', { name: 'Try: Currency Depreciation' }));
      const region = within(dialog).getByRole('region', { name: 'Try: Currency Depreciation' });
      expect(region.textContent).toContain(
        `This tool uses recent data. It does not calculate ${year}.`
      );
      cleanup();
    }
    expect(analyticsService.track).not.toHaveBeenCalled();
  });

  it('should close the calculator with its story', async () => {
    open('#story-bretton-woods');
    renderPage();
    const dialog = await screen.findByRole('dialog');
    const tryIt = () =>
      within(screen.getByRole('dialog')).getByRole('button', {
        name: 'Try: Currency Depreciation',
      });
    fireEvent.click(tryIt());
    expect(tryIt().getAttribute('aria-expanded')).toBe('true');
    // From one story with a calculator straight to the other.
    fireEvent.click(
      within(dialog)
        .getAllByRole('button')
        .find((b) => b.textContent?.includes(title('gold-window-1971')))!
    );
    await screen.findByRole('dialog', { name: title('gold-window-1971') });
    expect(tryIt().getAttribute('aria-expanded')).toBe('false');
  });

  it('should filter the archive by period and label its drawings', () => {
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: en['story-timeline.ui.explore'] }));
    const drawn = goldEvents.filter((e) => e.image.kind === 'drawing');
    expect(screen.getAllByText(en['story-timeline.ui.illustration'])).toHaveLength(drawn.length);
    fireEvent.change(screen.getAllByRole('combobox')[0], { target: { value: 'ancient' } });
    expect(
      [...document.querySelectorAll('[data-id]')].map((r) => r.getAttribute('data-id'))
    ).toEqual(goldEvents.filter((e) => e.period === 'ancient').map((e) => e.id));
  });

  it.each([
    [true, 'instant'],
    [false, 'smooth'],
  ])('should move the ruler without animation for less motion: %s', (reduce, behavior) => {
    vi.spyOn(window, 'matchMedia').mockReturnValue({ matches: reduce } as MediaQueryList);
    renderPage();
    fireEvent.click(document.querySelectorAll('.cinema-navigation button')[1]);
    expect(Element.prototype.scrollTo).toHaveBeenLastCalledWith(
      expect.objectContaining({ behavior })
    );
  });

  it('should make the page behind an open dialog inert, and only then', () => {
    const { container } = renderPage();
    fireEvent.click(read());
    expect(container.inert).toBe(true);
    const backdrop = screen.getByRole('dialog').parentElement as HTMLElement;
    expect(backdrop.inert).toBeFalsy();
    // A press that began on the text and ended outside is a selection, not a wish to close.
    fireEvent.mouseDown(screen.getByRole('dialog'));
    fireEvent.click(backdrop);
    expect(screen.getByRole('dialog')).toBeTruthy();
    cleanup();
    expect(container.inert).toBe(false);
  });

  it('should keep focus on the control used, where the browser does not focus a clicked button', () => {
    renderPage();
    const next = document.querySelectorAll<HTMLElement>('.cinema-navigation button')[1];
    fireEvent.click(next);
    expect(document.activeElement).toBe(next);
  });

  it('should leave the browser its own shortcuts on the ruler', () => {
    renderPage();
    const tab = () => document.querySelector('[role="tab"][aria-selected="true"]') as Element;
    fireEvent.keyDown(tab(), { key: 'ArrowRight', altKey: true });
    expect(tab().id).toBe('timeline-tab-egypt-gold-jewellery');
    fireEvent.keyDown(tab(), { key: 'ArrowRight' });
    expect(tab().id).toBe('timeline-tab-lydia-gold-coin');
    fireEvent.keyDown(tab(), { key: 'ArrowLeft' });
    expect(tab().id).toBe('timeline-tab-egypt-gold-jewellery');
  });

  it.each([
    ['en', 'Back to Learn', 'When countries change their money'],
    ['pt-BR', 'Voltar para a área de aprendizado', 'Quando os países mudam o dinheiro'],
    ['es', 'Volver a la sección de aprendizaje', 'Cuando los países cambian su dinero'],
    ['de', 'Zurück zur Lernübersicht', 'Wenn Länder ihr Geld verändern'],
  ])(
    'should lead back to Learn, and from two stories to the article, in %s',
    async (l, back, name) => {
      renderPage(l);
      const link = screen.getByRole('link', { name: back });
      expect(link.getAttribute('href')).toBe('/learn');
      expect(
        link.compareDocumentPosition(screen.getByRole('heading', { level: 1 })) &
          Node.DOCUMENT_POSITION_FOLLOWING
      ).toBeTruthy();
      cleanup();
      const leading: string[] = [];
      for (const e of goldEvents) {
        open(`#story-${e.id}`);
        renderPage(l);
        const article = within(await screen.findByRole('dialog')).queryByRole('link', { name });
        if (article) {
          leading.push(e.id);
          expect(article.getAttribute('href')).toBe('/learn/monetary-reforms');
          // Under the heading of the related links, also where it is the only one.
          const list = article.closest('ul');
          expect(list?.previousElementSibling?.textContent).toBe(
            messages(l)['story-timeline.ui.related']
          );
        }
        cleanup();
      }
      expect(leading).toEqual(['gold-window-1971', 'zimbabwe-zig']);
    }
  );

  it('should say what choosing a story does, and count none in the plural', () => {
    for (const [l, hint, none] of [
      ['en', 'Choose a story to see it on the timeline.', '0 stories'],
      ['pt-BR', 'Escolha uma história para vê-la na linha do tempo.', '0 histórias'],
      ['es', 'Elige una historia para verla en la línea temporal.', '0 historias'],
      ['de', 'Wähle eine Geschichte aus, um sie auf der Zeitleiste zu sehen.', '0 Geschichten'],
    ]) {
      renderPage(l);
      fireEvent.click(
        screen.getByRole('button', { name: messages(l)['story-timeline.ui.explore'] })
      );
      // Between the count and the stories it speaks of.
      const said = screen.getByText(hint);
      expect(said.nextElementSibling?.tagName).toBe('UL');
      expect(said.previousElementSibling?.querySelector('[role="status"]')).not.toBeNull();
      fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'zzzzz' } });
      expect(within(screen.getByRole('dialog')).getAllByRole('status')[0].textContent).toBe(none);
      expect(screen.queryByText(hint)).toBeNull();
      cleanup();
      open();
    }
  });

  it.each([
    ['en', 'Zimbabwe', '1 story'],
    ['pt-BR', 'Zimbábue', '1 história'],
    ['es', 'Zimbabue', '1 historia'],
    ['de', 'Simbabwe', '1 Geschichte'],
  ])('should count one story in the singular in %s', (l, query, one) => {
    renderPage(l);
    fireEvent.click(screen.getByRole('button', { name: messages(l)['story-timeline.ui.explore'] }));
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: query } });
    expect(within(screen.getByRole('dialog')).getAllByRole('status')[0].textContent).toBe(one);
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
    fireEvent.click(await screen.findByText(en['story-timeline.ui.copy']));
    expect(await screen.findByText(en['story-timeline.ui.copyError'])).toBeTruthy();
  });

  it('should search and filter the archive, explain an empty result and keep the filters', async () => {
    renderPage();
    const explore = screen.getByRole('button', { name: en['story-timeline.ui.explore'] });
    fireEvent.click(explore);
    const rows = () => document.querySelectorAll('[data-id]');
    expect(rows()).toHaveLength(22);
    // Safari ignores a height on its own menus; only the site's menu style gives a finger enough. CI has no Safari.
    for (const menu of screen.getAllByRole('combobox'))
      expect(menu.className).toBe('select-base select-outline select-lg');
    const box = screen.getByRole('searchbox');
    fireEvent.change(box, { target: { value: 'Mansa Musa' } });
    expect([...rows()].map((r) => r.getAttribute('data-id'))).toEqual(['mali-gold-trade']);
    // What the story does not tell, and a picture's caption, are searchable too.
    fireEvent.change(box, { target: { value: 'exploitation' } });
    expect([...rows()].map((r) => r.getAttribute('data-id'))).toContain('california-gold-rush');
    fireEvent.change(box, { target: { value: 'zzzz' } });
    expect(rows()).toHaveLength(0);
    expect(screen.getByText(en['story-timeline.ui.emptyHint'])).toBeTruthy();
    fireEvent.click(screen.getByText(en['story-timeline.ui.reset']));
    fireEvent.change(screen.getAllByRole('combobox')[1], { target: { value: 'reserves' } });
    expect(rows()).toHaveLength(goldEvents.filter((e) => e.topic === 'reserves').length);
    fireEvent.click(screen.getByLabelText(en['story-timeline.ui.back']));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    fireEvent.click(explore);
    expect(rows()).toHaveLength(goldEvents.filter((e) => e.topic === 'reserves').length);
  });

  it('should notice a picture that had already failed before the page was ready', () => {
    vi.spyOn(HTMLImageElement.prototype, 'complete', 'get').mockReturnValue(true);
    vi.spyOn(HTMLImageElement.prototype, 'naturalWidth', 'get').mockReturnValue(0);
    vi.spyOn(HTMLImageElement.prototype, 'currentSrc', 'get').mockReturnValue('/broken.avif');
    renderPage();
    expect(within(read()).getByTestId('timeline-picture-missing')).toBeTruthy();
  });

  it('should keep a picture that has not chosen its file yet', () => {
    vi.spyOn(HTMLImageElement.prototype, 'complete', 'get').mockReturnValue(true);
    vi.spyOn(HTMLImageElement.prototype, 'naturalWidth', 'get').mockReturnValue(0);
    vi.spyOn(HTMLImageElement.prototype, 'currentSrc', 'get').mockReturnValue('');
    renderPage();
    expect(screen.queryByTestId('timeline-picture-missing')).toBeNull();
  });

  it('should load only the first picture at once, resize photographs only, and not announce a small copy', () => {
    const show = (kind: string, props: object) => {
      const story = {
        image: { ...goldEvents[0].image, kind, file: '/assets/x.avif' },
        imageAlt: 'words',
      } as unknown as TimelineStory;
      const { container } = render(<TimelinePicture story={story} sizes="96px" {...props} />);
      return container.querySelector('img')!;
    };
    const photo = show('photo', { eager: true });
    expect([photo.getAttribute('loading'), photo.alt]).toEqual(['eager', 'words']);
    expect(photo.getAttribute('src')).toContain('/_next/image');
    const drawing = show('drawing', { decorative: true });
    expect([drawing.getAttribute('loading'), drawing.alt]).toEqual(['lazy', '']);
    expect(drawing.getAttribute('src')).toMatch(/^(?!.*_next).*\/assets\/x\.avif$/);
  });

  it('should show the description in place of a picture that cannot be loaded', () => {
    renderPage();
    const words = en[`gold-history.stories.${goldEvents[0].id}.imageAlt`];
    fireEvent.error(within(read()).getByRole('img'));
    expect(within(read()).getByTestId('timeline-picture-missing').textContent).toBe(words);
    const next = document.querySelectorAll('.cinema-navigation button')[1];
    fireEvent.click(next);
    expect(within(read()).queryByTestId('timeline-picture-missing')).toBeNull();
    // As a neighbour it keeps quiet, and says its words again when it is the current story.
    expect(screen.queryByText(words)).toBeNull();
    fireEvent.click(document.querySelectorAll('.cinema-navigation button')[0]);
    expect(within(read()).getByText(words)).toBeTruthy();
  });

  it.each([
    [
      'en',
      [
        'Ancient: Ancient objects',
        'Colonies: Trade and colonial mining',
        'Mining: Mining and monetary links',
        'Agreements: International monetary arrangements',
        'Markets: Modern markets',
        'Recent: Recent developments',
      ],
    ],
    [
      'pt-BR',
      [
        'Antiguidade: Objetos antigos',
        'Colônias: Comércio e mineração colonial',
        'Mineração: Mineração e vínculos monetários',
        'Acordos: Acordos monetários internacionais',
        'Mercados: Mercados modernos',
        'Recentes: Acontecimentos recentes',
      ],
    ],
    [
      'es',
      [
        'Antigüedad: Objetos antiguos',
        'Colonias: Comercio y minería colonial',
        'Minería: Minería y vínculos monetarios',
        'Acuerdos: Acuerdos monetarios internacionales',
        'Mercados: Mercados modernos',
        'Recientes: Acontecimientos recientes',
      ],
    ],
    [
      'de',
      [
        'Antike: Antike Objekte',
        'Kolonien: Handel und kolonialer Bergbau',
        'Bergbau: Bergbau und Währungsbindung',
        'Abkommen: Internationale Währungsvereinbarungen',
        'Märkte: Moderne Märkte',
        'Jüngst: Jüngere Entwicklungen',
      ],
    ],
  ])('should name the six periods briefly, with their full name spoken, in %s', (l, names) => {
    renderPage(l);
    const nav = screen.getByRole('navigation', { name: messages(l)['story-timeline.ui.periods'] });
    const buttons = within(nav).getAllByRole('button');
    expect(buttons.map((b) => b.getAttribute('aria-label'))).toEqual(names);
    expect(buttons.map((b) => b.textContent)).toEqual(names.map((n) => n.split(':')[0]));
    const first = [
      'egypt-gold-jewellery',
      'mali-gold-trade',
      'british-convertibility-1821',
      'uk-leaves-gold',
      'central-bank-gold-agreement',
      'zimbabwe-zig',
    ];
    buttons.forEach((b, i) => {
      fireEvent.click(b);
      expect(b.getAttribute('aria-current')).toBe('true');
      expect(read().getAttribute('data-story')).toBe(first[i]);
    });
  });

  it('should keep to the order: way back, heading, introduction, periods, story, picture, caption, steps', () => {
    renderPage();
    const parts = [
      screen.getByRole('link', { name: 'Back to Learn' }),
      screen.getByRole('heading', { level: 1 }),
      screen.getByText(en['gold-history.page.intro']),
      screen.getByRole('navigation', { name: en['story-timeline.ui.periods'] }),
      screen.getByRole('heading', { level: 2 }),
      read(),
      document.getElementById('timeline-caption') as HTMLElement,
      document.querySelector('.cinema-navigation') as HTMLElement,
      screen.getByRole('tablist'),
    ];
    parts.slice(1).forEach((el, i) => {
      expect(
        parts[i].compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING,
        `part ${i + 2}`
      ).toBeTruthy();
    });
  });

  it('should begin an open story with its place, title and lead, then the picture', async () => {
    open('#story-bretton-woods');
    renderPage();
    const dialog = await screen.findByRole('dialog');
    const m = (f: string) => en[`gold-history.stories.bretton-woods.${f}`];
    const said = dialog.textContent ?? '';
    const at = [
      m('place'),
      m('title'),
      m('lead'),
      m('caption'),
      m('whatHappened'),
      'International monetary arrangements',
      'The collection was reviewed on',
    ].map((words) => said.indexOf(words));
    expect(at.every((i) => i >= 0)).toBe(true);
    expect(at).toEqual([...at].sort((a, b) => a - b));
  });

  it('should show the current picture and at most two on each side, only the current one in the Tab order', () => {
    renderPage();
    for (const [id, shown] of [
      ['egypt-gold-jewellery', 3],
      ['lydia-gold-coin', 4],
      ['bretton-woods', 5],
      ['gold-reserves-report-2026', 3],
    ] as const) {
      fireEvent.click(document.getElementById(`timeline-tab-${id}`) as HTMLElement);
      expect(stage(), id).toHaveLength(shown);
      expect(stage().filter((b) => b.tabIndex === 0)).toEqual([read()]);
      expect(read().getAttribute('data-story')).toBe(id);
    }
  });

  it('should keep the neighbours behind, fainter and named, and fetch only the current picture at once', () => {
    open('#event-bretton-woods');
    renderPage();
    expect(stage().map((b) => b.getAttribute('aria-label')?.split(':')[0])).toEqual([
      'Go to story',
      'Go to story',
      'Read the story',
      'Go to story',
      'Go to story',
    ]);
    expect(stage().map((b) => [b.style.zIndex, Number(b.style.opacity).toFixed(2)])).toEqual([
      ['8', '0.16'],
      ['9', '0.52'],
      ['10', '1.00'],
      ['9', '0.52'],
      ['8', '0.16'],
    ]);
    const pictures = stage().map((b) => b.querySelector('img')!);
    expect(pictures.map((img) => img.getAttribute('loading'))).toEqual([
      'lazy',
      'lazy',
      'eager',
      'lazy',
      'lazy',
    ]);
    // 1944 is a photograph: the browser is told how wide it stands, or it fetches one as wide as the window.
    expect(pictures[2].sizes).toBe(
      '(min-width: 1000px) 440px, (min-width: 600px) 400px, min(300px, 78vw)'
    );
  });

  it('should let the picture follow the finger', () => {
    renderPage();
    Element.prototype.setPointerCapture = vi.fn();
    const at = (clientX: number) => ({ clientX, clientY: 10, buttons: 1, pointerId: 1 });
    const place = () => Number(read().style.getPropertyValue('--offset'));
    expect(place()).toBe(0);
    fireEvent.pointerDown(read(), at(200));
    fireEvent.pointerMove(read(), at(150));
    expect(place()).toBeLessThan(0);
    fireEvent.pointerMove(read(), at(250));
    expect(place()).toBeGreaterThan(0);
  });

  it('should move to a neighbour that is pressed, and take the focus along', () => {
    renderPage();
    const coin = stage()[1];
    fireEvent.click(coin);
    expect(read()).toBe(coin);
    expect(document.activeElement).toBe(coin);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('should not open a story with the second of two quick clicks on a neighbour', () => {
    renderPage();
    const click = (el: Element, timeStamp: number, detail = 1) => {
      const event = new MouseEvent('click', { bubbles: true, detail });
      Object.defineProperty(event, 'timeStamp', { value: timeStamp });
      fireEvent(el, event);
    };
    const coin = stage()[1];
    click(coin, 1000);
    click(coin, 1300);
    expect(read()).toBe(coin);
    expect(screen.queryByRole('dialog')).toBeNull();
    // The keyboard's click has no count and is never too quick.
    click(coin, 1301, 0);
    expect(screen.getByRole('dialog')).toBeTruthy();
  });

  it('should open a story with the very first click', () => {
    renderPage();
    const event = new MouseEvent('click', { bubbles: true, detail: 1 });
    Object.defineProperty(event, 'timeStamp', { value: 1 });
    fireEvent(read(), event);
    expect(screen.getByRole('dialog')).toBeTruthy();
  });

  it('should let one finger move an enlarged page, and stop listening afterwards', () => {
    const view = Object.assign(new EventTarget(), { scale: 1 });
    vi.stubGlobal('visualViewport', view);
    renderPage();
    const el = document.getElementById('timeline-stage')!;
    const at = (scale: number) => {
      view.scale = scale;
      view.dispatchEvent(new Event('resize'));
      return el.hasAttribute('data-zoomed');
    };
    expect([at(1), at(2), at(1)]).toEqual([false, true, false]);
    cleanup();
    expect(at(2)).toBe(false);
    vi.unstubAllGlobals();
  });

  it('should move one story with a drag, take the focus along, and open nothing', () => {
    renderPage();
    Element.prototype.setPointerCapture = vi.fn();
    const drag = (dx: number) => {
      const from = read();
      from.focus();
      const at = (clientX: number, buttons = 1) => ({
        clientX,
        clientY: 10,
        buttons,
        pointerId: 1,
      });
      fireEvent.pointerDown(from, at(200));
      fireEvent.pointerMove(from, at(200 + dx));
      fireEvent.pointerUp(from, at(200 + dx, 0));
      fireEvent.click(from, { detail: 1 });
    };
    const shown = () => read().getAttribute('data-story');
    drag(120); // before the first
    expect(shown()).toBe('egypt-gold-jewellery');
    drag(-120);
    expect(shown()).toBe('lydia-gold-coin');
    // Enter now opens the story that is shown, not the one the drag began on.
    expect(document.activeElement).toBe(read());
    drag(-40); // too short
    expect(shown()).toBe('lydia-gold-coin');
    fireEvent.keyDown(document.querySelector('[role="tab"][aria-selected="true"]') as Element, {
      key: 'End',
    });
    drag(-120); // after the last
    expect(shown()).toBe('gold-reserves-report-2026');
    drag(120);
    expect(shown()).toBe('gold-in-things-2026');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it("should give the current button its picture's words and caption", () => {
    renderPage();
    for (const id of ['egypt-gold-jewellery', 'mali-gold-trade']) {
      fireEvent.click(document.getElementById(`timeline-tab-${id}`) as HTMLElement);
      const ids = read().getAttribute('aria-describedby')?.split(' ') ?? [];
      expect(ids).toHaveLength(2);
      const [art, caption] = ids.map((i) => document.getElementById(i) as HTMLElement);
      expect(read().contains(art)).toBe(true);
      expect(art.querySelector('img')?.alt).toBe(en[`gold-history.stories.${id}.imageAlt`]);
      expect(caption.textContent).toBe(
        id === 'mali-gold-trade'
          ? en['story-timeline.ui.illustration']
          : en[`gold-history.stories.${id}.caption`]
      );
      // The neighbours are not announced: the ruler names every story.
      expect(document.querySelectorAll('#timeline-stage [aria-describedby]')).toHaveLength(1);
      expect(screen.getAllByRole('img')).toHaveLength(1);
    }
  });

  it('should say aloud the story now shown, not the next one', () => {
    renderPage();
    const said = () =>
      [...document.querySelectorAll('[aria-live]')].map((el) => el.textContent).join('|');
    expect(said()).toBe(`Story 1 of 22: ${title('egypt-gold-jewellery')}`);
    fireEvent.click(document.querySelectorAll('.cinema-navigation button')[1]);
    expect(said()).toBe(`Story 2 of 22: ${title('lydia-gold-coin')}`);
  });

  it('should show large figures only for an exact year', () => {
    renderPage();
    const large = () =>
      document.querySelector('#timeline-stage > [aria-hidden="true"]')?.textContent;
    for (const [id, year] of [
      ['egypt-gold-jewellery', undefined],
      ['lydia-gold-coin', undefined],
      ['brazil-minas-gold', undefined],
      ['mali-gold-trade', '1324'],
      ['gold-window-1971', '1971'],
    ]) {
      fireEvent.click(document.getElementById(`timeline-tab-${id}`) as HTMLElement);
      expect(large(), id).toBe(year);
    }
  });

  it('should fade the edges of the period bar that hide names, and stop listening afterwards', () => {
    const wide = vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockReturnValue(500);
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(300);
    renderPage();
    const bar = screen.getByRole('navigation', { name: en['story-timeline.ui.periods'] });
    const at = (left: number) => {
      bar.scrollLeft = left;
      fireEvent.scroll(bar);
      return bar.dataset.fade;
    };
    expect([at(0), at(100), at(200)]).toEqual(['end', 'both', 'start']);
    wide.mockReturnValue(300);
    fireEvent(window, new Event('resize'));
    bar.scrollLeft = 0;
    fireEvent(window, new Event('resize'));
    expect(bar.dataset.fade).toBe('none');
    cleanup();
    wide.mockReturnValue(500);
    fireEvent(window, new Event('resize'));
    expect(bar.dataset.fade).toBe('none');
  });

  it('should put the chosen period in the middle again once the font has come, unless the reader moved the bar', async () => {
    let come = () => {};
    const ready = new Promise<void>((resolve) => (come = resolve));
    Object.defineProperty(document, 'fonts', { configurable: true, value: { ready } });
    let left = 100;
    vi.spyOn(HTMLElement.prototype, 'offsetLeft', 'get').mockImplementation(function (
      this: HTMLElement
    ) {
      return this.matches('[aria-current="true"]') ? left : 0;
    });
    const scrolled = async (byHand?: number) => {
      left = 100;
      renderPage();
      const bar = screen.getByRole('navigation', { name: en['story-timeline.ui.periods'] });
      expect(bar.scrollLeft).toBe(100);
      if (byHand) bar.scrollLeft = byHand;
      left = 130;
      await act(async () => come());
      const at = bar.scrollLeft;
      cleanup();
      return at;
    };
    expect([await scrolled(), await scrolled(40)]).toEqual([130, 40]);
    Reflect.deleteProperty(document, 'fonts');
  });
});
