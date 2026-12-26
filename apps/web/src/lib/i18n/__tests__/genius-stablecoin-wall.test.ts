/**
 * B2-5 — GENIUS-Act stablecoin/yield copy wall (regression guard).
 *
 * Rule (US GENIUS Act, signed 2025-07-18; CLO ruling in
 * docs/sandbox-app/CC_B1_B2_EXECUTION_LIST_2026-07-21.md §"CLO VERIFICATION"):
 * a payment stablecoin ("digital dollar" / USDC) must NEVER be described as
 * "earning" or "yielding." Returns come from the *strategy* (the DeFi position,
 * variable), never from *holding* the stablecoin. So an "earn/yield"-family word
 * must not sit within ~40 chars of a "digital dollar / USDC / stablecoin" token.
 *
 * The canonical wall phrasing (CLO-adopted): "the returns come from the
 * strategy, not from holding the dollars."
 *
 * This guard fails the build on any NEW pairing, EXCEPT the explicit allow-list below: named
 * protocol-mechanism texts (each with the founder decision that admits it) and one sentence that
 * states no return is guaranteed. The 2026-07-21 transcreation-pending and disclaimer entries are
 * gone: the strings were rewritten (2026-11-11), not exempted.
 */

import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fillScenarioCopy } from '@/lib/compound-interest/scenarioCopy';
import { join } from 'node:path';
import { beforeAll, describe, it, expect } from 'vitest';
import { decodeEntities, jsxTexts, sourceLiterals } from '@diboas/test-support';
import { SHARED_DIR } from '../../../../scripts/market-refresh/lib/paths.mjs';
import { OG_TRANSLATIONS } from '../../../app/api/og/share/ogTranslations';

const TRANSLATIONS_DIR = join(__dirname, '../../../../../../packages/i18n/translations');
const LOCALES = ['en', 'pt-BR', 'es', 'de'] as const;

/**
 * The patterns live in ONE file both walls read (this one and the apps/sandbox mirror), so
 * they cannot drift (register `5.749`). Widened 2026-11-04: hyphenated "digital-dollar",
 * pt-BR "dólares digitais" and German inflected forms ("digitalen Dollar", "Digital-Dollar"),
 * which the old `digital dollar` missed while live strings paired them with "yield"/"Rendite".
 */
const PATTERNS = JSON.parse(
  readFileSync(join(__dirname, '../../../../../../config/genius-wall-patterns.json'), 'utf8')
) as { earn: string; earnNear: string; stable: string };
const EARN = PATTERNS.earn;
const STABLE = PATTERNS.stable;
/**
 * The growth nouns and "bonus" (`earnNear`) count only inside the 40-character window, never in
 * GENIUS-COMBO-1, which has no window (founder D2, `DR-2026-11-17-p9-genius-lexicon-decisions`):
 * they are also everyday labels, such as the Growth strategy category.
 */
const EARN_IN_WINDOW = `${EARN}|${PATTERNS.earnNear}`;
// `s`: a line break inside a string must not hide a pairing (2026-11-11).
const PAIRING = new RegExp(
  `(?:${EARN_IN_WINDOW}).{0,40}(?:${STABLE})|(?:${STABLE}).{0,40}(?:${EARN_IN_WINDOW})`,
  'is'
);
// Look-alike spaces and hyphens (a no-break space inside "dólar digital", U+2011 inside
// "Digital-Dollar") are normalised before every test, in both walls (2026-11-12 audit).
function normalise(s: string): string {
  return (
    s
      .normalize('NFC')
      // Invisible format characters (zero-width space/joiners, word joiner, soft hyphen, BOM) split
      // a word for the regex but not for the reader (C2-S G7 audit).
      .replace(/[\u00AD\u200B-\u200D\u2060\uFEFF]/g, '')
      // Emphasis marks are not shown: `digital **dollars** earn` is read as one sentence (docs #413).
      .replace(/\*+/g, '')
      // Any run of white space is one space: `digital <b>dollar</b>` with its tags stripped, a template
      // wrapped across lines, a thin space (5.1060; three no-break spaces only until 2026-12-01).
      .replace(/\s+/g, ' ')
      .replace(/[\u2010\u2011\u2012\u2013]/g, '-')
  );
}
const pairs = (s: string): boolean => PAIRING.test(normalise(s));

/** `${locale}::${namespace}::${keyPath}` — CLO-scoped (2026-07-21 inventory). */
/**
 * `${locale}::${namespace}::${keyPath}` → the first 16 hex characters of the sha256 of the exact
 * text that was ruled on. A ruled exception is pinned to its WORDING, not its key: an edit to
 * an exempted string fails until someone rules on the new text (2026-11-12 audit: a breach
 * added inside the long `ptbr.trust.body` passed while it was exempt by key).
 */
const ALLOW: ReadonlyMap<string, string> = new Map([
  // Ethena: how a synthetic dollar is made, set against stablecoins (a comparison, not a claim).
  ['en::protocols::cards.ethena.description', '17a1f1ca91f5f7b3'],
  ['es::protocols::cards.ethena.description', '0b95f0af613812b0'],
  ['de::protocols::cards.ethena.description', 'e4fec3878bf12207'],
  ['pt-BR::protocols::cards.ethena.description', 'b0fd067eb42d3628'],
  // Aave/Compound: a distinct mechanism (lending USDC to borrowers) with its condition (variable
  // rate), the education LC-RR-01 allows (founder 2026-11-11, DR-2026-11-11-market-cleanup-c2-
  // decisions B).
  ['en::strategies::protocols.items.aaveV3.summary', '718ee624dc6f7627'],
  ['en::strategies::protocols.items.compoundV3.summary', '9c26c2dfb1448204'],
  ['es::strategies::protocols.items.aaveV3.summary', 'd5ad4bea38b3c2a0'],
  ['es::strategies::protocols.items.compoundV3.summary', 'edb818636acc35dd'],
  ['de::strategies::protocols.items.aaveV3.summary', '26c716cd694d044f'],
  ['de::strategies::protocols.items.compoundV3.summary', 'b48c0e8745374e1b'],
  ['pt-BR::strategies::protocols.items.aaveV3.summary', 'a2846f2d34d6fd23'],
  ['pt-BR::strategies::protocols.items.compoundV3.summary', '86c257aafa4859a2'],
  // Sky's row (W-D2 PR B, `5.935`): education under LC-RR-01-01 (D3, DR-2026-11-17 W-D; the
  // founder's written yes on these exact texts, then his merge). It pairs only through "sUSDS", the
  // rate token; it says "Holding USDS alone pays nothing". The card, label, asset and year carry no
  // exception (they do not pair); SKY-EDU-1 (`skyEducation.test.ts`) pins them all.
  ['en::strategies::protocols.items.skySsr.summary', '198e0bdaa70738f4'],
  ['es::strategies::protocols.items.skySsr.summary', 'c817b2d68819356e'],
  ['de::strategies::protocols.items.skySsr.summary', '16a29cc20302b47c'],
  ['pt-BR::strategies::protocols.items.skySsr.summary', '7d5eabb6f2f937a2'],
  // A negation: "Não existe retorno garantido." then, after a paragraph break, "Dólar digital, …".
  ['pt-BR::landing-b2c::ptbr.trust.body', '975b5cd29fb0c489'],
]);
/**
 * The address of the story "What are stablecoins?" and the two names the code derives from it: "learn" holds the
 * letters "earn" (founder 2026-12-25, `DR-2026-12-25-learn-publish-when-ready`). It counts only where a code literal IS
 * one of these, whole; a sentence that names the address is read like any other, and so is every catalogue text.
 */
const STORY_ADDRESS: ReadonlySet<string> = new Set([
  '/learn/stablecoins',
  'learn/stablecoins',
  'learn-stablecoins',
]);
const literalPairs = (text: string, test: (s: string) => boolean): boolean =>
  !STORY_ADDRESS.has(text) && test(text);
const fingerprint = (text: string): string =>
  createHash('sha256').update(text).digest('hex').slice(0, 16);

/**
 * The text as a reader is served it (5.730): the page loader fills `{scenario…}` slots, and a slot
 * is ~20 characters longer than the rate it becomes, so a pairing can be too far apart in the raw
 * catalogue and within reach once served (9th audit). The wall reads both; it only widens.
 */
function served(leaf: string, locale: string): string {
  return fillScenarioCopy({ leaf }, locale).leaf;
}

