import type { SupportedLocale } from '@diboas/i18n/server';

/** One phrase per language, in this order: English, Portuguese, Spanish, German. */
export type Phrases = readonly [en: string, pt: string, es: string, de: string];

/**
 * What a story must keep saying even when its texts are approved anew: a fingerprint only says that a text changed, these
 * say that its meaning was turned round. Written by hand.
 */
export interface Meaning {
  /** The titles of its sections, in the order of the page. */
  titles: Record<SupportedLocale, readonly string[]>;
  /** The sentences that carry its limits and warnings, by the key of their text. */
  must: Record<string, Phrases>;
  /** Words that praise, advise or promise. `allowed` is taken out of the text first; `notIn` names texts left out. */
  never: readonly { words: RegExp; allowed?: RegExp; notIn?: readonly string[] }[];
}

/** "Seguro de depósitos" names an insurance, and is the only honest use of the word. */
export const SAFE = {
  words: /\bsafe(r|st|ly|ty)?\b|\bsegur[oa]s?\b|\bsicher(e[rsnm]?|heit)?\b/i,
  // A whole word before it: "tão seguro" is praise, "o seguro" is an insurance. "Segura um celular" is a hand that holds
  // a phone (the stablecoins picture, plan L25), told by the article after it.
  allowed:
    /(?<!\p{L})(o|el|ese|do|con|com|um|un) seguro( de depósitos)?(?! como| quanto| que)|seguro de depósitos|(?<!\p{L})segura uma?(?!\p{L})(?! vez\b)/giu,
} as const;
