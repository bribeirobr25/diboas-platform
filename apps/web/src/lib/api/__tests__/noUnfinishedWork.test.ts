/**
 * AFTER-RESPONSE-1 · the source half (5.1045): server code never starts async work and walks away.
 *
 * The TypeScript checker reads every file reached from an API route, `instrumentation.ts` and
 * `middleware.ts`. It reports a statement that leaves a promise behind (also inside `&&`, `??`,
 * `?:`, `!`, a comma or a mapped list, with `void` or with `.catch(...)`), and an async function
 * given where nobody takes its promise (`forEach`, a timer). On Vercel such work can be frozen once
 * the answer is out: hand it to `runAfterResponse` instead.
 *
 * Blind spots: a promise stored in a variable and never used, a value typed `any`, and pages,
 * layouts and server actions, which are not read.
 */
import { readdirSync } from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import { beforeAll, describe, expect, it } from 'vitest';

const ROOT = path.resolve(__dirname, '../../../..');
const SRC = path.join(ROOT, 'src');
const HELPER = 'src/lib/api/runAfterResponse.ts';
const BUS = 'ApplicationEventBus';

/**
 * Two files may leave work unfinished, by the exact start of the statement:
 * - `internals.ts` loads the event bus and emits. Only browser files listen on the bus, so on the
 *   server an emit reaches nobody; the `listeners` test below fails if that changes. For the same
 *   reason a plain `emit(...)` on the bus is accepted everywhere.
 * - `Logger.ts` posts to a remote log only when NEXT_PUBLIC_LOGGING_ENDPOINT is set, and it is not.
 *   No test can see production's settings: whoever sets it must first keep that request alive.
 */
const ALLOWED: ReadonlyArray<{ file: string; starts: string }> = [
  {
    file: 'src/lib/waitingList/store/internals.ts',
    starts: "import('@/lib/events/ApplicationEventBus')",
  },
  { file: 'src/lib/monitoring/Logger.ts', starts: 'fetch(this.config.remoteEndpoint' },
];

function parseOptions(): ts.CompilerOptions {
  const file = path.join(ROOT, 'tsconfig.json');
  const { config } = ts.readConfigFile(file, ts.sys.readFile);
  const { options } = ts.parseJsonConfigFileContent(config, ts.sys, ROOT);
  return { ...options, incremental: false, noEmit: true };
}

const members = (type: ts.Type): ts.Type[] => (type.isUnion() ? type.types : [type]);

function isPromise(type: ts.Type): boolean {
  return members(type).some((member) => member.getProperty('then') !== undefined);
}

/** The parts of a statement that may each leave a promise behind. */
function partsOf(expression: ts.Expression): ts.Expression[] {
  if (
    ts.isParenthesizedExpression(expression) ||
    ts.isVoidExpression(expression) ||
    ts.isAsExpression(expression) ||
    ts.isNonNullExpression(expression)
  )
    return partsOf(expression.expression);
  if (ts.isPrefixUnaryExpression(expression)) return partsOf(expression.operand);
  if (ts.isConditionalExpression(expression))
    return [...partsOf(expression.whenTrue), ...partsOf(expression.whenFalse)];
  if (ts.isBinaryExpression(expression)) {
    const operator = expression.operatorToken.kind;
    const assigns =
      operator >= ts.SyntaxKind.FirstAssignment && operator <= ts.SyntaxKind.LastAssignment;
    return assigns ? [] : [...partsOf(expression.left), ...partsOf(expression.right)];
  }
  return ts.isAwaitExpression(expression) ? [] : [expression];
}

