import ts from 'typescript';
import { decodeEntities } from './htmlEntities';

/**
 * Every way a piece of text can come out (`5.1060`). One sentence can render several ways
 * (`{up ? 'earns' : 'pays'}`), so text has READINGS, and a guard tests them all.
 *
 * Pure: a node in, strings out.
 */

/** What an unknown runtime value reads as: short, so it never pushes two words apart. */
export const EXPRESSION_GAP = '{x}';

/** Up to this many combinations of alternatives are read in full; past it, every PAIR of choices. */
const FULL_COMBINATIONS = 16;
/** Two choices further apart than this are not read as a pair (a guard's window is shorter). */
const PAIR_REACH = 100;
/** How much of the text on either side of a pair is kept with it (a name split by a choice). */
const PAIR_CONTEXT = 40;
/** In the short mode an alternative longer than this is a gap: it may stand between two other words. */
const LONG_ALTERNATIVE = 20;

/** Tags a browser shows with no space of their own: `US<b>DC</b>` reads `USDC`. */
const INLINE_TAGS = new Set(
  'a abbr b bdi bdo cite code data del dfn em i ins kbd label mark q s samp small span strong sub sup time u var wbr'.split(
    ' '
  )
);

/** Fragments written with a name (they can carry a key) put no space either. */
const FRAGMENTS = new Set(['Fragment', 'React.Fragment']);

export interface PairReading {
  node: ts.Node;
  text: string;
}

/** One way of reading; `pairs` collects the pair readings found on the way. */
export interface Mode {
  /** A space around every child element, or only around those that are not inline. */
  space: 'every' | 'blocks';
  /** Read every alternative; `short`, the long ones as a gap; `none`, anything but plain text as one gap. */
  choices: 'every' | 'short' | 'none';
  /** Read child elements; without it each is one gap (a tooltip's text between two words). */
  children: boolean;
  pairs: PairReading[];
  memo: Map<ts.Node, string[]>;
}

/** The ways every text is read. Each can find what the others push apart; none replaces another. */
export const readingModes = (): Mode[] =>
  [
    { space: 'every', choices: 'none', children: true } as const,
    { space: 'every', choices: 'every', children: true } as const,
    { space: 'blocks', choices: 'every', children: true } as const,
    { space: 'every', choices: 'short', children: true } as const,
    { space: 'every', choices: 'short', children: false } as const,
  ].map((mode) => ({ ...mode, pairs: [], memo: new Map() }));

export const distinct = (texts: string[]): string[] => [...new Set(texts)];
const shortest = (texts: string[]): string =>
  texts.reduce((a, b) => (b.length < a.length ? b : a), texts[0] ?? '');

/**
 * The JSX compiler's rule for a text node: each line trimmed EXCEPT the first line's start and the
 * last line's end (they touch the neighbouring tag or `{…}`), blank lines dropped, the rest joined
 * by a space. Trimming those two edges read `{'USDC'} earns⏎ 5%` as `USDCearns 5%`. Spaces and tabs
 * only, as the shipped compiler (SWC) does: a no-break space at a line's edge is text.
 */
function jsxTextValue(raw: string): string {
  const lines = raw.split(/\r\n|[\n\r]/);
  return lines
    .map((line, i) => {
      const start = i === 0 ? line : line.replace(/^[ \t]+/, '');
      return i === lines.length - 1 ? start : start.replace(/[ \t]+$/, '');
    })
    .filter(Boolean)
    .join(' ');
}

/**
 * Every reading of `parts` shown one after another, each part given as its own readings. Past the
 * cap: the k-th alternatives of all of them together, and each alternative with every other part at
 * its shortest, so whatever stands around these parts meets every one of their alternatives.
 */
function combine(parts: string[][], node: ts.Node, mode: Mode): string[] {
  const total = parts.reduce((n, p) => n * p.length, 1);
  if (total <= FULL_COMBINATIONS)
    return distinct(parts.reduce((acc, p) => acc.flatMap((a) => p.map((b) => a + b)), ['']));
  const short = parts.map(shortest);
  readPairs(parts, short, node, mode);
  const most = parts.reduce((n, p) => Math.max(n, p.length), 0);
  // Only while few: each level of nesting would otherwise double the readings.
  const together = Array.from({ length: most <= FULL_COMBINATIONS ? most : 0 }, (_, k) =>
    parts.map((p) => p[Math.min(k, p.length - 1)]).join('')
  );
  const alone = parts.flatMap((p, i) =>
    p.length < 2
      ? []
      : p.map((text) => short.slice(0, i).join('') + text + short.slice(i + 1).join(''))
  );
  return distinct([...together, ...alone]);
}

