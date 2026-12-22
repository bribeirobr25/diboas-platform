/**
 * AFTER-RESPONSE-1 · the source half (5.1045): server code never starts async work and walks away.
 *
 * The TypeScript checker reads every file reachable from an API route, `instrumentation.ts` and
 * `middleware.ts`. A statement whose value is a promise fails unless it is awaited, whether or not
 * it says `void` or ends in `.catch(...)`: on Vercel that work can be frozen once the answer is
 * out. Hand it to `runAfterResponse` instead.
 *
 * Blind spots: a promise stored in a variable and never used, and an async callback given to a
 * timer or a listener.
 */
import { readdirSync } from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import { beforeAll, describe, expect, it } from 'vitest';

const ROOT = path.resolve(__dirname, '../../../..');
const SRC = path.join(ROOT, 'src');
const HELPER = 'src/lib/api/runAfterResponse.ts';

/**
 * Statements that may stay unfinished, each with its reason. A reason that stops being true must
 * fail a test here, or be fixed.
 */
const ALLOWED: ReadonlyArray<{ file?: string; starts: string }> = [
  // Only browser files listen on the event bus, so on the server an emit reaches nobody
  // (`listeners` below).
  { starts: 'applicationEventBus.emit(' },
  { file: 'src/lib/events/ApplicationEventBus.ts', starts: 'this.emit(' },
  { file: 'src/lib/waitingList/store/internals.ts', starts: 'import(' },
  // Off in production: no logging endpoint is configured. Errors go to Sentry instead.
  { file: 'src/lib/monitoring/Logger.ts', starts: 'fetch(this.config.remoteEndpoint' },
];
/** Reached through shared modules, and run only in the browser. */
const BROWSER_ONLY = /^src\/(components|hooks)\//;

function parseOptions(): ts.CompilerOptions {
  const file = path.join(ROOT, 'tsconfig.json');
  const parsed = ts.parseJsonConfigFileContent(
    ts.readConfigFile(file, ts.sys.readFile).config,
    ts.sys,
    ROOT
  );
  return { ...parsed.options, incremental: false, noEmit: true };
}

function isUnfinished(node: ts.ExpressionStatement, checker: ts.TypeChecker): boolean {
  let expression: ts.Expression = node.expression;
  while (ts.isParenthesizedExpression(expression) || ts.isVoidExpression(expression))
    expression = expression.expression;
  if (ts.isAwaitExpression(expression)) return false;
  if (
    ts.isBinaryExpression(expression) &&
    expression.operatorToken.kind === ts.SyntaxKind.EqualsToken
  )
    return false;
  return checker.getTypeAtLocation(expression).getProperty('then') !== undefined;
}

