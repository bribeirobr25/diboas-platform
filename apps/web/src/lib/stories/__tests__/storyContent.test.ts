/**
 * Gate STORY-INVARIANTS-1: every Learn story says what was approved, in four languages, with the sources and links it was
 * approved with (docs #387).
 */
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { flattenMessages, SUPPORTED_LOCALES } from '@diboas/i18n/server';
import { PRACTICE_APP_URL } from '@/config/practiceApp';
import { ROUTES } from '@/config/routes';
import { goldTimeline } from '@/lib/gold-history/data';
import { AI_MARKER_XMP } from '@/lib/timelines/aiMarker';
import { LICENCE_LABELS } from '@/lib/timelines/licences';
import { AI_SAID } from '@/lib/timelines/__tests__/textRules';
import { citedPlaces, needText, sourceNumber, storyParagraphs } from '../citations';
import { getLessonBySlug } from '@/lib/learn/registry';
import { VALUE_BARS } from '@/components/Pages/StoryArticle/figures/ValueBars';
import { STORY_CARDS } from '../cards';
import { getStory, STORIES, type StoryId } from '../registry';
import { parseStoryText } from '../richText';
import type { StoryBlock } from '../types';
import { webpChunks, webpMetadata, webpSize } from '../../../../scripts/btc-history/webp.mjs';
import { APPROVED, APPROVED_UI } from './approved';

const TRANSLATIONS = path.resolve(__dirname, '../../../../../../packages/i18n/translations');
interface Texts {
  [key: string]: string | Texts | Texts[] | string[];
}
const catalogue = (locale: string): Record<string, Texts> =>
  JSON.parse(readFileSync(path.join(TRANSLATIONS, locale, 'stories.json'), 'utf8'));
const strings = (value: unknown): string[] =>
  typeof value === 'string' ? [value] : Object.values(value as object).flatMap(strings);
const flat = (locale: string) =>
  flattenMessages(catalogue(locale) as never, 'stories') as Record<string, string>;
const hash = (value: unknown) =>
  createHash('sha256').update(JSON.stringify(value)).digest('hex').slice(0, 16);
/** "2,750", "2.750" and "1.40"/"1,40" are one number each; the order in a sentence differs between languages. */
const numbers = (text: string) =>
  (text.replace(/<\/?[a-z0-9]+>|\[[a-z0-9,-]+\]/g, '').match(/\d+(?:[.,]\d+)*/g) ?? [])
    .map((n) => n.replace(/[.,]/g, ''))
    .sort();
/** Spanish counts a billion as a thousand millions: "200.000 millones", "1.300 millones". These three texts only. */
const MILLIONS: Record<string, [string, string]> = {
  'stories.germany-hyperinflation-1923.sections.daily-life.body.0': ['200000', '200'],
  'stories.germany-hyperinflation-1923.figures.bread-price.items.1.value': ['200000', '200'],
  'stories.phone-banking.sections.access.body.1': ['1300', '13'],
};
const SAME_IN_GERMAN = ['August 1923', 'November 1923'];
/** Advice and promises in the four languages. Denials ("not a prediction") pass. */
const ADVICE = new RegExp(
  [
    'you should (buy|sell|invest|move|convert|save)|guaranteed (return|profit)|risk-free|safe (investment|haven)|will (collapse|crash|rise)',
    'você deve(ria)? (comprar|vender|investir|trocar)|retornos? garantidos?|sem risco|porto seguro|vai (quebrar|desabar)',
    'deberías (comprar|vender|invertir|cambiar)|rentabilidad garantizada|sin riesgo|valor refugio|va a (quebrar|hundirse)',
    'du solltest (kaufen|verkaufen|investieren|tauschen)|garantierte[nrs]? (Rendite|Gewinn)|risikofrei|sicherer Hafen|wird (zusammenbrechen|abstürzen)',
  ].join('|'),
  'i'
);
const ids = Object.keys(STORIES) as StoryId[];