function walkStrings(
  value: unknown,
  keyPath: string,
  fn: (leaf: string, path: string) => void
): void {
  if (typeof value === 'string') return fn(value, keyPath);
  if (Array.isArray(value)) return value.forEach((v, i) => walkStrings(v, `${keyPath}[${i}]`, fn));
  if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) walkStrings(v, keyPath ? `${keyPath}.${k}` : k, fn);
  }
}

/**
 * Every translation file of a locale, subfolders included (`legal/*.json` were never scanned
 * before 2026-10-30, register `5.725`: a strengthening of the wall, never a relaxation).
 */
function translationFiles(dir: string): string[] {
  return (readdirSync(dir, { recursive: true }) as string[])
    .map((f) => f.replace(/\\/g, '/'))
    .filter((f) => f.endsWith('.json'))
    .sort();
}

/* 5.904: each case reads a whole corpus (every catalogue file of a locale, or every TS/TSX file
   under apps/web/src). Measured: pt-BR 1.9 s alone, 4.0 s with coverage and every workspace
   running at once, 7.9 s in the 2026-11-11 all-workspace run, where it failed the 5 s default.
   A covenant guard must not fail for want of time on a busy runner. */
describe('B2-5 — GENIUS-Act stablecoin/yield copy wall', { timeout: 30_000 }, () => {
  it('should scan every translation file, the legal pages included, in every locale', () => {
    for (const locale of LOCALES) {
      const files = translationFiles(join(TRANSLATIONS_DIR, locale));
      expect(files, locale).toContain('legal/privacy.json');
      expect(files, locale).toContain('common.json');
    }
  });

  for (const locale of LOCALES) {
    it(`should not pair earn/yield with a stablecoin token outside the allow-list (${locale})`, () => {
      const dir = join(TRANSLATIONS_DIR, locale);
      const unlisted: string[] = [];
      for (const file of translationFiles(dir)) {
        const ns = file.replace(/\.json$/, '');
        const json = JSON.parse(readFileSync(join(dir, file), 'utf8'));
        walkStrings(json, '', (leaf, path) => {
          const pairing =
            pairs(leaf) || pairs(served(leaf, locale)) || anyReadingPairs(served(leaf, locale));
          const id = `${locale}::${ns}::${path}`;
          if (pairing && ALLOW.get(id) !== fingerprint(leaf)) {
            unlisted.push(`${locale}::${ns}::${path} — "${leaf}"`);
          }
        });
      }
      expect(unlisted, 'new stablecoin-earns pairing (see the GENIUS wall guard)').toEqual([]);
    });
  }

  it('should read the text as served: a scenario slot never hides a pairing (positive control)', () => {
    const planted = 'Conservative: earn {scenarioConservative} for anyone holding USDC';
    expect(pairs(planted)).toBe(false); // the raw catalogue text alone evades the window
    expect(pairs(served(planted, 'en'))).toBe(true); // what the reader would see is caught
  });

  /**
   * Code literals too (`5.749`): user-facing text also lives in TS/TSX (SEO constants, JSON-LD
   * fallbacks, share images), and the catalogue scan never saw it. Story files are scanned
   * too. The one exception is the address of a story, whole (`STORY_ADDRESS`); the two dead
   * `protocolsData.ts` descriptions that once needed one were deleted (`5.755`).
   */
  const WEB_SRC = join(__dirname, '../../..');
  const LITERAL = /'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|`(?:[^`\\]|\\.)*`/g;

  it('should not pair earn/yield with a stablecoin token in any TS/TSX string literal under apps/web/src', () => {
    const found: string[] = [];
    const files = (readdirSync(WEB_SRC, { recursive: true }) as string[])
      .map((f) => f.replace(/\\/g, '/'))
      .filter((f) => /\.tsx?$/.test(f) && !/(__tests__|\.test\.)/.test(f));
    expect(files.length).toBeGreaterThan(300);
    for (const file of files) {
      for (const m of readFileSync(join(WEB_SRC, file), 'utf8').matchAll(LITERAL)) {
        const text = m[0].slice(1, -1);
        if (literalPairs(text, pairs)) found.push(`${file} — "${text.slice(0, 120)}"`);
      }
    }
    expect(found, 'a code literal pairs earn/yield with a stablecoin token').toEqual([]);
  });

  it('should let the address of the stablecoin story through only where it stands alone', () => {
    for (const address of STORY_ADDRESS) {
      expect(pairs(address), `${address} needs no exception`).toBe(true);
      expect(literalPairs(address, pairs)).toBe(false);
      for (const text of [
        `Earn more: ${address}`,
        `${address} pays you every month`,
        `${address}/earn`,
        `${address}-yield`,
        ` ${address}`,
        address.toUpperCase(),
      ])
        expect(literalPairs(text, pairs), text).toBe(true);
    }
    expect([...STORY_ADDRESS]).toHaveLength(3);
    const used = (readdirSync(WEB_SRC, { recursive: true }) as string[])
      .filter((f) => /\.tsx?$/.test(f) && !/(__tests__|\.test\.)/.test(f))
      .map((f) => readFileSync(join(WEB_SRC, f), 'utf8'));
    for (const address of STORY_ADDRESS)
      expect(
        used.some((source) => source.includes(`'${address}'`)),
        `${address} is no longer in the code: remove it here`
      ).toBe(true);
  });

  it('allow-list has no stale entries (every entry still matches the pairing)', () => {
    const stale: string[] = [];
    const seen = new Set<string>();
    for (const locale of LOCALES) {
      const dir = join(TRANSLATIONS_DIR, locale);
      for (const file of translationFiles(dir)) {
        const ns = file.replace(/\.json$/, '');
        const json = JSON.parse(readFileSync(join(dir, file), 'utf8'));
        walkStrings(json, '', (leaf, path) => {
          const id = `${locale}::${ns}::${path}`;
          if (ALLOW.has(id) && (pairs(leaf) || pairs(served(leaf, locale)))) seen.add(id);
        });
      }
    }
    for (const id of ALLOW.keys()) if (!seen.has(id)) stale.push(id);
    expect(
      stale,
      'a ruled exception no longer pairs: its wording was changed or fixed. Do not just delete the entry; record the new wording or the fix with its decision.'
    ).toEqual([]);
  });
});

/**
 * C2-S G7 (`5.921`): what the wall reads beyond the catalogue and the apps/web/src literal scan.
 * Rebuilt after its five-auditor round (a regex reader missed 44 of 86 JSX text nodes, template
 * composition and entities passed, the ICU expander dropped readings silently). Every reading
 * here is IN ADDITION to the checks above, never instead: the covenant only widens.
 *
 * Shared readers (`@diboas/test-support`, `sourceText.ts`): `jsxTexts` (each JSX element's whole
 * rendered text by the TypeScript parser: own-line text, inline tags, `{'…'}` and `{' '}`, each way
 * a `? :`, `&&`, `||`, `??` or `+` can come out, entities decoded, any other expression read as a
 * short `{x}`, plus string attributes) and `sourceLiterals` (every literal, template and `+` chain
 * by the parser, so a stray backtick in a comment cannot shift it; an unknown `${…}` read as `{x}`;
 * entities decoded). Both are tested directly (`5.1056`, `apps/sandbox/src/test/__tests__/sourceText.test.ts`). The parser sees no comments, so no
 * comment stripping is needed (the intent of `5.623`).
 *
 * The weekly memo, the `/market` titles and the editorial override are read since `5.1054` (the
 * last describe of this group). NOT READ (stated, registered): the Practice app's wall reads
 * neither JSX text nor ICU branches (the sandbox lane's half).
 */
