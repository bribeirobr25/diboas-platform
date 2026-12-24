/**
 * The Learn stories (docs #387). One entry per page: order of the blocks, the links its text names, and its sources.
 * `lib/stories/cards.ts` holds the small list the Learn page needs, so it does not load this file.
 */
import { PRACTICE_APP_URL } from '@/config/practiceApp';
import { ROUTES } from '@/config/routes';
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
        url: 'https://www.imf.org/en/news/articles/2025/10/02/pr-25323-zimbabwe-imf-executive-board-concludes-2025-article-iv-consultation',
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
} as const satisfies Record<string, Story>;

export type StoryId = keyof typeof STORIES;

export const getStory = (id: StoryId): Story => STORIES[id];
