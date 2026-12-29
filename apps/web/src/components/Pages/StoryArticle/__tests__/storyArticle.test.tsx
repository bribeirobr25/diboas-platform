/**
 * The article every Learn story is shown with (gate STORY-INVARIANTS-1): the order of its parts, its headings, the way
 * from a number to its source and back, and links by name.
 *
 * @vitest-environment happy-dom
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flattenMessages, SUPPORTED_LOCALES } from '@diboas/i18n/server';

vi.mock('@/components/UI/LocaleLink', () => ({
  LocaleLink: ({
    href,
    children,
    'aria-label': name,
  }: React.PropsWithChildren<{ href: string; 'aria-label'?: string }>) => (
    <a href={href} aria-label={name}>
      {children}
    </a>
  ),
}));

import { parseStoryText } from '@/lib/stories/richText';
import { STORIES, type StoryId } from '@/lib/stories/registry';
import type { StoryBlock, StoryPhotoData } from '@/lib/stories/types';
import { APPROVED } from '@/lib/stories/__tests__/approved';
import { STORY_NAMESPACES } from '@/lib/stories/namespaces';
import { StoryArticle } from '../StoryArticle';

const messages = (locale: string) =>
  Object.assign(
    {},
    ...STORY_NAMESPACES.map((ns) =>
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
const show = (id: StoryId, locale: string) =>
  render(<StoryArticle story={STORIES[id]} messages={messages(locale)} locale={locale} />)
    .container;
/** The figures that are diagrams, not pictures (every story has a picture since plan L25). */
const diagrams = () =>
  screen
    .getAllByRole('figure')
    .filter((f) => !f.getAttribute('aria-labelledby')?.startsWith('photo-'));
