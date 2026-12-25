/**
 * The gold timeline's data, texts and pictures (docs #392, gate GOLD-INVARIANTS-1): the same 22 stories in every
 * language with every text the page reads and none it does not; sources and links that exist; and, for every picture,
 * the file that was approved, its rights, and an honest label.
 */
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { SUPPORTED_LOCALES } from '@diboas/i18n/server';
import { firstOfPeriod } from '@/lib/timelines/define';
import { goldEvents, goldTimeline } from '../data';
import timeline from '../timeline.json';
import { APPROVED, APPROVED_TEXTS } from './approved';

const WEB = path.resolve(__dirname, '../../../..');
const TRANSLATIONS = path.resolve(WEB, '../../packages/i18n/translations');
type Texts = Record<string, string>;
interface Catalogue {
  page: Texts;
  periods: Texts;
  periodsShort: Texts;
  topics: Texts;
  glossary: Texts;
  stories: Record<string, Texts>;
}
const catalogue = (locale: string): Catalogue =>
  JSON.parse(readFileSync(path.join(TRANSLATIONS, locale, 'gold-history.json'), 'utf8'));
const { eventIds: goldEventIds, periods: goldPeriods, reviewedAt: goldReviewedAt } = goldTimeline;
const FIELDS = [
  'title',
  'lead',
  'dateLabel',
  'place',
  'whatHappened',
  'whyItMatters',
  'limits',
  'imageAlt',
  'keywords',
];
const strings = (value: unknown): string[] =>
  typeof value === 'string' ? [value] : Object.values(value as object).flatMap(strings);
const numbers = (text: string) =>
  (text.match(/\d+(?:[.,]\d+)*/g) ?? []).map((n) => n.replace(',', '.')).sort();
/** Advice and price promises in the four languages. Denials ("did not guarantee", "no predictions") pass. */
const ADVICE = new RegExp(
  [
    'safe (choice|investment|haven)|guaranteed (return|profit|gain|growth)|(price|value) will (rise|increase|grow|go up)|you should (buy|sell|invest)|buy(ing)? gold now|good time to (buy|invest)|risk-free',
    'retornos? garantidos?|investimento seguro|porto seguro|(preço|valor) vai (subir|aumentar)|você deve(ria)? (comprar|vender|investir)|compre ouro|sem risco',
    'rentabilidad garantizada|rendimientos? garantizados?|inversión segura|valor refugio|(precio|valor) (subirá|aumentará|va a subir)|deberías (comprar|vender|invertir)|compra oro|sin riesgo',
    'garantierte[nrs]? (Rendite|Ertr|Gewinn)|sichere (Anlage|Investition|Wahl)|sicherer Hafen|(Preis|Wert) wird (steigen|zunehmen)|du solltest (kaufen|verkaufen|investieren)|kaufe? (jetzt )?Gold|risikofrei',
  ].join('|'),
  'i'
);