/** Past the cap: every alternative of every two nearby choices, with the text around them. */
function readPairs(parts: string[][], short: string[], node: ts.Node, mode: Mode): void {
  for (let i = 0; i < parts.length; i += 1) {
    if (parts[i].length < 2) continue;
    const before = short.slice(0, i).join('').slice(-PAIR_CONTEXT);
    let between = '';
    for (let j = i + 1; j < parts.length && between.length <= PAIR_REACH; j += 1) {
      if (parts[j].length > 1) {
        const after = short
          .slice(j + 1)
          .join('')
          .slice(0, PAIR_CONTEXT);
        for (const a of parts[i])
          for (const b of parts[j])
            mode.pairs.push({ node, text: before + a + between + b + after });
      }
      between += short[j];
    }
  }
}

/** `as`, `satisfies`, `<T>x` and `x!`: what the expression inside shows is the same. */
const isTypeWrapper = (
  node: ts.Node
): node is ts.AsExpression | ts.SatisfiesExpression | ts.TypeAssertion | ts.NonNullExpression =>
  ts.isAsExpression(node) ||
  ts.isSatisfiesExpression(node) ||
  ts.isTypeAssertionExpression(node) ||
  ts.isNonNullExpression(node);

export const isWrapper = (node: ts.Node): boolean =>
  ts.isParenthesizedExpression(node) || isTypeWrapper(node);

/** The expression inside its parentheses and type marks. */
export function unwrap(node: ts.Expression): ts.Expression {
  return ts.isParenthesizedExpression(node) || isTypeWrapper(node) ? unwrap(node.expression) : node;
}
const unwrapParentheses = (node: ts.Expression): ts.Expression =>
  ts.isParenthesizedExpression(node) ? unwrapParentheses(node.expression) : node;

const COMPARISONS = new Set([
  ts.SyntaxKind.EqualsEqualsToken,
  ts.SyntaxKind.EqualsEqualsEqualsToken,
  ts.SyntaxKind.ExclamationEqualsToken,
  ts.SyntaxKind.ExclamationEqualsEqualsToken,
  ts.SyntaxKind.LessThanToken,
  ts.SyntaxKind.LessThanEqualsToken,
  ts.SyntaxKind.GreaterThanToken,
  ts.SyntaxKind.GreaterThanEqualsToken,
  ts.SyntaxKind.InKeyword,
  ts.SyntaxKind.InstanceOfKeyword,
]);

/**
 * Values React shows as nothing. String building spells them out (`null`, `false`); reading them as
 * nothing there too only brings two words closer.
 */
const isNothing = (node: ts.Expression): boolean =>
  node.kind === ts.SyntaxKind.NullKeyword ||
  node.kind === ts.SyntaxKind.FalseKeyword ||
  node.kind === ts.SyntaxKind.TrueKeyword ||
  ts.isVoidExpression(node) ||
  ts.isDeleteExpression(node) ||
  (ts.isPrefixUnaryExpression(node) && node.operator === ts.SyntaxKind.ExclamationToken) ||
  (ts.isBinaryExpression(node) && COMPARISONS.has(node.operatorToken.kind)) ||
  (ts.isIdentifier(node) && node.text === 'undefined');

type JsxNode = ts.JsxElement | ts.JsxFragment | ts.JsxSelfClosingElement;
export const isJsx = (node: ts.Node): node is JsxNode =>
  ts.isJsxElement(node) || ts.isJsxFragment(node) || ts.isJsxSelfClosingElement(node);

/** The space an element puts between its text and its neighbours'. A fragment puts none. */
function spaceAround(node: JsxNode, mode: Mode): string {
  if (mode.space === 'every') return ' ';
  if (ts.isJsxFragment(node)) return '';
  const tag = ts.isJsxElement(node) ? node.openingElement.tagName : node.tagName;
  const name = tag.getText();
  return INLINE_TAGS.has(name) || FRAGMENTS.has(name) ? '' : ' ';
}

/** A child element's readings, with the space around it. */
function childReadings(node: JsxNode, mode: Mode): string[] {
  const space = spaceAround(node, mode);
  if (!mode.children) return [space + EXPRESSION_GAP + space];
  return distinct(elementReadings(node, mode).map((t) => space + t + space));
}

/** The operands of `a + b + c`, left to right. */
function plusOperands(node: ts.BinaryExpression): ts.Expression[] {
  const right: ts.Expression[] = [];
  let left: ts.Expression = node;
  while (ts.isBinaryExpression(left) && left.operatorToken.kind === ts.SyntaxKind.PlusToken) {
    right.push(left.right);
    left = left.left;
  }
  return [left, ...right.reverse()];
}

