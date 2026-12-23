/**
 * Shared readers for the plain-voice guard (5.1133): every reader-facing string of the weekly
 * templates and the fixed /market page keys, and what must not drift inside each one.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

export const ROOT = join(__dirname, '../../../../../..');
export const TEMPLATE_DIR = join(ROOT, 'apps/web/scripts/market-refresh/templates');
export const LOCALES = ['en', 'pt-BR', 'es', 'de'] as const;
export type Locale = (typeof LOCALES)[number];

/** The fixed page keys the voice covers. The other keys of these files are out of its scope. */
export const PAGE_KEYS: Record<string, readonly string[]> = {
  'market.json': [
    'hero.subtitle',
    'dashboard.lowReason.lead',
    'dashboard.lowReason.etf',
    'dashboard.lowReason.staleOne',
    'dashboard.lowReason.staleOther',
    'dashboard.lowReason.unavailable',
    'dashboard.historicalLead',
    'dashboard.dataStatusLead',
    'dashboard.coverageNote',
    'dashboard.chartCoverageNote',
    'dashboard.chartPauseNote',
    'dashboard.chartGapNote',
    'dashboard.chartGapMovesNote',
    'dashboard.etfWeek.title',
    'dashboard.etfWeek.amount',
    'dashboard.etfWeek.amountOne',
    'dashboard.etfWeek.totalOut',
    'dashboard.etfWeek.totalIn',
    'dashboard.etfWeek.totalEven',
    'dashboard.etfWeek.day',
    'dashboard.etfWeek.moreOut',
    'dashboard.etfWeek.moreIn',
    'dashboard.etfWeek.difference',
    'dashboard.etfWeek.shortWeek',
    'dashboard.etfWeek.source',
    'dashboard.etfWeek.sourceEstimates',
    'dashboard.dataSource',
    'cta.headline',
    'cta.body',
    'cta.shareText',
    'fallback.outageBody',
    'fallback.partialOutageBody',
    'conditions.sectionExplainer',
    'dashboard.signalsSectionTitle',
    'dashboard.priceSource',
    'steps.happened',
    'steps.reading',
    'steps.why',
    'steps.watching',
    'steps.life',
    'umbrella.why',
    'umbrella.links.bitcoin',
    'umbrella.links.backdrop',
    'umbrella.conditions.liquidity.inactive',
    'examples.label',
  ],
  'market-bitcoin.json': [
    'hero.title',
    'hero.subtitle',
    'why',
    'life',
    'dashboard.dataSource',
    'examples.goalTitle',
    'examples.goal',
    'examples.fundTitle',
    'examples.fund',
  ],
  'market-backdrop.json': [
    'hero.title',
    'hero.subtitle',
    'life',
    'conditions.liquidity.inactive',
    'explainers.dollar',
    'explainers.rates',
    'explainers.liquidity',
    'examples.dollar',
    'examples.loan',
    'examples.bankTitle',
    'examples.bank',
    'examples.ratesNote',
    'examples.money',
  ],
};

export interface VoiceString {
  /** `file:path`, without the locale. */
  key: string;
  locale: Locale;
  text: string;
}

const readJson = (path: string) => JSON.parse(readFileSync(path, 'utf8'));

function collectTemplate(node: unknown, path: string[], file: string, out: VoiceString[]) {
  if (node === null || typeof node !== 'object') return;
  for (const [k, v] of Object.entries(node)) {
    if (k === '_comment') continue;
    if (typeof v === 'string') {
      if (!(LOCALES as readonly string[]).includes(k)) {
        throw new Error(`${file}:${[...path, k].join('.')} is a string outside a locale`);
      }
      out.push({ key: `${file}:${path.join('.')}`, locale: k as Locale, text: v });
    } else {
      collectTemplate(v, [...path, k], file, out);
    }
  }
}

export function templateStrings(): VoiceString[] {
  const out: VoiceString[] = [];
  for (const file of readdirSync(TEMPLATE_DIR).sort()) {
    if (file.endsWith('.json')) {
      collectTemplate(readJson(join(TEMPLATE_DIR, file)), [], file, out);
    }
  }
  return out;
}

export function pageStrings(): VoiceString[] {
  const out: VoiceString[] = [];
  for (const [file, keys] of Object.entries(PAGE_KEYS)) {
    for (const locale of LOCALES) {
      const json = readJson(join(ROOT, 'packages/i18n/translations', locale, file));
      for (const path of keys) {
        const text = path.split('.').reduce((o, k) => o?.[k], json);
        if (typeof text !== 'string') throw new Error(`${locale}/${file} has no string at ${path}`);
        out.push({ key: `${file}:${path}`, locale, text });
      }
    }
  }
  return out;
}

export const slotsOf = (text: string) =>
  [...new Set([...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]))].sort();

/**
 * What a signal sentence says it adds to the score ("two points", "keinen Punkt"). Removed before
 * the figures are compared, because it is checked against the signal's weight instead.
 */
const SCORE_EFFECT: Record<Locale, RegExp> = {
  en: /\b(one|two|three) points?\b/gi,
  'pt-BR': /\b(um|dois|três) pontos?\b/gi,
  es: /\b(un|dos|tres) puntos?\b/gi,
  de: /\b(einen|zwei|drei) Punkte?\b/gi,
};
const EFFECT_VALUE: Record<string, number> = {
  one: 1,
  two: 2,
  three: 3,
  um: 1,
  dois: 2,
  três: 3,
  un: 1,
  dos: 2,
  tres: 3,
  einen: 1,
  zwei: 2,
  drei: 3,
};
export const scoreEffects = (text: string, locale: Locale) =>
  [...text.matchAll(SCORE_EFFECT[locale])].map((m) => EFFECT_VALUE[m[1].toLowerCase()]);

/** Number words that are never also an article ("um", "uno" and "ein" are, so they are left out). */
const NUMBER_WORDS: Record<Locale, RegExp> = {
  en: /\b(two|three|four|five|six|seven|eight|nine|ten|half)\b/gi,
  'pt-BR': /\b(dois|duas|três|quatro|cinco|seis|sete|oito|nove|dez|metade)\b/gi,
  es: /\b(dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|mitad)\b/gi,
  de: /\b(zwei|drei|vier|fünf|sechs|sieben|acht|neun|zehn|Hälfte)\b/gi,
};

/** The figures written into a string: digits outside slots, and number words. */
export function figuresOf(text: string, locale: Locale): string[] {
  const bare = text.replace(/\{\w+\}/g, ' ').replace(SCORE_EFFECT[locale], ' ');
  const digits = [...bare.matchAll(/\d+(?:[.,]\d+)*/g)].map((m) => m[0]);
  const words = [...bare.matchAll(NUMBER_WORDS[locale])].map((m) => m[0].toLowerCase());
  return [...digits, ...words].sort();
}