describe('gold timeline data', () => {
  it('should keep every story as approved', () => {
    expect(
      goldEvents.map((e) => [
        e.id,
        e.year,
        e.approximate ? 'approximate' : 'exact',
        e.record,
        e.period,
        e.topic,
        path.basename(e.image.file),
        `${e.image.width}x${e.image.height}`,
        e.terms.join(' '),
        e.related.join(' '),
        e.tool ?? '',
        e.sources.map((s) => s.url),
        ...(e.article ? [e.article] : []),
      ])
    ).toEqual(APPROVED);
  });

  it('should hold the 22 approved stories in chronological order', () => {
    expect(goldEventIds).toHaveLength(22);
    expect(new Set(goldEventIds).size).toBe(22);
    const years = goldEvents.map((e) => e.year);
    expect(years).toEqual([...years].sort((a, b) => a - b));
    expect(goldEventIds[0]).toBe('egypt-gold-jewellery');
    expect(goldEventIds[21]).toBe('gold-reserves-report-2026');
  });

  it('should keep each of the six periods in one unbroken run', () => {
    expect(goldPeriods).toHaveLength(6);
    const runs = goldEvents.filter((e, i) => e.period !== goldEvents[i - 1]?.period);
    expect(runs).toHaveLength(6);
    expect(firstOfPeriod(goldTimeline, 'today')).toBe(goldEventIds.indexOf('zimbabwe-zig'));
  });

  it('should name at least one https source per story and link only to stories that exist', () => {
    for (const e of goldEvents) {
      expect(e.sources.length, e.id).toBeGreaterThan(0);
      for (const s of e.sources) {
        expect(new URL(s.url).protocol, s.url).toBe('https:');
        // The institution and the document, never "· 1".
        expect(s.name, s.url).toMatch(/^.{3,}: .{4,}$/);
      }
      expect(new Set(e.sources.map((s) => s.url)).size).toBe(e.sources.length);
      for (const id of e.related) {
        expect(goldEventIds, `${e.id} → ${id}`).toContain(id);
        expect(id).not.toBe(e.id);
      }
    }
    const related = (id: string) => goldEvents.find((e) => e.id === id)?.related;
    expect(related('bretton-woods')).toContain('gold-window-1971');
    expect(related('gold-window-1971')).toContain('bretton-woods');
  });

  it('should carry no internal planning id and a real review date', () => {
    expect(JSON.stringify(timeline)).not.toMatch(/GOLD-\d|MON-\d|SAV-\d|#\d{3}"|maintenanceId/);
    expect(Date.parse(goldReviewedAt)).toBeGreaterThanOrEqual(Date.parse('2026-12-24'));
    expect(Date.parse(goldReviewedAt)).toBeLessThanOrEqual(Date.now() + 86_400_000);
  });
});

describe('gold timeline texts', () => {
  it.each(SUPPORTED_LOCALES)('should keep every part of the approved text in %s', (locale) => {
    const { stories, ...rest } = catalogue(locale);
    const hash = (value: unknown) =>
      createHash('sha256').update(JSON.stringify(value)).digest('hex').slice(0, 16);
    expect(
      Object.fromEntries([
        ...Object.entries(rest).map(([k, v]) => [k, hash(v)]),
        ...Object.entries(stories).map(([k, v]) => [`stories.${k}`, hash(v)]),
      ])
    ).toEqual(APPROVED_TEXTS[locale]);
  });

  it.each(SUPPORTED_LOCALES)('should hold exactly the texts the page reads in %s', (locale) => {
    const c = catalogue(locale);
    const en = catalogue('en');
    expect(Object.keys(c.stories)).toEqual([...goldEventIds]);
    for (const e of goldEvents) {
      const expected = e.image.kind === 'original' ? [...FIELDS, 'caption'] : FIELDS;
      expect(Object.keys(c.stories[e.id]).sort(), e.id).toEqual([...expected].sort());
    }
    for (const group of ['page', 'periods', 'periodsShort', 'topics', 'glossary'] as const)
      expect(Object.keys(c[group]).sort(), group).toEqual(Object.keys(en[group]).sort());
    expect(Object.keys(c.periods).sort()).toEqual([...goldPeriods].sort());
    expect(Object.keys(c.periodsShort).sort()).toEqual([...goldPeriods].sort());
    expect(Object.keys(c.topics).sort()).toEqual([...goldTimeline.topics].sort());
    expect(Object.keys(c.glossary).sort()).toEqual(
      [...new Set(goldEvents.flatMap((e) => e.terms))].sort()
    );
    for (const s of strings(c)) expect(s.trim().length).toBeGreaterThan(0);
  });

  it.each(SUPPORTED_LOCALES)('should follow the house rules of writing in %s', (locale) => {
    for (const s of strings(catalogue(locale))) {
      expect(s, 'no space before a percent sign').not.toMatch(/\d[\s\u00a0\u202f]+%/);
      expect(s, 'no long dash').not.toContain('—');
      expect(s, 'no internal id').not.toMatch(/GOLD-\d|MON-\d|SAV-\d/);
    }
  });

  it.each(SUPPORTED_LOCALES.filter((l) => l !== 'en'))(
    'should be translated, with the same percentages and years as English in %s',
    (locale) => {
      const c = catalogue(locale);
      const en = catalogue('en');
      for (const id of goldEventIds) {
        for (const field of ['title', 'lead', 'whatHappened', 'whyItMatters', 'limits'])
          expect(c.stories[id][field], `${id}.${field}`).not.toBe(en.stories[id][field]);
        for (const field of [...FIELDS, 'caption'].filter((f) => f !== 'keywords')) {
          // "eighteenth century" is "século XVIII" and "18. Jahrhundert": words in one language, digits in another.
          if (id === 'brazil-minas-gold' && field !== 'limits' && field !== 'whyItMatters')
            continue;
          expect(numbers(c.stories[id][field] ?? ''), `${id}.${field}`).toEqual(
            numbers(en.stories[id][field] ?? '')
          );
        }
      }
      for (const term of Object.keys(en.glossary))
        expect(numbers(c.glossary[term]), term).toEqual(numbers(en.glossary[term]));
      for (const key of Object.keys(en.page)) expect(c.page[key], key).not.toBe(en.page[key]);
      for (const id of goldEventIds)
        expect(c.stories[id].imageAlt, id).not.toBe(en.stories[id].imageAlt);
      expect(Object.values(c.periods).filter((v) => Object.values(en.periods).includes(v))).toEqual(
        []
      );
    }
  );

  it.each(SUPPORTED_LOCALES)('should give no advice and promise nothing about gold in %s', (l) => {
    for (const s of strings(catalogue(l))) expect(s).not.toMatch(ADVICE);
  });

  it('should explain a term once: in the note, not again in the story', () => {
    for (const locale of SUPPORTED_LOCALES) {
      const c = catalogue(locale);
      for (const definition of Object.values(c.glossary))
        for (const story of Object.values(c.stories))
          for (const text of Object.values(story)) expect(text).not.toContain(definition);
    }
    for (const id of ['us-gold-reserve-act', 'bretton-woods', 'gold-window-1971'])
      expect(goldEvents.find((e) => e.id === id)?.terms, id).toContain('troyOunce');
  });
});

describe('gold timeline pictures', () => {
  const file = (e: (typeof goldEvents)[number]) => path.join(WEB, 'public', e.image.file);

  it('should serve the approved files from this site, and no unused one', () => {
    for (const e of goldEvents) {
      expect(e.image.file).toMatch(/^\/assets\/gold-history\/[a-z0-9-]+\.(avif|svg)$/);
      const hash = createHash('sha256')
        .update(readFileSync(file(e)))
        .digest('hex');
      expect(hash, e.image.file).toBe(e.image.sha256);
    }
    const served = readdirSync(path.join(WEB, 'public/assets/gold-history')).sort();
    expect(served).toEqual([...new Set(goldEvents.map((e) => path.basename(e.image.file)))].sort());
  });

  it('should keep the six authentic pictures with their rights and a dated caption', () => {
    const originals = goldEvents.filter((e) => e.image.kind === 'original');
    expect(originals.map((e) => e.id)).toEqual([
      'egypt-gold-jewellery',
      'lydia-gold-coin',
      'gupta-gold-coin',
      'california-gold-rush',
      'bretton-woods',
      'gold-window-1971',
    ]);
    // The picture's own date, which is not always the story's.
    const years = ['1887', '560', '376', '1850', '1944', '1971'];
    const holders = [
      'Metropolitan Museum',
      'Metropolitan Museum',
      'Metropolitan Museum',
      'Getty',
      'FRASER',
      'Nixon Presidential Library',
    ];
    originals.forEach((e, i) => {
      if (e.image.kind !== 'original') return;
      expect(e.image.credit, e.id).toContain(holders[i]);
      expect(e.image.license, e.id).toMatch(/^(CC0|Public domain|Unrestricted)/);
      expect(new URL(e.image.source).protocol).toBe('https:');
      for (const locale of SUPPORTED_LOCALES)
        expect(catalogue(locale).stories[e.id].caption, `${locale} ${e.id}`).toContain(years[i]);
    });
  });

  it('should hold photographs without personal metadata and drawings without scripts or outside files', () => {
    for (const e of goldEvents) {
      const bytes = readFileSync(file(e));
      if (e.image.kind === 'original') {
        expect(bytes.includes('Exif\0'), e.image.file).toBe(false);
        expect(bytes.includes('http://ns.adobe.com/xap'), e.image.file).toBe(false);
      } else {
        const svg = bytes.toString('utf8').replace('xmlns="http://www.w3.org/2000/svg"', '');
        expect(svg, e.image.file).not.toMatch(
          /<script|<image|<foreignObject|\son\w+=|href=|https?:/i
        );
      }
    }
  });
});
