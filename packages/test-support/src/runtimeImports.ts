import ts from 'typescript';
import { parseSource } from './parseSource';

/**
 * What a source file loads when it runs, read by the TypeScript parser: static imports, re-exports, `import()`,
 * `require()` and `import x = require()`. Type-only imports and comments are left out. A computed path is read by its
 * static head only. Moved here from `apps/sandbox/src/test/importGraph.ts` so the website's guards read the same way.
 */
export function runtimeImports(text: string, fileName: string): string[] {
  const sf = parseSource(text, fileName);
  const out: string[] = [];
  const visit = (n: ts.Node): void => {
    if (ts.isImportDeclaration(n) && ts.isStringLiteral(n.moduleSpecifier)) {
      const clause = n.importClause;
      /* `import {} from 'x'` still LOADS x at runtime — only a non-empty all-type list is type-only. */
      const typeOnly =
        clause?.isTypeOnly ||
        (clause && !clause.name && clause.namedBindings && ts.isNamedImports(clause.namedBindings)
          ? clause.namedBindings.elements.length > 0 &&
            clause.namedBindings.elements.every((e) => e.isTypeOnly)
          : false);
      if (!typeOnly) out.push(n.moduleSpecifier.text);
    } else if (
      ts.isExportDeclaration(n) &&
      n.moduleSpecifier &&
      ts.isStringLiteral(n.moduleSpecifier)
    ) {
      if (!n.isTypeOnly) out.push(n.moduleSpecifier.text);
    } else if (
      ts.isImportEqualsDeclaration(n) &&
      !n.isTypeOnly &&
      ts.isExternalModuleReference(n.moduleReference) &&
      ts.isStringLiteral(n.moduleReference.expression)
    ) {
      out.push(n.moduleReference.expression.text); /* import x = require('…') */
    } else if (ts.isCallExpression(n) && n.arguments[0]) {
      const callee = n.expression;
      const isLoader =
        callee.kind === ts.SyntaxKind.ImportKeyword ||
        (ts.isIdentifier(callee) && callee.text === 'require');
      const arg = n.arguments[0];
      if (isLoader && (ts.isStringLiteral(arg) || ts.isNoSubstitutionTemplateLiteral(arg)))
        out.push(arg.text);
      else if (isLoader && ts.isTemplateExpression(arg))
        out.push(arg.head.text); /* best effort: the static head of a computed path */
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return out;
}
