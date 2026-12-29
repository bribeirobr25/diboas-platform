/** What browser code reaches, followed import by import, for tests that keep a module on the server. */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { runtimeImports } from '@diboas/test-support';

export const SRC = path.resolve(__dirname, '..');
export const PACKAGES = path.resolve(SRC, '../../../packages');
/** Next sends this file to every visitor; it carries no 'use client'. */
export const BROWSER_ENTRY = path.join(SRC, 'instrumentation-client.ts');

function resolve(from: string, spec: string): string | undefined {
  const base = spec.startsWith('@/')
    ? path.join(SRC, spec.slice(2))
    : spec.startsWith('.')
      ? path.resolve(path.dirname(from), spec)
      : /^@diboas\//.test(spec)
        ? path.join(PACKAGES, spec.slice(8).replace(/^([^/]+)/, '$1/src'))
        : undefined;
  if (!base) return undefined;
  const bare = base.replace(/\.[cm]?jsx?$/, '');
  return [
    `${bare}.ts`,
    `${bare}.tsx`,
    `${base}.js`,
    `${base}.ts`,
    `${base}.tsx`,
    `${base}/index.ts`,
    `${base}/index.tsx`,
    base,
  ].find((f) => existsSync(f) && statSync(f).isFile());
}

/** Every way from a 'use client' file to a module that must stay on the server, as a readable path. */
export function leaks(
  files: string[],
  read: (file: string) => string,
  forbidden: (spec: string, file: string | undefined) => boolean
): string[] {
  const from = new Map<string, string | null>();
  for (const f of files)
    if (f === BROWSER_ENTRY || /^\s*['"]use client['"]/m.test(read(f))) from.set(f, null);
  const roots = from.size;
  const found: string[] = [];
  for (const f of from.keys()) {
    // A server action stays on the server; the browser gets a reference to it.
    if (f.endsWith('.json') || /^\s*['"]use server['"]/m.test(read(f))) continue;
    for (const spec of runtimeImports(read(f), f)) {
      const next = resolve(f, spec);
      if (forbidden(spec, next)) {
        const way = [spec];
        for (let at: string | null | undefined = f; at; at = from.get(at))
          way.unshift(path.relative(SRC, at));
        found.push(way.join(' > '));
      }
      if (next && !from.has(next)) from.set(next, f);
    }
  }
  if (roots === 0) throw new Error('no client file found: the scan is broken');
  return found;
}

/** Every source file of the website, without tests and stories. */
export const sourceFiles = readdirSync(SRC, { recursive: true, encoding: 'utf8' })
  .filter((f) => /\.tsx?$/.test(f) && !/__tests__|\.(test|stories)\./.test(f))
  .map((f) => path.join(SRC, f));

export const readSource = (file: string) => readFileSync(file, 'utf8');
