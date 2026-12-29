/**
 * The Learn stories (docs #387). One entry per page: order of the blocks, the links its text names, and its sources.
 * Server only: `lib/stories/cards.ts` holds the small list a browser may load.
 */
import { PRACTICE_APP_URL } from '@/config/practiceApp';
import { ROUTES } from '@/config/routes';
import type { Story, StoryTool } from './types';

export const STORIES = {
  'monetary-reforms': {
    id: 'monetary-reforms',
    path: ROUTES.LEARN_MONETARY_REFORMS,
    messages: 'stories.monetary-reforms',
    ogType: 'learn-monetary-reforms',
    photos: [
      {
        id: 'real-plan-anniversary',
        kind: 'photo',
        place: 'lead',
        file: '/assets/stories/real-plan-anniversary.webp',
        width: 1600,
        height: 1143,
        sha256: '274dfb541c20bc0ec45296762fc6eb17a11e3a5183bc581e1f5bff3892cbee6a',
        sourceWidth: 2480,
        sourceHeight: 1772,
        source: 'https://commons.wikimedia.org/wiki/File:FHC_15_anos_real.jpg',
        credit: 'Antonio Cruz/Abr, Agência Brasil, “FHC 15 anos real”',
        language: 'pt',
        licenceName: 'CC BY 3.0 BR',
        licence: 'https://creativecommons.org/licenses/by/3.0/br/deed.en',
        rights:
          'CC BY 3.0 Brazil: Agência Brasil published all its content under this licence until 23 February 2017 (its archived statement); taken on 7 July 2009 at the session for 15 years of the Real Plan. Resized and converted to WebP, a technical change.',
      },
    ],
    blocks: [
      { kind: 'section', id: 'opening' },
      { kind: 'figure', id: 'three-changes' },
      { kind: 'section', id: 'brazil' },
      { kind: 'section', id: 'argentina' },
      { kind: 'section', id: 'zimbabwe' },
      { kind: 'section', id: 'abroad' },
      { kind: 'section', id: 'plans' },
      { kind: 'nextStep', tool: 'inflation-impact', notCalculated: 'cases' },
      { kind: 'details' },
    ],
    links: {
      hyperinflation: ROUTES.LEARN_HYPERINFLATION_HISTORY,
      germany: ROUTES.LEARN_GERMANY_1923,
      zig: `${ROUTES.LEARN_GOLD_HISTORY}#story-zimbabwe-zig`,
      gold1971: `${ROUTES.LEARN_GOLD_HISTORY}#story-gold-window-1971`,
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
    photos: [
      {
        id: 'everyday-planning',
        kind: 'illustration',
        place: 'lead',
        file: '/assets/stories/everyday-planning.webp',
        width: 1600,
        height: 900,
        sha256: 'f2a8f82a4310170acc684962138a8454aff53aef42527573d3352b1e2e4cad84',
        sourceWidth: 1672,
        sourceHeight: 941,
        rights:
          'Made for this page with an AI image generator (founder, docs #464); no third-party photograph, no Creative Commons claim. Its caption says so in four languages and its file carries the IPTC mark for AI pictures.',
      },
    ],
    blocks: [
      { kind: 'section', id: 'percentages', figure: { id: 'changing-value', after: 1 } },
      { kind: 'section', id: 'interest', figure: { id: 'fixed-interest', after: 0 }, note: true },
      { kind: 'section', id: 'date' },
      { kind: 'section', id: 'detail', folded: true },
      { kind: 'section', id: 'everyday', note: true },
      { kind: 'nextStep', tool: 'asset-history' },
    ],
    links: {
      talk: ROUTES.LEARN_COMPOUND_INTEREST,
      franklin: ROUTES.LEARN_FRANKLIN,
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
  'hyperinflation-history': {
    id: 'hyperinflation-history',
    path: ROUTES.LEARN_HYPERINFLATION_HISTORY,
    messages: 'stories.hyperinflation-history',
    ogType: 'learn-hyperinflation-history',
    photos: [
      {
        id: 'zimbabwe-note-collection',
        kind: 'photo',
        place: 'opening',
        file: '/assets/stories/zimbabwe-note-collection.webp',
        width: 886,
        height: 1600,
        sha256: '667fd01efc318dc8b560c656bb040f59215d4422cd44da546248606d77fa6ae3',
        sourceWidth: 1638,
        sourceHeight: 2957,
        source:
          'https://commons.wikimedia.org/wiki/File:Zimbabwe_dollar_notes_1_to_100_trillion_2007_08_Front.jpg',
        credit: 'TCCOVGLAM',
        language: 'en',
        licenceName: 'CC BY-SA 4.0',
        licence: 'https://creativecommons.org/licenses/by-sa/4.0',
        rights:
          'CC BY-SA 4.0 on Wikimedia Commons, own work of 6 September 2021: genuine withdrawn notes in a frame. Resized and converted to WebP, a technical change.',
      },
    ],
    blocks: [
      { kind: 'section', id: 'opening', figure: { id: 'two-speeds', after: 2 } },
      { kind: 'section', id: 'germany' },
      { kind: 'section', id: 'hungary' },
      { kind: 'section', id: 'zimbabwe' },
      { kind: 'section', id: 'in-common', figure: { id: 'three-cases', after: 0 } },
      { kind: 'section', id: 'basket' },
      { kind: 'nextStep', tool: 'inflation-impact', notCalculated: 'cases' },
    ],
    links: {
      germany: ROUTES.LEARN_GERMANY_1923,
      reforms: ROUTES.LEARN_MONETARY_REFORMS,
    },
    sources: [
      {
        id: 'definition',
        url: 'https://www.elibrary.imf.org/view/journals/001/2002/197/article-A001-en.xml',
        language: 'en',
      },
      {
        id: 'germany-history',
        url: 'https://www.bundesbank.de/en/tasks/topics/inflation-lessons-learnt-from-history-666006',
        language: 'en',
      },
      {
        id: 'hungary-forint',
        url: 'https://www.mnb.hu/letoltes/mnb-70-years-of-the-forint-road-from-hyperinflation-to-price-stability.pdf',
        language: 'en',
      },
      {
        id: 'zimbabwe-prices',
        url: 'https://www.cato.org/sites/cato.org/files/serials/files/cato-journal/2009/5/cj29n2-8.pdf',
        language: 'en',
      },
      {
        id: 'zimbabwe-history',
        url: 'https://www.elibrary.imf.org/view/journals/002/2020/082/article-A004-en.xml',
        language: 'en',
      },
      {
        id: 'zimbabwe-services',
        url: 'https://www.elibrary.imf.org/view/journals/087/2010/006/article-A001-en.xml',
        language: 'en',
      },
      {
        id: 'endings',
        url: 'https://www.nber.org/system/files/chapters/c11452/c11452.pdf',
        language: 'en',
      },
      { id: 'real-plan', url: 'https://www.bcb.gov.br/controleinflacao/planoreal', language: 'pt' },
      {
        id: 'great-recession',
        url: 'https://www.federalreservehistory.org/essays/great-recession-of-200709',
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
        kind: 'photo',
        place: 'lead',
        file: '/assets/stories/million-mark-pad.jpg',
        width: 792,
        height: 544,
        sha256: '471fa9b5a60d879408f34258ac3d6a68f1e38cd827c703662f27256d08d680e7',
        source:
          'https://commons.wikimedia.org/wiki/File:Bundesarchiv_Bild_102-00193,_Inflation,_Ein-Millionen-Markschein.jpg',
        credit: 'Bundesarchiv, Bild 102-00193 / CC-BY-SA 3.0',
        language: 'de',
        licenceName: 'CC BY-SA 3.0 DE',
        licence: 'https://creativecommons.org/licenses/by-sa/3.0/de/deed.en',
        unchanged: true,
        rights:
          'CC BY-SA 3.0 Germany, given to Wikimedia Commons by the German Federal Archives. Unknown photographer, October 1923. The original file of the Commons page, unchanged.',
      },
      {
        id: 'rentenmark-queue',
        kind: 'photo',
        place: { section: 'currency-reform', after: 0 },
        file: '/assets/stories/rentenmark-queue.jpg',
        width: 799,
        height: 524,
        sha256: '36f164bcbd691b2d89a1b6e74e9d9d2c9c5778a5db44cf8507861f10758b9d50',
        source:
          'https://commons.wikimedia.org/wiki/File:Bundesarchiv_Bild_183-H29263,_Berlin,_Ausgabe_der_neuen_Rentenmark.jpg',
        credit: 'Bundesarchiv, Bild 183-H29263 / CC-BY-SA 3.0',
        language: 'de',
        licenceName: 'CC BY-SA 3.0 DE',
        licence: 'https://creativecommons.org/licenses/by-sa/3.0/de/deed.en',
        unchanged: true,
        rights:
          'CC BY-SA 3.0 Germany, given to Wikimedia Commons by the German Federal Archives. Unknown photographer, November 1923. The original file of the Commons page, unchanged.',
      },
    ],
    blocks: [
      { kind: 'section', id: 'origins' },
      { kind: 'section', id: 'daily-life', figure: { id: 'bread-price', after: 0 } },
      { kind: 'section', id: 'currency-reform' },
      { kind: 'section', id: 'your-life', note: true },
      { kind: 'nextStep', tool: 'inflation-impact', notCalculated: 1923 },
    ],
    links: {
      hyperinflation: ROUTES.LEARN_HYPERINFLATION_HISTORY,
      reforms: ROUTES.LEARN_MONETARY_REFORMS,
    },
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
  'dollar-role-scenarios': {
    id: 'dollar-role-scenarios',
    path: ROUTES.LEARN_DOLLAR_ROLE,
    messages: 'stories.dollar-role-scenarios',
    ogType: 'learn-dollar-role-scenarios',
    photos: [
      {
        id: 'international-port',
        kind: 'photo',
        place: 'lead',
        file: '/assets/stories/international-port.webp',
        width: 1450,
        height: 1088,
        sha256: 'a8358264c5353bb022d11d64923ef0d2d8f9a83e65fcdb3096e0e1d8a24984f7',
        sourceWidth: 1450,
        sourceHeight: 1088,
        source: 'https://commons.wikimedia.org/wiki/File:Sunset_Container_Terminal.jpg',
        credit: 'Tvabutzku1234',
        language: 'en',
        licenceName: 'Public domain',
        rights:
          'Released into the public domain by its author on Wikimedia Commons (any purpose where public domain is not available). Bremerhaven, 2010. Converted to WebP, a technical change.',
      },
    ],
    blocks: [
      { kind: 'section', id: 'opening' },
      { kind: 'section', id: 'jobs', figure: { id: 'currency-jobs', after: 0 } },
      { kind: 'section', id: 'events', heads: [0, 1, 2, 4, 6, 7] },
      { kind: 'section', id: 'scenarios', heads: [2, 3, 4, 5] },
      {
        kind: 'section',
        id: 'household',
        heads: [2, 3],
        figure: { id: 'exchange-example', after: 0 },
      },
      { kind: 'section', id: 'questions', note: true },
      { kind: 'nextStep' },
    ],
    links: {
      gold1971: `${ROUTES.LEARN_GOLD_HISTORY}#story-gold-window-1971`,
      reforms: ROUTES.LEARN_MONETARY_REFORMS,
      gold: ROUTES.LEARN_GOLD_HISTORY,
    },
    sources: [
      {
        id: 'dollar-role',
        url: 'https://www.federalreserve.gov/econres/notes/feds-notes/the-international-role-of-the-u-s-dollar-2025-edition-20250718.html',
        language: 'en',
      },
      {
        id: 'gold-window',
        url: 'https://www.federalreservehistory.org/essays/gold-convertibility-ends',
        language: 'en',
      },
      {
        id: 'reserve-proposal',
        url: 'https://www.bis.org/speeches/20090402-reform-international-monetary-system',
        language: 'en',
      },
      {
        id: 'reserve-shift',
        url: 'https://www.imf.org/en/blogs/articles/2024/06/11/dollar-dominance-in-the-international-reserve-system-an-update',
        language: 'en',
      },
      {
        id: 'reserve-data',
        url: 'https://data.imf.org/en/news/imf%20data%20brief%20december%2021',
        language: 'en',
      },
      {
        id: 'brics-currency',
        url: 'https://agenciabrasil.ebc.com.br/en/economia/noticia/2025-02/brics-should-enhance-use-local-currencies-among-member-countries',
        language: 'en',
      },
      {
        id: 'brics-rio',
        url: 'https://dirco.gov.za/wp-content/uploads/2025/07/2025.07.05.-BRICS-Leaders-Declaration.pdf',
        language: 'en',
      },
      {
        id: 'brics-delhi',
        url: 'https://www.pmindia.gov.in/en/news_updates/brics-new-delhi-declaration-building-for-resilience-innovation-cooperation-and-sustainability-september-12-2026',
        language: 'en',
      },
      {
        id: 'local-currency',
        url: 'https://www.bcb.gov.br/estabilidadefinanceira/sml',
        language: 'pt',
      },
      {
        id: 'conference',
        url: 'https://www.federalreserve.gov/econres/notes/feds-notes/fifth-conference-on-the-international-roles-of-the-u-s-dollar-stablecoins-digital-payments-and-the-ir-of-the-usd-20260716.html',
        language: 'en',
      },
      {
        id: 'dominant-currencies',
        url: 'https://www.imf.org/en/publications/staff-discussion-notes/issues/2020/07/16/dominant-currencies-and-external-adjustment-48618',
        language: 'en',
      },
    ],
  },
  stablecoins: {
    id: 'stablecoins',
    path: ROUTES.LEARN_STABLECOINS,
    messages: 'stories.stablecoins',
    ogType: 'learn-stablecoins',
    photos: [
      {
        id: 'digital-grocery-concept',
        kind: 'illustration',
        place: 'lead',
        file: '/assets/stories/digital-grocery-concept.webp',
        width: 1600,
        height: 900,
        sha256: '3a4427a3f51a458077975b7b00983c428a5ad6d7707c1c53add70b57affe67f2',
        sourceWidth: 1672,
        sourceHeight: 941,
        rights:
          'Made for this page with an AI image generator (founder, docs #464); no third-party photograph, no Creative Commons claim. Its caption says so in four languages and its file carries the IPTC mark for AI pictures.',
      },
    ],
    blocks: [
      { kind: 'section', id: 'opening' },
      { kind: 'section', id: 'stable' },
      { kind: 'section', id: 'behind', figure: { id: 'token-path', after: 0 } },
      { kind: 'section', id: 'deposit' },
      { kind: 'section', id: 'groceries', figure: { id: 'token-example', after: 0 } },
      { kind: 'section', id: 'obstacles' },
      { kind: 'section', id: 'payments' },
      { kind: 'nextStep' },
    ],
    links: {
      reforms: ROUTES.LEARN_MONETARY_REFORMS,
      payments: ROUTES.LEARN_PAYMENT_HISTORY,
      dollar: ROUTES.LEARN_DOLLAR_ROLE,
    },
    sources: [
      {
        id: 'bis-2025',
        url: 'https://www.bis.org/publications/aer-2025/next-generation-monetary-financial-system',
        language: 'en',
      },
      {
        id: 'bis-2026',
        url: 'https://www.bis.org/publications/aer-2026/anchoring-trust-money',
        language: 'en',
      },
      {
        id: 'boe-2026',
        url: 'https://www.bankofengland.co.uk/paper/2026/ps/final-sterling-denominated-systemic-stablecoins-policy-statement-and-code-of-practice',
        language: 'en',
      },
      {
        id: 'fdic-2026',
        url: 'https://www.federalregister.gov/d/2026-25361',
        language: 'en',
      },
      {
        id: 'stripe-2025',
        url: 'https://stripe.com/newsroom/news/shopify-stripe-stablecoin-payments',
        language: 'en',
      },
      {
        id: 'shopify-help',
        url: 'https://help.shopify.com/en/manual/payments/shopify-payments/local-payment-methods/usdc-payments',
        language: 'en',
      },
      {
        id: 'visa-2025',
        url: 'https://corporate.visa.com/en/sites/visa-perspectives/newsroom/visa-launches-stablecoin-settlement-in-the-united-states.html',
        language: 'en',
      },
    ],
  },
  'phone-banking': {
    id: 'phone-banking',
    path: ROUTES.LEARN_PHONE_BANKING,
    messages: 'stories.phone-banking',
    ogType: 'learn-phone-banking',
    photos: [
      {
        id: 'contactless-phone',
        kind: 'photo',
        place: 'lead',
        file: '/assets/stories/contactless-phone.webp',
        width: 1600,
        height: 1067,
        sha256: 'a053458bb71c35390cd7e1462d23a191dd5f45b8d40771b923c897b46f85fcb8',
        sourceWidth: 4000,
        sourceHeight: 2667,
        source: 'https://commons.wikimedia.org/wiki/File:P059743-876254.jpg',
        credit: 'Bogdan Hoyaux / European Commission, © European Union',
        language: 'en',
        licenceName: 'CC BY 4.0',
        licence: 'https://creativecommons.org/licenses/by/4.0',
        rights:
          'CC BY 4.0, European Commission audiovisual service, photo P-059743/00-23 of 13 December 2022. The year of the copyright notice is left out: the holder’s page could not be read for it. Resized and converted to WebP, a technical change.',
      },
    ],
    blocks: [
      { kind: 'section', id: 'morning' },
      { kind: 'section', id: 'four-things' },
      { kind: 'section', id: 'access' },
      {
        kind: 'section',
        id: 'protection',
        heads: [1, 2, 3, 4, 6],
        figure: { id: 'two-promises', after: 0 },
      },
      { kind: 'section', id: 'fees', figure: { id: 'two-services', after: 0 } },
      { kind: 'section', id: 'when-things-go-wrong' },
      { kind: 'nextStep' },
    ],
    links: { payments: ROUTES.LEARN_PAYMENT_HISTORY, stablecoins: ROUTES.LEARN_STABLECOINS },
    sources: [
      {
        id: 'ecb-2025',
        url: 'https://www.ecb.europa.eu/press/financial-stability-publications/fsr/focus/2025/html/ecb.fsrbox202505_04~17b39a3c1a.en.html',
        language: 'en',
      },
      {
        id: 'bcb-names',
        url: 'https://www.in.gov.br/web/dou/-/resolucao-conjunta-n-17-de-28-de-novembro-de-2025-672011317',
        language: 'pt',
      },
      {
        id: 'bcb-payment',
        url: 'https://www.bcb.gov.br/meubc/faqs/s/contas-de-pagamento',
        language: 'pt',
      },
      {
        id: 'bcb-fintechs',
        url: 'https://www.bcb.gov.br/estabilidadefinanceira/fintechs',
        language: 'pt',
      },
      {
        id: 'bcb-accounts',
        url: 'https://www.bcb.gov.br/meubc/faqs/p/qual-e-a-diferenca-entre-conta-bancaria-e-conta-de-pagamento-pre-paga',
        language: 'pt',
      },
      {
        id: 'fca',
        url: 'https://www.fca.org.uk/consumers/using-payment-service-providers',
        language: 'en',
      },
      {
        id: 'wb-mpesa',
        url: 'https://documents1.worldbank.org/curated/en/638851468048259219/pdf/543380WP0M1PES1BOX0349405B01PUBLIC1.pdf',
        language: 'en',
      },
      {
        id: 'findex-2025',
        url: 'https://blogs.worldbank.org/en/allaboutfinance/digital-technology-is-unlocking-financial-inclusion',
        language: 'en',
      },
      {
        id: 'findex-phones',
        url: 'https://www.worldbank.org/en/news/press-release/2025/07/16/mobile-phone-technology-powers-saving-surge-in-developing-economies',
        language: 'en',
      },
      {
        id: 'ec-deposits',
        url: 'https://finance.ec.europa.eu/banking/banking-regulation/deposit-guarantee-schemes_en',
        language: 'en',
      },
      {
        id: 'cfpb-2023',
        url: 'https://www.consumerfinance.gov/data-research/research-reports/issue-spotlight-analysis-of-deposit-insurance-coverage-on-funds-stored-through-payment-apps/full-report/',
        language: 'en',
      },
      {
        id: 'fdic-2024',
        url: 'https://www.fdic.gov/system/files/2024-05/pass-through.pdf',
        language: 'en',
      },
      {
        id: 'cfpb-fees',
        url: 'https://www.consumerfinance.gov/ask-cfpb/what-types-of-fees-do-prepaid-cards-typically-charge-en-2053/',
        language: 'en',
      },
      {
        id: 'ftc-scams',
        url: 'https://consumer.ftc.gov/articles/mobile-payment-apps-how-avoid-scam-when-you-use-one',
        language: 'en',
      },
      {
        id: 'ftc-codes',
        url: 'https://consumer.ftc.gov/articles/use-two-factor-authentication-protect-your-accounts',
        language: 'en',
      },
    ],
  },
} as const satisfies Record<string, Story>;

export type StoryId = keyof typeof STORIES;

export const getStory = (id: StoryId): Story => STORIES[id];

/** The calculator that opens in this story, if it has one, and what of the story it does not calculate. */
export const storyTool = (story: Story): StoryTool | undefined =>
  story.blocks.flatMap((block) => (block.kind === 'nextStep' && block.tool ? block : []))[0];