function scan(files: readonly ts.SourceFile[], checker: ts.TypeChecker, base: string) {
  const unfinished: string[] = [];
  const listeners: string[] = [];
  const afterCalls: string[] = [];

  const callsBus = (node: ts.Node, method: string): boolean =>
    ts.isCallExpression(node) &&
    ts.isPropertyAccessExpression(node.expression) &&
    node.expression.name.text === method &&
    checker.getTypeAtLocation(node.expression.expression).getSymbol()?.name === BUS;

  const leavesPromise = (part: ts.Expression): boolean => {
    if (callsBus(part, 'emit')) return false;
    const type = checker.getTypeAtLocation(part);
    const element = checker.isArrayType(type)
      ? checker.getTypeArguments(type as ts.TypeReference)[0]
      : null;
    return isPromise(type) || (element !== null && isPromise(element));
  };

  /** An async function given where the receiver takes no result. */
  const dropsResult = (argument: ts.Expression): boolean => {
    const expected = checker.getContextualType(argument);
    if (!expected) return false;
    const wanted = members(expected).flatMap((type) => type.getCallSignatures());
    return (
      wanted.length > 0 &&
      wanted.every((s) => (s.getReturnType().flags & ts.TypeFlags.Void) !== 0) &&
      checker
        .getTypeAtLocation(argument)
        .getCallSignatures()
        .some((s) => isPromise(s.getReturnType()))
    );
  };

  for (const file of files) {
    const name = path.relative(base, file.fileName);
    const report = (node: ts.Node) => {
      const text = node
        .getText(file)
        .replace(/\s+/g, ' ')
        .replace(/^void /, '');
      if (!ALLOWED.some((rule) => rule.file === name && text.startsWith(rule.starts)))
        unfinished.push(`${name}: ${text.slice(0, 80)}`);
    };
    const visit = (node: ts.Node): void => {
      if (ts.isExpressionStatement(node) && partsOf(node.expression).some(leavesPromise))
        report(node);
      if (ts.isCallExpression(node) || ts.isNewExpression(node))
        node.arguments?.filter(dropsResult).forEach(report);
      if (callsBus(node, 'on')) listeners.push(name);
      if (ts.isCallExpression(node)) {
        const target = checker
          .getResolvedSignature(node)
          ?.getDeclaration()
          ?.getSourceFile().fileName;
        if (target?.includes('/next/dist/server/after/')) afterCalls.push(name);
      }
      ts.forEachChild(node, visit);
    };
    visit(file);
  }
  return { unfinished, listeners, afterCalls };
}

/* Two programs in one go, so a busy machine gets the long limit for both. */
const LIMIT_MS = 180_000;

describe('AFTER-RESPONSE-1 · no unfinished work in server code', () => {
  let found: ReturnType<typeof scan>;
  let names: string[];

  beforeAll(() => {
    const routes = (readdirSync(path.join(SRC, 'app/api'), { recursive: true }) as string[])
      .filter((f) => /(^|\/)route\.tsx?$/.test(f))
      .map((f) => path.join(SRC, 'app/api', f));
    const program = ts.createProgram(
      [...routes, path.join(SRC, 'instrumentation.ts'), path.join(ROOT, 'middleware.ts')],
      parseOptions()
    );
    const files = program
      .getSourceFiles()
      .filter((f) => !f.isDeclarationFile && !f.fileName.includes('/node_modules/'))
      .filter((f) => f.fileName.startsWith(`${ROOT}/`));
    names = files.map((f) => path.relative(ROOT, f.fileName));
    found = scan(files, program.getTypeChecker(), ROOT);
  }, LIMIT_MS);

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

  it('should find no async work that nobody waits for', () => {
    expect(found.unfinished).toEqual([]);
  });

  it('should have no server listener on the event bus, or its emits would be unfinished work', () => {
    expect(found.listeners).toEqual([]);
  });

  it('should call after() in the helper only', () => {
    expect(found.afterCalls).toEqual([HELPER]);
  });
});