/** The alternatives of a choice; in the short mode a long one is a gap. */
const alternatives = (texts: string[], mode: Mode): string[] =>
  distinct(
    mode.choices === 'short'
      ? texts.map((t) => (t.length > LONG_ALTERNATIVE ? EXPRESSION_GAP : t))
      : texts
  );

/** An array's items, those of an array spread into it included. */
const items = (node: ts.ArrayLiteralExpression): ts.Expression[] =>
  node.elements.flatMap((item) => {
    if (!ts.isSpreadElement(item)) return [item];
    const spread = unwrap(item.expression);
    return ts.isArrayLiteralExpression(spread) ? items(spread) : [item.expression];
  });

/** An array's items: React shows them one after another; `.join` puts text between them. */
function arrayReadings(node: ts.ArrayLiteralExpression, joint: string, mode: Mode): string[] {
  const parts = items(node).map((item) => expressionReadings(item, mode));
  return combine(
    parts.flatMap((p, i) => (i > 0 && joint ? [[joint], p] : [p])),
    node,
    mode
  );
}

/** `['a', 'b'].join(' ')` with its array and its joint spelled out, or undefined. */
function joinedReadings(node: ts.Expression, mode: Mode): string[] | undefined {
  if (!ts.isCallExpression(node) || !ts.isPropertyAccessExpression(node.expression))
    return undefined;
  const list = unwrap(node.expression.expression);
  const joint = node.arguments[0];
  if (node.expression.name.text !== 'join' || !ts.isArrayLiteralExpression(list)) return undefined;
  if (joint && !ts.isStringLiteralLike(joint)) return undefined;
  return arrayReadings(list, joint ? decodeEntities(joint.text) : ',', mode);
}

function operatorReadings(node: ts.BinaryExpression, mode: Mode): string[] | undefined {
  switch (node.operatorToken.kind) {
    case ts.SyntaxKind.PlusToken:
      return combine(
        plusOperands(node).map((n) => expressionReadings(n, mode)),
        node,
        mode
      );
    case ts.SyntaxKind.AmpersandAmpersandToken:
      return alternatives([...expressionReadings(node.right, mode), ''], mode);
    case ts.SyntaxKind.BarBarToken:
    case ts.SyntaxKind.QuestionQuestionToken:
      return alternatives(
        [...expressionReadings(node.left, mode), ...expressionReadings(node.right, mode)],
        mode
      );
    case ts.SyntaxKind.CommaToken:
      return expressionReadings(node.right, mode);
    default:
      return undefined;
  }
}

/** Every reading of an expression's shown text. */
export function expressionReadings(expression: ts.Expression | undefined, mode: Mode): string[] {
  if (!expression) return [''];
  const node = mode.choices !== 'none' ? unwrap(expression) : unwrapParentheses(expression);
  if (ts.isStringLiteralLike(node)) return [decodeEntities(node.text)];
  if (ts.isNumericLiteral(node)) return [node.text];
  if (ts.isTemplateExpression(node))
    return combine(
      [
        [decodeEntities(node.head.text)],
        ...node.templateSpans.flatMap((s) => [
          mode.choices !== 'none' ? expressionReadings(s.expression, mode) : [EXPRESSION_GAP],
          [decodeEntities(s.literal.text)],
        ]),
      ],
      node,
      mode
    );
  if (isNothing(node)) return [''];
  if (mode.choices === 'none') return [EXPRESSION_GAP];
  if (isJsx(node)) return childReadings(node, mode);
  if (ts.isTaggedTemplateExpression(node)) return expressionReadings(node.template, mode);
  if (ts.isArrayLiteralExpression(node)) return arrayReadings(node, '', mode);
  if (ts.isConditionalExpression(node))
    return alternatives(
      [...expressionReadings(node.whenTrue, mode), ...expressionReadings(node.whenFalse, mode)],
      mode
    );
  return (
    (ts.isBinaryExpression(node) ? operatorReadings(node, mode) : joinedReadings(node, mode)) ?? [
      EXPRESSION_GAP,
    ]
  );
}

/** Every reading of an element's whole rendered text: its own text, its expressions, its children's. */
export function elementReadings(node: JsxNode, mode: Mode): string[] {
  if (ts.isJsxSelfClosingElement(node)) return [''];
  const known = mode.memo.get(node);
  if (known) return known;
  const parts = node.children.map((child) => {
    if (ts.isJsxText(child)) return [decodeEntities(jsxTextValue(child.text))];
    if (ts.isJsxExpression(child)) return expressionReadings(child.expression, mode);
    return childReadings(child, mode);
  });
  const readings = combine(parts, node, mode);
  mode.memo.set(node, readings);
  return readings;
}