describe.each(ids)('story %s', (id) => {
  const story = STORIES[id];
  const approved = APPROVED[id];

  it('should keep the approved sources, in the approved order', () => {
    expect(story.sources.map((s) => [s.id, s.url, s.language])).toEqual(approved.sources);
    for (const s of story.sources) expect(new URL(s.url).protocol).toBe('https:');
    expect(new Set(story.sources.map((s) => s.url)).size).toBe(story.sources.length);
  });

  it.each(SUPPORTED_LOCALES)('should keep every part of the approved text in %s', (locale) => {
    const { sections, ...rest } = catalogue(locale)[id];
    const parts = {
      ...Object.fromEntries(Object.entries(rest).map(([k, v]) => [k, hash(v)])),
      ...Object.fromEntries(Object.entries(sections).map(([k, v]) => [`sections.${k}`, hash(v)])),
    };
    expect(parts).toEqual(approved.texts[locale]);
  });

  // Read at the source: the Bank's page says 15 December, its list of other papers 18 (docs #452).
  it.runIf(id === 'stablecoins')("should give the day of the Bank of England's rules", () => {
    const days = {
      en: '15 December 2026',
      'pt-BR': '15 de dezembro de 2026',
      es: '15 de diciembre de 2026',
      de: '15. Dezember 2026',
    };
    for (const locale of SUPPORTED_LOCALES)
      expect((catalogue(locale)[id].sources as Texts)['boe-2026']).toContain(`(${days[locale]})`);
  });

  it('should tell the same reading time in every language: 200 words a minute, counted in English', () => {
    const { title, subtitle, sections, figures, nextStep } = catalogue('en')[id];
    const words = strings({ title, subtitle, sections, figures, nextStep })
      .join(' ')
      .replace(/<[^>]+>|\[[a-z0-9,-]+\]/g, '')
      .split(/\s+/)
      .filter((word) => /[\p{L}\p{N}]/u.test(word)).length;
    for (const locale of SUPPORTED_LOCALES)
      expect(String(catalogue(locale)[id].format), locale).toMatch(
        new RegExp(` · ${Math.round(words / 200)} min\\b`, 'i')
      );
  });

  it.each(SUPPORTED_LOCALES)('should hold exactly the texts the page reads in %s', (locale) => {
    const c = catalogue(locale)[id];
    const blocks: readonly StoryBlock[] = getStory(id).blocks;
    const sections = blocks.filter((b) => b.kind === 'section');
    expect(Object.keys(c.sections)).toEqual(sections.map((b) => b.id));
    expect(Object.keys(c.figures ?? {})).toEqual(
      blocks.flatMap((b) =>
        b.kind === 'figure' ? [b.id] : b.kind === 'section' && b.figure ? [b.figure.id] : []
      )
    );
    for (const { id: section, note, folded, figure, heads = [] } of sections) {
      const own = (c.sections as Record<string, Texts>)[section];
      expect('note' in own, section).toBe(note === true);
      expect('summary' in own, section).toBe(folded === true);
      expect(Object.keys(own.heads ?? {}), section).toEqual(heads.map(String));
      for (const h of heads) expect(h).toBeLessThan((own.body as string[]).length);
      if (figure) expect(figure.after).toBeLessThan((own.body as string[]).length);
    }
    const { photos = [], period } = getStory(id);
    expect(Object.keys(c.photos ?? {})).toEqual(photos.map((p) => p.id));
    for (const p of photos)
      // A note on what others changed belongs to a file served as the holder made it (plan L25), not to having a licence.
      expect('changes' in (c.photos as Record<string, Texts>)[p.id], p.id).toBe(
        p.kind === 'photo' && p.unchanged === true
      );
    expect('period' in c).toBe(period === true);
    for (const kind of ['nextStep', 'details'])
      expect(kind in c, kind).toBe(blocks.some((b) => b.kind === kind));
    expect(Object.keys(c.sources)).toEqual(story.sources.map((s) => s.id));
    expect(Object.keys(flat(locale)).sort()).toEqual(Object.keys(flat('en')).sort());
    for (const s of strings(c)) expect(s.trim().length).toBeGreaterThan(0);
  });

  it.each(SUPPORTED_LOCALES)('should cite and link in the approved places in %s', (locale) => {
    const messages = flat(locale);
    const cited: Record<string, string[]> = {};
    const links: Record<string, string[]> = {};
    for (const { place, text } of storyParagraphs(story, messages))
      for (const part of parseStoryText(text)) {
        if (part.kind === 'sources') (cited[place] ??= []).push(...part.ids);
        if (part.kind === 'link') (links[place] ??= []).push(part.name);
      }
    expect(cited).toEqual(approved.citations);
    expect(links).toEqual(approved.links);
    // Numbers in the text count up, and no paragraph cites the same source twice (its id must be unique).
    expect([...new Set(Object.values(cited).flat())]).toEqual(story.sources.map((s) => s.id));
    for (const list of Object.values(cited)) expect(new Set(list).size).toBe(list.length);
    expect(Object.keys(citedPlaces(story, messages)).sort()).toEqual(
      story.sources.map((s) => s.id).sort()
    );
  });

  it.each(SUPPORTED_LOCALES)('should leave no mark unread and name only known links in %s', (l) => {
    const names = new Set<string>();
    for (const s of strings(catalogue(l)[id]))
      for (const part of parseStoryText(s)) {
        if (part.kind === 'text') expect(part.text).not.toMatch(/[*<>[\]]/);
        if (part.kind === 'link') names.add(part.name);
      }
    expect([...names].sort()).toEqual(Object.keys(story.links).sort());
  });

  it.each(SUPPORTED_LOCALES)('should follow the house rules of writing in %s', (locale) => {
    for (const s of strings(catalogue(locale)[id])) {
      expect(s, 'percent').not.toMatch(/\d[\s\u00a0\u202f]+%/);
      expect(s, 'dash').not.toMatch(/—|\s–\s/);
      expect(s, 'internal id').not.toMatch(/(GOLD|MON|SAV|MKT)-\d|#\d{3}/);
      expect(s, 'advice').not.toMatch(ADVICE);
    }
  });

  it.each(SUPPORTED_LOCALES.filter((l) => l !== 'en'))(
    'should be translated, with the same numbers as English in %s',
    (locale) => {
      const c = flat(locale);
      for (const [key, text] of Object.entries(flat('en'))) {
        if (!key.startsWith(`${story.messages}.`)) continue;
        const own = numbers(c[key]).map((n) =>
          locale === 'es' && MILLIONS[key]?.[0] === n ? MILLIONS[key][1] : n
        );
        expect(own.sort(), key).toEqual(numbers(text));
        if (
          // A bare year or years are the same in every language.
          !/^[\d–]+$/.test(text) &&
          !(locale === 'de' && SAME_IN_GERMAN.includes(text)) &&
          /\.(body|title|searchTitle|baselineLabel|subtitle|description|category|format|caption|what|alt|note|period|columns|heads|rows\.\d\.when|items\.\d$|items\.\d\.when|summary|rows\.0\.interest|extra|sources)/.test(
            key
          )
        )
          expect(c[key], key).not.toBe(text);
      }
    }
  );
});

describe('words shared by the stories', () => {
  it.each(SUPPORTED_LOCALES)('should be the approved ones in %s', (locale) => {
    expect(hash(catalogue(locale).ui)).toBe(APPROVED_UI[locale]);
    for (const s of strings(catalogue(locale).ui)) {
      expect(s).not.toMatch(ADVICE);
      expect(s).not.toMatch(/—|\s–\s/);
    }
  });

  it.each(SUPPORTED_LOCALES.filter((l) => l !== 'en'))('should be translated in %s', (locale) => {
    const [own, en] = [strings(catalogue(locale).ui), strings(catalogue('en').ui)];
    expect(own.filter((s, i) => s === en[i])).toEqual([]);
  });

  it('should stop the page on an unknown source or a missing text', () => {
    expect(() => sourceNumber(STORIES['monetary-reforms'], 'nowhere')).toThrow(/nowhere/);
    expect(() => needText({}, 'stories.x.title')).toThrow(/stories\.x\.title/);
  });
});

describe('links out of the stories', () => {
  it('should open pages and gold stories that exist', () => {
    const app = path.resolve(__dirname, '../../../app/[locale]/(landing)');
    for (const id of ids)
      for (const href of Object.values(STORIES[id].links) as string[]) {
        if (href === PRACTICE_APP_URL) continue;
        const [page, hash] = href.split('#');
        if (getLessonBySlug(page.replace('/learn/', ''))) continue;
        expect(() => readFileSync(path.join(app, page, 'page.tsx')), href).not.toThrow();
        if (hash) expect(goldTimeline.eventIds, href).toContain(hash.replace(/^story-/, ''));
      }
  });

  it.each(SUPPORTED_LOCALES)(
    'should call the gold story of 1971 by its own title in %s',
    (locale) => {
      const read = (ns: string) =>
        readFileSync(path.join(TRANSLATIONS, locale, `${ns}.json`), 'utf8');
      const names = [...read('stories').matchAll(/<gold1971>(.+?)<\/gold1971>/g)].map((m) => m[1]);
      const { title } = JSON.parse(read('gold-history')).stories['gold-window-1971'];
      // The stories of the currency reforms and of the dollar.
      expect(names).toEqual([title, title]);
    }
  );

  it.each(SUPPORTED_LOCALES)(
    'should call every other Learn page by its own title in %s',
    (locale) => {
      const learn = JSON.parse(readFileSync(path.join(TRANSLATIONS, locale, 'learn.json'), 'utf8'));
      const titleOf = (href: string): string | undefined => {
        const slug = href.replace('/learn/', '');
        if (href === ROUTES.LEARN_GOLD_HISTORY) return learn.goldHistory.title;
        if (href === ROUTES.LEARN_PAYMENT_HISTORY) return learn.paymentHistory.title;
        if (href === ROUTES.LEARN_FINANCIAL_CRISES) return learn.financialCrises.title;
        const story = STORY_CARDS.find((card) => card.href === href);
        return story ? learn.stories[story.id].title : learn.arc[slug]?.title;
      };
      const named = ids.flatMap((id) =>
        (Object.entries(STORIES[id].links) as [string, string][]).flatMap(([tag, href]) => {
          const title = titleOf(href);
          if (!title) return [];
          // A link may stand once in the text of its story, and once in its closing.
          const wordsIn = (closing: boolean) =>
            Object.entries(flat(locale))
              .filter(([key]) => key.startsWith(`stories.${id}.`))
              .filter(([key]) => key.includes('.nextStep.') === closing)
              .flatMap(([, text]) => [...text.matchAll(new RegExp(`<${tag}>(.+?)</${tag}>`, 'g'))])
              .map((m) => m[1]);
          return [{ id, title, words: [wordsIn(false), wordsIn(true)] }];
        })
      );
      for (const { id, title, words } of named) {
        expect(words.flat().length, id).toBeGreaterThan(0);
        for (const place of words) expect([[], [title]], id).toContainEqual(place);
      }
      expect(named).toHaveLength(17);
    }
  );

  it.each([
    ['en', 'on 27 september 2024'],
    ['pt-BR', 'em 27 de setembro de 2024'],
    ['es', 'el 27 de septiembre de 2024'],
    ['de', 'am 27. september 2024'],
  ])('should tell the fall of the ZiG as the gold timeline does in %s', (locale, date) => {
    const gold = JSON.parse(
      readFileSync(path.join(TRANSLATIONS, locale, 'gold-history.json'), 'utf8')
    );
    const article = strings(catalogue(locale)['monetary-reforms']);
    for (const text of [
      gold.stories['zimbabwe-zig'].limits as string,
      article.find((x) => x.toLowerCase().includes(date)) ?? '',
    ]) {
      const told = text.slice(text.toLowerCase().indexOf(date));
      expect(told.toLowerCase().startsWith(date)).toBe(true);
      expect(told.match(/\d+%/)?.[0]).toBe('43%');
    }
  });

  it('should say beside its tools that nothing here is a prediction or an offer', () => {
    const DENIAL: Record<StoryId, [string, Record<string, string>]> = {
      'monetary-reforms': [
        'nextStep.body',
        { en: 'Neither is', 'pt-BR': 'Nenhuma das', es: 'Ninguna de', de: 'Keines der' },
      ],
      'franklin-compound-interest': [
        'sections.example.note',
        {
          en: "not Franklin's actual account records, an offered rate or a projection",
          'pt-BR': 'uma taxa de juros oferecida nem uma projeção',
          es: 'un tipo de interés ofrecido ni una previsión',
          de: 'kein Zinsangebot und keine Prognose',
        },
      ],
      'growth-is-not-a-straight-line': [
        'sections.interest.note',
        {
          en: 'not actual offers, historical results or future forecasts',
          'pt-BR': 'Não são ofertas reais, resultados históricos nem previsões',
          es: 'No son ofertas reales, resultados históricos ni previsiones',
          de: 'Keine tatsächlichen Angebote, historischen Ergebnisse oder Prognosen',
        },
      ],
      'germany-hyperinflation-1923': [
        'nextStep.body',
        {
          en: 'This is not a prediction or financial recommendation',
          'pt-BR': 'Nada disso é previsão nem recomendação financeira',
          es: 'Nada de esto es una predicción ni una recomendación financiera',
          de: 'Das ist weder eine Vorhersage noch eine Finanzempfehlung',
        },
      ],
      'dollar-role-scenarios': [
        'sections.questions.note',
        {
          en: 'not a forecast or a personal financial recommendation',
          'pt-BR': 'não uma previsão nem uma recomendação financeira pessoal',
          es: 'no una previsión ni una recomendación financiera personal',
          de: 'keine Prognose und keine persönliche Finanzempfehlung',
        },
      ],
      stablecoins: [
        'figures.token-example.caption',
        {
          en: 'neither prices nor usual fees, and not a forecast',
          'pt-BR': 'Não são preços nem tarifas comuns, e não são uma previsão',
          es: 'No son precios ni comisiones habituales, y no son una previsión',
          de: 'weder Preise noch übliche Gebühren und keine Prognose',
        },
      ],
      'phone-banking': [
        'figures.two-services.caption',
        {
          en: 'They are not usual fees and not a recommendation',
          'pt-BR': 'Não são tarifas comuns nem uma recomendação',
          es: 'No son comisiones habituales ni una recomendación',
          de: 'Es sind keine üblichen Gebühren und keine Empfehlung',
        },
      ],
      'hyperinflation-history': [
        'figures.two-speeds.caption',
        {
          en: 'These are not historical prices and not a forecast',
          'pt-BR': 'Não são preços históricos nem uma previsão',
          es: 'No son precios históricos ni una previsión',
          de: 'Das sind keine historischen Preise und keine Prognose',
        },
      ],
    };
    for (const id of ids)
      for (const l of SUPPORTED_LOCALES)
        expect(flat(l)[`stories.${id}.${DENIAL[id][0]}`]).toContain(DENIAL[id][1][l]);
  });
});

describe('pictures of the stories', () => {
  const photos = ids.flatMap((id) => getStory(id).photos ?? []);
  const folder = path.resolve(__dirname, '../../../../public/assets/stories');

  /** Width and height as written in the file, so the space reserved is the picture's own. */
  const realSize = (bytes: Buffer) => {
    if (bytes.subarray(8, 12).toString() === 'WEBP') {
      const { width, height } = webpSize(bytes);
      return [width, height];
    }
    expect(bytes.readUInt16BE(0)).toBe(0xffd8);
    let at = 2;
    // The frame header (SOF0 to SOF2) follows the other JPEG segments.
    while (bytes[at] === 0xff && !(bytes[at + 1] >= 0xc0 && bytes[at + 1] <= 0xc2))
      at += 2 + bytes.readUInt16BE(at + 2);
    return [bytes.readUInt16BE(at + 7), bytes.readUInt16BE(at + 5)];
  };

  it.each(SUPPORTED_LOCALES)(
    'should say in the caption of every AI picture, and of no other, that it was made with AI, in %s (plan L25)',
    (locale) => {
      for (const id of ids)
        for (const photo of getStory(id).photos ?? []) {
          const caption = flat(locale)[`${getStory(id).messages}.photos.${photo.id}.caption`];
          expect(AI_SAID[locale].test(caption), `${photo.id} ${locale}`).toBe(
            photo.kind === 'illustration'
          );
        }
    }
  );

  it('should link every licence that has a page, and give every rights statement its words (plan L25)', () => {
    for (const photo of photos) {
      if (photo.kind !== 'photo') continue;
      const named = /^CC(0|\s)/.test(photo.licenceName);
      // A Creative Commons licence is always linked; a rights statement has no page and its words in four languages.
      expect(photo.licence !== undefined, photo.id).toBe(named);
      if (!named) expect(LICENCE_LABELS[photo.licenceName], photo.id).toBeDefined();
    }
  });

  it('should serve the approved files, whole, without personal metadata, and no unused one', () => {
    expect(readdirSync(folder).sort()).toEqual(photos.map((p) => path.basename(p.file)).sort());
    for (const photo of photos) {
      const bytes = readFileSync(path.join(folder, path.basename(photo.file)));
      expect(createHash('sha256').update(bytes).digest('hex')).toBe(photo.sha256);
      expect(bytes.includes('Exif'), `${photo.id}: Exif`).toBe(false);
      if (photo.kind === 'illustration') {
        // An AI picture keeps exactly one metadata chunk, its AI mark, byte for byte (plan L25).
        const meta = webpChunks(bytes).filter((c: { type: string }) =>
          ['EXIF', 'XMP '].includes(c.type)
        );
        expect(
          meta.map((c: { data: Buffer }) => c.data.toString('utf8')),
          photo.id
        ).toEqual([AI_MARKER_XMP]);
      } else {
        for (const tag of ['http://ns.adobe.com/xap', '<x:xmpmeta'])
          expect(bytes.includes(tag), `${photo.id}: ${tag}`).toBe(false);
        if (photo.file.endsWith('.webp')) expect(webpMetadata(bytes), photo.id).toEqual([]);
      }
      expect(realSize(bytes)).toEqual([photo.width, photo.height]);
      // A file served as the holder made it stays their JPEG; every other picture is WebP, made smaller live (plan L25).
      const unchanged = photo.kind === 'photo' && photo.unchanged === true;
      expect(path.extname(photo.file)).toBe(unchanged ? '.jpg' : '.webp');
      // Made from a verified original (plan L25): at most 1,600 px and 800 KB, never larger than that original. Only
      // the unchanged German files and the Franklin print, made before plan L25, carry no original size.
      if (!unchanged && photo.id !== 'franklin-print') {
        expect(photo.sourceWidth, photo.id).toBeDefined();
        expect(Math.max(photo.width, photo.height), photo.id).toBeLessThanOrEqual(1600);
        expect(bytes.length, photo.id).toBeLessThanOrEqual(800_000);
      }
      if (photo.sourceWidth !== undefined)
        expect([photo.width <= photo.sourceWidth, photo.height <= photo.sourceHeight!]).toEqual([
          true,
          true,
        ]);
    }
  });

  it('should keep the print as its library describes it', () => {
    // Every field: the registry must not be able to approve itself.
    expect(getStory('franklin-compound-interest').photos).toEqual([
      {
        id: 'franklin-print',
        kind: 'photo',
        place: 'opening',
        file: '/assets/stories/franklin-print.webp',
        width: 775,
        height: 1024,
        sha256: '65d54ea4291c6e44bdb7ccd3b598be0f44ab3d13f8223a8044d193876ca5242c',
        source: 'https://www.loc.gov/pictures/item/2003674083/',
        credit: 'Edward Fisher, after Mason Chamberlin. Library of Congress, LC-DIG-ppmsca-10083',
        language: 'en',
        licenceName: 'No known restrictions (Library of Congress)',
        rights:
          'No known restrictions on publication (Library of Congress). British print of 1763-1785; the engraver died about 1782 and the painter in 1787: public domain by age.',
      },
    ]);
    for (const l of SUPPORTED_LOCALES)
      expect(flat(l)['stories.franklin-compound-interest.photos.franklin-print.caption']).toMatch(
        /1763.*1785/
      );
  });
});

describe('the two photographs of Germany in 1923', () => {
  it('should keep credit, licence and source as the archive asks', () => {
    const licence = 'https://creativecommons.org/licenses/by-sa/3.0/de/deed.en';
    const commons = 'https://commons.wikimedia.org/wiki/File:Bundesarchiv_Bild_';
    expect(getStory('germany-hyperinflation-1923').photos).toMatchObject([
      {
        id: 'million-mark-pad',
        place: 'lead',
        file: '/assets/stories/million-mark-pad.jpg',
        width: 792,
        height: 544,
        sha256: '471fa9b5a60d879408f34258ac3d6a68f1e38cd827c703662f27256d08d680e7',
        source: `${commons}102-00193,_Inflation,_Ein-Millionen-Markschein.jpg`,
        credit: 'Bundesarchiv, Bild 102-00193 / CC-BY-SA 3.0',
        language: 'de',
        licence,
      },
      {
        id: 'rentenmark-queue',
        place: { section: 'currency-reform', after: 0 },
        file: '/assets/stories/rentenmark-queue.jpg',
        width: 799,
        height: 524,
        sha256: '36f164bcbd691b2d89a1b6e74e9d9d2c9c5778a5db44cf8507861f10758b9d50',
        source: `${commons}183-H29263,_Berlin,_Ausgabe_der_neuen_Rentenmark.jpg`,
        credit: 'Bundesarchiv, Bild 183-H29263 / CC-BY-SA 3.0',
        language: 'de',
        licence,
      },
    ]);
  });
});

describe('the large numbers of Germany in 1923', () => {
  // The long and the short scale: 200 x 10^9 marks and 10^12 marks, in the words of each language.
  const WORDS = {
    en: ['69,000 marks', '200 billion marks', 'one trillion old marks', '15 November 1923'],
    'pt-BR': [
      '69.000 marcos',
      '200 bilhões de marcos',
      'um trilhão de marcos',
      '15 de novembro de 1923',
    ],
    es: [
      '69.000 marcos',
      '200.000 millones de marcos',
      'cada billón de marcos antiguos (un millón de millones)',
      '15 de noviembre de 1923',
    ],
    de: [
      '69.000 Mark',
      '200 Milliarden Mark',
      'einer Billion alter Papiermark',
      '15. November 1923',
    ],
  };
  it.each(SUPPORTED_LOCALES)('should be right in %s', (locale) => {
    const t = (key: string) => flat(locale)[`stories.germany-hyperinflation-1923.${key}`];
    const [august, november, rate, day] = WORDS[locale];
    expect(t('sections.daily-life.body.0')).toContain(august);
    expect(t('sections.daily-life.body.0')).toContain(november);
    expect(t('figures.bread-price.items.0.value')).toContain(august);
    expect(t('figures.bread-price.items.1.value')).toContain(november);
    expect(t('sections.currency-reform.body.0')).toContain(rate);
    expect(t('sections.currency-reform.title')).toContain(day);
    // 100 to 110 is 10% more.
    for (const n of ['100', '110', `${110 - 100}%`])
      expect(t('sections.your-life.body.0')).toContain(n);
  });
});

describe('the arithmetic of the Franklin story', () => {
  it.each(SUPPORTED_LOCALES)('should be 100 units at 5 percent a year in %s', (locale) => {
    const number = (n: number) =>
      new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(
        n
      );
    const t = (key: string) => flat(locale)[`stories.franklin-compound-interest.${key}`];
    for (const key of [
      'figures.growing-balance.title',
      'sections.example.body.0',
      'sections.example.body.1',
    ])
      expect(t(key)).toMatch(/(?<!\d)5%/);
    expect(t('sections.example.body.1')).toMatch(/(?<!\d)105(?!\d)/);
    for (const [key, fact] of [
      ['help.body.1', '1789'],
      ['plan.body.0', '1790'],
      ['plan.body.0', '25'],
      ['outcome.body.1', '1991'],
    ])
      expect(t(`sections.${key}`)).toContain(fact);
    let balance = 100;
    expect(t('figures.growing-balance.rows.0.balance')).toBe(number(balance));
    for (const year of [1, 2]) {
      const interest = balance * 0.05;
      balance += interest;
      expect(t(`figures.growing-balance.rows.${year}.interest`)).toBe(number(interest));
      expect(t(`figures.growing-balance.rows.${year}.balance`)).toBe(number(balance));
    }
    expect(t('figures.growing-balance.extra')).toContain(number(100 * 0.05 * 0.05));
    expect(t('sections.example.body.1')).toContain(number(100 * 0.05 * 0.05));
    expect(t('sections.example.body.2')).toContain(number(100 * 1.05 ** 10));
    expect(t('sections.example.body.2')).toContain(number(100 + 10 * 5));
  });
});

describe('the arithmetic of the growth conversation', () => {
  const down = 0.8;
  const up = 1.2;
  it.each(SUPPORTED_LOCALES)('should add up in %s, in the text and in the diagrams', (locale) => {
    const t = (key: string) => flat(locale)[`stories.growth-is-not-a-straight-line.${key}`];
    const number = (n: number) =>
      new Intl.NumberFormat(locale, {
        minimumFractionDigits: Number.isInteger(n) ? 0 : 2,
        maximumFractionDigits: 2,
      }).format(n);
    const round = (n: number) => Math.round(n * 100) / 100;
    const arrows = (...values: number[]) => values.map((v) => number(round(v))).join(' → ');

    const market = [100, 100 * down, 100 * down * up].map(round);
    const agreed = [100, 100 * 1.05, 100 * 1.05 ** 2].map(round);
    expect(VALUE_BARS).toEqual({ 'changing-value': market, 'fixed-interest': agreed });
    for (const [figure, values, changes] of [
      ['changing-value', market, ['−20%', '+20%']],
      ['fixed-interest', agreed, ['+5%', '+5%']],
    ] as const) {
      values.forEach((v, i) => expect(t(`figures.${figure}.items.${i}.value`)).toBe(number(v)));
      changes.forEach((c, i) => expect(t(`figures.${figure}.items.${i + 1}.change`)).toBe(c));
      expect(t(`figures.${figure}.caption`)).toContain(arrows(...values));
    }
    const has = (key: string, ...facts: string[]) => {
      for (const fact of facts)
        expect(t(key), `${key}: ${fact}`).toMatch(
          new RegExp(`(?<![\\d.,])${fact.replace('.', '\\.')}(?!\\d|[.,]\\d)`)
        );
    };
    has('sections.percentages.body.0', '100', '20%', '80', number(80 * 0.2), '96');
    has('sections.percentages.body.1', '80', '100', `${100 / 0.8 - 100}%`);
    has('figures.changing-value.extra', '80', '100', '25%');
    has('sections.interest.body.0', '5%', '105', number(110.25));
    has('sections.date.body.0', '100', '80', '20');
    expect(t('sections.detail.body.0')).toContain(arrows(120, 120 * down, 120 * down * up));
    has('sections.detail.body.0', '20', '100', '80', number((100 * down + 20) * up));
    has('sections.detail.body.1', '100', '95', '5');
  });
});

describe('the story of the dollar', () => {
  const t = (locale: string, key: string) => flat(locale)[`stories.dollar-role-scenarios.${key}`];

  it.each(SUPPORTED_LOCALES)('should calculate its example rightly in %s', (locale) => {
    const number = (n: number) =>
      new Intl.NumberFormat(locale, { useGrouping: 'always' } as never).format(n);
    // Between 30 and 34 lies no price of a dollar in a country that speaks one of these languages.
    const trip = 1000;
    const instalment = 100;
    const rates = [30, 34];
    const only = (key: string) => t(locale, key).match(/\d+(?:[.,]\d+)*/g);
    const row = 'figures.exchange-example.rows';
    for (const [i, amount] of [1, trip, instalment].entries()) {
      expect(only(`${row}.${i}.what`)).toEqual([number(amount)]);
      // The number alone, so that it never breaks in large text; the head of the table says what it counts.
      expect(t(locale, `${row}.${i}.a`)).toBe(number(amount * rates[0]));
      expect(t(locale, `${row}.${i}.b`)).toBe(number(amount * rates[1]));
    }
    expect(only('sections.household.body.0')).toEqual([number(trip), '30', '34']);
    const more = rates[1] - rates[0];
    expect(only('sections.household.body.1')).toEqual([
      number(trip * more),
      `${instalment * more}`,
    ]);
  });

  it.each([
    ['en', 'August 1971', '23 March 2009', '56.33%', '56.82%', '21 December 2026'],
    [
      'pt-BR',
      'agosto de 1971',
      '23 de março de 2009',
      '56,33%',
      '56,82%',
      '21 de dezembro de 2026',
    ],
    ['es', 'agosto de 1971', '23 de marzo de 2009', '56,33%', '56,82%', '21 de diciembre de 2026'],
    ['de', 'August 1971', '23. März 2009', '56,33%', '56,82%', '21. Dezember 2026'],
  ])(
    'should date what happened in %s, and nothing that is imagined',
    (l, end, plan, now, before, on) => {
      expect(t(l, 'sections.events.body.0')).toContain(end);
      expect(t(l, 'sections.events.body.1')).toContain(plan);
      const share = t(l, 'sections.events.body.3');
      // The newer share comes first.
      expect(share.indexOf(now)).toBeGreaterThan(0);
      expect(share.indexOf(before)).toBeGreaterThan(share.indexOf(now));
      expect(share).toContain(on);
      // The possibilities carry no year, no share and no number that could be read as a probability or a step.
      for (const [key, text] of Object.entries(flat(l)))
        if (key.startsWith('stories.dollar-role-scenarios.sections.scenarios.'))
          expect(text, key).not.toMatch(/\d/);
    }
  );

  /** Who, where and when, paragraph by paragraph, by hand: a wrong month or a lost country must not pass again. */
  const FACTS: Record<string, string[][]> = {
    en: [
      ['Zhou Xiaochuan', 'China', 'SDR', 'IMF'],
      ['June 2024', 'July 2025', 'Federal Reserve', 'could not yet show'],
      ['about two thirds', 'Japan', 'a smaller part'],
      [
        'Brazil, Russia, India, China and South Africa',
        '2025',
        'was not discussing a common currency',
      ],
      ['July 2025', 'Rio', 'September 2026', 'New Delhi'],
      [
        'Argentina, Uruguay and Paraguay',
        'agreements with Argentina and Uruguay',
        'in dollars',
        'does not replace',
      ],
      ['Federal Reserve', 'not an outcome we know'],
    ],
    'pt-BR': [
      ['Zhou Xiaochuan', 'China', 'DES', 'FMI'],
      ['junho de 2024', 'julho de 2025', 'Federal Reserve', 'ainda não podia mostrar'],
      ['cerca de dois terços', 'Japão', 'uma parte menor'],
      ['Brasil, Rússia, Índia, China e África do Sul', '2025', 'não discutia uma moeda comum'],
      ['julho de 2025', 'Rio', 'setembro de 2026', 'Nova Délhi'],
      [
        'Argentina, Uruguai e Paraguai',
        'acordos com Argentina e Uruguai',
        'em dólares',
        'não substitui',
      ],
      ['Federal Reserve', 'não um resultado que sabemos'],
    ],
    es: [
      ['Zhou Xiaochuan', 'China', 'DEG', 'FMI'],
      ['junio de 2024', 'julio de 2025', 'Reserva Federal', 'Todavía no podía mostrar'],
      ['unos dos tercios', 'Japón', 'una parte menor'],
      ['Brasil, Rusia, India, China y Sudáfrica', '2025', 'no hablaba de una moneda común'],
      ['julio de 2025', 'Río', 'septiembre de 2026', 'Nueva Delhi'],
      [
        'Argentina, Uruguay y Paraguay',
        'acuerdos con Argentina y Uruguay',
        'en dólares',
        'no sustituye',
      ],
      ['Reserva Federal', 'no un resultado que sepamos'],
    ],
    de: [
      ['Zhou Xiaochuan', 'chinesischen', 'SZR', 'IWF'],
      ['Juni 2024', 'Juli 2025', 'Federal Reserve', 'noch nicht zeigen'],
      ['zwei Drittel', 'Japans', 'einen kleineren Teil'],
      [
        'Brasilien, Russland, Indien, China und Südafrika',
        '2025',
        'nicht über eine gemeinsame Währung',
      ],
      ['Juli 2025', 'Rio', 'September 2026', 'Neu-Delhi'],
      [
        'Argentinien, Uruguay und Paraguay',
        'Abkommen mit Argentinien und Uruguay',
        'in Dollar',
        'ersetzt das System den Dollar nicht',
      ],
      ['Federal Reserve', 'kein Ergebnis, von dem wir wissen'],
    ],
  };

  it.each(SUPPORTED_LOCALES)('should name who, where and when in %s', (l) => {
    expect(FACTS[l]).toHaveLength(7);
    FACTS[l].forEach((words, i) => {
      for (const word of words) expect(t(l, `sections.events.body.${i + 1}`)).toContain(word);
    });
  });
});

describe('the story of the stablecoins', () => {
  const t = (locale: string, key: string) => flat(locale)[`stories.stablecoins.${key}`];

  it.each(SUPPORTED_LOCALES)('should calculate its examples rightly in %s', (l) => {
    const whole = new Intl.NumberFormat(l);
    const price = new Intl.NumberFormat(l, { minimumFractionDigits: 2 });
    const tokens = 100;
    const fee = 3;
    const numbersIn = (key: string) => t(l, key).match(/\d+(?:[.,]\d+)*/g) ?? [];
    const row = 'figures.token-example.rows';
    // 1.00 and 0.95 dollars a token, in whole cents.
    for (const [column, cents] of [
      ['a', 100],
      ['b', 95],
    ] as const) {
      const market = (tokens * cents) / 100;
      expect(t(l, `${row}.0.${column}`)).toBe(price.format(cents / 100));
      expect(t(l, `${row}.1.${column}`)).toBe(whole.format(market));
      expect(t(l, `${row}.2.${column}`)).toBe(whole.format(market - fee));
    }
    expect([0, 1, 2].map((i) => numbersIn(`${row}.${i}.what`))).toEqual([
      [],
      [`${tokens}`],
      [`${fee}`],
    ]);
    for (const key of ['figures.token-example.title', 'sections.groceries.body.0'])
      expect(numbersIn(key), key).toEqual([`${tokens}`]);
  });

  /** Who, where, when and with which limit, paragraph by paragraph, by hand. */
  const FACTS: Record<string, Record<string, string[]>> = {
    en: {
      'opening.body.0': ['100 dollars to spend? Not necessarily'],
      'stable.body.0': ['Almost all of the large ones follow the US dollar'],
      'stable.body.1': ['a target, not a law', 'most were moderate, some were large'],
      'behind.body.1': [
        'European Union, Hong Kong, Japan, Singapore, the United Kingdom and the United States',
        'do not cover every token, and not all of them are in force yet',
        'has to find a buyer',
      ],
      'behind.body.2': ['not a guarantee that everyone will be paid'],
      'deposit.body.1': [
        'December 2026',
        'FDIC',
        'from 18 January 2027',
        'these tokens are not insured',
        'not passed on to the people who hold the tokens',
      ],
      'deposit.body.2': ['may buy fewer groceries'],
      'groceries.body.2': [
        '2024 by Chainalysis',
        '200 dollars from Sub-Saharan Africa cost less on average',
        'In 2026 the BIS',
        'as much as a bank transfer or more',
      ],
      'obstacles.body.1': ['can freeze it', 'losing the tokens', 'often impossible to undo'],
      'payments.body.0': [
        'June 2025',
        'Stripe',
        'Shopify in 34 countries would be able to',
        'not how many of them use it',
        'cannot open a dispute',
      ],
      'payments.body.1': ['December 2025 Visa', 'Cross River Bank and Lead Bank', 'needs no token'],
      'payments.body.2': ['reports by the companies about their own services'],
    },
    'pt-BR': {
      'opening.body.0': ['100 dólares para gastar? Não necessariamente'],
      'stable.body.0': ['Quase todas as grandes acompanham o dólar americano'],
      'stable.body.1': ['uma meta, não uma lei', 'a maioria moderada, alguns grandes'],
      'behind.body.1': [
        'União Europeia, Hong Kong, Japão, Singapura, Reino Unido e Estados Unidos',
        'não valem para todos os tokens e nem todas já estão em vigor',
        'precisa encontrar um comprador',
      ],
      'behind.body.2': ['não garante que todos serão pagos'],
      'deposit.body.1': [
        'dezembro de 2026',
        'FDIC',
        'a partir de 18 de janeiro de 2027',
        'não têm essa garantia',
        'não passa para quem tem os tokens',
      ],
      'deposit.body.2': ['pode comprar menos comida'],
      'groceries.body.2': [
        '2024 da Chainalysis',
        '200 dólares a partir da África Subsaariana custava, em média, menos',
        'Em 2026, o BIS',
        'tanto quanto uma transferência bancária ou mais',
      ],
      'obstacles.body.1': ['pode bloqueá-lo', 'perder os tokens', 'não pode ser desfeita'],
      'payments.body.0': [
        'junho de 2025',
        'Stripe',
        'Shopify em 34 países poderiam aceitar',
        'não quantas usam o serviço',
        'não pode abrir uma contestação',
      ],
      'payments.body.1': [
        'dezembro de 2025, a Visa',
        'Cross River Bank e Lead Bank',
        'não precisa de token',
      ],
      'payments.body.2': ['comunicados das empresas sobre os próprios serviços'],
    },
    es: {
      'opening.body.0': ['100 dólares para gastar? No necesariamente'],
      'stable.body.0': ['Casi todas las grandes siguen al dólar estadounidense'],
      'stable.body.1': ['un objetivo, no una ley', 'la mayoría moderadas, algunas grandes'],
      'behind.body.1': [
        'Unión Europea, Hong Kong, Japón, Singapur, el Reino Unido y Estados Unidos',
        'no valen para todos los tokens y no todas están ya en vigor',
        'debe encontrar un comprador',
      ],
      'behind.body.2': ['no garantiza que todos vayan a cobrar'],
      'deposit.body.1': [
        'diciembre de 2026',
        'FDIC',
        'desde el 18 de enero de 2027',
        'estos tokens no están asegurados',
        'no pasa a quienes tienen los tokens',
      ],
      'deposit.body.2': ['puede comprar menos comida'],
      'groceries.body.2': [
        '2024 de Chainalysis',
        '200 dólares desde el África subsahariana costaba, de media, menos',
        'En 2026, el BPI',
        'tanto como una transferencia bancaria o más',
      ],
      'obstacles.body.1': ['puede bloquearlo', 'perder los tokens', 'no se puede deshacer'],
      'payments.body.0': [
        'junio de 2025',
        'Stripe',
        'Shopify en 34 países podrían aceptar',
        'no cuántas usan el servicio',
        'no puede abrir una disputa',
      ],
      'payments.body.1': [
        'diciembre de 2025, Visa',
        'Cross River Bank y Lead Bank',
        'no necesita ningún token',
      ],
      'payments.body.2': ['comunicados de las empresas sobre sus propios servicios'],
    },
    de: {
      'opening.body.0': ['100 Dollar zum Ausgeben? Nicht unbedingt'],
      'stable.body.0': ['Fast alle großen folgen dem US-Dollar'],
      'stable.body.1': ['ein Ziel, kein Naturgesetz', 'die meisten mäßig, einige groß'],
      'behind.body.1': [
        'Europäische Union, Hongkong, Japan, Singapur, Großbritannien und die USA',
        'gelten nicht für jeden Token, und noch sind nicht alle in Kraft',
        'muss einen Käufer finden',
      ],
      'behind.body.2': ['garantiert nicht, dass alle ihr Geld bekommen'],
      'deposit.body.1': [
        'Dezember 2026',
        'FDIC',
        'ab dem 18. Januar 2027',
        'diese Token nicht versichert sind',
        'geht nicht auf die Menschen über',
      ],
      'deposit.body.2': ['kann mit der Zeit an Kaufkraft verlieren'],
      'groceries.body.2': [
        'von 2024',
        'Chainalysis',
        '200 Dollar aus Afrika südlich der Sahara zu schicken, kostete im Schnitt weniger',
        '2026 schrieb die BIZ',
        'so viel kosten kann wie eine Banküberweisung oder mehr',
      ],
      'obstacles.body.1': ['sperren', 'Verlust der Token', 'oft nicht rückgängig'],
      'payments.body.0': [
        'Juni 2025',
        'Stripe',
        'Shopify in 34 Ländern bald USDC annehmen könnten',
        'nicht wie viele es nutzen',
        'kein Streitverfahren eröffnen kann',
      ],
      'payments.body.1': [
        'Dezember 2025 berichtete Visa',
        'Cross River Bank und Lead Bank',
        'braucht keinen Token',
      ],
      'payments.body.2': ['Meldungen der Unternehmen über ihre eigenen Dienste'],
    },
  };

  it.each(SUPPORTED_LOCALES)('should keep every fact with its limit in %s', (l) => {
    expect(Object.keys(FACTS[l])).toEqual(Object.keys(FACTS.en));
    for (const [key, words] of Object.entries(FACTS[l]))
      for (const word of words) expect(t(l, `sections.${key}`), key).toContain(word);
  });

  it.each(SUPPORTED_LOCALES)(
    'should never speak of earning, nor of diBoaS as a service, in %s',
    (l) => {
      // The wall finds an earning word only near the word "stablecoin"; on this page none may stand anywhere.
      const { earn, earnNear } = JSON.parse(
        readFileSync(path.join(TRANSLATIONS, '../../../config/genius-wall-patterns.json'), 'utf8')
      );
      const page = Object.entries(flat(l)).filter(([key]) =>
        key.startsWith('stories.stablecoins.')
      );
      expect(page.length).toBeGreaterThan(50);
      for (const [key, text] of page) {
        expect(text, key).not.toMatch(new RegExp(`${earn}|${earnNear}`, 'i'));
        expect(text, key).not.toMatch(/diboas/i);
      }
      expect('you earn on it').toMatch(new RegExp(earn, 'i'));
    }
  );
});

describe('the story of the bank in the phone', () => {
  const t = (locale: string, key: string) => flat(locale)[`stories.phone-banking.${key}`];

  /** Who, where, when and with which limit, paragraph by paragraph, by hand. */
  const FACTS: Record<string, Record<string, string[]>> = {
    en: {
      'morning.body.0': ['The money is not inside the phone'],
      'four-things.body.0': [
        'has a licence and takes deposits',
        'At the end of 2024 the European Central Bank counted about 60 banks in the euro area',
        'Seven of them belonged to traditional banks',
        'The balance of your account there is a bank deposit',
        'a rule from 2025 limits who may call itself a bank',
        'can still be a payment account',
      ],
      'four-things.body.1': ['not which licence it has'],
      'four-things.body.2': [
        'accounts at payment companies',
        'the balance is often not a bank deposit of your own',
      ],
      'access.body.0': [
        'In March 2007',
        'Safaricom',
        'M-PESA in Kenya',
        'No bank branch was needed',
      ],
      'access.body.1': [
        'In 2024, 79% of adults in the world',
        'In 2011 it was 51%',
        'About 1.3 billion adults still had none',
        'Around 900 million of them had a mobile phone',
      ],
      'protection.body.0': ['a payment company that is not a bank'],
      'protection.body.1': [
        'up to a limit and under certain conditions',
        'not everything a banking app shows',
      ],
      'protection.body.2': [
        'In the United Kingdom',
        'authorised payment companies and to companies that issue electronic money, but not to small payment companies',
        'the British deposit guarantee does not pay',
        'most of it back, but it can take time and costs may be taken from it',
      ],
      'protection.body.3': [
        'In Brazil',
        'FGC covers bank deposits',
        'does not cover the balance in a payment account',
        'the law keeps that balance apart',
      ],
      'protection.body.4': [
        'In the United States',
        'Not every app does this',
        'who owns the money and how the records are kept',
      ],
      'protection.body.5': [
        'only if the bank fails',
        'does not help if the company behind the app fails',
      ],
      'protection.body.6': ['the country, the company, the type of account and the terms'],
      'fees.body.1': [
        'Neither is better for everyone',
        'With four withdrawals the second one costs less',
        'With none, the first one does',
      ],
      'when-things-go-wrong.body.0': [
        'FTC',
        'keep a code to yourself if you did not make the contact',
      ],
      'when-things-go-wrong.body.1': ['Nobody can promise that the money will come back'],
    },
    'pt-BR': {
      'morning.body.0': ['O dinheiro não está dentro do celular'],
      'four-things.body.0': [
        'tem autorização e recebe depósitos',
        'No fim de 2024, o Banco Central Europeu contou cerca de 60 bancos na zona do euro',
        'Sete deles pertenciam a bancos tradicionais',
        'O saldo da sua conta ali é um depósito bancário',
        'uma regra de 2025 limita quem pode se chamar de banco',
        'ainda pode ser uma conta de pagamento',
      ],
      'four-things.body.1': ['não que autorização ela tem'],
      'four-things.body.2': [
        'contas em empresas de pagamentos',
        'muitas vezes esse saldo não seja um depósito bancário seu',
      ],
      'access.body.0': [
        'Em março de 2007',
        'Safaricom',
        'M-PESA no Quênia',
        'Não era preciso ir a uma agência',
      ],
      'access.body.1': [
        'Em 2024, 79% dos adultos do mundo',
        'Em 2011 eram 51%',
        'Cerca de 1,3 bilhão de adultos ainda não tinha nenhuma',
        'Por volta de 900 milhões deles tinham celular',
      ],
      'protection.body.0': ['uma empresa de pagamentos que não é um banco'],
      'protection.body.1': [
        'até um limite e sob certas condições',
        'não tudo o que um aplicativo de banco mostra',
      ],
      'protection.body.2': [
        'No Reino Unido',
        'empresas de pagamentos autorizadas e para as que emitem moeda eletrônica, mas não para as pequenas empresas de pagamentos',
        'a garantia de depósitos britânica não paga',
        'a maior parte de volta, mas pode demorar, e custos podem ser descontados',
      ],
      'protection.body.3': [
        'No Brasil',
        '(FGC) cobre depósitos bancários',
        'não cobre o saldo de uma conta de pagamento',
        'a lei mantém esse saldo separado',
      ],
      'protection.body.4': [
        'Nos Estados Unidos',
        'Nem todo aplicativo faz isso',
        'quem é o dono do dinheiro e como os registros são feitos',
      ],
      'protection.body.5': [
        'só ajuda se o banco quebrar, não se quebrar a empresa por trás do aplicativo',
      ],
      'protection.body.6': ['do país, da empresa, do tipo de conta e das condições'],
      'fees.body.1': [
        'Nenhum dos dois é melhor para todo mundo',
        'Com quatro saques, o segundo custa menos',
        'Sem saques, o primeiro',
      ],
      'when-things-go-wrong.body.0': [
        'FTC',
        'não passar o código adiante se não foi você quem iniciou o contato',
      ],
      'when-things-go-wrong.body.1': ['Ninguém pode prometer que o dinheiro vai voltar'],
    },
    es: {
      'morning.body.0': ['El dinero no está dentro del móvil'],
      'four-things.body.0': [
        'tiene licencia y acepta depósitos',
        'A finales de 2024, el Banco Central Europeo contó unos 60 bancos en la zona del euro',
        'Siete de ellos pertenecían a bancos tradicionales',
        'El saldo de tu cuenta allí es un depósito bancario',
        'una norma de 2025 limita quién puede llamarse banco',
        'todavía puede ser una cuenta de pago',
      ],
      'four-things.body.1': ['no qué licencia tiene'],
      'four-things.body.2': [
        'cuentas en empresas de pagos',
        'muchas veces ese saldo no es un depósito bancario tuyo',
      ],
      'access.body.0': [
        'En marzo de 2007',
        'Safaricom',
        'M-PESA en Kenia',
        'No hacía falta ir a una oficina bancaria',
      ],
      'access.body.1': [
        'En 2024, el 79% de los adultos del mundo',
        'En 2011 era el 51%',
        'Unos 1.300 millones de adultos seguían sin tener ninguna',
        'Alrededor de 900 millones de ellos tenían un móvil',
      ],
      'protection.body.0': ['una empresa de pagos que no es un banco'],
      'protection.body.1': [
        'hasta un límite y con ciertas condiciones',
        'no todo lo que muestra la aplicación de un banco',
      ],
      'protection.body.2': [
        'En el Reino Unido',
        'empresas de pagos autorizadas y para las que emiten dinero electrónico, pero no para las pequeñas empresas de pagos',
        'la garantía de depósitos británica no paga',
        'la mayor parte, pero puede tardar y pueden descontarse gastos',
      ],
      'protection.body.3': [
        'En Brasil',
        'FGC cubre los depósitos bancarios',
        'No cubre el saldo de una cuenta de pago',
        'la ley mantiene ese saldo separado',
      ],
      'protection.body.4': [
        'En Estados Unidos',
        'No todas lo hacen',
        'quién es el dueño del dinero y de cómo se llevan los registros',
      ],
      'protection.body.5': [
        'solo ayuda si quiebra el banco, no si quiebra la empresa que está detrás de la aplicación',
      ],
      'protection.body.6': ['del país, de la empresa, del tipo de cuenta y de las condiciones'],
      'fees.body.1': [
        'Ninguno es mejor para todo el mundo',
        'Con cuatro retiradas, el segundo cuesta menos',
        'Sin ninguna, el primero',
      ],
      'when-things-go-wrong.body.0': [
        'FTC',
        'no compartas un código si no fuiste tú quien inició el contacto',
      ],
      'when-things-go-wrong.body.1': ['Nadie puede prometer que el dinero vuelva'],
    },
    de: {
      'morning.body.0': ['Das Geld steckt nicht im Handy'],
      'four-things.body.0': [
        'hat eine Zulassung und nimmt Einlagen an',
        'Ende 2024 zählte die Europäische Zentralbank im Euroraum rund 60 Banken',
        'Sieben davon gehörten zu traditionellen Banken',
        'Das Guthaben auf deinem Konto dort ist eine Bankeinlage',
        'begrenzt eine Regel von 2025, wer sich Bank nennen darf',
        'Trotzdem kann ein Konto in einer Gruppe, zu der eine Bank gehört, ein Zahlungskonto sein',
      ],
      'four-things.body.1': ['nicht, welche Zulassung es hat'],
      'four-things.body.2': [
        'Konten bei Zahlungsdiensten',
        'das Guthaben oft keine eigene Bankeinlage ist',
      ],
      'access.body.0': [
        'Im März 2007',
        'Safaricom',
        'in Kenia M-PESA',
        'Eine Bankfiliale war dafür nicht nötig',
      ],
      'access.body.1': [
        '2024 hatten weltweit 79% der Erwachsenen',
        '2011 waren es 51%',
        'Rund 1,3 Milliarden Erwachsene hatten noch keines',
        'Etwa 900 Millionen von ihnen besaßen ein Handy',
      ],
      'protection.body.0': ['einem Zahlungsdienst, der keine Bank ist'],
      'protection.body.1': [
        'bis zu einer Obergrenze und unter bestimmten Bedingungen',
        'nicht für alles, was eine Banking-App zeigt',
      ],
      'protection.body.2': [
        'In Großbritannien',
        'zugelassene Zahlungsdienste und für Unternehmen, die elektronisches Geld ausgeben, aber nicht für kleine Zahlungsdienste',
        'zahlt die britische Einlagensicherung nicht',
        'das meiste zurückbekommen, aber das kann dauern, und Kosten können abgezogen werden',
      ],
      'protection.body.3': [
        'In Brasilien',
        'FGC Bankeinlagen',
        'Für das Guthaben auf einem Zahlungskonto gilt das nicht',
        'das Gesetz trennt es vom Vermögen des Unternehmens',
      ],
      'protection.body.4': [
        'In den USA',
        'Das tut nicht jede App',
        'wem das Geld gehört und wie die Unterlagen geführt werden',
      ],
      'protection.body.5': ['nur, wenn die Bank pleitegeht, nicht das Unternehmen hinter der App'],
      'protection.body.6': [
        'auf das Land, das Unternehmen, die Art des Kontos und die Bedingungen',
      ],
      'fees.body.1': [
        'Keiner ist für alle besser',
        'Bei vier Abhebungen kostet der zweite weniger',
        'Ohne Abhebung ist es der erste',
      ],
      'when-things-go-wrong.body.0': [
        'FTC',
        'einen Code für sich zu behalten, wenn der Kontakt nicht von dir ausging',
      ],
      'when-things-go-wrong.body.1': ['Niemand kann versprechen, dass das Geld zurückkommt'],
    },
  };

  it.each(SUPPORTED_LOCALES)('should keep every fact with its limit in %s', (l) => {
    expect(Object.keys(FACTS[l])).toEqual(Object.keys(FACTS.en));
    for (const [key, words] of Object.entries(FACTS[l]))
      for (const word of words) expect(t(l, `sections.${key}`), key).toContain(word);
  });

  it.each(SUPPORTED_LOCALES)('should calculate its two invented services rightly in %s', (l) => {
    const numbersIn = (key: string) => (t(l, key).match(/\d+/g) ?? []).map(Number);
    const row = 'figures.two-services.rows';
    const [perWithdrawal] = numbersIn(`${row}.0.a`);
    const [perMonth] = numbersIn(`${row}.0.b`);
    expect([perWithdrawal, perMonth]).toEqual([2, 5]);
    // Four withdrawals are included, and four are counted in the last line.
    const FOUR = { en: 'four', 'pt-BR': 'quatro', es: 'cuatro', de: 'vier' }[l as string]!;
    expect(t(l, `${row}.0.b`).toLowerCase()).toContain(FOUR);
    expect(t(l, `${row}.2.what`).toLowerCase()).toContain(FOUR);
    for (const [line, withdrawals] of [
      [1, 0],
      [2, 4],
    ]) {
      expect(t(l, `${row}.${line}.a`)).toBe(`${withdrawals * perWithdrawal}`);
      expect(t(l, `${row}.${line}.b`)).toBe(`${perMonth}`);
    }
  });

  it.each(SUPPORTED_LOCALES)('should name no amount of any guarantee in %s', (l) => {
    const failing = Object.entries(flat(l)).filter(([key]) =>
      /^stories\.phone-banking\.(sections\.protection|figures\.two-promises)\./.test(key)
    );
    expect(failing).toHaveLength(8 + 5 + 11);
    const found = failing.flatMap(
      ([, text]) => text.replace(/\[[^\]]+\]/g, '').match(/\d+/g) ?? []
    );
    expect(new Set(found)).toEqual(new Set(['100']));
  });

  it.each(SUPPORTED_LOCALES)('should never speak of earning or of diBoaS, in %s', (l) => {
    const { earn, earnNear } = JSON.parse(
      readFileSync(path.join(TRANSLATIONS, '../../../config/genius-wall-patterns.json'), 'utf8')
    );
    const page = Object.entries(flat(l)).filter(([key]) =>
      key.startsWith('stories.phone-banking.')
    );
    expect(page.length).toBeGreaterThan(50);
    for (const [key, text] of page) {
      expect(text, key).not.toMatch(new RegExp(`${earn}|${earnNear}`, 'i'));
      expect(text, key).not.toMatch(/diboas/i);
    }
  });
});

