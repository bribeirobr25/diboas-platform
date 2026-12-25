/**
 * The Learn stories (docs #387). One entry per page: order of the blocks, the links its text names, and its sources.
 * Server only: `lib/stories/cards.ts` holds the small list a browser may load.
 */
import { PRACTICE_APP_URL } from '@/config/practiceApp';
import { ROUTES } from '@/config/routes';
import type { PanelTool } from '@/lib/tools/panels';
import type { Story } from './types';

export const STORIES = {
  'monetary-reforms': {
    id: 'monetary-reforms',
    path: ROUTES.LEARN_MONETARY_REFORMS,
    messages: 'stories.monetary-reforms',
    ogType: 'learn-monetary-reforms',
    blocks: [
      { kind: 'section', id: 'opening' },
      { kind: 'figure', id: 'three-changes' },
      { kind: 'section', id: 'brazil' },
      { kind: 'section', id: 'argentina' },
      { kind: 'section', id: 'zimbabwe' },
      { kind: 'section', id: 'abroad' },
      { kind: 'section', id: 'plans' },
      { kind: 'nextStep' },
      { kind: 'details' },
    ],
    links: {
      germany: ROUTES.LEARN_GERMANY_1923,
      zig: `${ROUTES.LEARN_GOLD_HISTORY}#story-zimbabwe-zig`,
      gold1971: `${ROUTES.LEARN_GOLD_HISTORY}#story-gold-window-1971`,
      inflation: '/tools/inflation-impact',
      practice: PRACTICE_APP_URL,
    },
    sources: [
      {
        id: 'tv-camara',
        url: 'https://www.camara.leg.br/tv/176995-laboratorio-brasil/',
        language: 'pt',
      },
      // The English page of the same bank does not give the 2,750 figure.
      {
        id: 'real-plan',
        url: 'https://www.bcb.gov.br/controleinflacao/planoreal',
        language: 'pt',
      },
      {
        id: 'cash-limits',
        url: 'https://www.argentina.gob.ar/normativa/nacional/decreto-1570-2001-70355/texto',
        language: 'es',
      },
      {
        id: 'argentina-review',
        url: 'https://www.elibrary.imf.org/display/book/9781589063808/ch001.xml',
        language: 'en',
      },
      {
        id: 'exchange-law',
        url: 'https://www.argentina.gob.ar/normativa/nacional/ley-25561-71477/texto',
        language: 'es',
      },
      {
        id: 'conversion',
        url: 'https://www.argentina.gob.ar/normativa/nacional/decreto-214-2002-72017/texto',
        language: 'es',
      },
      // Without "www." the server of the Reserve Bank of Zimbabwe does not answer.
      {
        id: 'zig-launch',
        url: 'https://www.rbz.co.zw/documents/mps/2024/2024_Monetary_Policy_Statement_at_a_Glance.pdf',
        language: 'en',
      },
      {
        id: 'zig-rate',
        url: 'https://www.rbz.co.zw/documents/ar/2024%20ANNUAL%20REPORT.pdf#page=30',
        language: 'en',
      },
      {
        id: 'zig-imf',
        url: 'https://www.imf.org/en/-/media/files/publications/cr/2025/english/1zweea2025001-source-pdf.pdf',
        language: 'en',
      },
      {
        id: 'gold-window',
        url: 'https://www.federalreservehistory.org/essays/gold-convertibility-ends',
        language: 'en',
      },
      {
        id: 'dollar-role',
        url: 'https://www.federalreserve.gov/econres/notes/feds-notes/the-international-role-of-the-u-s-dollar-2025-edition-20250718.html',
        language: 'en',
      },
      {
        id: 'dollar-funding',
        url: 'https://www.bis.org/publications/cgfs-paper-65-us-dollar-funding-international-perspective',
        language: 'en',
      },
    ],
  },
  'franklin-compound-interest': {
    id: 'franklin-compound-interest',
    path: ROUTES.LEARN_FRANKLIN,
    messages: 'stories.franklin-compound-interest',
    ogType: 'learn-franklin-compound-interest',
    period: true,
    photos: [
      {
        id: 'franklin-print',
        place: 'opening',
        file: '/assets/stories/franklin-print.avif',
        width: 775,
        height: 1024,
        sha256: '941db733ab46cbd1b10ac8830be5c3d7f4cbe76a4fbe5b9ac4df6f95271a584b',
        source: 'https://www.loc.gov/pictures/item/2003674083/',
        credit: 'Edward Fisher, after Mason Chamberlin. Library of Congress, LC-DIG-ppmsca-10083',
        language: 'en',
        rights:
          'No known restrictions on publication (Library of Congress). British print of 1763-1785; the engraver died about 1782 and the painter in 1787: public domain by age.',
      },
    ],
    blocks: [
      { kind: 'section', id: 'help' },
      { kind: 'section', id: 'plan' },
      {
        kind: 'section',
        id: 'example',
        figure: { id: 'growing-balance', after: 0 },
        note: true,
      },
      { kind: 'section', id: 'outcome' },
      { kind: 'section', id: 'relevance' },
      { kind: 'nextStep', tool: 'compound-interest' },
    ],
    links: {
      talk: ROUTES.LEARN_COMPOUND_INTEREST,
      growth: ROUTES.LEARN_GROWTH,
    },
    sources: [
      {
        id: 'order-1990',
        url: 'https://www.mass.gov/executive-orders/no-294-governors-commission-on-the-benjamin-franklin-trust-fund',
        language: 'en',
      },
      // Printed page 29 is page 31 of the scan.
      {
        id: 'will',
        url: 'https://tile.loc.gov/storage-services/public/gdcmassbookdig/chronologyofbenj00hays/chronologyofbenj00hays.pdf#page=31',
        language: 'en',
      },
      {
        id: 'compounding',
        url: 'https://www.investor.gov/additional-resources/information/youth/teachers-classroom-resources/what-compound-interest',
        language: 'en',
      },
      {
        id: 'unpaid-interest',
        url: 'https://www.consumerfinance.gov/ask-cfpb/what-is-negative-amortization-en-103/',
        language: 'en',
      },
      {
        id: 'exhibition',
        url: 'https://www.loc.gov/exhibits/franklin/franklin-epitaph.html#obj57',
        language: 'en',
      },
    ],
  },
  'growth-is-not-a-straight-line': {
    id: 'growth-is-not-a-straight-line',
    path: ROUTES.LEARN_GROWTH,
    messages: 'stories.growth-is-not-a-straight-line',
    ogType: 'learn-growth-is-not-a-straight-line',
    blocks: [
      { kind: 'section', id: 'percentages', figure: { id: 'changing-value', after: 1 } },
      { kind: 'section', id: 'interest', figure: { id: 'fixed-interest', after: 0 }, note: true },
      { kind: 'section', id: 'date' },
      { kind: 'section', id: 'detail', folded: true },
      { kind: 'section', id: 'everyday', note: true },
      { kind: 'nextStep' },
    ],
    links: {
      talk: ROUTES.LEARN_COMPOUND_INTEREST,
      franklin: ROUTES.LEARN_FRANKLIN,
      history: '/tools/asset-history',
    },
    sources: [
      {
        id: 'compound',
        url: 'https://www.investor.gov/introduction-investing/investing-basics/glossary/compound-interest',
        language: 'en',
      },
      {
        id: 'interest',
        url: 'https://www.investor.gov/introduction-investing/investing-basics/glossary/interest',
        language: 'en',
      },
      {
        id: 'deposit',
        url: 'https://www.investor.gov/introduction-investing/investing-basics/investment-products/certificates-deposit-cds',
        language: 'en',
      },
      {
        id: 'risk',
        url: 'https://www.investor.gov/introduction-investing/investing-basics/what-risk',
        language: 'en',
      },
      {
        id: 'dividend',
        url: 'https://www.investor.gov/introduction-investing/investing-basics/glossary/dividend',
        language: 'en',
      },
      {
        id: 'fees',
        url: 'https://www.investor.gov/introduction-investing/general-resources/news-alerts/alerts-bulletins/investor-bulletins/updated',
        language: 'en',
      },
      {
        id: 'performance',
        url: 'https://www.investor.gov/introduction-investing/general-resources/news-alerts/alerts-bulletins/investor-bulletins-47',
        language: 'en',
      },
    ],
  },
  'germany-hyperinflation-1923': {
    id: 'germany-hyperinflation-1923',
    path: ROUTES.LEARN_GERMANY_1923,
    messages: 'stories.germany-hyperinflation-1923',
    ogType: 'learn-germany-hyperinflation-1923',
    period: true,
    photos: [
      {
        id: 'million-mark-pad',
        place: 'lead',
        file: '/assets/stories/million-mark-pad.jpg',
        width: 792,
        height: 544,
        sha256: '471fa9b5a60d879408f34258ac3d6a68f1e38cd827c703662f27256d08d680e7',
        source:
          'https://commons.wikimedia.org/wiki/File:Bundesarchiv_Bild_102-00193,_Inflation,_Ein-Millionen-Markschein.jpg',
        credit: 'Bundesarchiv, Bild 102-00193 / CC-BY-SA 3.0',
        language: 'de',
        licence: 'https://creativecommons.org/licenses/by-sa/3.0/de/deed.en',
        rights:
          'CC BY-SA 3.0 Germany, given to Wikimedia Commons by the German Federal Archives. Unknown photographer, October 1923. The original file of the Commons page, unchanged.',
      },
      {
        id: 'rentenmark-queue',
        place: { section: 'currency-reform', after: 0 },
        file: '/assets/stories/rentenmark-queue.jpg',
        width: 799,
        height: 524,
        sha256: '36f164bcbd691b2d89a1b6e74e9d9d2c9c5778a5db44cf8507861f10758b9d50',
        source:
          'https://commons.wikimedia.org/wiki/File:Bundesarchiv_Bild_183-H29263,_Berlin,_Ausgabe_der_neuen_Rentenmark.jpg',
        credit: 'Bundesarchiv, Bild 183-H29263 / CC-BY-SA 3.0',
        language: 'de',
        licence: 'https://creativecommons.org/licenses/by-sa/3.0/de/deed.en',
        rights:
          'CC BY-SA 3.0 Germany, given to Wikimedia Commons by the German Federal Archives. Unknown photographer, November 1923. The original file of the Commons page, unchanged.',
      },
    ],
    blocks: [
      { kind: 'section', id: 'origins' },
      { kind: 'section', id: 'daily-life', figure: { id: 'bread-price', after: 0 } },
      { kind: 'section', id: 'currency-reform' },
      { kind: 'section', id: 'your-life', note: true },
      { kind: 'nextStep' },
    ],
    links: { inflation: '/tools/inflation-impact', reforms: ROUTES.LEARN_MONETARY_REFORMS },
    sources: [
      {
        id: 'war',
        url: 'https://www.bundesbank.de/en/tasks/topics/inflation-lessons-learnt-from-history-666006',
        language: 'en',
      },
      {
        id: 'bread',
        url: 'https://www.dhm.de/lemo/bestand/objekt/ba103373',
        language: 'de',
      },
      {
        id: 'rentenmark',
        url: 'https://www.bundesbank.de/resource/blob/607868/195d1b540a2053d42fe9f2b735835115/mL/das-papiergeld-im-deutschen-reich-data.pdf#page=47',
        language: 'de',
      },
      {
        id: 'old-notes',
        url: 'https://www.bundesbank.de/resource/blob/607316/a59d865e30ec35e44bf8bbed551dbcb4/472B63F073F071307366337C94F8C870/glanzstuecke-2014-data.pdf#page=25',
        language: 'de',
      },
      {
        id: 'meaning',
        url: 'https://www.bundesbank.de/resource/blob/606038/e237b812d7c3ecd355228f6b38050d3f/472B63F073F071307366337C94F8C870/geld-und-geldpolitik-data.pdf#page=117',
        language: 'de',
      },
    ],
  },
} as const satisfies Record<string, Story>;

export type StoryId = keyof typeof STORIES;

export const getStory = (id: StoryId): Story => STORIES[id];

/** The calculator that opens in this story, if it has one. */
export const storyTool = (story: Story): PanelTool | undefined =>
  story.blocks.flatMap((block) => (block.kind === 'nextStep' ? (block.tool ?? []) : []))[0];