function scan(files: readonly ts.SourceFile[], checker: ts.TypeChecker, base: string) {
  const unfinished: string[] = [];
  const listeners: string[] = [];
  const afterImports: string[] = [];
  for (const file of files) {
    const name = path.relative(base, file.fileName);
    const visit = (node: ts.Node): void => {
      const text = () => node.getText(file).replace(/\s+/g, ' ');
      if (ts.isExpressionStatement(node) && isUnfinished(node, checker)) {
        const statement = text().replace(/^void /, '');
        const allowed = ALLOWED.some(
          (rule) => (!rule.file || rule.file === name) && statement.startsWith(rule.starts)
        );
        if (!allowed) unfinished.push(`${name}: ${text().slice(0, 80)}`);
      }
      if (
        ts.isCallExpression(node) &&
        /applicationEventBus\.on$/.test(node.expression.getText(file))
      )
        listeners.push(name);
      if (
        ts.isImportDeclaration(node) &&
        /^['"]next\/server['"]$/.test(node.moduleSpecifier.getText(file)) &&
        /\bafter\b/.test(node.importClause?.getText(file) ?? '')
      )
        afterImports.push(name);
      ts.forEachChild(node, visit);
    };
    visit(file);
  }
  return { unfinished, listeners, afterImports };
}

let options: ts.CompilerOptions;
let found: ReturnType<typeof scan>;
let names: string[];

beforeAll(() => {
  options = parseOptions();
  const routes = (readdirSync(path.join(SRC, 'app/api'), { recursive: true }) as string[])
    .filter((f) => /(^|\/)route\.tsx?$/.test(f))
    .map((f) => path.join(SRC, 'app/api', f));
  const program = ts.createProgram(
    [...routes, path.join(SRC, 'instrumentation.ts'), path.join(ROOT, 'middleware.ts')],
    options
  );
  const files = program
    .getSourceFiles()
    .filter((f) => !f.isDeclarationFile && !f.fileName.includes('/node_modules/'))
    .filter((f) => f.fileName.startsWith(`${ROOT}/`))
    .filter((f) => !BROWSER_ONLY.test(path.relative(ROOT, f.fileName)));
  names = files.map((f) => path.relative(ROOT, f.fileName));
  found = scan(files, program.getTypeChecker(), ROOT);
}, 60_000);

describe('AFTER-RESPONSE-1 · no unfinished work in server code', () => {
  it('should read the files where the work happens', () => {
    expect(names).toEqual(
      expect.arrayContaining([
        HELPER,
        'src/app/api/consent/route.ts',
        'src/lib/email/sendEmail.ts',
        'src/lib/audit/AuditService.ts',
        'src/lib/waitingList/WaitlistApplicationService.ts',
        'src/lib/waitingList/store/noteRemoval.ts',
        'src/lib/monitoring/serverErrorSink.ts',
      ])
    );
  });

  it('should find no async call that nobody waits for', () => {
    expect(found.unfinished).toEqual([]);
  });

  it('should have no server listener on the event bus, or its emits would be unfinished work', () => {
    expect(found.listeners).toEqual([]);
  });

  it('should call after() in the helper only', () => {
    expect(found.afterImports).toEqual([HELPER]);
  });
});

describe('AFTER-RESPONSE-1 · the scan itself', () => {
  const check = (body: string) => {
    const main = '/virtual/main.ts';
    const sources: Record<string, string> = {
      [main]: `import { save as store } from './dep';\nimport { box } from './dep';\nexport async function f() {\n${body}\n}`,
      '/virtual/dep.ts':
        'export async function save(): Promise<void> {}\nexport const box = { save, tick(): void {} };\nexport const applicationEventBus = { async emit(): Promise<void> {}, on(): void {} };',
    };
    const host = ts.createCompilerHost(options);
    const { getSourceFile, fileExists, readFile } = host;
    host.getSourceFile = (f, v) =>
      sources[f] ? ts.createSourceFile(f, sources[f], v, true) : getSourceFile.call(host, f, v);
    host.fileExists = (f) => f in sources || fileExists.call(host, f);
    host.directoryExists = (d) => d === '/virtual' || ts.sys.directoryExists(d);
    host.readFile = (f) => sources[f] ?? readFile.call(host, f);
    const program = ts.createProgram([main], { ...options, plugins: undefined, types: [] }, host);
    const file = program.getSourceFile(main);
    return scan(file ? [file] : [], program.getTypeChecker(), '/virtual').unfinished.length;
  };

  it.each([
    ['a bare call through an aliased import', 'store();'],
    ['void', 'void store();'],
    ['a handled rejection', 'store().catch(() => undefined);'],
    ['a method', 'box.save();'],
    ['an async arrow run in place', '(async () => { await store(); })();'],
  ])('should catch %s', (_name, body) => {
    expect(check(body)).toBe(1);
  });

  it.each([
    ['an awaited call', 'await store();'],
    ['a returned call', 'return store();'],
    ['a plain call', 'box.tick();'],
  ])('should accept %s', (_name, body) => {
    expect(check(body)).toBe(0);
  });
});
