import ts from 'typescript';
import { decodeEntities } from './htmlEntities';
import { parseSource } from './parseSource';
import {
  elementReadings,
  EXPRESSION_GAP,
  expressionReadings,
  isJsx,
  isWrapper,
  readingModes,
  unwrap,
  type Mode,
} from './textReadings';

/**
 * The text a reader is shown, read from TS/TSX source by the TypeScript parser (C2-S G7, register
 * `5.921`; the GENIUS wall's audit). A regex over source misses text on its own line (Prettier's
 * layout for long text), text split by an inline tag (`Your USDC <strong>earns</strong>`), text
 * holding an entity or a `;`, and string literals after a lone backtick in a comment. The parser
 * knows where every text node, literal and comment begins and ends. Each text is returned once per
 * way it can come out (`textReadings.ts`, `5.1060`).
 *
 * NOT READ, stated: a value not written where it is shown (a variable or constant, even one in the
 * same file; a prop; a call's result, `.map` and `.concat` included; an object or array index; an
 * assignment, `+=`) reads as `{x}`; text passed in a prop (`text="…"`, `children="…"`, an element)
 * is read on its own, never joined with the text around it; past 16 combinations of choices, every
 * two nearby choices are read together, not three.
 *
 * Pure: no fs. Callers walk the tree and decide what to test.
 */
export interface SourceText {
  /** The text, entities decoded. */
  text: string;
  /** 1-based line where it starts, for the failure message. */
  line: number;
  kind: 'jsx' | 'attribute' | 'literal';
}

const tidy = (text: string): string => text.replace(/\s+/g, ' ').trim();
/** Words of its own: a run that is only punctuation, digits or gaps says nothing. */
const hasWords = (text: string): boolean => /\p{L}/u.test(text.split(EXPRESSION_GAP).join(''));

/** Collects the readings of one file, each text once per place. */
function collector(sf: ts.SourceFile) {
  const out: SourceText[] = [];
  const seen = new Set<string>();
  const modes = readingModes();
  const add = (node: ts.Node, kind: SourceText['kind'], text: string) => {
    const key = `${node.pos}:${node.end}:${kind}:${text}`;
    if (seen.has(key)) return;
    seen.add(key);
    const line = sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1;
    out.push({ text, line, kind });
  };
  /** Every reading of a node in every mode, then the pair readings found on the way. */
  const addAll = (
    node: ts.Node,
    kind: SourceText['kind'],
    read: (mode: Mode) => string[],
    shape: (text: string) => string = (text) => text
  ) => {
    for (const mode of modes) {
      for (const text of read(mode).map(shape)) if (hasWords(text)) add(node, kind, text);
      for (const pair of mode.pairs.splice(0))
        if (hasWords(pair.text)) add(pair.node, kind, shape(pair.text));
    }
  };
  return { out, add, addAll };
}

/**
 * Every JSX element's whole rendered text (an element includes its descendants, so text split by
 * an inline tag or across sibling elements is read as one run), and every string attribute value
 * (`title`, `aria-label`, `alt`, …). Runs with no words of their own are dropped.
 */
export function jsxTexts(source: string, fileName: string): SourceText[] {
  const sf = parseSource(source, fileName);
  const { out, add, addAll } = collector(sf);
  const visit = (node: ts.Node): void => {
    if (ts.isJsxElement(node) || ts.isJsxFragment(node))
      addAll(node, 'jsx', (mode) => elementReadings(node, mode), tidy);
    else if (ts.isJsxAttribute(node) && node.initializer) {
      const init = node.initializer;
      if (ts.isStringLiteral(init)) {
        const text = decodeEntities(init.text);
        if (hasWords(text)) add(node, 'attribute', text);
      } else if (ts.isJsxExpression(init) && init.expression && !isJsx(unwrap(init.expression)))
        addAll(node, 'attribute', (mode) => expressionReadings(init.expression, mode));
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return out;
}

/** A `+` chain is read once, at its outermost node. */
const isOuterPlus = (node: ts.Node): node is ts.BinaryExpression => {
  const isPlus = (n: ts.Node) =>
    ts.isBinaryExpression(n) && n.operatorToken.kind === ts.SyntaxKind.PlusToken;
  if (!isPlus(node)) return false;
  let up: ts.Node = node.parent;
  while (isWrapper(up)) up = up.parent;
  return !isPlus(up);
};

/**
 * Every string literal, template, `+` chain and spelled-out `.join` in a TS/TSX file, found by the
 * parser (a lone backtick in a comment cannot shift it out of step). An unknown `${…}` reads as a
 * short gap, so the text on either side stays within reach; entities are decoded (HTML strings).
 */
export function sourceLiterals(source: string, fileName: string): SourceText[] {
  const sf = parseSource(source, fileName);
  const { out, add, addAll } = collector(sf);
  const visit = (node: ts.Node): void => {
    if (ts.isStringLiteralLike(node)) add(node, 'literal', decodeEntities(node.text));
    else if (ts.isTemplateExpression(node) || isOuterPlus(node) || ts.isCallExpression(node))
      addAll(node, 'literal', (mode) => expressionReadings(node, mode));
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return out;
}
