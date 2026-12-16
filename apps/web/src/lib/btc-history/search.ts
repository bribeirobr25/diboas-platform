/**
 * Archive search (btc-history `app/search.mjs`). A record matches when every word of the query occurs in its search
 * text, in any order. Words match as substrings ("coin" finds "bitcoin"); numbers written as numbers ("10,000", "0.17",
 * or next to other words) match whole numbers. Digit grouping and the decimal mark follow the reader's language;
 * German also folds umlauts ("Boerse" finds "Börse"), joins hyphenated compounds and folds plurals.
 *
 * btc-history kept the language in module state; here each search is created for one language, so two requests on
 * the server can never share it.
 */
const ABBR = '§'; // marks a dotted abbreviation ("U.S." → "§us") so "u.s." cannot match "us" inside "just"
const DECIMAL = ''; // keeps the dot inside a number ("0.17") so it is not split into "0" and "17"
const APOSTROPHE = ''; // keeps the apostrophe inside a word ("it's"), so "it's" cannot match "bits"
const KEEP = `${ABBR}${DECIMAL}${APOSTROPHE}`;
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const isNumber = (w: string) => new RegExp(`^[\\p{N}${DECIMAL}]+$`, 'u').test(w);
const bare = (w: string) => w.replace(ABBR, '');

export interface SearchText {
  raw: string;
  normalized: string;
}

export interface Searchable {
  id: string;
  title: string;
  summary: string;
  date: string;
  topic: string;
  /** The year as shown ("Undated" in the reader's language). */
  yearText: string;
  /** Section bodies. */
  sections: readonly string[];
  /** The catalogue's keywords for the record. */
  keywords: string;
}

export interface SearchOptions {
  locale: string;
  group?: string;
  decimal?: string;
}

export interface Search {
  normalize(text: string): string;
  queryWords(query: string): { word: string; whole: boolean }[];
  searchText(record: Searchable): SearchText;
  matcher(query: string): (text: SearchText) => boolean;
}

/** A search for one language, with its digit-group and decimal characters. */
export function createSearch({ locale, group = ',', decimal = '.' }: SearchOptions): Search {
  const german = locale === 'de';
  const GROUP = new RegExp(`(\\d)${escape(group)}(?=\\d{3}\\b)`, 'g');
  const POINT = new RegExp(`(\\d)${escape(decimal)}(?=\\d)`, 'g');
  // Where the decimal mark is not ".", a dot left between digits after grouping is a version number ("0.11.2"): keep
  // it whole, so "0.1" does not match every text with the numbers 0 and 1.
  const VERSION = decimal === '.' ? null : /(\d)\.(?=\d)/g;

  function normalize(text: string): string {
    const folded = String(text)
      .toLowerCase()
      .replace(/ß/g, 'ss')
      .normalize('NFKD')
      .replace(/\p{M}/gu, '');
    let out = (german ? folded.replace(/([aou])e/g, '$1') : folded)
      .replace(/[‘’‛ʼ´`]/g, "'")
      .replace(/[“”„]/g, '"')
      .replace(/(\p{L})'(?=\p{L})/gu, `$1${APOSTROPHE}`)
      .replace(
        /(^|[^\p{L}\p{N}])((?:\p{L}\.){2,})/gu,
        (_, lead: string, abbr: string) => `${lead} ${ABBR}${abbr.replace(/\./g, '')} `
      )
      .replace(GROUP, '$1')
      .replace(POINT, `$1${DECIMAL}`);
    if (VERSION) out = out.replace(VERSION, `$1${DECIMAL}`);
    return out.replace(new RegExp(`[^\\p{L}\\p{N}${KEEP}]+`, 'gu'), ' ').trim();
  }

  function queryWords(query: string) {
    const raw = String(query);
    const all = normalize(raw).split(' ').filter(Boolean);
    const long = all.filter((w) => bare(w).length > 1 || isNumber(w));
    const words = long.some((w) => bare(w).length > 1) ? long : all;
    const written = /\d[.,]\d/.test(raw);
    return words.map((word) => ({
      word,
      whole: isNumber(word) && (written || word.includes(DECIMAL) || words.length > 1),
    }));
  }

  function searchText(e: Searchable): SearchText {
    const raw = [e.title, e.summary, e.date, e.topic, e.yearText, ...e.sections, e.keywords].join(
      ' '
    );
    // German: also index compounds with their hyphen removed, so "Bitcoinreserven" finds "Bitcoin-Reserven".
    const joined = german ? ` ${raw.replace(/(\p{L})-(\p{L})/gu, '$1$2')}` : '';
    return { raw: raw.toLowerCase(), normalized: ` ${normalize(raw + joined)} ` };
  }

  /** A plural query word also finds its singular ("fraudes" finds "fraude", "etfs" finds "etf"). */
  function singulars(w: string): string[] {
    if (w.length < 4 || /\d/.test(w)) return [];
    if (german) return w.length > 5 ? [w.replace(/(en|er|n|e)$/, '')].filter((f) => f !== w) : [];
    const out: string[] = [];
    if (/es$/.test(w) && w.length > 4) out.push(w.slice(0, -2));
    if (/s$/.test(w)) out.push(w.slice(0, -1));
    return out;
  }

  function matcher(query: string) {
    const trimmed = String(query).trim().toLowerCase();
    if (!trimmed) return () => true;
    const words = queryWords(trimmed);
    // A query of single characters only ("$1", "c++", "S&P") keeps a plain substring match over the text.
    if (!words.length || words.every(({ word }) => bare(word).length < 2))
      return (text: SearchText) => text.raw.includes(trimmed);
    const tests = words.map(({ word, whole }) => {
      if (!whole) {
        const forms = [word, ...singulars(word)];
        return (t: string) => forms.some((f) => t.includes(f));
      }
      const re = new RegExp(`(?<![\\p{N}${DECIMAL}])${word}(?![\\p{N}${DECIMAL}])`, 'u');
      return (t: string) => re.test(t);
    });
    return (text: SearchText) => tests.every((test) => test(text.normalized));
  }

  return { normalize, queryWords, searchText, matcher };
}

/** The digit-group and decimal characters of a number locale. */
export function numberMarks(numberLocale: string): { group: string; decimal: string } {
  const parts = new Intl.NumberFormat(numberLocale).formatToParts(12345.6);
  return {
    group: parts.find((p) => p.type === 'group')?.value || ',',
    decimal: parts.find((p) => p.type === 'decimal')?.value || '.',
  };
}
