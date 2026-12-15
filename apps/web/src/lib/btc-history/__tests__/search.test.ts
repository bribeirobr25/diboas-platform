/**
 * Archive search parity with btc-history (plan P18, D-A17): every recorded query returns, in every language, exactly
 * the records btc-history's own search returned (fixtures/search-parity.json, recorded from btc-history app/search.mjs).
 * The search text is built here the way the page builds it (useBtcText → Timeline).
 */
import { describe, expect, it } from 'vitest';
import { SUPPORTED_LOCALES } from '@diboas/i18n/server';
import fixture from './fixtures/search-parity.json';
import { events } from '../data';
import { isUndated } from '../status';
import { createSearch, numberMarks } from '../search';

type Catalogue = Record<string, any>;

async function catalogues(locale: string): Promise<{ ui: Catalogue; stories: Catalogue }> {
  const [ui, stories] = await Promise.all([
    import(`../../../../../../packages/i18n/translations/${locale}/btc-history-ui.json`),
    import(`../../../../../../packages/i18n/translations/${locale}/btc-history-stories.json`),
  ]);
  return { ui: ui.default, stories: stories.default };
}

describe('archive search parity with btc-history', () => {
  it.each(SUPPORTED_LOCALES)(
    "should return btc-history's results for every recorded query in %s",
    async (locale) => {
      const { ui, stories } = await catalogues(locale);
      const search = createSearch({ locale, ...numberMarks(ui.formats.numberLocale) });
      const texts = events.map((e) => {
        const s = stories.events[e.id];
        return search.searchText({
          id: e.id,
          title: s.title,
          summary: s.summary,
          date: s.date,
          topic: ui.topics[e.topicKey],
          yearText: isUndated(e.year) ? ui.years.undated : e.year,
          sections: e.sectionKeys.map((k) => s.sections[k]),
          keywords: s.keywords,
        });
      });
      const queries = (fixture.queries as Record<string, string[]>)[locale];
      const expected = (fixture.results as Record<string, Record<string, number[]>>)[locale];
      expect(queries.length).toBeGreaterThan(100);
      const mismatches = queries.filter((q) => {
        const m = search.matcher(q);
        const got = texts.flatMap((t, i) => (m(t) ? [i] : []));
        return JSON.stringify(got) !== JSON.stringify(expected[q]);
      });
      expect(mismatches).toEqual([]);
    }
  );

  it('should keep no state between searches for different languages', () => {
    const de = createSearch({ locale: 'de', group: '.', decimal: ',' });
    const en = createSearch({ locale: 'en' });
    expect(de.normalize('Boerse')).toBe(de.normalize('Börse'));
    expect(en.normalize('Boerse')).not.toBe(en.normalize('Börse'));
    // a German search made after an English one still folds, and the English one still does not
    expect(createSearch({ locale: 'de', group: '.', decimal: ',' }).normalize('Boerse')).toBe(
      de.normalize('Börse')
    );
    expect(en.normalize('Boerse')).not.toBe(en.normalize('Börse'));
  });
});