describe('the story of the three hyperinflations', () => {
  const t = (locale: string, key: string) => flat(locale)[`stories.hyperinflation-history.${key}`];

  /** Who, where, when and with which limit, paragraph by paragraph, by hand. */
  const FACTS: Record<string, Record<string, string[]>> = {
    en: {
      'germany.title': ['Germany · Paid every day (1923)'],
      'hungary.title': ['Hungary · Counting in coal and cooking oil (1945–46)'],
      'zimbabwe.title': ['Zimbabwe · When people left their own money behind (2007–09)'],
      'opening.body.1': [
        'more than 50% in a single month',
        'stays there for at least a year',
        'not the law',
      ],
      'opening.body.2': ['exactly 50%'],
      'germany.body.0': [
        'mostly with borrowed money',
        'In many places wages were paid daily',
        'In November 1923 the Rentenmark began to replace the mark',
        'for a while',
      ],
      'hungary.body.0': [
        'In 1945–46, by estimates',
        'less than half of what it had been before the war',
        'only by their colour',
      ],
      'hungary.body.1': [
        'Around New Year 1946, 100 kilos of good coal could be exchanged for one litre of cooking oil',
      ],
      'hungary.body.2': [
        'On 1 August 1946',
        'the forint',
        'Wages were set far below their pre-war level',
        'did not give people back what they had lost',
      ],
      'zimbabwe.body.0': [
        'In April 2007 prices doubled within a single month for the first time, and from October they did so month after month',
        'By November 2008, according to later research, they doubled almost every day',
      ],
      'zimbabwe.body.1': [
        'At the end of 2008 most schools and many hospitals had closed',
        'In early 2009 the authorities officially accepted several foreign currencies, among them the US dollar',
      ],
      'zimbabwe.body.2': ['did not solve every problem'],
      'in-common.body.1': ['new banknotes alone are not enough'],
      'in-common.body.2': [
        'as Brazil did in 1994 with the real, after years of very fast price rises',
        'from 2007 to 2009',
        'did not bring hyperinflation to the world',
      ],
      'basket.body.0': ['gone up by 10%', 'about 91% of the basket', 'about 9% less, not 10%'],
      'basket.body.1': ['when inflation falls, prices usually keep rising'],
      'basket.body.2': ['None of this says that such a crisis is coming'],
    },
    'pt-BR': {
      'germany.title': ['Alemanha · Salário pago todos os dias (1923)'],
      'hungary.title': ['Hungria · Fazer contas em carvão e óleo de cozinha (1945–46)'],
      'zimbabwe.title': ['Zimbábue · Quando as pessoas abandonaram a própria moeda (2007–09)'],
      'opening.body.1': [
        'mais de 50% em um único mês',
        'fica assim por pelo menos um ano',
        'não a lei',
      ],
      'opening.body.2': ['exatamente 50%'],
      'germany.body.0': [
        'principalmente com dinheiro emprestado',
        'Em muitos lugares, o salário era pago diariamente',
        'Em novembro de 1923, o Rentenmark começou a substituir o marco',
        'por algum tempo',
      ],
      'hungary.body.0': [
        'Em 1945–46, segundo estimativas',
        'menos da metade do que tinha sido antes da guerra',
        'só conseguiam distingui-las pela cor',
      ],
      'hungary.body.1': [
        'Por volta do Ano-Novo de 1946, 100 quilos de bom carvão podiam ser trocados por um litro de óleo de cozinha',
      ],
      'hungary.body.2': [
        'Em 1º de agosto de 1946',
        'o forint',
        'Os salários foram fixados muito abaixo do nível de antes da guerra',
        'Não devolveram às pessoas o que elas tinham perdido',
      ],
      'zimbabwe.body.0': [
        'Em abril de 2007, os preços dobraram pela primeira vez em um único mês e, a partir de outubro, isso se repetiu mês após mês',
        'Em novembro de 2008, segundo pesquisas posteriores, dobravam quase todos os dias',
      ],
      'zimbabwe.body.1': [
        'No fim de 2008, a maioria das escolas e muitos hospitais tinham fechado',
        'No início de 2009, as autoridades aceitaram oficialmente várias moedas estrangeiras, entre elas o dólar americano',
      ],
      'zimbabwe.body.2': ['não resolveu todos os problemas'],
      'in-common.body.1': ['só trocar as cédulas não basta'],
      'in-common.body.2': [
        'como o Brasil fez em 1994 com o real, depois de anos de preços subindo muito rápido',
        'de 2007 a 2009',
        'não levou hiperinflação ao mundo',
      ],
      'basket.body.0': [
        'O preço subiu 10%',
        'cerca de 91% da cesta',
        'cerca de 9% a menos, não 10%',
      ],
      'basket.body.1': ['quando a inflação cai, os preços em geral continuam subindo'],
      'basket.body.2': ['Nada disso diz que uma crise assim está chegando'],
    },
    es: {
      'germany.title': ['Alemania · El sueldo, cada día (1923)'],
      'hungary.title': ['Hungría · Contar en carbón y aceite de cocina (1945–46)'],
      'zimbabwe.title': ['Zimbabue · Cuando la gente dejó atrás su propia moneda (2007–09)'],
      'opening.body.1': [
        'más de un 50% en un solo mes',
        'se queda por debajo al menos un año',
        'no la ley',
      ],
      'opening.body.2': ['exactamente un 50%'],
      'germany.body.0': [
        'sobre todo con dinero prestado',
        'En muchos lugares se pagaba el sueldo a diario',
        'En noviembre de 1923 el Rentenmark empezó a sustituir al marco',
        'un tiempo',
      ],
      'hungary.body.0': [
        'En 1945–46, según estimaciones',
        'menos de la mitad que antes de la guerra',
        'solo podían distinguirlos por el color',
      ],
      'hungary.body.1': [
        'Hacia el Año Nuevo de 1946, 100 kilos de buen carbón se podían cambiar por un litro de aceite de cocina',
      ],
      'hungary.body.2': [
        'El 1 de agosto de 1946',
        'el forinto',
        'Los salarios se fijaron muy por debajo del nivel de antes de la guerra',
        'No devolvieron a la gente lo que había perdido',
      ],
      'zimbabwe.body.0': [
        'En abril de 2007 los precios se duplicaron por primera vez en un solo mes, y desde octubre ocurrió mes tras mes',
        'En noviembre de 2008, según investigaciones posteriores, se duplicaban casi cada día',
      ],
      'zimbabwe.body.1': [
        'A finales de 2008 habían cerrado la mayoría de las escuelas y muchos hospitales',
        'A principios de 2009 las autoridades aceptaron oficialmente varias monedas extranjeras, entre ellas el dólar estadounidense',
      ],
      'zimbabwe.body.2': ['no resolvió todos los problemas'],
      'in-common.body.1': ['cambiar solo los billetes no basta'],
      'in-common.body.2': [
        'como hizo Brasil en 1994 con el real, tras años de subidas de precios muy rápidas',
        'de 2007 a 2009',
        'no llevó la hiperinflación al mundo',
      ],
      'basket.body.0': [
        'ha subido un 10%',
        'alrededor del 91% de la cesta',
        'alrededor de un 9% menos, no un 10%',
      ],
      'basket.body.1': ['cuando la inflación baja, los precios suelen seguir subiendo'],
      'basket.body.2': ['Nada de esto dice que venga una crisis así'],
    },
    de: {
      'germany.title': ['Deutschland · Jeden Tag Lohn (1923)'],
      'hungary.title': ['Ungarn · Rechnen in Kohle und Speiseöl (1945–46)'],
      'zimbabwe.title': ['Simbabwe · Als die Menschen ihr eigenes Geld aufgaben (2007–09)'],
      'opening.body.1': [
        'in einem einzigen Monat um mehr als 50%',
        'mindestens ein Jahr dort bleibt',
        'nicht das Gesetz',
      ],
      'opening.body.2': ['genau 50%'],
      'germany.body.0': [
        'vor allem mit geliehenem Geld',
        'Vielerorts wurde der Lohn jeden Tag ausgezahlt',
        'Im November 1923 begann die Rentenmark, die Mark abzulösen',
        'noch eine Weile',
      ],
      'hungary.body.0': [
        '1945–46 lag das Nationaleinkommen Ungarns Schätzungen zufolge',
        'weniger als der Hälfte des Vorkriegsniveaus',
        'nur noch an der Farbe',
      ],
      'hungary.body.1': [
        'Um Neujahr 1946 konnte man 100 Kilo gute Kohle gegen einen Liter Speiseöl tauschen',
      ],
      'hungary.body.2': [
        'Am 1. August 1946',
        'der Forint',
        'Die Löhne wurden weit unter dem Vorkriegsniveau festgelegt',
        'Was die Menschen verloren hatten, gaben sie ihnen nicht zurück',
      ],
      'zimbabwe.body.0': [
        'Im April 2007 verdoppelten sich die Preise zum ersten Mal innerhalb eines Monats, ab Oktober dann Monat für Monat',
        'Im November 2008 verdoppelten sie sich nach späteren Untersuchungen fast jeden Tag',
      ],
      'zimbabwe.body.1': [
        'Ende 2008 waren die meisten Schulen und viele Krankenhäuser geschlossen',
        'Anfang 2009 ließen die Behörden offiziell mehrere fremde Währungen zu, darunter den US-Dollar',
      ],
      'zimbabwe.body.2': ['löste nicht alle Probleme'],
      'in-common.body.1': ['Neue Scheine allein reichen nicht'],
      'in-common.body.2': [
        'wie Brasilien 1994 mit dem Real, nach Jahren sehr schnell steigender Preise',
        'von 2007 bis 2009',
        'brachte der Welt keine Hyperinflation',
      ],
      'basket.body.0': ['um 10% gestiegen', 'rund 91% des Einkaufs', 'rund 9% weniger, nicht 10%'],
      'basket.body.1': ['Wenn die Inflation sinkt, steigen die Preise meist weiter'],
      'basket.body.2': ['Nichts davon sagt, dass eine solche Krise kommt'],
    },
  };

  it.each(SUPPORTED_LOCALES)('should keep every fact with its limit in %s', (l) => {
    expect(Object.keys(FACTS[l])).toEqual(Object.keys(FACTS.en));
    for (const [key, words] of Object.entries(FACTS[l]))
      for (const word of words) expect(t(l, `sections.${key}`), key).toContain(word);
  });

  /** One rise a year against the same rise a month: exchanged headings would make every row wrong. */
  const SPAN: Record<string, [year: string, month: string]> = {
    en: ['a year', 'a month'],
    'pt-BR': ['ao ano', 'ao mês'],
    es: ['al año', 'al mes'],
    de: ['im Jahr', 'im Monat'],
  };
  it.each(SUPPORTED_LOCALES)(
    'should calculate its two speeds from their own headings in %s',
    (l) => {
      const figure = 'figures.two-speeds';
      const rise = (column: 'a' | 'b', span: string) => {
        const heading = t(l, `${figure}.columns.${column}`);
        expect(heading).toBe(`50% ${span}`);
        return 1 + Number(heading.match(/\d+/)![0]) / 100;
      };
      const aYear = rise('a', SPAN[l][0]);
      const aMonth = rise('b', SPAN[l][1]);
      const start = Number(t(l, `${figure}.columns.what`).match(/\d+/)![0]);
      expect(start).toBe(100);
      const number = new Intl.NumberFormat(l, { useGrouping: true, maximumFractionDigits: 0 });
      const months = [0, 1, 2].map((i) =>
        Number(t(l, `${figure}.rows.${i}.what`).match(/\d+/)![0])
      );
      expect(months).toEqual([1, 3, 12]);
      months.forEach((m, i) => {
        expect(t(l, `${figure}.rows.${i}.a`)).toBe(number.format(start * aYear ** (m / 12)));
        expect(t(l, `${figure}.rows.${i}.b`)).toBe(number.format(start * aMonth ** m));
      });
    }
  );

  it('should calculate what 100 pays for when the basket costs 110', () => {
    expect(Math.round((100 / 110) * 100)).toBe(91);
    expect(Math.round(100 - (100 / 110) * 100)).toBe(9);
  });

  it.each(SUPPORTED_LOCALES)('should offer no currency and no metal as a shelter in %s', (l) => {
    const SHELTER =
      /safe haven|shelter|protect|porto seguro|proteg|proteç|protec|refugio|refúgio|sicherer Hafen|schütz|Schutz/i;
    const page = Object.entries(flat(l)).filter(([key]) =>
      key.startsWith('stories.hyperinflation-history.')
    );
    expect(page.length).toBeGreaterThan(50);
    for (const [key, text] of page) {
      expect(text, key).not.toMatch(SHELTER);
      expect(text, key).not.toMatch(/diboas|stablecoin|crypto|cripto|krypto|bitcoin/i);
    }
  });
});

describe('the shelf the stories stand on', () => {
  it('should say that some of them use invented numbers', () => {
    const INVENTED = {
      en: 'examples with invented numbers',
      'pt-BR': 'exemplos com números inventados',
      es: 'ejemplos con cifras inventadas',
      de: 'Beispiele mit ausgedachten Zahlen',
    };
    for (const l of SUPPORTED_LOCALES) {
      const file = path.resolve(
        __dirname,
        `../../../../../../packages/i18n/translations/${l}/learn-library.json`
      );
      const { pageIntro } = JSON.parse(readFileSync(file, 'utf8'));
      expect(pageIntro.stories).toContain(INVENTED[l]);
    }
  });
});