describe('AFTER-RESPONSE-1 · the scan itself', () => {
  const CAUGHT: Record<string, string> = {
    'a bare call through an aliased import': 'store();',
    void: 'void store();',
    'a handled rejection': 'store().catch(() => undefined);',
    'a method': 'box.save();',
    'an optional method': 'maybe?.save();',
    'an optional method with .catch()': 'maybe?.save().catch(() => undefined);',
    'a condition with &&': 'ok && store();',
    'a condition with && and void': 'ok && void store();',
    'a fallback with ??': 'nothing ?? store();',
    'one side of a ternary': 'ok ? store() : undefined;',
    'a comma': 'box.tick(), store();',
    'a negation': '!store();',
    'a cast': '(store() as unknown);',
    'an unawaited list': 'Promise.all([store(), store()]);',
    'a mapped list': 'ids.map((id) => store(id));',
    'an async forEach': 'ids.forEach(async (id) => { await store(id); });',
    'a forEach that returns the promise': 'ids.forEach((id) => store(id));',
    'a function given by name': 'ids.forEach(store);',
    'a timer': 'setTimeout(() => store(), 0);',
    'an async function run in place': '(async () => { await store(); })();',
    'a chain after an emit': 'bus.emit().then(() => store());',
  };
  const ACCEPTED: Record<string, string> = {
    'an awaited call': 'await store();',
    'an awaited list': 'await Promise.all(ids.map((id) => store(id)));',
    'an awaited condition': 'ok && (await store());',
    'a returned call': 'return store();',
    'a plain call': 'box.tick();',
    'a plain callback': 'ids.forEach(() => box.tick());',
    'a plain emit': 'bus.emit();',
  };
  let hits: { unfinished: Set<string>; listeners: number; afterCalls: number };

  beforeAll(() => {
    const cases = Object.entries({ ...CAUGHT, ...ACCEPTED });
    const sources: Record<string, string> = {
      '/virtual/dep.ts': `
        export async function save(_id?: number): Promise<void> {}
        export const box = { save, tick(): void {} };
        export const maybe: typeof box | undefined = Math.random() > 1 ? box : undefined;
        export const nothing: undefined | null = Math.random() > 1 ? null : undefined;
        export class ${BUS} { async emit(): Promise<void> {} on(_f: () => void): void {} }
        export const applicationEventBus = new ${BUS}();`,
      '/virtual/other.ts': `
        import * as server from 'next/server';
        import { applicationEventBus as renamed, box } from './dep';
        export function g() { renamed.on(() => box.tick()); server.after(() => box.tick()); }`,
    };
    cases.forEach(([, code], n) => {
      sources[`/virtual/case${n}.ts`] = `
        import { save as store, applicationEventBus as bus, box, maybe, nothing } from './dep';
        export async function f(ok: boolean, ids: number[]) { ${code} }
        export const used = [store, bus, box, maybe, nothing];`;
    });
    const options = {
      ...parseOptions(),
      types: ['node'],
      typeRoots: [path.join(ROOT, 'node_modules/@types')],
    };
    const host = ts.createCompilerHost(options);
    const { getSourceFile, fileExists, readFile } = host;
    host.getSourceFile = (f, v) =>
      f in sources ? ts.createSourceFile(f, sources[f], v, true) : getSourceFile.call(host, f, v);
    host.fileExists = (f) => f in sources || fileExists.call(host, f);
    host.readFile = (f) => sources[f] ?? readFile.call(host, f);
    host.directoryExists = (d) => d === '/virtual' || ts.sys.directoryExists(d);
    host.resolveModuleNameLiterals = (literals, from) =>
      literals.map(({ text }) => {
        if (text === './dep')
          return { resolvedModule: { resolvedFileName: '/virtual/dep.ts', extension: '.ts' } };
        const origin = from.startsWith('/virtual/') ? path.join(SRC, 'middleware.ts') : from;
        return ts.resolveModuleName(text, origin, options, ts.sys);
      });
    const program = ts.createProgram(Object.keys(sources), options, host);
    const files = Object.keys(sources).map((f) => program.getSourceFile(f)!);
    const result = scan(files, program.getTypeChecker(), '/virtual');
    hits = {
      unfinished: new Set(
        result.unfinished.map((line) => cases[Number(/^case(\d+)/.exec(line)?.[1])]?.[0] ?? line)
      ),
      listeners: result.listeners.length,
      afterCalls: result.afterCalls.length,
    };
  }, LIMIT_MS);

  it('should catch every way to leave a promise behind, and nothing else', () => {
    expect([...hits.unfinished].sort()).toEqual(Object.keys(CAUGHT).sort());
  });

  it('should see a renamed listener and an after() from a namespace import', () => {
    expect(hits).toMatchObject({ listeners: 1, afterCalls: 1 });
  });
});
