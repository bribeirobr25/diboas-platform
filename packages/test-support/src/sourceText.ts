import ts from 'typescript';
import { parseSource } from './parseSource';

/**
 * The text a reader is shown, read from TS/TSX source by the TypeScript parser (C2-S G7, register
 * `5.921`; the GENIUS wall's audit). A regex over source misses text on its own line (Prettier's
 * layout for long text), text split by an inline tag (`Your USDC <strong>earns</strong>`), text
 * holding an entity or a `;`, and string literals after a lone backtick in a comment. The parser
 * knows where every text node, literal and comment begins and ends.
 *
 * Pure: no fs. Callers walk the tree and decide what to test.
 */

const NAMED_ENTITIES: Readonly<Record<string, string>> = {
  nbsp: ' ',
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  shy: '­',
  middot: '·',
  mdash: '—',
  ndash: '–',
  hellip: '…',
  lsquo: '‘',
  rsquo: '’',
  ldquo: '“',
  rdquo: '”',
  laquo: '«',
  raquo: '»',
  copy: '©',
  reg: '®',
  trade: '™',
  euro: '€',
  zwsp: '​',
  zwj: '‍',
  zwnj: '‌',
  nbhy: '‑',
};

/** HTML/JSX character references decoded (`&nbsp;`, `&#8209;`, `&#x2011;`); unknown ones kept. */
export function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, ref: string) => {
    if (ref[0] === '#') {
      const code =
        ref[1].toLowerCase() === 'x' ? parseInt(ref.slice(2), 16) : parseInt(ref.slice(1), 10);
      return Number.isFinite(code) && code <= 0x10ffff ? String.fromCodePoint(code) : whole;
    }
    return NAMED_ENTITIES[ref.toLowerCase()] ?? whole;
  });
}

/** What an unknown runtime value reads as: short, so it never pushes two words apart. */
export const EXPRESSION_GAP = '{x}';

export interface SourceText {
  /** The text, entities decoded. */
  text: string;
  /** 1-based line where it starts, for the failure message. */
  line: number;
  kind: 'jsx' | 'attribute' | 'literal';
}

const lineOf = (sf: ts.SourceFile, pos: number) => sf.getLineAndCharacterOfPosition(pos).line + 1;

/** React's rule for a JSX text node: lines trimmed, blank lines dropped, joined by a space. */
function jsxTextValue(raw: string): string {
  if (!raw.includes('\n')) return raw;
  return raw
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .join(' ');
}

function literalText(node: ts.Node | undefined): string | null {
  if (!node) return '';
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return node.text;
  if (ts.isTemplateExpression(node))
    return node.head.text + node.templateSpans.map((s) => EXPRESSION_GAP + s.literal.text).join('');
  if (ts.isParenthesizedExpression(node)) return literalText(node.expression);
  return null;
}

/** An element's whole rendered text: its own text, its literal expressions and its children's. */
function elementText(node: ts.Node): string {
  const parts: string[] = [];
  const children = ts.isJsxElement(node) || ts.isJsxFragment(node) ? node.children : [];
  for (const child of children) {
    if (ts.isJsxText(child)) parts.push(jsxTextValue(child.text));
    else if (ts.isJsxExpression(child)) {
      const lit = literalText(child.expression);
      parts.push(lit ?? EXPRESSION_GAP);
    } else if (ts.isJsxElement(child) || ts.isJsxFragment(child))
      parts.push(` ${elementText(child)} `);
    else if (ts.isJsxSelfClosingElement(child)) parts.push(' ');
  }
  return decodeEntities(parts.join('')).replace(/\s+/g, ' ').trim();
}

/**
 * Every JSX element's whole rendered text (an element includes its descendants, so text split by
 * an inline tag or across sibling elements is read as one run), and every string attribute value
 * (`title`, `aria-label`, `alt`, …). Runs with no letters are dropped.
 */
export function jsxTexts(source: string, fileName: string): SourceText[] {
  const sf = parseSource(source, fileName);
  const out: SourceText[] = [];
  const visit = (node: ts.Node): void => {
    if (ts.isJsxElement(node) || ts.isJsxFragment(node)) {
      const text = elementText(node);
      if (/\p{L}/u.test(text)) out.push({ text, line: lineOf(sf, node.getStart(sf)), kind: 'jsx' });
    } else if (ts.isJsxAttribute(node) && node.initializer) {
      const init = node.initializer;
      const raw = ts.isStringLiteral(init)
        ? init.text
        : ts.isJsxExpression(init)
          ? literalText(init.expression)
          : null;
      if (raw && /\p{L}/u.test(raw))
        out.push({
          text: decodeEntities(raw),
          line: lineOf(sf, node.getStart(sf)),
          kind: 'attribute',
        });
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return out;
}

/**
 * Every string literal and template in a TS/TSX file, found by the parser (a lone backtick in a
 * comment cannot shift it out of step). A template's `${…}` reads as a short gap, so the text
 * on either side stays within reach of each other; entities are decoded (HTML strings).
 */
export function sourceLiterals(source: string, fileName: string): SourceText[] {
  const sf = parseSource(source, fileName);
  const out: SourceText[] = [];
  const visit = (node: ts.Node): void => {
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
      out.push({
        text: decodeEntities(node.text),
        line: lineOf(sf, node.getStart(sf)),
        kind: 'literal',
      });
      return;
    }
    if (ts.isTemplateExpression(node)) {
      out.push({
        text: decodeEntities(literalText(node) ?? ''),
        line: lineOf(sf, node.getStart(sf)),
        kind: 'literal',
      });
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return out;
}
