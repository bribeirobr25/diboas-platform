/**
 * The rules every story timeline keeps (gate GOLD-INVARIANTS-1): each story and each text as approved, exactly the texts
 * the page reads in four languages, sources and links that exist, the same numbers in every language, no advice, and
 * every picture the approved file. What is true of one timeline only is in that timeline's own test.
 */
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { SUPPORTED_LOCALES } from '@diboas/i18n/server';
import * as crises from '@/lib/financial-crises/__tests__/approved';
import { crisesTimeline } from '@/lib/financial-crises/data';
import * as gold from '@/lib/gold-history/__tests__/approved';
import { goldTimeline } from '@/lib/gold-history/data';
import * as payment from '@/lib/payment-history/__tests__/approved';
import { paymentTimeline } from '@/lib/payment-history/data';
import { webpChunks, webpMetadata } from '../../../../scripts/btc-history/webp.mjs';
import { AI_MARKER_XMP } from '../aiMarker';
import { LICENCE_LABELS } from '../licences';
import { catalogue, FIELDS, pictureFile, strings, WEB } from './catalogue';
import { ADVICE, AI_SAID } from './textRules';

const TIMELINES = [
  { namespace: 'gold-history', timeline: goldTimeline, ...gold },
  { namespace: 'payment-history', timeline: paymentTimeline, ...payment },
  { namespace: 'financial-crises', timeline: crisesTimeline, ...crises },
];
const OTHERS = SUPPORTED_LOCALES.filter((l) => l !== 'en');
const hash = (value: unknown) =>
  createHash('sha256').update(JSON.stringify(value)).digest('hex').slice(0, 16);
/** "1,000" and "1.000" are one number, and so are "2.5" and "2,5"; Spanish counts 1.8 billion as "1.800 millones". */
const numbers = (text: string) =>
  (
    text
      .replace(/(\d+)\.(\d{3})(?= millones)/g, (n) => String(Number(n)))
      .match(/\d+(?:[.,]\d+)*/g) ?? []
  )
    .map((n) => n.replace(/[.,](?=\d{3}(?!\d))/g, '').replace(',', '.'))
    .sort();
/** Texts where one language writes a century in digits and another in Roman numerals or words. */
const CENTURIES = [
  'brazil-minas-gold.lead',
  'brazil-minas-gold.dateLabel',
  'brazil-minas-gold.title',
  'brazil-minas-gold.whatHappened',
  'brazil-minas-gold.imageAlt',
  'brazil-minas-gold.place',
];

it('should know every timeline there is', () => {
  const lib = path.join(WEB, 'src/lib');
  const files = readdirSync(lib).filter((d) => existsSync(path.join(lib, d, 'timeline.json')));
  expect(TIMELINES.map((t) => t.namespace).sort()).toEqual(files.sort());
  for (const { namespace, timeline } of TIMELINES) expect(timeline.namespace).toBe(namespace);
});

