/**
 * Every `decodeURIComponent` in the web app sits inside the `try` block of a try/catch (robustness R-9). A malformed
 * escape such as `#%` or `#100%` throws; once, an unguarded decode of the address replaced a whole Learn article with
 * the error fallback (audit of docs #456, 2026-12-29). Read by the TypeScript parser, so comments and strings never count.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { parseSource } from '@diboas/test-support';
import { sourceFiles } from '@/test/browserImports';

const SRC = path.resolve(__dirname, '../../..');

/** Each call to decodeURIComponent with whether a try block holds it. */
function decodes(
  file: string,
  text = readFileSync(file, 'utf8')
): { line: number; guarded: boolean }[] {
  // Parsing every web source timed out at 5 s under coverage (2026-12-29, as the replay scan did on 2026-12-22). A call
  // the parser finds is written in the raw text too, so a file without the name is skipped unparsed.
  if (!text.includes('decodeURIComponent')) return [];
  const source = parseSource(text, file);
  const found: { line: number; guarded: boolean }[] = [];
  const visit = (node: ts.Node, inTry: boolean) => {
    if (
      ts.isCallExpression(node) &&
      ts.isIdentifier(node.expression) &&
      node.expression.text === 'decodeURIComponent'
    )
      found.push({
        line: source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1,
        guarded: inTry,
      });
    if (ts.isTryStatement(node)) {
      visit(node.tryBlock, node.catchClause !== undefined);
      if (node.catchClause) visit(node.catchClause, inTry);
      if (node.finallyBlock) visit(node.finallyBlock, inTry);
      return;
    }
    // A function defined inside a try block runs later, outside it.
    const fresh = ts.isFunctionLike(node) ? false : inTry;
    ts.forEachChild(node, (child) => visit(child, fresh));
  };
  visit(source, false);
  return found;
}

/* A whole-tree source scan: its own timeout under coverage (COV-1), like the other scans. */
describe('decodeURIComponent (robustness R-9)', { timeout: 30_000 }, () => {
  const files = sourceFiles.filter((f) => !/__tests__|\.test\.|\.stories\./.test(f));
  // Each file read and parsed once for both checks.
  const found = new Map<string, ReturnType<typeof decodes>>();
  const decodesIn = (f: string) => {
    if (!found.has(f)) found.set(f, decodes(f));
    return found.get(f)!;
  };

  it('should be read in the files that decode', () => {
    const decoding = files.filter((f) => decodesIn(f).length > 0);
    expect(decoding.length).toBeGreaterThanOrEqual(5);
  });

  it('should never run outside a try/catch', () => {
    const open = files.flatMap((f) =>
      decodesIn(f)
        .filter((d) => !d.guarded)
        .map((d) => `${path.relative(SRC, f)}:${d.line}`)
    );
    expect(open).toEqual([]);
  });

  it('should tell a guarded decode from an open one', () => {
    // One guarded decode, one inside a function defined in a try block, one open.
    const probe = [
      'export function probe(hash: string) {',
      '  try {',
      '    decodeURIComponent(hash);',
      '    return () => decodeURIComponent(hash);',
      '  } catch {',
      '    return null;',
      '  }',
      '}',
      'export const open = (hash: string) => decodeURIComponent(hash);',
    ].join('\n');
    expect(decodes('probe.ts', probe).map((d) => d.guarded)).toEqual([true, false, false]);
  });
});