// The test DOM loads no pictures, which looks like a failed one: say they are still loading.
beforeEach(() => {
  vi.spyOn(HTMLImageElement.prototype, 'complete', 'get').mockReturnValue(false);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const CASES = (Object.keys(STORIES) as StoryId[]).flatMap((id) =>
  SUPPORTED_LOCALES.map((l) => [id, l] as const)
);

/** S: the source's number, P: the passage's. */
const BACK: Record<string, string> = {
  en: 'Back to the text, source S, passage P',
  'pt-BR': 'Voltar ao texto, fonte S, trecho P',
  es: 'Volver al texto, fuente S, pasaje P',
  de: 'Zurück zum Text, Quelle S, Textstelle P',
};
const BACK_TO_LEARN: Record<string, string> = {
  en: 'Back to Learn',
  'pt-BR': 'Voltar para a área de aprendizado',
  es: 'Volver a la sección de aprendizaje',
  de: 'Zurück zur Lernübersicht',
};

describe('the closed parts of a story', () => {
  it('should all wear the same chevron, never the browser triangle (docs #456)', () => {
    const own = readFileSync(path.resolve(__dirname, '../StoryArticle.module.css'), 'utf8');
    const shared = readFileSync(
      path.resolve(__dirname, '../../../UI/Disclosure/Disclosure.module.css'),
      'utf8'
    );
    for (const css of [own, shared]) {
      expect(css).toMatch(/\.summary \{[^}]*list-style: none;/);
      expect(css).toMatch(/\.summary::-webkit-details-marker \{\s*display: none;/);
      expect(css).toMatch(
        /\.summary::after \{[^}]*border-right: 2px solid var\(--color-teal-700\);/
      );
    }
  });
});

describe('Learn story article', () => {
  it.each(CASES)(
    'should lead back to Learn at the top, and end with one row to the stories before and after: %s in %s',
    (id, l) => {
      const page = show(id, l);
      const links = screen.getAllByRole('link', { name: BACK_TO_LEARN[l] });
      expect(links.map((a) => a.getAttribute('href'))).toEqual(['/learn']);
      const rows = page.querySelectorAll('article > nav');
      expect(rows).toHaveLength(1);
      // The folded sources come right before it; nothing follows it (docs #456 LUX-09).
      expect(rows[0].previousElementSibling?.matches('details')).toBe(true);
      expect(rows[0].nextElementSibling).toBeNull();
      // Left the story before, right the story after, in the order of the stories; at either end, all stories.
      const order = Object.keys(STORIES) as StoryId[];
      const at = order.indexOf(id);
      const near = (other: StoryId | undefined) => (other ? STORIES[other].path : '/learn/stories');
      expect([...rows[0].querySelectorAll('a')].map((a) => a.getAttribute('href'))).toEqual([
        near(order[at - 1]),
        near(order[at + 1]),
      ]);
      // Each named by its label and the exact neighbour's title; "All stories" by its label alone.
      const m = messages(l);
      const named = (other: StoryId | undefined, label: string) =>
        other ? `${m[`stories.ui.${label}`]}: ${m[`${STORIES[other].messages}.title`]}` : null;
      expect([...rows[0].querySelectorAll('a')].map((a) => a.getAttribute('aria-label'))).toEqual([
        named(order[at - 1], 'previousStory'),
        named(order[at + 1], 'nextStory'),
      ]);
    }
  );

  it.each(CASES)('should show every text once and no raw mark: %s in %s', (id, l) => {
    const page = show(id, l);
    const body = page.textContent ?? '';
    expect(body).not.toMatch(/undefined|<\/|\[[a-z]|\{[a-z]+\}|\*/);
    // Every text of the story is on the page (compared without spaces, marks, numbers of sources and word joiners).
    const plain = (s: string) => s.replace(/[\s\u2060]/g, '');
    const shown = plain(
      [...page.querySelectorAll('h1,h2,h3,p,li,summary,figcaption,caption,th,td')]
        .map((e) => {
          const copy = e.cloneNode(true) as HTMLElement;
          copy.querySelectorAll('a[href^="#"]').forEach((a) => a.remove());
          return copy.textContent;
        })
        .concat([...page.querySelectorAll('img')].map((img) => img.alt))
        .join('\n')
    );
    const root = `${STORIES[id].messages}.`;
    for (const [key, value] of Object.entries(messages(l))) {
      if (!key.startsWith(root) || /\.(description|searchTitle)$/.test(key)) continue; // search only
      const text = parseStoryText(value)
        .map((part) => ('text' in part ? part.text : ''))
        .join('');
      expect(shown, key).toContain(plain(text));
    }
    expect(
      [...page.querySelectorAll('p, h2, h3, li, th, td')].filter((e) => !e.textContent?.trim())
    ).toEqual([]);
  });

  it.each(CASES)(
    'should have one h1, h2 below it, and h3 only where it is planned: %s in %s',
    (id, l) => {
      const page = show(id, l);
      const levels = [...page.querySelectorAll('h1,h2,h3,h4,h5,h6')].map((h) => h.tagName);
      expect(levels.slice(0, 2)).toEqual(['H1', 'H2']);
      expect(levels.filter((h) => h === 'H1')).toHaveLength(1);
      const blocks: readonly StoryBlock[] = STORIES[id].blocks;
      const planned = blocks.flatMap((b) => (b.kind === 'section' ? (b.heads ?? []) : []));
      expect(levels.filter((h) => h !== 'H1' && h !== 'H2')).toEqual(planned.map(() => 'H3'));
    }
  );

  it.each(CASES)('should lead from each number to its source and back: %s in %s', (id, l) => {
    const page = show(id, l);
    const m = messages(l);
    const all = [...page.querySelectorAll('[id]')].map((e) => e.id);
    expect(new Set(all).size).toBe(all.length);
    const citations = [...page.querySelectorAll<HTMLAnchorElement>('a[id^="cite-"]')];
    const ids = STORIES[id].sources.map((s) => s.id as string);
    const cited = Object.values(APPROVED[id].citations).flat();
    expect(citations.map((a) => a.textContent)).toEqual(cited.map((s) => `${ids.indexOf(s) + 1}`));
    citations.forEach((a, nth) => {
      const i = ids.indexOf(cited[nth]);
      expect(a.getAttribute('aria-label')).toBe(
        m['stories.ui.sourceName'].replace('{n}', `${i + 1}`)
      );
      const source = page.querySelector<HTMLElement>(a.getAttribute('href') as string)!;
      expect(source.getAttribute('tabindex')).toBe('-1');
      const link = source.querySelector('a[target]')!;
      expect(link.getAttribute('href')).toBe(STORIES[id].sources[i].url);
      expect(link.textContent).toBe(m[`${STORIES[id].messages}.sources.${ids[i]}`]);
      expect(link.getAttribute('hreflang')).toBe(STORIES[id].sources[i].language);
      expect(link.getAttribute('rel')).toContain('noopener');
      const backs = [...source.querySelectorAll<HTMLAnchorElement>('a[href^="#cite-"]')];
      // Each arrow shows its number and says it, also a single one.
      expect(backs.map((b) => b.textContent)).toEqual(backs.map((_, k) => `${k + 1}`));
      const name = BACK[l];
      expect(backs.map((b) => b.getAttribute('aria-label'))).toEqual(
        backs.map((_, k) => name.replace('S', `${i + 1}`).replace('P', `${k + 1}`))
      );
      // They come first and in reading order.
      expect([...source.children].slice(0, backs.length)).toEqual(backs);
      const order = citations.map((c) => `#${c.id}`);
      const at = backs.map((b) => order.indexOf(b.getAttribute('href') as string));
      expect(at).toEqual([...at].sort((x, y) => x - y));
      expect(backs.map((b) => b.getAttribute('href'))).toContain(`#${a.id}`);
      expect(backs).toHaveLength(cited.filter((s) => s === cited[nth]).length);
    });
  });

  it.each(CASES)('should name every labelled part by a text that exists: %s in %s', (id, l) => {
    const page = show(id, l);
    const labelled = [...page.querySelectorAll('[aria-labelledby], section, figure')];
    expect(labelled.length).toBeGreaterThan(3);
    for (const e of labelled) {
      const label = page.querySelector(`#${e.getAttribute('aria-labelledby')}`);
      expect(label?.textContent, e.outerHTML.slice(0, 80)).toBeTruthy();
      expect(e.contains(label)).toBe(true);
    }
  });

  it('should name the language of a source only when it is not the language of the page', () => {
    show('monetary-reforms', 'pt-BR');
    const items = screen.getAllByRole('listitem').filter((li) => li.id.startsWith('source-'));
    expect(items[1].textContent).not.toContain('em português');
    expect(items[2].textContent).toContain('(em espanhol)');
    expect(items[3].textContent).toContain('(em inglês)');
  });

  it('should tell the reform story in the approved order, with its figure as a list of three', () => {
    const page = show('monetary-reforms', 'en');
    const text = page.textContent ?? '';
    const order = [
      'When countries change their money',
      'What changes when money changes?',
      'Three different changes',
      'Historical examples, not a ranking.',
      'Brazil · A new way',
      'Argentina · When the rules',
      'Zimbabwe · A new currency',
      'Why look beyond',
      'our plans?',
      'Want to explore this',
      'What is a financial reset?',
      'The numbers in the text lead here',
    ].map((s) => text.indexOf(s));
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(order).not.toContain(-1);
    const cards = within(diagrams()[0]).getAllByRole('listitem');
    expect(cards.map((c) => [...c.children].map((e) => e.textContent))).toEqual([
      ['1994', 'Brazil', 'Prices measured differently; new currency'],
      ['2001–02', 'Argentina', 'Fixed exchange rule ends; access restrictions and conversion'],
      ['2024', 'Zimbabwe', 'New currency; sharp fall in value within months'],
    ]);
    expect(
      page.querySelector('details:not(:has(#story-sources-title))')?.hasAttribute('open')
    ).toBe(false);
  });

  it('should open the page each name stands for', () => {
    show('monetary-reforms', 'en');
    const href = (name: string) => screen.getByRole('link', { name }).getAttribute('href');
    expect(href('the story of the ZiG')).toBe('/learn/gold-history#story-zimbabwe-zig');
    expect(href('The official promise about gold ends')).toBe(
      '/learn/gold-history#story-gold-window-1971'
    );
    // The calculator opens below the text: no second way to it inside the sentence.
    expect(screen.queryByRole('link', { name: 'inflation impact calculator' })).toBeNull();
    expect(href('Practice mode')).toBe('https://app.diboas.com');
    expect(screen.getAllByRole('link', { name: 'Back to Learn' })).toHaveLength(1);
  });

  it('should tell the Franklin story in the approved order, with the print after the first section', () => {
    const page = show('franklin-compound-interest', 'en');
    const text = page.textContent ?? '';
    const order = [
      'Saving and investing',
      '1789\u2060–\u20601990s · United States',
      'A gift designed to outlive its giver',
      'A little help can open a door',
      'in a print made between 1763 and 1785',
      'Edward Fisher, after Mason Chamberlin',
      'A plan for people he would never meet',
      'try a tiny example',
      '100 units of money at 5% a year',
      'In the second year you earn',
      'About this example',
      'What became of the gift?',
      'my plans?',
      'Curious about the arithmetic?',
      'The numbers in the text lead here',
    ].map((s) => text.indexOf(s));
    expect(order).not.toContain(-1);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    const print = screen.getByRole('img');
    expect(print.getAttribute('alt')).toContain('An engraving of Benjamin Franklin seated');
    expect(print.getAttribute('src')).toContain('franklin-print');
    expect(print.getAttribute('loading')).toBe('eager');
    expect([print.getAttribute('width'), print.getAttribute('height')]).toEqual(['775', '1024']);
    expect(page.querySelector('details:not(:has(#story-sources-title))')).toBeNull();
  });

  it.each([
    ['en', 'Balance (interest kept)', 'Interest that year', 'Starting value: 100'],
    ['pt-BR', 'Saldo (juros mantidos)', 'Juros do ano', 'Valor inicial: 100'],
    ['es', 'Saldo (sin retirar intereses)', 'Intereses del año', 'Valor inicial: 100'],
    ['de', 'Guthaben (Zinsen bleiben)', 'Zinsen des Jahres', 'Ausgangswert: 100'],
  ])('should name columns and dashed lines rightly in %s', (l, balance, interest, start) => {
    show('franklin-compound-interest', l);
    const heads = screen.getAllByRole('columnheader').map((head) => head.textContent);
    expect(heads.slice(1)).toEqual([balance, interest]);
    // Both charts of the growth story start at the same value.
    show('growth-is-not-a-straight-line', l);
    expect(screen.getAllByText(start)).toHaveLength(2);
  });

  it('should show the example as a table whose cells are read with their headings', () => {
    show('franklin-compound-interest', 'en');
    const table = screen.getByRole('table', { name: '100 units of money at 5% a year' });
    expect(within(table).getAllByRole('columnheader')).toHaveLength(3);
    expect(
      within(table)
        .getAllByRole('row')
        .map((row) => [...row.children].map((cell) => cell.textContent))
    ).toEqual([
      ['When', 'Balance (interest kept)', 'Interest that year'],
      ['At the start', '100.00', 'none yet'],
      ['After 1 year', '105.00', '5.00'],
      ['After 2 years', '110.25', '5.250.25 of it is interest on interest'],
    ]);
    for (const head of within(table).getAllByRole('columnheader'))
      expect(head.getAttribute('scope')).toBe('col');
    for (const head of within(table).getAllByRole('rowheader'))
      expect(head.getAttribute('scope')).toBe('row');
  });

  it('should put the calculator right below the sentence that names it, and link the conversation and the print', () => {
    render(
      <StoryArticle
        story={STORIES['franklin-compound-interest']}
        messages={messages('en')}
        locale="en"
        toolPanel={<div data-testid="panel" />}
      />
    );
    const sentence = screen.getByText(/In the compound interest calculator you can choose/);
    expect(sentence.nextElementSibling).toBe(screen.getByTestId('panel'));
    expect(screen.queryByRole('link', { name: 'compound interest calculator' })).toBeNull();
    const href = (name: RegExp | string) => screen.getByRole('link', { name }).getAttribute('href');
    expect(href('How money can grow')).toBe('/learn/compound-interest');
    // The line under the print as Bitcoin History writes it (plan L25): credit · rights · Original source.
    const source = screen.getByRole('link', { name: 'Original source' });
    expect(source.getAttribute('href')).toBe('https://www.loc.gov/pictures/item/2003674083/');
    expect(source.getAttribute('rel')).toContain('noopener');
    expect(screen.getByText(/Library of Congress, LC-DIG/).getAttribute('lang')).toBe('en');
    expect(source.parentElement?.textContent).toContain(
      'No known restrictions (Library of Congress)'
    );
  });

  it('should show the description in place of a picture that cannot be loaded', () => {
    show('franklin-compound-interest', 'en');
    fireEvent.error(screen.getByRole('img'));
    expect(screen.queryByRole('img')).toBeNull();
    expect(screen.getByTestId('story-picture-missing').textContent).toContain(
      'An engraving of Benjamin Franklin seated'
    );
  });

  it('should tell the growth conversation in the approved order, its detail closed at first', () => {
    const page = show('growth-is-not-a-straight-line', 'en');
    const text = page.textContent ?? '';
    const order = [
      'Example with invented numbers',
      'Growth is not a straight line',
      'a family trip',
      'Back to the start?',
      'an increase of 25%',
      'Same percentages, different starting amounts',
      'an invented two-year example',
      'And what about interest?',
      'If the terms are fulfilled',
      'An agreed rate, with interest left in the account',
      'That is compound interest',
      'Simplified examples only',
      'the date of your goal',
      'A little more detail',
      'How contributions, payments',
      'Two people can put in',
      'back to everyday life',
      'Educational conversation only',
      'Keep exploring',
      'The numbers in the text lead here',
    ].map((s) => text.indexOf(s));
    expect(order).not.toContain(-1);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    const folded = page.querySelectorAll<HTMLDetailsElement>(
      'details:not(:has(#story-sources-title))'
    );
    expect(folded).toHaveLength(1);
    expect(folded[0].open).toBe(false);
    expect(folded[0].querySelectorAll('p')).toHaveLength(2);
    expect(folded[0].closest('section')?.querySelector('h2')?.closest('details')).toBeNull();
  });

  it('should show both diagrams as lists whose bars have the height of their number', () => {
    show('growth-is-not-a-straight-line', 'de');
    const [changing, fixed] = diagrams();
    const words = (figure: HTMLElement) =>
      within(figure)
        .getAllByRole('listitem')
        .map((li) => [...li.querySelectorAll('span, strong')].map((e) => e.textContent));
    expect(words(changing)).toEqual([
      ['Anfang', '100', ''],
      ['Jahr 1', '80', '−20%'],
      ['Jahr 2', '96', '+20%'],
    ]);
    expect(words(fixed)).toEqual([
      ['Anfang', '100', ''],
      ['Jahr 1', '105', '+5%'],
      ['Jahr 2', '110,25', '+5%'],
    ]);
    for (const [figure, values] of [
      [changing, [100, 80, 96]],
      [fixed, [100, 105, 110.25]],
    ] as const) {
      // Safari drops a list without markers unless the role is written.
      expect(figure.querySelector('ol')?.getAttribute('role')).toBe('list');
      const bars = [...figure.querySelectorAll('rect')];
      expect(bars.map((b) => Number(b.getAttribute('height')))).toEqual(values);
      for (const b of bars) {
        // One scale from zero to 120 for both, standing on the ground line.
        expect(Number(b.getAttribute('y')) + Number(b.getAttribute('height'))).toBe(120);
        expect(b.closest('svg')?.getAttribute('viewBox')).toBe('0 0 100 120');
        expect(b.closest('svg')?.getAttribute('aria-hidden')).toBe('true');
      }
      // The dashed line is explained in words, before the bars; its sample is not a line of the drawing.
      const legend = within(figure).getByText('Ausgangswert: 100');
      expect(legend.querySelector('[aria-hidden="true"]')).not.toBeNull();
      expect(
        legend.compareDocumentPosition(figure.querySelector('ol') as Element) &
          Node.DOCUMENT_POSITION_FOLLOWING
      ).toBeTruthy();
      for (const l of figure.querySelectorAll('line'))
        expect([l.getAttribute('y1'), l.getAttribute('y2')]).toEqual(['20', '20']);
    }
  });

  it('should open the talk and the Franklin story, which leads back here', () => {
    const href = (name: string) => screen.getByRole('link', { name }).getAttribute('href');
    show('growth-is-not-a-straight-line', 'en');
    expect(href('How money can grow')).toBe('/learn/compound-interest');
    expect(href('A gift designed to outlive its giver')).toBe('/learn/franklin-compound-interest');
    // The calculator opens below the sentence that names it, not from a link inside it.
    expect(document.body.textContent).toContain('In the asset history calculator you can compare');
    expect(screen.queryByRole('link', { name: 'asset history calculator' })).toBeNull();
    cleanup();
    show('franklin-compound-interest', 'en');
    expect(href('Growth is not a straight line')).toBe('/learn/growth-is-not-a-straight-line');
  });

  it('should tell the story of Germany in the approved order, with its two photographs', () => {
    const page = show('germany-hyperinflation-1923', 'en');
    const text = page.textContent ?? '';
    const order = [
      'Germany · 1914',
      "When tomorrow's groceries cost more",
      'Have you ever taken',
      'October 1923. According to the archive',
      'How did it get to this point?',
      'The government kept borrowing',
      'A shopping list that changed every day',
      'not a bigger loaf',
      'The same kilo of bread',
      'Around 69,000 marks',
      'More than 200 billion marks',
      'not a national price index',
      'paid daily',
      'A new currency',
      'for one trillion old marks',
      'November 1923, Berlin.',
      'Being able to compare prices',
      'what does this have to do',
      'example is invented',
      'Keep exploring',
      'The numbers in the text lead here',
    ].map((s) => text.indexOf(s));
    expect(order).not.toContain(-1);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(text).not.toMatch(/→|times (more|as)|×/);
  });

  it('should show a licensed photograph from its original file, with credit, licence and changes', () => {
    show('germany-hyperinflation-1923', 'de');
    const [pad, bread, queue] = screen.getAllByRole('figure');
    expect(within(bread).getAllByRole('listitem')).toHaveLength(2);
    expect(bread.querySelector('ul')?.getAttribute('role')).toBe('list');
    for (const [figure, file, credit, loading, priority] of [
      [pad, 'million-mark-pad', 'Bild 102-00193', 'eager', 'high'],
      [queue, 'rentenmark-queue', 'Bild 183-H29263', 'lazy', null],
    ] as const) {
      const img = within(figure).getByRole('img');
      expect(new URL(img.getAttribute('src')!, 'http://x').pathname).toBe(
        `/assets/stories/${file}.jpg`
      );
      expect(img.getAttribute('srcset')).toBeNull();
      expect(img.getAttribute('loading')).toBe(loading);
      expect(img.getAttribute('fetchpriority')).toBe(priority);
      // Credit · licence · Original source, as Bitcoin History writes it (plan L25).
      const [licence, source] = within(figure).getAllByRole('link');
      expect(
        within(figure).getByText(`Bundesarchiv, ${credit} / CC-BY-SA 3.0`).getAttribute('lang')
      ).toBe('de');
      expect(source.textContent).toBe('Originalquelle');
      expect(source.getAttribute('href')).toContain('commons.wikimedia.org/wiki/File:Bundesarchiv');
      expect(licence.textContent).toBe('CC BY-SA 3.0 DE');
      expect(licence.getAttribute('rel')).toContain('license');
      expect(licence.getAttribute('href')).toBe(
        'https://creativecommons.org/licenses/by-sa/3.0/de/deed.en'
      );
      expect(figure.textContent).toContain('von uns nicht verändert');
    }
  });

  it('should import into the server-rendered article no client module but those that take only data', () => {
    // The article renders on the server and hands its pictures a translator, a function. A client module cannot receive
    // one: the shared credit line in a 'use client' file failed every story with a picture on the production build
    // (plan L25 PR 4c), while this test's render passed. Followed through every server module it imports, with the
    // directive found after any comments (audit: LocaleLink has a comment above it).
    const dir = path.resolve(__dirname, '..');
    const SRC = path.resolve(__dirname, '../../../..');
    const resolve = (from: string, spec: string) => {
      const base = spec.startsWith('@/')
        ? path.join(SRC, spec.slice(2))
        : path.resolve(path.dirname(from), spec);
      return ['.tsx', '.ts', '/index.ts', '/index.tsx'].map((ext) => base + ext).find(existsSync);
    };
    const isClient = (text: string) =>
      /^['"]use client['"]/.test(text.replace(/^(\s|\/\/[^\n]*\n|\/\*[\s\S]*?\*\/)*/, ''));
    const clientImports = new Set<string>();
    const seen = new Set<string>();
    const visit = (file: string) => {
      if (seen.has(file)) return;
      seen.add(file);
      for (const [, spec] of readFileSync(file, 'utf8').matchAll(/from '((?:\.|@\/)[^']+)'/g)) {
        const found = resolve(file, spec);
        if (!found || !found.includes(`${path.sep}components${path.sep}`)) continue;
        if (isClient(readFileSync(found, 'utf8'))) clientImports.add(path.relative(SRC, found));
        else visit(found);
      }
    };
    // The article and its parts; StoryPage is the page around it (providers, footer, tool panel), given data only.
    for (const f of readdirSync(dir).filter(
      (name) => name.endsWith('.tsx') && name !== 'StoryPage.tsx'
    ))
      visit(path.join(dir, f));
    expect(isClient("/**\n * A comment.\n */\n'use client';\n")).toBe(true);
    expect(isClient("import x from 'y';\n'use client';\n")).toBe(false);
    // Each takes only data: the sources' fold (id, title, server-rendered children), a locale link (href, children),
    // the picture with its fallback.
    expect([...clientImports].sort()).toEqual([
      'components/UI/Disclosure/Disclosure.tsx',
      'components/UI/LocaleLink.tsx',
      'components/UI/PictureWithFallback.tsx',
    ]);
  });

  it.each(SUPPORTED_LOCALES)(
    'should show the six new pictures of docs #464 with their caption and the line Bitcoin History writes, in %s',
    (locale) => {
      const m = messages(locale);
      for (const id of [
        'monetary-reforms',
        'hyperinflation-history',
        'dollar-role-scenarios',
        'phone-banking',
        'growth-is-not-a-straight-line',
        'stablecoins',
      ] as const) {
        const [photo] = STORIES[id].photos as readonly StoryPhotoData[];
        show(id, locale);
        const figure = screen
          .getAllByRole('figure')
          .find((f) => f.getAttribute('aria-labelledby') === `photo-${photo.id}`)!;
        const texts = `${STORIES[id].messages}.photos.${photo.id}`;
        const img = within(figure).getByRole('img');
        expect(img.getAttribute('alt')).toBe(m[`${texts}.alt`]);
        // Made smaller live by the image service, never served as it is.
        expect(img.getAttribute('src')).toContain('/_next/image');
        expect(figure.textContent).toContain(m[`${texts}.caption`]);
        const links = within(figure).queryAllByRole('link');
        if (photo.kind === 'illustration') {
          expect(figure.textContent).toContain(m['story-timeline.ui.aiGenerated']);
          expect(links).toEqual([]);
        } else {
          expect(within(figure).getByText(photo.credit).getAttribute('lang')).toBe(photo.language);
          const source = links.at(-1)!;
          expect([source.textContent, source.getAttribute('href')]).toEqual([
            m['story-timeline.ui.originalSource'],
            photo.source,
          ]);
          expect(links.length).toBe(photo.licence ? 2 : 1);
          if (photo.licence) expect(links[0].getAttribute('href')).toBe(photo.licence);
        }
        cleanup();
      }
    }
  );

  it('should lead between the story of Germany and the story of new currencies', () => {
    const href = (name: string) => screen.getByRole('link', { name }).getAttribute('href');
    show('germany-hyperinflation-1923', 'en');
    expect(href('When countries change their money')).toBe('/learn/monetary-reforms');
    expect(screen.queryByRole('link', { name: 'inflation impact calculator' })).toBeNull();
    cleanup();
    show('monetary-reforms', 'en');
    expect(href("When tomorrow's groceries cost more")).toBe('/learn/germany-hyperinflation-1923');
  });

  it('should tell the story of the dollar in the approved order, its possibilities without a rank', () => {
    const page = show('dollar-role-scenarios', 'en');
    const text = page.textContent ?? '';
    const order = [
      'Hypothetical scenarios',
      "What if the dollar's role in the world changed?",
      'A question at the kitchen table',
      'One currency, several jobs',
      'Four jobs a currency can do',
      'say nothing about their importance',
      'A change in one job',
      'What has actually happened?',
      'A change that took place: 1971',
      'A proposal: 2009',
      'What the figures show: 2024 to 2026',
      '56.33%',
      'Talks that continue: 2025 and 2026',
      'An alternative that already exists',
      'What experts discuss: 2026',
      'Four possibilities, not four steps',
      'has a date',
      'imaginary',
      'The dollar remains widely used',
      'Diversification happens gradually',
      'Several currencies share a larger role',
      'A sudden disruption occurs',
      'What could this mean for a household?',
      'Imagine a trip costing',
      'Two imaginary exchange rates',
      'Conversions before fees',
      'In example B',
      'Groceries and energy',
      'Wages and borrowing',
      'Three questions worth keeping',
      'not a forecast',
      'Keep exploring',
      'The numbers in the text lead here',
    ].map((s) => text.indexOf(s));
    expect(order).not.toContain(-1);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    // Each small heading stands directly above its own paragraph.
    for (const h of page.querySelectorAll('h3')) expect(h.nextElementSibling?.tagName).toBe('P');
    // No arrow, no numbered list and no picture that would make the possibilities a sequence.
    expect([...page.querySelectorAll('ol')].map((ol) => ol.children[0].id)).toEqual([
      'source-dollar-role',
    ]);
    expect(text).not.toMatch(/→|⇒/);
    // Nothing folded away, and no picture but the story's approved one (plan L25).
    expect(page.querySelector('details:not(:has(#story-sources-title))')).toBeNull();
    expect(
      [...page.querySelectorAll('img')].filter(
        (i) => !i.closest('figure[aria-labelledby^="photo-"]')
      )
    ).toEqual([]);
    expect(page.querySelectorAll('figure[aria-labelledby^="photo-"]')).toHaveLength(1);
  });

  it.each([
    ['en', ['Prices', 'Payments', 'Borrowing', 'Official reserves']],
    ['pt-BR', ['Preços', 'Pagamentos', 'Empréstimos', 'Reservas oficiais']],
    ['es', ['Precios', 'Pagos', 'Préstamos', 'Reservas oficiales']],
    ['de', ['Preise', 'Zahlungen', 'Kredite', 'Amtliche Reserven']],
  ])(
    'should show the four jobs of a currency as a list, each with its own icon, in %s',
    (l, jobs) => {
      show('dollar-role-scenarios', l);
      const list = within(diagrams()[0]).getByRole('list');
      const items = within(list).getAllByRole('listitem');
      expect(items.map((li) => li.textContent)).toEqual(jobs);
      const icons = items.map((li) => li.querySelector('svg')!);
      expect(icons.every((svg) => svg.getAttribute('aria-hidden') === 'true')).toBe(true);
      // Price tag, arrows both ways, paper, bank building: an icon must not stand beside another word.
      expect(icons.map((svg) => /lucide-([a-z-]+)/.exec(svg.getAttribute('class')!)?.[1])).toEqual([
        'tag',
        'arrow-left-right',
        'file-text',
        'landmark',
      ]);
    }
  );

  it('should show the two invented exchange rates as a table read with its headings', () => {
    show('dollar-role-scenarios', 'en');
    const table = screen.getByRole<HTMLTableElement>('table', {
      name: 'Two imaginary exchange rates Amounts in local units',
    });
    expect([...table.rows].map((row) => [...row.cells].map((cell) => cell.textContent))).toEqual([
      ['Example A', 'Example B'],
      ['US$1'],
      ['30', '34'],
      ['Trip costing US$1,000'],
      ['30,000', '34,000'],
      ['Loan instalment of US$100'],
      ['3,000', '3,400'],
    ]);
    for (const head of table.rows[0].cells) expect(head.getAttribute('scope')).toBe('col');
    // Each case is a group of its own: its name, then its two amounts.
    const cases = [...table.querySelectorAll('tbody')].map((body) => body.querySelector('th'));
    expect(cases.map((head) => [head?.scope, head?.colSpan])).toEqual(
      Array(3).fill(['rowgroup', 2])
    );
    expect(table.closest('figure')?.querySelector('figcaption')?.textContent).toContain(
      'not a real exchange rate'
    );
  });

  it.each([
    [
      'en',
      'The official promise about gold ends',
      'When countries change their money',
      'Gold: the story of a metal people value',
    ],
    [
      'pt-BR',
      'A promessa oficial ligada ao ouro chega ao fim',
      'Quando os países mudam o dinheiro',
      'Ouro: a história de um metal valorizado pelas pessoas',
    ],
    [
      'es',
      'Termina la promesa oficial ligada al oro',
      'Cuando los países cambian su dinero',
      'Oro: la historia de un metal que valoramos',
    ],
    [
      'de',
      'Das amtliche Goldversprechen endet',
      'Wenn Länder ihr Geld verändern',
      'Gold: die Geschichte eines Metalls, dem Menschen Wert geben',
    ],
  ])('should lead from the dollar to the pages it names in %s', (l, promise, reforms, gold) => {
    show('dollar-role-scenarios', l);
    const href = (name: string) => screen.getByRole('link', { name }).getAttribute('href');
    expect(href(promise)).toBe('/learn/gold-history#story-gold-window-1971');
    expect(href(reforms)).toBe('/learn/monetary-reforms');
    expect(href(gold)).toBe('/learn/gold-history');
  });

  it('should tell the story of the stablecoins in the approved order, its risks in the open', () => {
    const page = show('stablecoins', 'en');
    const text = page.textContent ?? '';
    const order = [
      'Everyday conversation',
      'What are stablecoins?',
      'Money for the groceries',
      'What does “stable” mean here?',
      'What stands behind that dollar?',
      'This is called redemption',
      'How a token becomes money you can spend',
      'One common design, simplified',
      'Who may ask the company directly',
      'Is it the same as money in the bank?',
      'Back to the groceries',
      'Here are two invented examples',
      'Two invented examples with 100 tokens',
      'neither prices nor usual fees',
      'Between the wallet and the shopping basket',
      'What could get in the way?',
      'Where do they appear in payments?',
      'Questions worth asking',
      'The numbers in the text lead here',
    ].map((s) => text.indexOf(s));
    expect(order).not.toContain(-1);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    // Nothing is folded away, and no picture promises a coin.
    // Nothing folded away, and no picture but the story's approved one (plan L25).
    expect(page.querySelector('details:not(:has(#story-sources-title))')).toBeNull();
    expect(
      [...page.querySelectorAll('img')].filter(
        (i) => !i.closest('figure[aria-labelledby^="photo-"]')
      )
    ).toEqual([]);
    expect(page.querySelectorAll('figure[aria-labelledby^="photo-"]')).toHaveLength(1);
  });

  it.each([
    [
      'en',
      [
        'The company issues the tokens and keeps the reserves',
        'The tokens move from wallet to wallet',
        'A holder gives tokens back or finds a buyer',
        'The money is exchanged and reaches you: now you can spend it',
      ],
    ],
    [
      'pt-BR',
      [
        'A empresa emite os tokens e guarda as reservas',
        'Os tokens vão de uma carteira para outra',
        'Quem tem os tokens os devolve ou encontra um comprador',
        'O dinheiro é trocado e chega até você: agora dá para gastar',
      ],
    ],
    [
      'es',
      [
        'La empresa emite los tokens y guarda las reservas',
        'Los tokens van de una cartera a otra',
        'Quien tiene los tokens los devuelve o encuentra un comprador',
        'El dinero se cambia y te llega: ahora puedes gastarlo',
      ],
    ],
    [
      'de',
      [
        'Das Unternehmen gibt die Token aus und hält die Reserven',
        'Die Token wandern von Wallet zu Wallet',
        'Wer Token hat, gibt sie zurück oder findet einen Käufer',
        'Das Geld wird umgetauscht und kommt bei dir an: Jetzt kannst du es ausgeben',
      ],
    ],
  ])('should show the way to money that can be spent as four numbered steps in %s', (l, steps) => {
    show('stablecoins', l);
    const list = within(diagrams()[0]).getByRole('list');
    expect(list.tagName).toBe('OL');
    const items = within(list).getAllByRole('listitem');
    expect(items.map((li) => [...li.children].map((el) => el.textContent))).toEqual(
      steps.map((step, i) => [`${i + 1}`, step])
    );
  });

  it('should show the two invented examples as a table read with its headings', () => {
    show('stablecoins', 'en');
    const table = screen.getByRole<HTMLTableElement>('table', {
      name: 'Two invented examples with 100 tokens Amounts in US dollars',
    });
    expect([...table.rows].map((row) => [...row.cells].map((cell) => cell.textContent))).toEqual([
      ['Example A', 'Example B'],
      ['One token on the market'],
      ['1.00', '0.95'],
      ['100 tokens on the market'],
      ['100', '95'],
      ['After 3 dollars in fees'],
      ['97', '92'],
    ]);
  });

  it.each([
    [
      'en',
      'When countries change their money',
      'How money began to arrive in seconds',
      "What if the dollar's role in the world changed?",
    ],
    [
      'pt-BR',
      'Quando os países mudam o dinheiro',
      'Como o dinheiro passou a chegar em segundos',
      'E se o papel do dólar no mundo mudasse?',
    ],
    [
      'es',
      'Cuando los países cambian su dinero',
      'Cómo el dinero empezó a llegar en segundos',
      '¿Y si cambiara el papel del dólar en el mundo?',
    ],
    [
      'de',
      'Wenn Länder ihr Geld verändern',
      'Wie Geld lernte, in Sekunden anzukommen',
      'Was wäre, wenn sich die weltweite Rolle des Dollars ändern würde?',
    ],
  ])('should lead from the stablecoins to the stories it names in %s', (l, ...names) => {
    show('stablecoins', l);
    const href = (name: string) => screen.getByRole('link', { name }).getAttribute('href');
    expect(names.map(href)).toEqual([
      '/learn/monetary-reforms',
      '/learn/payment-history',
      '/learn/dollar-role-scenarios',
    ]);
  });

  it.each([
    ['stablecoins', [false]],
    ['phone-banking', [true, true]],
    ['hyperinflation-history', [true]],
  ] as const)('should let words wrap only in the tables that hold sentences: %s', (id, wrap) => {
    const tables = [...show(id, 'de').querySelectorAll('table')];
    expect(tables.map((table) => table.className.includes('tableWords'))).toEqual(wrap);
  });

  it('should tell the story of the bank in the phone in the approved order, nothing folded away', () => {
    const page = show('phone-banking', 'en');
    const text = page.textContent ?? '';
    const order = [
      'Everyday conversation',
      'When the bank fit in your phone',
      'A whole morning in a few minutes',
      'Things that look alike',
      'Another road to an account',
      'What if the company fails?',
      'Imagine two people who both see 100',
      'The same number, two promises',
      'not every balance is covered',
      'Many countries have a deposit guarantee',
      'Free to open, not always free to use',
      'Here are two invented services',
      'Cost of one month',
      'not a recommendation',
      'Neither is better for everyone',
      'When something goes wrong',
      'Questions behind the small screen',
      'The numbers in the text lead here',
    ].map((s) => text.indexOf(s));
    expect(order).not.toContain(-1);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    // Nothing folded away, and no picture but the story's approved one (plan L25).
    expect(page.querySelector('details:not(:has(#story-sources-title))')).toBeNull();
    expect(
      [...page.querySelectorAll('img')].filter(
        (i) => !i.closest('figure[aria-labelledby^="photo-"]')
      )
    ).toEqual([]);
    expect(page.querySelectorAll('figure[aria-labelledby^="photo-"]')).toHaveLength(1);
  });

  it.each([
    [
      'en',
      [
        'The same number, two promises What stands behind 100',
        'Two invented services Cost of one month, in units of money',
      ],
      [
        ['Bank deposit', 'Balance at a payment company'],
        ['Who owes you the money'],
        ['The bank', 'The payment company'],
        ['If it fails'],
        [
          'A deposit guarantee can pay, up to a limit',
          'If it was kept apart, it can be paid back, perhaps later and not in full',
        ],
      ],
      [
        ['Service A', 'Service B'],
        ['How it charges'],
        ['2 for each withdrawal', '5 a month, four withdrawals included'],
        ['No withdrawal'],
        ['0', '5'],
        ['Four withdrawals'],
        ['8', '5'],
      ],
    ],
    [
      'pt-BR',
      [
        'O mesmo número, duas promessas O que há por trás de 100',
        'Dois serviços inventados Custo de um mês, em unidades de dinheiro',
      ],
      [
        ['Depósito bancário', 'Saldo em empresa de pagamentos'],
        ['Quem deve o dinheiro a você'],
        ['O banco', 'A empresa de pagamentos'],
        ['Se quebrar'],
        [
          'Uma garantia de depósitos pode pagar, até um limite',
          'Se estava separado, pode ser devolvido, talvez mais tarde e não por inteiro',
        ],
      ],
      [
        ['Serviço A', 'Serviço B'],
        ['Como cobra'],
        ['2 por saque', '5 por mês, quatro saques incluídos'],
        ['Nenhum saque'],
        ['0', '5'],
        ['Quatro saques'],
        ['8', '5'],
      ],
    ],
    [
      'es',
      [
        'El mismo número, dos promesas Qué hay detrás de 100',
        'Dos servicios inventados Coste de un mes, en unidades de dinero',
      ],
      [
        ['Depósito bancario', 'Saldo en una empresa de pagos'],
        ['Quién te debe el dinero'],
        ['El banco', 'La empresa de pagos'],
        ['Si quiebra'],
        [
          'Una garantía de depósitos puede pagar, hasta un límite',
          'Si estaba separado, puede devolverse, quizá más tarde y no completo',
        ],
      ],
      [
        ['Servicio A', 'Servicio B'],
        ['Cómo cobra'],
        ['2 por cada retirada', '5 al mes, cuatro retiradas incluidas'],
        ['Ninguna retirada'],
        ['0', '5'],
        ['Cuatro retiradas'],
        ['8', '5'],
      ],
    ],
    [
      'de',
      [
        'Dieselbe Zahl, zwei Versprechen Was hinter 100 steht',
        'Zwei erfundene Dienste Kosten in einem Monat, in Geldeinheiten',
      ],
      [
        ['Bankeinlage', 'Guthaben bei einem Zahlungsdienst'],
        ['Wer dir das Geld schuldet'],
        ['Die Bank', 'Der Zahlungsdienst'],
        ['Bei einer Pleite'],
        [
          'Eine Einlagensicherung kann zahlen, bis zu einer Obergrenze',
          'Wurde es getrennt gehalten, kann es zurückkommen, vielleicht später und nicht ganz',
        ],
      ],
      [
        ['Dienst A', 'Dienst B'],
        ['So wird berechnet'],
        ['2 je Abhebung', '5 im Monat, vier Abhebungen inklusive'],
        ['Keine Abhebung'],
        ['0', '5'],
        ['Vier Abhebungen'],
        ['8', '5'],
      ],
    ],
  ] as [string, string[], string[][], string[][]][])(
    'should show its two tables cell by cell, each named by its title, in %s',
    (l, names, promises, services) => {
      show('phone-banking', l);
      const cells = (name: string) =>
        [...screen.getByRole<HTMLTableElement>('table', { name }).rows].map((row) =>
          [...row.cells].map((cell) => cell.textContent)
        );
      expect(screen.getAllByRole('table')).toHaveLength(2);
      expect(cells(names[0])).toEqual(promises);
      expect(cells(names[1])).toEqual(services);
    }
  );

  it.each([
    ['en', 'How money began to arrive in seconds', 'What are stablecoins?'],
    ['pt-BR', 'Como o dinheiro passou a chegar em segundos', 'O que são stablecoins?'],
    ['es', 'Cómo el dinero empezó a llegar en segundos', '¿Qué son las stablecoins?'],
    ['de', 'Wie Geld lernte, in Sekunden anzukommen', 'Was sind Stablecoins?'],
  ])('should lead from the bank in the phone to the stories it names in %s', (l, ...names) => {
    show('phone-banking', l);
    const href = (name: string) => screen.getByRole('link', { name }).getAttribute('href');
    expect(names.map(href)).toEqual(['/learn/payment-history', '/learn/stablecoins']);
  });

  it('should tell the three hyperinflations in the approved order, nothing folded away', () => {
    const page = show('hyperinflation-history', 'en');
    const text = page.textContent ?? '';
    const order = [
      'Money and purchasing power',
      'When prices rise too fast',
      'When does a price rise become something bigger?',
      'The table uses exactly 50%',
      'What the same basket costs',
      'not a forecast',
      'Germany · Paid every day',
      'Counting in coal and cooking oil',
      'When people left their own money behind',
      'What the three have in common',
      'Each story began differently',
      'Three cases, three endings',
      'not a ranking',
      'The endings have something in common too',
      'And what does this have to do with my shopping?',
      'Keep exploring',
      'The numbers in the text lead here',
    ].map((s) => text.indexOf(s));
    expect(order).not.toContain(-1);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    // Nothing folded away, and no picture but the story's approved one (plan L25).
    expect(page.querySelector('details:not(:has(#story-sources-title)), button')).toBeNull();
    expect(
      [...page.querySelectorAll('img')].filter(
        (i) => !i.closest('figure[aria-labelledby^="photo-"]')
      )
    ).toEqual([]);
    expect(page.querySelectorAll('figure[aria-labelledby^="photo-"]')).toHaveLength(1);
  });

  it.each([
    [
      'en',
      'What the same basket costs A basket that costs 100 today',
      [
        ['50% a year', '50% a month'],
        ['After 1 month'],
        ['103', '150'],
        ['After 3 months'],
        ['111', '338'],
        ['After 12 months'],
        ['150', '12,975'],
      ],
      'Three cases, three endings',
      [
        ['1923', 'Germany', 'Wages paid daily; a new currency in November'],
        [
          '1945–46',
          'Hungary',
          'People counted in gold, foreign money and goods; a new currency in August 1946',
        ],
        [
          '2007–09',
          'Zimbabwe',
          'People left their own currency; foreign money officially accepted in early 2009',
        ],
      ],
    ],
    [
      'pt-BR',
      'Quanto custa a mesma cesta Uma cesta que hoje custa 100',
      [
        ['50% ao ano', '50% ao mês'],
        ['Depois de 1 mês'],
        ['103', '150'],
        ['Depois de 3 meses'],
        ['111', '338'],
        ['Depois de 12 meses'],
        ['150', '12.975'],
      ],
      'Três casos, três finais',
      [
        ['1923', 'Alemanha', 'Salário pago todos os dias; nova moeda em novembro'],
        [
          '1945–46',
          'Hungria',
          'Contas feitas em ouro, moeda estrangeira e mercadorias; nova moeda em agosto de 1946',
        ],
        [
          '2007–09',
          'Zimbábue',
          'As pessoas abandonaram a própria moeda; moedas estrangeiras aceitas oficialmente no início de 2009',
        ],
      ],
    ],
    [
      'es',
      'Lo que cuesta la misma cesta Una cesta que hoy cuesta 100',
      [
        ['50% al año', '50% al mes'],
        ['Después de 1 mes'],
        ['103', '150'],
        ['Después de 3 meses'],
        ['111', '338'],
        ['Después de 12 meses'],
        ['150', '12.975'],
      ],
      'Tres casos, tres finales',
      [
        ['1923', 'Alemania', 'El sueldo se paga a diario; moneda nueva en noviembre'],
        [
          '1945–46',
          'Hungría',
          'La gente cuenta en oro, moneda extranjera y mercancías; moneda nueva en agosto de 1946',
        ],
        [
          '2007–09',
          'Zimbabue',
          'La gente deja su propia moneda; monedas extranjeras aceptadas oficialmente a principios de 2009',
        ],
      ],
    ],
    [
      'de',
      'Was derselbe Einkauf kostet Ein Einkauf, der heute 100 kostet',
      [
        ['50% im Jahr', '50% im Monat'],
        ['Nach 1 Monat'],
        ['103', '150'],
        ['Nach 3 Monaten'],
        ['111', '338'],
        ['Nach 12 Monaten'],
        ['150', '12.975'],
      ],
      'Drei Fälle, drei Ausgänge',
      [
        ['1923', 'Deutschland', 'Täglich ausgezahlter Lohn; neue Währung im November'],
        [
          '1945–46',
          'Ungarn',
          'Rechnen in Gold, fremdem Geld und Waren; neue Währung im August 1946',
        ],
        [
          '2007–09',
          'Simbabwe',
          'Die Menschen geben ihr Geld auf; fremde Währungen Anfang 2009 offiziell zugelassen',
        ],
      ],
    ],
  ] as [string, string, string[][], string, string[][]][])(
    'should show its two speeds and its three cases word for word in %s',
    (l, table, speeds, figure, cases) => {
      show('hyperinflation-history', l);
      const rows = [...screen.getByRole<HTMLTableElement>('table', { name: table }).rows];
      expect(rows.map((row) => [...row.cells].map((cell) => cell.textContent))).toEqual(speeds);
      const cards = within(screen.getByRole('figure', { name: figure })).getAllByRole('listitem');
      expect(cards.map((card) => [...card.children].map((part) => part.textContent))).toEqual(
        cases
      );
    }
  );

  it.each([
    [
      'en',
      "When tomorrow's groceries cost more",
      'When countries change their money',
      'inflation impact calculator',
    ],
    [
      'pt-BR',
      'Quando a compra de amanhã sai mais cara',
      'Quando os países mudam o dinheiro',
      'calculadora de impacto da inflação',
    ],
    [
      'es',
      'Cuando la compra de mañana cuesta más',
      'Cuando los países cambian su dinero',
      'calculadora de impacto de la inflación',
    ],
    [
      'de',
      'Wenn der Einkauf morgen mehr kostet',
      'Wenn Länder ihr Geld verändern',
      'Inflations-Rechner',
    ],
  ])('should lead from the three hyperinflations to what they name in %s', (l, ...names) => {
    show('hyperinflation-history', l);
    const hrefs = (name: string) =>
      screen.queryAllByRole('link', { name }).map((link) => link.getAttribute('href'));
    // The two stories: where they are told of, and again at the end. The calculator opens below, without a link.
    expect(names.map(hrefs)).toEqual([
      ['/learn/germany-hyperinflation-1923', '/learn/germany-hyperinflation-1923'],
      ['/learn/monetary-reforms', '/learn/monetary-reforms'],
      [],
    ]);
  });

  it.each([
    ['en', 'When prices rise too fast'],
    ['pt-BR', 'Quando os preços sobem rápido demais'],
    ['es', 'Cuando los precios suben demasiado rápido'],
    ['de', 'Wenn Preise zu schnell steigen'],
  ])('should lead back to the three hyperinflations from both older stories in %s', (l, name) => {
    for (const id of ['germany-hyperinflation-1923', 'monetary-reforms'] as const) {
      show(id, l);
      expect(screen.getByRole('link', { name }).getAttribute('href')).toBe(
        '/learn/hyperinflation-history'
      );
      cleanup();
    }
  });
});