describe.each(TIMELINES)(
  '$namespace',
  ({ namespace, timeline, APPROVED, APPROVED_TEXTS, APPROVED_SOURCES }) => {
    const { events, eventIds, periods, topics, reviewedAt } = timeline;

    it('should keep every story as approved', () => {
      expect(
        events.map((e) => [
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
      // The names of the sources; their addresses are above.
      expect(hash(events.map((e) => [e.id, ...e.sources.map((s) => s.name)]))).toBe(
        APPROVED_SOURCES
      );
    });

    it('should hold each story once, in the order of time, each period in one unbroken run', () => {
      expect(new Set(eventIds).size).toBe(events.length);
      for (const id of eventIds) expect(id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
      const years = events.map((e) => e.year);
      expect(years).toEqual([...years].sort((a, b) => a - b));
      const runs = events.filter((e, i) => e.period !== events[i - 1]?.period);
      expect(runs.map((e) => e.period)).toEqual([...periods]);
    });

    it('should name at least one https source per story and link only to stories that exist', () => {
      for (const e of events) {
        expect(e.sources.length, e.id).toBeGreaterThan(0);
        for (const s of e.sources) {
          expect(new URL(s.url).protocol, s.url).toBe('https:');
          // The institution and the document, never "· 1".
          expect(s.name, s.url).toMatch(/^.{3,}: .{4,}$/);
        }
        expect(new Set(e.sources.map((s) => s.url)).size).toBe(e.sources.length);
        for (const id of e.related) {
          expect(eventIds, `${e.id} → ${id}`).toContain(id);
          expect(id).not.toBe(e.id);
        }
      }
    });

    it('should carry no internal planning id and a real review date', () => {
      const file = path.join(WEB, `src/lib/${namespace}/timeline.json`);
      // The whole file, not only its stories; addresses aside, which are the holders' own (`STATUTE-48` in the GPO's).
      // A holder's own title, quoted in a credit as the licence asks (“Lehman Brothers-NYC-20080915”), is theirs too.
      const withoutAddresses = readFileSync(file, 'utf8')
        .replace(/"(url|source|licenseUrl)": "[^"]*"/g, '"$1": ""')
        .replace(/“[^”]*”/g, '“”');
      expect(withoutAddresses).not.toMatch(/[A-Z]{3,4}-\d|#\d{3}"|maintenanceId/);
      expect(Date.parse(reviewedAt)).toBeGreaterThanOrEqual(Date.parse('2026-12-24'));
      expect(Date.parse(reviewedAt)).toBeLessThanOrEqual(Date.now() + 86_400_000);
    });

    it.each(SUPPORTED_LOCALES)('should keep every part of the approved text in %s', (locale) => {
      const { stories, ...rest } = catalogue(namespace, locale);
      expect(
        Object.fromEntries([
          ...Object.entries(rest).map(([k, v]) => [k, hash(v)]),
          ...Object.entries(stories).map(([k, v]) => [`stories.${k}`, hash(v)]),
        ])
      ).toEqual(APPROVED_TEXTS[locale]);
    });

    it.each(SUPPORTED_LOCALES)('should hold exactly the texts the page reads in %s', (locale) => {
      const c = catalogue(namespace, locale);
      expect(Object.keys(c.stories)).toEqual([...eventIds]);
      for (const e of events) {
        // Every picture has its own caption (plan L25).
        const expected = [...FIELDS, 'caption'];
        expect(Object.keys(c.stories[e.id]).sort(), e.id).toEqual([...expected].sort());
      }
      expect(Object.keys(c.page).sort()).toEqual(
        ['description', 'end', 'searchTitle', 'title'].sort()
      );
      const terms = new Set(events.flatMap((e) => e.terms));
      expect(Object.keys(c.periods).sort()).toEqual([...periods].sort());
      expect(Object.keys(c.periodsShort).sort()).toEqual([...periods].sort());
      expect(Object.keys(c.topics).sort()).toEqual([...topics].sort());
      expect(Object.keys(c.glossary).sort()).toEqual([...terms].sort());
      for (const s of strings(c)) expect(s.trim().length).toBeGreaterThan(0);
    });

    it.each(SUPPORTED_LOCALES)('should follow the house rules of writing in %s', (locale) => {
      for (const s of strings(catalogue(namespace, locale))) {
        expect(s, 'no space before a percent sign').not.toMatch(/\d[\s\u00a0\u202f]+%/);
        expect(s, 'no dash as punctuation').not.toMatch(/\u2014| \u2013 | - /);
        expect(s, 'no internal id').not.toMatch(/GOLD-\d|MON-\d|SAV-\d|PAY-\d/);
        expect(s, 'no advice, no promise').not.toMatch(ADVICE);
      }
    });

    it.each(OTHERS)(
      'should be translated, with the numbers of the English text in %s',
      (locale) => {
        const c = catalogue(namespace, locale);
        const en = catalogue(namespace, 'en');
        for (const id of eventIds) {
          for (const field of [
            'title',
            'lead',
            'whatHappened',
            'whyItMatters',
            'limits',
            'imageAlt',
          ])
            expect(c.stories[id][field], `${id}.${field}`).not.toBe(en.stories[id][field]);
          for (const field of [...FIELDS, 'caption'].filter((f) => f !== 'keywords')) {
            const at = `${id}.${field}`;
            if (CENTURIES.includes(at)) continue;
            expect(numbers(c.stories[id][field] ?? ''), at).toEqual(
              numbers(en.stories[id][field] ?? '')
            );
          }
        }
        for (const term of Object.keys(en.glossary))
          expect(numbers(c.glossary[term]), term).toEqual(numbers(en.glossary[term]));
        for (const group of ['page', 'periods', 'periodsShort', 'glossary'] as const)
          for (const key of Object.keys(en[group]))
            expect(c[group][key], `${group}.${key}`).not.toBe(en[group][key]);
      }
    );

    it('should explain a term once: in the note, not again in the story', () => {
      for (const locale of SUPPORTED_LOCALES) {
        const c = catalogue(namespace, locale);
        for (const definition of Object.values(c.glossary))
          for (const story of Object.values(c.stories))
            for (const text of Object.values(story)) expect(text).not.toContain(definition);
      }
    });

    it('should serve the approved pictures from this site, and no unused one', () => {
      for (const e of events) {
        expect(path.dirname(e.image.file)).toBe(`/assets/${namespace}`);
        // No SVG any more (plan L25): a drawing could carry a script; every picture is a raster file.
        expect(path.basename(e.image.file)).toMatch(/^[a-z0-9-]+\.(avif|webp)$/);
        const sha = createHash('sha256')
          .update(readFileSync(pictureFile(e)))
          .digest('hex');
        expect(sha, e.image.file).toBe(e.image.sha256);
      }
      const served = readdirSync(path.join(WEB, `public/assets/${namespace}`)).sort();
      expect(served).toEqual([...new Set(events.map((e) => path.basename(e.image.file)))].sort());
    });

    it('should derive every photograph and AI illustration from a larger or equal source, at most 1,600 px and 800 KB (plan L25)', () => {
      for (const e of events) {
        const { image } = e;
        if (image.kind !== 'photo' && image.kind !== 'illustration') continue;
        expect(image.width, e.id).toBeLessThanOrEqual(image.sourceWidth);
        expect(image.height, e.id).toBeLessThanOrEqual(image.sourceHeight);
        expect(Math.max(image.width, image.height), e.id).toBeLessThanOrEqual(1600);
        expect(readFileSync(pictureFile(e)).length, e.id).toBeLessThanOrEqual(800_000);
      }
    });

    it('should write every credit and licence by the house rules (plan L25)', () => {
      for (const e of events) {
        const { image } = e;
        if (image.kind !== 'original' && image.kind !== 'photo') continue;
        for (const s of [image.credit, image.license]) {
          expect(s, e.id).not.toMatch(/\u2014| \u2013 | - /);
          expect(s, e.id).not.toMatch(/\d[\s\u00a0\u202f]+%/);
        }
      }
    });

    it('should link every licence that has a page, and give every photograph and original its own https source (audit of plan L25)', () => {
      for (const e of events) {
        const { image } = e;
        if (image.kind !== 'original' && image.kind !== 'photo') continue;
        expect(new URL(image.source).protocol, e.id).toBe('https:');
        // A Creative Commons licence or the Open Government Licence has a page; a rights statement has none.
        expect(Boolean(image.licenseUrl), e.id).toBe(
          /^CC(0|\s)/.test(image.license) || image.license.includes('Open Government Licence')
        );
      }
    });

    it("should write every rights statement in the reader's language, and leave a licence's own name as it is", () => {
      for (const e of events) {
        const { image } = e;
        if (image.kind !== 'original' && image.kind !== 'photo') continue;
        // A Creative Commons code and the sentence the Open Government Licence asks for are the licences' own words.
        if (/^CC(0|\s)/.test(image.license) || image.license.includes('Open Government Licence'))
          continue;
        const label = LICENCE_LABELS[image.license];
        expect(
          label,
          `${e.id}: "${image.license}" needs its words in lib/timelines/licences.ts`
        ).toBeDefined();
        const words = SUPPORTED_LOCALES.map((locale) => sharedUi(locale)[label]);
        expect(words.every(Boolean), `${e.id} ${label}`).toBe(true);
        expect(words[0], e.id).toBe(image.license.replace(/\.$/, ''));
        expect(new Set(words).size, `${e.id}: translated`).toBe(SUPPORTED_LOCALES.length);
      }
    });

    it.each(SUPPORTED_LOCALES)(
      'should say in the caption of every AI illustration, and of no other picture, that it was made with AI, in %s',
      (locale) => {
        // Gold's own check before PR 4b (plan L25), now for every timeline.
        const { stories } = catalogue(namespace, locale);
        for (const e of events)
          expect(AI_SAID[locale].test(stories[e.id].caption), `${e.id} ${locale}`).toBe(
            e.image.kind === 'illustration'
          );
      }
    );

    it('should hold photographs without personal metadata and AI illustrations with only their mark', () => {
      for (const e of events) {
        const bytes = readFileSync(pictureFile(e));
        const { image } = e;
        if (image.kind === 'original' || image.kind === 'photo') {
          for (const tag of ['Exif\0', 'http://ns.adobe.com/xap', '<x:xmpmeta'])
            expect(bytes.includes(tag), `${image.file}: ${tag}`).toBe(false);
          if (image.file.endsWith('.webp')) expect(webpMetadata(bytes), image.file).toEqual([]);
        } else if (image.kind === 'illustration') {
          // Exactly one metadata chunk, the AI mark, byte for byte; never EXIF, never another XMP.
          const meta = webpChunks(bytes).filter(
            (c: { type: string }) => c.type === 'EXIF' || c.type === 'XMP '
          );
          expect(
            meta.map((c: { type: string }) => c.type),
            image.file
          ).toEqual(['XMP ']);
          expect(meta[0].data.toString('utf8'), image.file).toBe(AI_MARKER_XMP);
        }
      }
    });
  }
);

/** The shared labels of the timelines (`story-timeline.ui`) in one language. */
const sharedUi = (locale: string): Record<string, string> =>
  JSON.parse(
    readFileSync(
      path.resolve(WEB, `../../packages/i18n/translations/${locale}/story-timeline.json`),
      'utf8'
    )
  ).ui;
