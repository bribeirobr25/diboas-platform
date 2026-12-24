/**
 * The article every Learn story is shown with (gate STORY-INVARIANTS-1): the order of its parts, its headings, the way
 * from a number to its source and back, and links by name.
 *
 * @vitest-environment happy-dom
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { flattenMessages, SUPPORTED_LOCALES } from '@diboas/i18n/server';

vi.mock('@/components/UI/LocaleLink', () => ({
  LocaleLink: ({ href, children }: React.PropsWithChildren<{ href: string }>) => (
    <a href={href}>{children}</a>
  ),
}));

import { STORIES, type StoryId } from '@/lib/stories/registry';
import { APPROVED } from '@/lib/stories/__tests__/approved';
import { StoryArticle } from '../StoryArticle';

const messages = (locale: string) =>
  flattenMessages(
    JSON.parse(
      readFileSync(
        path.resolve(
          __dirname,
          `../../../../../../../packages/i18n/translations/${locale}/stories.json`
        ),
        'utf8'
      )
    ),
    'stories'
  ) as Record<string, string>;
const show = (id: StoryId, locale: string) =>
  render(<StoryArticle story={STORIES[id]} messages={messages(locale)} locale={locale} />)
    .container;
afterEach(cleanup);

const CASES = (Object.keys(STORIES) as StoryId[]).flatMap((id) =>
  SUPPORTED_LOCALES.map((l) => [id, l] as const)
);

describe('Learn story article', () => {
  it.each(CASES)('should show every text once and no raw mark: %s in %s', (id, l) => {
    const page = show(id, l);
    const body = page.textContent ?? '';
    expect(body).not.toMatch(/undefined|<\/|\[[a-z]|\{n\}|\*/);
    const m = messages(l);
    for (const s of ['title', 'subtitle', 'category', 'nextStep.title', 'details.title'])
      expect(body.split(m[`${STORIES[id].messages}.${s}`]).length, s).toBe(2);
    expect([...page.querySelectorAll('p, h2, li')].filter((e) => !e.textContent?.trim())).toEqual(
      []
    );
  });

  it.each(CASES)('should have one h1 and only h2 below it: %s in %s', (id, l) => {
    const levels = [...show(id, l).querySelectorAll('h1,h2,h3,h4')].map((h) => h.tagName);
    expect(levels[0]).toBe('H1');
    expect(new Set(levels.slice(1))).toEqual(new Set(['H2']));
  });

  it.each(CASES)('should lead from each number to its source and back: %s in %s', (id, l) => {
    const page = show(id, l);
    const m = messages(l);
    const all = [...page.querySelectorAll('[id]')].map((e) => e.id);
    expect(new Set(all).size).toBe(all.length);
    const citations = [...page.querySelectorAll<HTMLAnchorElement>('a[id^="cite-"]')];
    const ids = STORIES[id].sources.map((s) => s.id as string);
    const cited = Object.values(APPROVED[id].citations).flat();
    expect(citations.map((a) => a.textContent)).toEqual(cited.map((s) => `${ids.indexOf(s) + 1}`));
    citations.forEach((a, at) => {
      const i = ids.indexOf(cited[at]);
      expect(a.getAttribute('aria-label')).toBe(
        m['stories.ui.sourceName'].replace('{n}', `${i + 1}`)
      );
      const source = page.querySelector<HTMLElement>(a.getAttribute('href') as string)!;
      expect(source.getAttribute('tabindex')).toBe('-1');
      expect(source.querySelector('a[target]')?.getAttribute('href')).toBe(
        STORIES[id].sources[i].url
      );
      const backs = [...source.querySelectorAll<HTMLAnchorElement>('a[href^="#cite-"]')];
      const name = m['stories.ui.backToText'].replace('{n}', `${i + 1}`);
      expect(backs.map((b) => b.getAttribute('aria-label'))).toEqual(
        backs.map((_, k) => (backs.length > 1 ? `${name} (${k + 1})` : name))
      );
      expect(backs.map((b) => b.getAttribute('href'))).toContain(`#${a.id}`);
      expect(backs).toHaveLength(cited.filter((s) => s === cited[at]).length);
    });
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
    const cards = within(screen.getByRole('figure')).getAllByRole('listitem');
    expect(cards.map((c) => c.firstElementChild?.textContent)).toEqual(['1994', '2001–02', '2024']);
    expect(page.querySelector('details')?.hasAttribute('open')).toBe(false);
  });

  it('should open the page each name stands for', () => {
    show('monetary-reforms', 'en');
    const href = (name: string) => screen.getByRole('link', { name }).getAttribute('href');
    expect(href('the story of the ZiG')).toBe('/learn/gold-history#story-zimbabwe-zig');
    expect(href('A separate story')).toBe('/learn/gold-history#story-gold-window-1971');
    expect(href('inflation impact calculator')).toBe('/tools/inflation-impact');
    expect(href('Practice mode')).toBe('https://app.diboas.com');
    expect(screen.getAllByRole('link', { name: 'Back to Learn' })).toHaveLength(2);
  });
});