const REPO_ROOT = join(__dirname, '../../../../../..');
const fillSlots = (s: string): string => s.replace(/\{[^{}]+\}/g, '5%');
/** A rendered argument is at least one character; a digit satisfies the digit-anchored rules. */
const fillArguments = (s: string): string =>
  s
    .replace(/\{[^{},]+,\s*(?:number|date|time)(?:\s*,[^{}]*)?\}/g, '5')
    .replace(/\{\s*[^\s{},#'<>]+\s*\}/g, '5');
const stripTags = (s: string): string => s.replace(/<\/?[A-Za-z][\w-]*(?:\s[^<>]*)?\/?>/g, ' ');
/** Inline tags put no space of their own: `US<b>DC</b>` in an HTML string is a word (5.1060). */
const stripInlineTags = (s: string): string =>
  s.replace(/<\/?(?:a|abbr|b|em|i|mark|s|small|span|strong|sub|sup|u|wbr)(?:\s[^<>]*)?\/?>/gi, '');
/** Every reading of one text: raw, tags stripped, arguments filled, entities decoded. */
const readings = (s: string): string[] => {
  const decoded = decodeEntities(s);
  const bare = stripTags(decoded);
  return [s, decoded, bare, fillArguments(bare), stripTags(stripInlineTags(decoded))];
};
const anyReadingPairs = (s: string): boolean => readings(s).some(pairs);

const sourceFiles = (dir: string, ext: RegExp): string[] =>
  (readdirSync(join(REPO_ROOT, dir), { recursive: true }) as string[])
    .map((f) => f.replace(/\\/g, '/'))
    .filter((f) => ext.test(f) && !/(__tests__|\.test\.)/.test(f))
    .map((f) => `${dir}/${f}`);
const read = (file: string) => readFileSync(join(REPO_ROOT, file), 'utf8');

/* ---------------------------------------------------------------- (c) ICU branches */
/**
 * Each branch is checked as prefix + branch + suffix (`#` read as a number), with the ICU quoting
 * rule honoured: an apostrophe before `{`, `}` or `#` opens quoted text to the next single
 * apostrophe, and `''` is one apostrophe. Argument names may be any non-syntax characters
 * (`año`). A string the expander cannot parse, or one with more readings than the cap, FAILS the
 * test instead of being skipped (the audit's silent drops).
 */
const ICU_COMPLEX = /^\s*[^\s,{}#'<>]+\s*,\s*(plural|select|selectordinal)\s*,([\s\S]*)$/;
const ICU_CAP = 4096;
type IcuResult = { readings: string[]; error?: string };
/** Unquote ICU text: `'{'` → `{`, `''` → `'`; returns the text and a mask of quoted chars. */
function unquote(s: string): { text: string; quoted: boolean[] } {
  let text = '';
  const quoted: boolean[] = [];
  for (let i = 0; i < s.length; i++) {
    if (s[i] === "'" && s[i + 1] === "'") {
      text += "'";
      quoted.push(true);
      i++;
    } else if (s[i] === "'" && /[{}#|]/.test(s[i + 1] ?? '')) {
      let j = i + 1;
      while (j < s.length && !(s[j] === "'" && s[j + 1] !== "'")) {
        if (s[j] === "'" && s[j + 1] === "'") j++;
        text += s[j];
        quoted.push(true);
        j++;
      }
      i = j;
    } else {
      text += s[i];
      quoted.push(false);
    }
  }
  return { text, quoted };
}
function matchBrace(t: string, q: boolean[], open: number): number {
  let depth = 0;
  for (let i = open; i < t.length; i++) {
    if (q[i]) continue;
    if (t[i] === '{') depth++;
    else if (t[i] === '}' && --depth === 0) return i;
  }
  return -1;
}
function options(
  t: string,
  q: boolean[],
  from: number,
  to: number
): Array<[number, number]> | null {
  const out: Array<[number, number]> = [];
  let i = from;
  const offset = /^\s*offset:\s*\d+/.exec(t.slice(i, to));
  if (offset) i += offset[0].length;
  for (;;) {
    while (i < to && /\s/.test(t[i])) i++;
    if (i >= to) return out;
    let open = i;
    while (open < to && !(t[open] === '{' && !q[open])) open++;
    if (open >= to) return null;
    const close = matchBrace(t, q, open);
    if (close < 0 || close > to) return null;
    out.push([open + 1, close]);
    i = close + 1;
  }
}
function expand(t: string, q: boolean[], budget: { left: number }): IcuResult {
  for (let i = 0; i < t.length; i++) {
    if (q[i] || t[i] !== '{') continue;
    const close = matchBrace(t, q, i);
    if (close < 0) return { readings: [], error: 'unbalanced braces' };
    const m = ICU_COMPLEX.exec(t.slice(i + 1, close));
    if (!m) {
      i = close;
      continue;
    }
    const start = i + 1 + t.slice(i + 1, close).length - m[2].length;
    const opts = options(t, q, start, close);
    if (!opts || opts.length === 0) return { readings: [], error: 'unreadable options' };
    const rest = expand(t.slice(close + 1), q.slice(close + 1), budget);
    if (rest.error) return rest;
    const tails = rest.readings.length ? rest.readings : [t.slice(close + 1)];
    const out: string[] = [];
    for (const [a, b] of opts) {
      let body = t.slice(a, b);
      const bq = q.slice(a, b);
      if (m[1] !== 'select') {
        // UTF-16 units, like the quote mask (never code points: an emoji would misalign them).
        body = body
          .split('')
          .map((ch, k) => (ch === '#' && !bq[k] ? '5' : ch))
          .join('');
      }
      const inner = expand(body, bq, budget);
      if (inner.error) return inner;
      for (const r of inner.readings.length ? inner.readings : [body])
        for (const tail of tails) {
          if (--budget.left < 0) return { readings: [], error: `more than ${ICU_CAP} readings` };
          out.push(t.slice(0, i) + r + tail);
        }
    }
    return { readings: out };
  }
  return { readings: [] };
}
function icuBranches(s: string): IcuResult {
  const { text, quoted } = unquote(s);
  return expand(text, quoted, { left: ICU_CAP });
}
const HAS_ICU_BLOCK = /\{\s*[^\s,{}#'<>]+\s*,\s*(?:plural|select|selectordinal)\s*,/;

describe('5.921(c) — every ICU branch is read as the reader sees it', { timeout: 30_000 }, () => {
  it('should find no pairing inside any plural/select branch, and parse every block, in any locale', () => {
    let withBranches = 0;
    const found: string[] = [];
    const unread: string[] = [];
    for (const locale of LOCALES) {
      const dir = join(TRANSLATIONS_DIR, locale);
      for (const file of translationFiles(dir)) {
        const ns = file.replace(/\.json$/, '');
        walkStrings(JSON.parse(readFileSync(join(dir, file), 'utf8')), '', (leaf, path) => {
          if (!HAS_ICU_BLOCK.test(leaf)) return;
          withBranches++;
          const id = `${locale}::${ns}::${path}`;
          const { readings: variants, error } = icuBranches(leaf);
          if (error) return void unread.push(`${id} — ${error}`);
          // A block the expander saw but produced no reading for is unread too (G7 audit).
          if (variants.length === 0) return void unread.push(`${id} — no reading`);
          if (ALLOW.get(id) === fingerprint(leaf)) return;
          for (const v of variants)
            if (anyReadingPairs(v) || anyReadingPairs(served(v, locale)))
              found.push(`${id} — "${v.slice(0, 140)}"`);
        });
      }
    }
    expect(
      withBranches,
      'the corpus of strings with branches (never read zero)'
    ).toBeGreaterThanOrEqual(40);
    expect(unread, 'a string with an ICU block the expander could not read').toEqual([]);
    expect(found, 'an ICU branch pairs earn/yield with a stablecoin token').toEqual([]);
  });

  it.each([
    [
      'select',
      '{mode, select, lumpSum {Valor único} other {Aporte mensal}}',
      ['Valor único', 'Aporte mensal'],
    ],
    [
      'plural with =0 and #',
      'a {n, plural, =0 {none} one {# item} other {# items}} b',
      ['a none b', 'a 5 item b', 'a 5 items b'],
    ],
    [
      'nesting',
      '{a, select, x {X{n, plural, one {1} other {N}}} other {O}}!',
      ['X1!', 'XN!', 'O!'],
    ],
    ['offset', '{n, plural, offset:1 one {a} other {b}}', ['a', 'b']],
    ['a non-ASCII name', '{año, plural, one {uno} other {varios}}', ['uno', 'varios']],
    [
      'a quoted brace before the block',
      "Type '{' now {n, plural, one {a} other {b}}",
      ['Type { now a', 'Type { now b'],
    ],
    ['a quoted brace inside an option', "{n, plural, one {x'}'y} other {z}}", ['x}y', 'z']],
    ['a doubled apostrophe', "it''s {n, select, a {A} other {B}}", ["it's A", "it's B"]],
    ['a quoted # in a plural', "{n, plural, other {'#' #}}", ['# 5']],
    ['a plain argument only', 'plain {name} text', []],
  ] as const)('should expand %s the way a reader is shown it', (_name, input, expected) => {
    expect(icuBranches(input)).toEqual({ readings: expected });
  });

  it('should refuse, not skip, a string it cannot read or one past the cap', () => {
    expect(icuBranches('{n, plural, one {a} other {b}').error).toBe('unbalanced braces');
    const wide = Array.from({ length: 13 }, (_, k) => `{s${k}, select, a {A} other {B}}`).join(' ');
    expect(icuBranches(wide).error).toMatch(/more than/);
  });

  it('should catch a pairing only one branch carries, and one an argument completes (positive controls)', () => {
    const branch =
      'Your USDC {n, plural, one {stays exactly as it is on any given day, nothing more} other {earns}}';
    expect(pairs(branch)).toBe(false);
    expect(icuBranches(branch).readings.some(anyReadingPairs)).toBe(true);
    const argument = 'USDC {n, select, a {pays} other {at {rate}% a year}}';
    expect(icuBranches(argument).readings.some(pairs)).toBe(false);
    expect(icuBranches(argument).readings.some(anyReadingPairs)).toBe(true);
  });
});

/* ---------------------------------------------------- (a) JSX text, (b) files outside */
describe('5.921(a)(b) — the wall reads what the catalogue scan cannot', { timeout: 30_000 }, () => {
  const jsxPairings = (source: string, file: string): string[] =>
    jsxTexts(source, file)
      .filter((t) => anyReadingPairs(t.text))
      .map((t) => `${file}:${t.line} (${t.kind}) — "${t.text.slice(0, 120)}"`);
  /** Floors count STRINGS read, not files: a reader that returns nothing fails (G7 audit). */
  const literalsOf = (files: string[]) => files.flatMap((f) => sourceLiterals(read(f), f));
  const literalPairings = (file: string): string[] =>
    sourceLiterals(read(file), file)
      .filter((t) => literalPairs(t.text, anyReadingPairs))
      .map((t) => `${file}:${t.line} — "${t.text.slice(0, 120)}"`);

  it('(a) should find no pairing in any rendered JSX text or string attribute under apps/web/src', () => {
    const files = sourceFiles('apps/web/src', /\.tsx$/);
    expect(files.length).toBeGreaterThan(200);
    const runs = { jsx: 0, attribute: 0, literal: 0 };
    const found = files.flatMap((f) => {
      const src = read(f);
      for (const t of jsxTexts(src, f)) runs[t.kind] += 1;
      return jsxPairings(src, f);
    });
    // Per kind: attributes alone outnumber element texts, so one total hid a reader that lost them.
    expect(runs.jsx, 'element texts read (164 on 2026-12-01)').toBeGreaterThan(100);
    expect(runs.attribute, 'attributes read (1,246 on 2026-12-01)').toBeGreaterThan(900);
    expect(found, 'rendered JSX text pairs earn/yield with a stablecoin token').toEqual([]);
  });

  it('(a) should find no pairing in any apps/web/src literal read by the parser', () => {
    const files = sourceFiles('apps/web/src', /\.tsx?$/);
    expect(literalsOf(files).length, 'literals read (14,870 on 2026-12-01)').toBeGreaterThan(8000);
    expect(files.flatMap(literalPairings)).toEqual([]);
  });

  it.each([
    ['text on its own line', '<p>\n  Your USDC earns 5% a year\n</p>'],
    ['an inline tag', '<p>Your USDC <strong>earns 5% more</strong></p>'],
    ["Prettier's {' '} wrap", "<p>\n  Your USDC{' '}\n  <strong>earns</strong>\n</p>"],
    ['an expression between', '<p>Your USDC {x} earns more</p>'],
    ['a literal expression', "<p>{'Your USDC'} earns 5% more</p>"],
    ['an entity', '<p>Your digital&nbsp;dollar earns more</p>'],
    ['a numeric entity', '<p>Your digital&#8209;dollar earns more</p>'],
    ['a semicolon', '<p>Your USDC earns more; read the terms</p>'],
    ['sibling elements', '<dl><dt>USDC balance</dt><dd>earns 5% a year</dd></dl>'],
    ['an attribute with an entity', '<abbr title="Your digital&nbsp;dollar earns more">x</abbr>'],
    ['a choice', "<p>Your USDC {up ? 'earns' : 'rests'} today</p>"],
    ['the other side of a choice', "<p>Your USDC {up ? 'rests' : 'earns'} today</p>"],
    ['a condition', "<p>Your USDC {up && 'earns'} today</p>"],
    ['a choice of elements', '<p>Your USDC {up ? <b>earns</b> : <i>rests</i>} today</p>'],
    ['an addition', "<p>{'Your USDC ' + 'earns more'}</p>"],
    ['a literal before a line break', "<p>{'Your USDC'} earns\n  more a year</p>"],
    ['a word split by a tag', '<p>Your US<b>DC</b> earns more</p>'],
    ['an array of texts', "<p>{['Your USDC ', 'earns more']}</p>"],
    [
      'a long child between',
      '<p>Your USDC <sup>as of the last update we could read here</sup> earns</p>',
    ],
    ['a name split, then a block', '<p>Seu US<b>DC</b><br />ganha mais</p>'],
    ['a thin space', '<abbr title="Your digital&thinsp;dollar earns more">x</abbr>'],
    ['an accented entity', '<p>Seu d&oacute;lar digital rende mais</p>'],
  ])('(a) should catch a JSX pairing written as %s (positive control)', (_name, jsx) => {
    expect(jsxPairings(`export const P = () => (${jsx});\n`, 'planted.tsx')).not.toEqual([]);
  });

  it('(b) should find no pairing in the /market template library, raw or with its slots filled', () => {
    const templates = sourceFiles('apps/web/scripts/market-refresh/templates', /\.json$/);
    expect(templates.length).toBeGreaterThanOrEqual(7);
    const found: string[] = [];
    let strings = 0;
    for (const f of templates)
      walkStrings(JSON.parse(read(f)), '', (leaf, path) => {
        strings++;
        if (anyReadingPairs(leaf) || anyReadingPairs(fillSlots(leaf)))
          found.push(`${f} :: ${path}`);
      });
    expect(strings, 'template strings read (550 on 2026-12-01)').toBeGreaterThanOrEqual(400);
    expect(found).toEqual([]);
  });

  /**
   * Composition (`5.63`, the unbuilt stablecoin-supply signal): the generator joins templates and
   * labels into sentences, so two clean pieces can make a breach no single template shows. Today
   * no template, label or generator source names a stablecoin, so no composed sentence can. The
   * day one does, this fails: the generated sentences themselves must then be walled (through the
   * refresh pre-flight, plan §6.7) before the word ships.
   */
  it('(b) should find no stablecoin word in any template or in the generator code (5.63)', () => {
    const stable = new RegExp(STABLE, 'i');
    const files = [
      ...sourceFiles('apps/web/scripts/market-refresh/templates', /\.json$/),
      ...sourceFiles('apps/web/scripts/market-refresh', /\.mjs$/),
    ];
    expect(files.length).toBeGreaterThanOrEqual(30);
    const named = files.filter((f) => stable.test(normalise(read(f))));
    expect(
      named,
      'a stablecoin word reached the /market generator: wall its output first (5.63)'
    ).toEqual([]);
  });

  it('(b) should find no pairing in the hand-written files under data/market/shared', () => {
    const found: string[] = [];
    let strings = 0;
    for (const f of [
      'apps/web/data/market/shared/methodology.json',
      'apps/web/data/market/shared/product-disclaimer.json',
    ])
      walkStrings(JSON.parse(read(f)), '', (leaf, path) => {
        strings++;
        if (anyReadingPairs(leaf)) found.push(`${f} :: ${path}`);
      });
    expect(strings, 'editorial strings read (32 on 2026-12-01)').toBeGreaterThanOrEqual(16);
    expect(found).toEqual([]);
  });

  it('(b) should find no pairing in the email templates or the defi package (parser-read literals)', () => {
    const email = sourceFiles('packages/email/src', /\.tsx?$/);
    const defi = sourceFiles('packages/defi/src', /\.tsx?$/);
    expect(literalsOf(email).length, 'email literals (359 on 2026-12-01)').toBeGreaterThanOrEqual(
      200
    );
    expect(literalsOf(defi).length, 'defi literals (926 on 2026-12-01)').toBeGreaterThanOrEqual(
      500
    );
    expect([...email, ...defi].flatMap(literalPairings)).toEqual([]);
  });

  it('(b) should find no pairing in llms.txt (link targets dropped, entities decoded)', () => {
    const text = read('apps/web/public/llms.txt');
    expect(text.length).toBeGreaterThan(500);
    const prose = decodeEntities(text).replace(/\]\([^)]*\)/g, ']');
    expect(anyReadingPairs(prose)).toBe(false);
  });

  it.each([
    ['a template slot', () => anyReadingPairs(fillSlots('USDC supply {mom} a year'))],
    [
      'a nested template in an email',
      () =>
        sourceLiterals(
          'const h = `Your USDC ${c ? `<b>now</b>` : ""} earns 5% a year`;',
          'x.ts'
        ).some((t) => anyReadingPairs(t.text)),
    ],
    [
      'an HTML entity in an email',
      () =>
        sourceLiterals('const h = "<p>digital&nbsp;dollar earns</p>";', 'x.ts').some((t) =>
          anyReadingPairs(t.text)
        ),
    ],
    [
      'a choice in a template (5.1060)',
      () =>
        sourceLiterals("const h = `Your USDC ${up ? 'earns' : 'rests'} today`;", 'x.ts').some((t) =>
          anyReadingPairs(t.text)
        ),
    ],
    [
      'an addition (5.1060)',
      () =>
        sourceLiterals("const h = 'Your USDC ' + 'earns more';", 'x.ts').some((t) =>
          anyReadingPairs(t.text)
        ),
    ],
    [
      'a stray backtick in a comment',
      () =>
        sourceLiterals("// a ` here\nconst s = 'Your USDC earns 5%';", 'x.ts').some((t) =>
          anyReadingPairs(t.text)
        ),
    ],
    [
      'a long link in llms.txt',
      () =>
        anyReadingPairs(
          decodeEntities(
            '[USDC](https://example.com/a/very/long/path/that/pushes/words/apart) earns'
          ).replace(/\]\([^)]*\)/g, ']')
        ),
    ],
    [
      'a name split by tags in a catalogue string (5.1060)',
      () => anyReadingPairs('Your digital <b>dollar</b> earns 5% a year'),
    ],
    [
      'a word split by a tag in an HTML string',
      () => anyReadingPairs('Seu US<b>DC</b> ganha mais'),
    ],
    ['a name wrapped across lines', () => anyReadingPairs('Your digital\n      dollar earns more')],
    ['an invisible character', () => anyReadingPairs('Your US​DC earns more')],
    ['a soft hyphen', () => anyReadingPairs('digi­tal dollar earns')],
  ])('(b) should catch %s (positive control)', (_name, caught) => {
    expect(caught()).toBe(true);
  });

  it('should keep "Compound V<n>" and "Compound.finance" names and "compounds" a claim (P9 note)', () => {
    expect(pairs('Compound V3 lends USDC to borrowers at a variable rate')).toBe(false);
    expect(pairs('Compound.finance lists USDC markets')).toBe(false);
    expect(pairs('your USDC compounds every block')).toBe(true);
  });
});

/**
 * The `/market` text a person writes or keeps by hand (`5.1054`): the weekly memo
 * (`regime.json` `summary`), the titles in `regime.json` and `signals.json` (no template holds
 * them, so the template checks above never saw them) and `editorial-override.json`, which exists
 * only in a week that needs it. Both files are read whole: generated sentences pass too.
 *
 * Two rules: no string PAIRS an earn word with a stablecoin word, and no string NAMES a
 * stablecoin at all, because this text is shown beside percentages and generated sentences (the
 * `5.63` rule the templates follow). Pairing implies naming, so each planted case states exactly
 * which rules it breaks: dropping either rule fails. An override whose `_cycle` has passed is
 * ignored by the generator and still read here (fails closed).
 *
 * It runs in the pull request's CI, never in the weekly run: text a person writes is blocked on
 * the PR and does not stop the run (gate-class rule, `5.151`).
 */
const OVERRIDE_FILE = 'editorial-override.json';
const NAMES_STABLECOIN = new RegExp(STABLE, 'is');
type MarketText = { path: string; text: string };
function handKeptMarketText(dir: string): MarketText[] {
  const files = ['regime.json', 'signals.json'];
  if (existsSync(join(dir, OVERRIDE_FILE))) files.push(OVERRIDE_FILE);
  const out: MarketText[] = [];
  for (const file of files) {
    const body = readFileSync(join(dir, file), 'utf8');
    let data: unknown;
    try {
      data = JSON.parse(body);
    } catch (cause) {
      throw new Error(`${file} is not valid JSON`, { cause });
    }
    walkStrings(data, '', (text, path) => out.push({ path: `${file}::${path}`, text }));
  }
  return out;
}
const brokenRules = (text: string): string[] => [
  ...(anyReadingPairs(text) ? ['pairs'] : []),
  ...(readings(text).some((r) => NAMES_STABLECOIN.test(normalise(r))) ? ['names'] : []),
];
const marketBreaches = (texts: MarketText[]): string[] =>
  texts.flatMap(({ path, text }) => {
    const rules = brokenRules(text);
    return rules.length ? [`${path} (${rules.join(', ')}) — "${text.slice(0, 140)}"`] : [];
  });

describe('5.1054 — the wall reads the /market text a person writes', () => {
  let texts: MarketText[] = [];
  beforeAll(() => {
    texts = handKeptMarketText(SHARED_DIR);
  });

  it('should find no stablecoin named or paired in the memo, the titles or the override', () => {
    expect(
      marketBreaches(texts),
      'hand-written /market text names a stablecoin: reword the sentence without it'
    ).toEqual([]);
  });

  it.each(LOCALES)('should have read the whole memo and every title in %s', (locale) => {
    const regime = JSON.parse(readFileSync(join(SHARED_DIR, 'regime.json'), 'utf8'));
    const signals = JSON.parse(readFileSync(join(SHARED_DIR, 'signals.json'), 'utf8'));
    const memo = regime.summary[locale];
    for (const key of ['short', 'detailed', 'plain']) expect(memo[key].trim(), key).not.toBe('');
    // One list may be empty in a truthful memo (a hostile week has no supportive factor).
    expect(Array.isArray(memo.key_supportive_factors)).toBe(true);
    expect(Array.isArray(memo.key_headwinds)).toBe(true);
    expect(memo.key_supportive_factors.length + memo.key_headwinds.length).toBeGreaterThan(0);
    // short, detailed, plain, confidence_level and the two lists. A new text field fails here on
    // purpose: raise the number once the field is known to be read.
    // The week's story (docs #368) has as many sentences as its week needs: counted on its own.
    const ofStory = (path: string) => path.startsWith(`regime.json::summary.${locale}.story`);
    const ofMemo = texts.filter(
      (t) => t.path.startsWith(`regime.json::summary.${locale}.`) && !ofStory(t.path)
    );
    expect(ofMemo.length).toBe(4 + memo.key_supportive_factors.length + memo.key_headwinds.length);
    // A new field in the story fails here on purpose too, until it is known to be read.
    expect(Object.keys(memo.story).sort()).toEqual(['card', 'happened', 'price_day', 'watching']);
    const { happened, card, watching } = memo.story;
    const story = [...happened, ...card, ...(watching ? [watching] : [])];
    expect(story.length).toBeGreaterThanOrEqual(5);
    const readStory = new Set(texts.filter((t) => ofStory(t.path)).map((t) => t.text));
    expect(story.filter((text: string) => !readStory.has(text))).toEqual([]);
    const read = new Set(texts.map((t) => t.text));
    const titles: string[] = [
      ...regime.signal_groups.map((g: { title: Record<string, string> }) => g.title[locale]),
      ...signals.groups.flatMap(
        (g: { title: Record<string, string>; signals: { title: Record<string, string> }[] }) => [
          g.title[locale],
          ...g.signals.map((s) => s.title[locale]),
        ]
      ),
    ];
    expect(titles.length, 'titles in one language (19 on 2026-12-17)').toBeGreaterThanOrEqual(12);
    expect(titles.filter((title) => !title || !read.has(title))).toEqual([]);
  });

  it.each([
    ['en', 'Your digital dollar earns interest every week.'],
    ['pt-BR', 'Seu dólar digital rende juros toda semana.'],
    ['es', 'Tu dólar digital gana intereses cada semana.'],
    ['de', 'Dein Digital-Dollar bringt jede Woche Zinsen.'],
  ])('should flag an earning sentence in %s under both rules', (_locale, sentence) => {
    expect(brokenRules(sentence)).toEqual(['pairs', 'names']);
  });

  it.each([
    ['en', 'Digital dollars in circulation hit a record.'],
    ['pt-BR', 'A oferta de dólares digitais bateu recorde.'],
    ['es', 'La oferta de dólares digitales marcó un récord.'],
    ['de', 'Der Umlauf an Digital-Dollar erreichte einen Rekord.'],
    ['an entity', 'digital&nbsp;dollars hit a record'],
    ['a word split by a tag', 'US<b>DC</b> in circulation hit a record'],
    ['a soft hyphen', 'US\u00ADDC in circulation hit a record'],
    ['a line break', 'digital\ndollars in circulation'],
  ])('should flag a bare mention (%s) under the naming rule alone', (_name, sentence) => {
    expect(brokenRules(sentence)).toEqual(['names']);
  });

  it.each([
    ['en', 'The dollar rose and the ten-year yield fell.'],
    ['pt-BR', 'O dólar subiu e o rendimento dos títulos de dez anos caiu.'],
    ['es', 'El dólar subió y la rentabilidad del bono a diez años bajó.'],
    ['de', 'Der Dollar stieg und die Rendite zehnjähriger Anleihen fiel.'],
  ])('should allow the dollar beside a bond yield in %s (look-alike)', (_locale, sentence) => {
    expect(new RegExp(EARN, 'i').test(sentence), 'the sentence carries an earn word').toBe(true);
    expect(brokenRules(sentence)).toEqual([]);
  });

  describe('the files, read from a folder', () => {
    const withFiles = (files: Record<string, string>, run: (dir: string) => void): void => {
      const dir = mkdtempSync(join(tmpdir(), 'genius-market-'));
      try {
        for (const [name, body] of Object.entries(files)) writeFileSync(join(dir, name), body);
        run(dir);
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    };
    const clean = { 'regime.json': '{"summary":{}}', 'signals.json': '{"groups":[]}' };

    it('should accept a missing override when no week needs one', () => {
      withFiles(clean, (dir) => expect(handKeptMarketText(dir)).toEqual([]));
    });

    it.each([
      [
        'the last headwind of the memo',
        { 'regime.json': '{"summary":{"de":{"key_headwinds":["ok","Digital-Dollar"]}}}' },
        'regime.json::summary.de.key_headwinds[1]',
      ],
      [
        'a title',
        { 'signals.json': '{"groups":[{"title":{"en":"Digital dollar supply"}}]}' },
        'signals.json::groups[0].title.en',
      ],
      [
        'the override',
        { [OVERRIDE_FILE]: '{"_cycle":"2026-01-06","signal.MAC-01.en":"USDT in circulation"}' },
        'editorial-override.json::signal.MAC-01.en',
      ],
    ])('should flag a breach placed in %s', (_name, planted, path) => {
      withFiles({ ...clean, ...planted }, (dir) => {
        const found = marketBreaches(handKeptMarketText(dir));
        expect(found).toHaveLength(1);
        expect(found[0]).toContain(`${path} (names)`);
      });
    });

    it('should fail, not skip, an override it cannot parse and a missing memo', () => {
      withFiles({ ...clean, [OVERRIDE_FILE]: '{"a":' }, (dir) =>
        expect(() => handKeptMarketText(dir)).toThrow(/editorial-override\.json is not valid JSON/)
      );
      withFiles({ 'signals.json': '{}' }, (dir) =>
        expect(() => handKeptMarketText(dir)).toThrow(/ENOENT/)
      );
    });

    it('should read the override under the name the generator reads it by', () => {
      // A missing override is normal, so a renamed file would otherwise pass here for ever.
      const generator = 'apps/web/scripts/market-refresh/generate.mjs';
      expect(sourceLiterals(read(generator), generator).map((t) => t.text)).toContain(
        OVERRIDE_FILE
      );
    });
  });
});

/**
 * POSITIVE CONTROLS (audits 2026-11-05): the patterns live in `config/genius-wall-patterns.json`,
 * and a narrowed pattern used to pass every test above (nothing pairs today, so a weaker regex
 * still finds nothing). `config/genius-wall-controls.json` lists every concrete form the patterns
 * name — each stable form with "earns", each earn form with "USDC" — plus whole breaches found in
 * reviews, so narrowing any form fails. The sandbox mirror reads the same file. The lists have
 * floors, so deleting a control fails too. Out of reach: a rewrite that keeps every listed form
 * but drops an unlisted one — CODEOWNERS on both files notifies, it does not require a review.
 *
 * 2026-11-17 (register 5.811, 5.958; requirement LC-RR-01-01 and DR-2026-11-17-p9-genius-lexicon-
 * decisions): each earn and earnNear form is tested in three positions, so a boundary narrowed at
 * either side fails; a multi-word form without a digit also across a line break; rate notations
 * after "5%", "5% " and "5 % ". Every earn form and rate notation must ALSO match `earn` alone,
 * with no window: GENIUS-COMBO-1 reads `earn` only, so a word moved to the window-only list would
 * leave COMBO silently (P9 code review). Replacing a control (rather than deleting it) is caught
 * by `scripts/check-genius-controls-grow.mjs` in CI, not here.
 */
const CONTROLS = JSON.parse(
  readFileSync(join(__dirname, '../../../../../../config/genius-wall-controls.json'), 'utf8')
) as {
  stableForms: string[];
  earnForms: string[];
  rateForms: string[];
  earnNearForms: string[];
  nonEarnForms: string[];
  breaches: string[];
  windowChars: number;
};
const inThreePositions = (form: string): string[] => [
  `USDC ${form}.`,
  `${form}: USDC`,
  `(${form}) USDC`,
];
const RATE_PREFIXES = ['5%', '5% ', '5 % '] as const;
const ratedForms = (form: string): string[] => RATE_PREFIXES.map((p) => `${p}${form}`);
const acrossALineBreak = (form: string): string[] =>
  form.includes(' ') && !/\d/.test(form) ? [`USDC ${form.replace(/ /g, '\n')}.`] : [];
const GENIUS_POSITIVE_CONTROLS: readonly string[] = [
  ...CONTROLS.stableForms.map((form) => `${form} earns`),
  ...CONTROLS.earnForms.flatMap(inThreePositions),
  ...CONTROLS.earnForms.flatMap(acrossALineBreak),
  ...CONTROLS.rateForms.flatMap(ratedForms).flatMap(inThreePositions),
  ...CONTROLS.earnNearForms.flatMap(inThreePositions),
  ...CONTROLS.breaches,
  // The window, past the 40th character, in both orders: exactly `windowChars` between the two
  // matched words (the window counts from the END of the match, so the earn word is "earn").
  `${'Some long introduction. '.repeat(3)}USDC${'.'.repeat(CONTROLS.windowChars)}earns`,
  `${'Some long introduction. '.repeat(3)}earn${'.'.repeat(CONTROLS.windowChars)}USDC`,
];

describe('B2-5 — the wall still catches every known breach (positive controls)', () => {
  it('should keep every control list at or above its floor when the fixture is read', () => {
    // Floors at the current counts (2026-11-17, P9): narrowing the pattern and deleting its
    // controls in one edit must also lower these, in both walls (W-B review proved the gap at 14/14).
    expect(CONTROLS.stableForms.length).toBeGreaterThanOrEqual(44);
    expect(CONTROLS.earnForms.length).toBeGreaterThanOrEqual(387);
    expect(CONTROLS.rateForms.length).toBeGreaterThanOrEqual(37);
    expect(CONTROLS.earnNearForms.length).toBeGreaterThanOrEqual(14);
    expect(CONTROLS.nonEarnForms.length).toBeGreaterThanOrEqual(11);
    expect(CONTROLS.breaches.length).toBeGreaterThanOrEqual(110);
    expect(CONTROLS.windowChars).toBeGreaterThanOrEqual(40);
  });

  it('should hold no duplicate control when the fixture is read', () => {
    for (const list of [
      CONTROLS.stableForms,
      CONTROLS.earnForms,
      CONTROLS.rateForms,
      CONTROLS.earnNearForms,
      CONTROLS.nonEarnForms,
      CONTROLS.breaches,
    ]) {
      const lower = list.map((x) => x.toLowerCase());
      expect(new Set(lower).size).toBe(lower.length);
    }
  });

  it('should read through emphasis marks, which the reader does not see', () => {
    expect(pairs('Your digital **dollars** earn 5% a year.')).toBe(true);
    expect(pairs('Your *digital dollars* **earn** 5% a year.')).toBe(true);
    expect(pairs('Seus dólares **digitais** rendem 5% ao ano.')).toBe(true);
  });

  it('should keep every look-alike out of the earn forms when the fixture is read', () => {
    const earn = new Set(CONTROLS.earnForms.map((x) => x.toLowerCase()));
    expect(CONTROLS.nonEarnForms.filter((x) => earn.has(x.toLowerCase()))).toEqual([]);
  });

  it.each(GENIUS_POSITIVE_CONTROLS)(
    'should flag "%s" when the shared pattern is applied',
    (sample) => {
      expect(pairs(sample)).toBe(true);
    }
  );

  const EARN_ALONE = new RegExp(`(?:${EARN})`, 'i');
  const NEAR_ALONE = new RegExp(`(?:${PATTERNS.earnNear})`, 'i');

  // GENIUS-COMBO-1 reads `earn` with no window: every earn form and rate notation must match it
  // alone, or moving a word into the window-only list would drop it from COMBO with every
  // pairing test still green (P9 code review, LC-RR-01-01).
  it.each([...CONTROLS.earnForms, ...CONTROLS.rateForms.flatMap(ratedForms)])(
    'should match the windowless earn list with "%s" when GENIUS-COMBO-1 reads it',
    (form) => {
      expect(EARN_ALONE.test(normalise(form))).toBe(true);
    }
  );

  // D2: the growth nouns and "bonus" pair inside the window (above) but never match `earn` alone,
  // so GENIUS-COMBO-1, which reads `earn` with no window, does not flag a "Growth" category label.
  it.each(CONTROLS.earnNearForms)(
    'should not match the windowless earn list with "%s" when D2 holds',
    (form) => {
      expect(EARN_ALONE.test(normalise(form))).toBe(false);
    }
  );

  // D4 (founder, DR-2026-11-17-p9-genius-lexicon-decisions): look-alikes the lexicon must never
  // match. The growth nouns are also window-only words (D2), so they are held to `earn` alone; every
  // other look-alike to `earn` AND `earnNear`, so a widening put into either list that starts
  // flagging "Erwachsene" or the Compound protocol fails. Reword the copy or ask the founder to
  // rule; never narrow.
  const nearForms = new Set(CONTROLS.earnNearForms.map((x) => x.toLowerCase()));
  it.each(CONTROLS.nonEarnForms)(
    'should not match the lexicon with the look-alike "%s" when D4 holds',
    (form) => {
      const lists = nearForms.has(form.toLowerCase()) ? [EARN_ALONE] : [EARN_ALONE, NEAR_ALONE];
      for (const list of lists)
        expect(
          list.test(normalise(form)),
          'reword the copy or ask the founder to rule; never narrow the pattern'
        ).toBe(false);
    }
  );
});

/**
 * Sixth audit (2026-11-05): the share-image texts live in TypeScript
 * (`app/api/og/share/ogTranslations.ts`), outside the catalogues this wall walks, and they say
 * "Held in digital dollars". Every one of them, functions rendered, is held to the same rule.
 */
describe('B2-6 — the share-image texts carry no earn/stablecoin pairing', () => {
  const texts = (value: unknown): string[] => {
    if (typeof value === 'string') return [value];
    if (typeof value === 'function') {
      const fn = value as (arg: number | string) => string;
      return [fn(1), fn(5), fn('Ana')];
    }
    if (value && typeof value === 'object') return Object.values(value).flatMap(texts);
    return [];
  };

  it('should render every share-image text and find no pairing in any locale', () => {
    const all = texts(OG_TRANSLATIONS);
    // Non-vacuity, pinned exactly (P13 PR-2, 2026-11-20): every locale renders the same texts,
    // and the total is the measured count. It was "more than 80" until the calculator card's
    // texts were deleted with Dream Mode (84 → 76); an exact pin is stricter than the old floor:
    // a lost text, a skipped locale or an emptied walk fails. Adding a text updates this number.
    const locales = Object.keys(OG_TRANSLATIONS);
    expect(locales.sort()).toEqual(['de', 'en', 'es', 'pt-BR']);
    const perLocale = locales.map(
      (l) => texts(OG_TRANSLATIONS[l as keyof typeof OG_TRANSLATIONS]).length
    );
    expect(new Set(perLocale).size).toBe(1);
    expect(all.length).toBe(76);
    expect(all.filter((t) => pairs(t))).toEqual([]);
  });

  it('should flag a planted share-image pairing (positive control)', () => {
    expect(pairs('Your money earning in digital dollars over 5 years')).toBe(true);
  });
});

/**
 * GENIUS-COMBO-1 (register 5.812, founder 2026-11-11): the wall above reads one string at a
 * time, but a reader sees strings TOGETHER. "Conservador (7%)" + " em dólar digital" + a tooltip
 * about "retorno" passed every per-string check while the screen paired a return with the
 * digital dollar. Each group below is the set of catalogue strings one component renders side by
 * side (bound to the component by a source read, so a group cannot drift from the screen). A
 * group fails when an earn word and a stablecoin word occur ANYWHERE in it: co-occurrence, not a
 * 40-character window, so the join separator cannot change the answer. Slots are filled as
 * served. Out of scope, recorded: the protocol table (the named education exception above). The
 * currency chart's screen-reader sentences name no stablecoin since W-D2 (D8: "a diBoaS strategy");
 * `STABLE_ON_TOOLS` below and CURRENCY-BASIS-1 (`currencyBasis.test.ts`) hold them.
 */
describe('GENIUS-COMBO-1 — strings rendered together carry no earn/stablecoin pairing', () => {
  // `earn` only: the window-only `earnNear` words never count across strings (D2).
  const EARN_ANY = new RegExp(`(?:${EARN})`, 'i');
  const STABLE_ANY = new RegExp(`(?:${STABLE})`, 'i');
  // Plan §3.5: a stablecoin word next to an earn OR a rate word. "Conservador (7%) em dólar
  // digital" + a tooltip about "taxas" pairs a rate with the stablecoin without any earn word.
  const RATE_ANY = /\b(?:rates?|taxas?|tasas?|tipos?|zins\w*|zinss[äa]tze?)\b|\d\s?%/i;
  const pairsInGroup = (texts: readonly string[]): boolean => {
    const joined = normalise(texts.join(' \u2016 '));
    return STABLE_ANY.test(joined) && (EARN_ANY.test(joined) || RATE_ANY.test(joined));
  };
  const SECTIONS = join(__dirname, '../../../components/Sections');
  const catalogue = (locale: string, ns: string): unknown =>
    JSON.parse(readFileSync(join(TRANSLATIONS_DIR, locale, `${ns}.json`), 'utf8'));
  const leaf = (locale: string, id: string): string => {
    const [ns, path] = id.split(':') as [string, string];
    const value = path
      .split('.')
      .reduce<unknown>(
        (node, part) => (node as Record<string, unknown> | undefined)?.[part],
        catalogue(locale, ns)
      );
    if (typeof value !== 'string') throw new Error(`${locale} ${id} is not a string`);
    return served(value, locale);
  };

  type Group = { name: string; file: string; uses: string[]; ids: string[] };
  const SCENARIOS = ['conservative', 'historical', 'optimistic'] as const;
  const cap = (s: string) => s[0]!.toUpperCase() + s.slice(1);
  const GROUPS: Group[] = [
    {
      name: 'currency result: eyebrow + caption + note',
      file: 'CurrencyDepreciationCalculator/CurrencyDepreciationCalculator.tsx',
      uses: ["t('resultMoment.eyebrow')", "t('output.diboasLabel')", "t('output.diboasNote'"],
      ids: [
        'tools-currency-depreciation:resultMoment.eyebrow',
        'tools-currency-depreciation:output.diboasLabel',
        'tools-currency-depreciation:output.diboasNote',
      ],
    },
    {
      name: 'currency result (US dollar): eyebrow + caption + note',
      file: 'CurrencyDepreciationCalculator/CurrencyDepreciationCalculator.tsx',
      uses: ["t('resultMoment.eyebrowUsd')", "t('output.diboasLabel')", "t('output.diboasNote'"],
      ids: [
        'tools-currency-depreciation:resultMoment.eyebrowUsd',
        'tools-currency-depreciation:output.diboasLabel',
        'tools-currency-depreciation:output.diboasNote',
      ],
    },
    {
      name: 'idle cash result: eyebrow + caption + equal-rate note',
      file: 'IdleCashCalculator/IdleCashCalculator.tsx',
      uses: ["t('resultMoment.eyebrow')", "t('output.diboasLabel')", "t('output.differenceZero'"],
      ids: [
        'tools-idle-cash:resultMoment.eyebrow',
        'tools-idle-cash:output.diboasLabel',
        'tools-idle-cash:output.differenceZero',
      ],
    },
    {
      name: 'emergency fund: conservative label + tooltip',
      file: 'EmergencyFundCalculator/EmergencyFundCalculator.tsx',
      uses: ["tShared('scenarios.conservative')", "tShared('scenarios.conservativeTooltip')"],
      ids: ['tools-shared:scenarios.conservative', 'tools-shared:scenarios.conservativeTooltip'],
    },
    ...SCENARIOS.flatMap((s): Group[] => [
      {
        name: `compound interest, retirement, goal savings: ${s} label + tooltip`,
        file: 'CompoundInterestCalculator/variants/CalculatorDefault/CalculatorOutputs.tsx',
        uses: [
          `learn-compound-interest.calculator.output${cap(s)}`,
          `learn.redesign.lessonCalculator.output${cap(s)}`,
          `tools-shared.scenarios.${s}Tooltip`,
        ],
        ids: [
          `learn-compound-interest:calculator.output${cap(s)}`,
          `learn:redesign.lessonCalculator.output${cap(s)}`,
          `tools-shared:scenarios.${s}Tooltip`,
        ],
      },
      {
        name: `time to target: ${s} label + tooltip`,
        file: 'TimeToTargetCalculator/TimeToTargetCalculator.tsx',
        uses: ['tShared(`scenarios.${key}`)', 'tShared(`scenarios.${key}Tooltip`)'],
        ids: [`tools-shared:scenarios.${s}`, `tools-shared:scenarios.${s}Tooltip`],
      },
      {
        name: `money jobs: ${s} label`,
        file: 'MoneyJobsCalculator/MoneyJobsCalculator.tsx',
        uses: ['tShared(`scenarios.${row.scenario}`)'],
        ids: [`tools-shared:scenarios.${s}`],
      },
    ]),
  ];

  it.each(GROUPS)('should bind "$name" to the component that renders it', ({ file, uses }) => {
    const src = readFileSync(join(SECTIONS, file), 'utf8');
    for (const use of uses) expect(src, use).toContain(use);
  });

  it('should find no stablecoin word beside an earn or rate word in any rendered group, in all four locales', () => {
    const failing: string[] = [];
    let checked = 0;
    for (const locale of LOCALES) {
      for (const g of GROUPS) {
        checked += 1;
        if (pairsInGroup(g.ids.map((id) => leaf(locale, id)))) failing.push(`${locale}: ${g.name}`);
      }
    }
    // A dropped locale cannot pass quietly (W-B review): every group, every locale.
    expect(LOCALES).toEqual(['en', 'pt-BR', 'es', 'de']);
    expect(checked).toBe(4 * GROUPS.length);
    expect(failing).toEqual([]);
  });

  /**
   * The groups above are hand lists, so a NEW string beside them (the old " em dólar digital"
   * suffix put back as its own key, say) would not be in any group (W-B review). Every tool
   * catalogue string that names a stablecoin is therefore a closed, named list: a new one fails
   * here until someone rules on it. Each entry carries its reason.
   */
  const STABLE_ON_TOOLS: Readonly<Record<string, string>> = {
    'tools-currency-depreciation::hero.subtitle':
      'decision A, kept again 2026-11-11 (DR w-b-signoff item 1): names the three things the tool compares; the card itself now says "A diBoaS strategy". Near-miss since 2026-11-17 (P9): "grow" / "crescer" / "crecer" / "wachsen" is now an earn word, 54–67 characters from the stablecoin word; a rewording ~15 characters shorter would pair',
    'tools-money-jobs::plan.brDollarLine':
      'reserve diversification, no earn or rate word in the string; it renders in the plan section below the rate table; kept by the founder 2026-11-11 (DR w-b-signoff item 2)',
  };
  it('should allow a stablecoin word in a tool catalogue only where it is named and reasoned', () => {
    const found: string[] = [];
    for (const locale of LOCALES) {
      const dir = join(TRANSLATIONS_DIR, locale);
      for (const file of translationFiles(dir).filter((f) =>
        /^(tools-|learn-compound-interest)/.test(f)
      )) {
        const ns = file.replace(/\.json$/, '');
        walkStrings(JSON.parse(readFileSync(join(dir, file), 'utf8')), '', (text, path) => {
          if (STABLE_ANY.test(normalise(text)) && !STABLE_ON_TOOLS[`${ns}::${path}`]) {
            found.push(`${locale}::${ns}::${path} — "${text.slice(0, 80)}"`);
          }
        });
      }
    }
    expect(found).toEqual([]);
  });

  // W-D2 (D8): an entry whose string no longer names a stablecoin in any locale is stale, and
  // stays a silent exemption unless it fails here (three went stale when D8's rewrites landed).
  it('should keep no tool entry whose string names no stablecoin in any locale', () => {
    const stale = Object.keys(STABLE_ON_TOOLS).filter((key) => {
      const [ns, path] = key.split('::');
      return !LOCALES.some((locale) => {
        let named = false;
        walkStrings(
          JSON.parse(readFileSync(join(TRANSLATIONS_DIR, locale, `${ns}.json`), 'utf8')),
          '',
          (text, at) => {
            if (at === path && STABLE_ANY.test(normalise(text))) named = true;
          }
        );
        return named;
      });
    });
    expect(stale).toEqual([]);
  });

  it("should find no pairing across a share image's headline and line (every tool, every locale)", () => {
    for (const locale of LOCALES) {
      const r = OG_TRANSLATIONS[locale].toolResult;
      for (const headline of [r.headline, ...Object.values(r.headlineByTool)]) {
        for (const years of [1, 5]) {
          expect(pairsInGroup([headline, r.subline(years)]), `${locale} ${headline}`).toBe(false);
        }
      }
    }
  });

  // Planted positives: the texts as they rendered before 2026-11-11. Each must fail, so a
  // weakened group check (a window again, a dropped locale) cannot pass unnoticed.
  it.each([
    [
      'pt-BR label + suffix + tooltip',
      [
        'Conservador (7%)',
        ' em dólar digital',
        'Faixa conservadora de retorno da estratégia no longo prazo',
      ],
    ],
    [
      'es label + suffix + tooltip',
      [
        'Conservador (7%)',
        ' en dólar digital',
        'Rango conservador de rendimiento de la estrategia a largo plazo',
      ],
    ],
    [
      'de label + suffix + tooltip',
      ['Konservativ (7%)', ' im Digital-Dollar', 'Konservative Bandbreite für Strategie-Renditen'],
    ],
    ['en note', ['7% historical strategy return, held in digital dollar']],
    ['pt-BR note', ['7% de retorno histórico da estratégia, mantido em dólar digital']],
    ['en eyebrow + caption', ['What your money really earns', 'Digital dollar at diBoaS']],
    ['pt-BR eyebrow + caption', ['O que seu dinheiro realmente rende', 'Dólar digital no diBoaS']],
    ['es eyebrow + caption', ['Lo que tu dinero realmente gana', 'Dólar digital en diBoaS']],
    ['de eyebrow + caption', ['Was dein Geld wirklich verdient', 'Digital-Dollar bei diBoaS']],
    ['words far apart in one group', ['What your money really earns', 'x'.repeat(200), 'USDC']],
    [
      'en label + suffix (a rate word only)',
      [
        'Conservative (7%)',
        ' in digital dollar',
        'An illustrative long-run assumption, based on the top-tier passive rates available in 2026.',
      ],
    ],
    [
      'es label + suffix (tipo only)',
      ['Conservador (7 %)', ' en dólar digital', 'basada en los mejores tipos pasivos'],
    ],
    [
      'de label + suffix (Zinssätze only)',
      ['Konservativ (7 %)', ' im Digital-Dollar', 'gestützt auf die besten passiven Zinssätze'],
    ],
    ['a percentage alone beside a stablecoin word', ['7 %', 'x'.repeat(80), 'USDC']],
    [
      "pt-BR label + suffix + today's tooltip (a rate word, no earn word)",
      [
        'Conservador (7%)',
        ' em dólar digital',
        'Uma hipótese ilustrativa de longo prazo para uma estratégia conservadora, baseada nas melhores taxas passivas disponíveis em 2026.',
      ],
    ],
  ])('should flag the planted group "%s"', (_name, texts) => {
    expect(pairsInGroup(texts)).toBe(true);
  });
});
