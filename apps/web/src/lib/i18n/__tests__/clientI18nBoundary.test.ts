/**
 * Gate I18N-CLIENT-1: no browser code reaches `@diboas/i18n` or `@diboas/i18n/server`.
 *
 * Both load catalogues, so one such import puts every translation file of the site (42 x 4) into the browser build. It
 * happened until 2026-12-24: 239 files and 5,236 KB instead of 71 and 3,409. Browser code takes the language list from
 * `@diboas/i18n/config` and texts from `@diboas/i18n/client`.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { runtimeImports } from '@diboas/test-support';

const SRC = path.resolve(__dirname, '../../..');
const SERVER = new Set(['@diboas/i18n', '@diboas/i18n/server']);
/** Next sends this file to every visitor; it carries no 'use client'. */
const BROWSER_ENTRY = path.join(SRC, 'instrumentation-client.ts');
const PACKAGES = path.resolve(SRC, '../../../packages');
/** Files that load catalogues, however they are reached. */
const isCatalogue = (f: string) =>
  /packages\/i18n\/(translations\/|src\/(server|index|utils|translations-map)\.ts$)/.test(f);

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

/** Every way from a 'use client' file to a server module, as a readable path. */
export function leaks(files: string[], read: (file: string) => string): string[] {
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
      if (SERVER.has(spec) || (next && isCatalogue(next))) {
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

const files = readdirSync(SRC, { recursive: true, encoding: 'utf8' })
  .filter((f) => /\.tsx?$/.test(f) && !/__tests__|\.(test|stories)\./.test(f))
  .map((f) => path.join(SRC, f));

describe('browser code and the i18n server module', () => {
  it('should never meet (the way is printed when they do)', () => {
    expect(leaks(files, (f) => readFileSync(f, 'utf8'))).toEqual([]);
  });

  it('should see a direct import, one through an index file and a dynamic one, but not a type', () => {
    const link = path.join(SRC, 'components/UI/LocaleLink.tsx');
    const helper = path.join(SRC, 'lib/tools/index.ts');
    const scan = (client: string, other = '') =>
      leaks([link], (f) => (f === link ? `'use client';\n${client}` : f === helper ? other : ''));
    expect(scan("import { SUPPORTED_LOCALES } from '@diboas/i18n/server';")).toHaveLength(1);
    expect(scan("const m = await import('@diboas/i18n');")).toHaveLength(1);
    expect(
      scan("import { x } from '@/lib/tools';", "export { y } from '@diboas/i18n/server';")
    ).toEqual(['components/UI/LocaleLink.tsx > lib/tools/index.ts > @diboas/i18n/server']);
    expect(scan("import type { SupportedLocale } from '@diboas/i18n/server';")).toEqual([]);
    expect(scan("import { type SupportedLocale } from '@diboas/i18n/server';")).toEqual([]);
    expect(scan("import { SUPPORTED_LOCALES } from '@diboas/i18n/config';")).toEqual([]);
  });

  it('should read every spelling, and no comment', () => {
    const link = path.join(SRC, 'components/UI/LocaleLink.tsx');
    const scan = (code: string) =>
      leaks([link], (f) => (f === link ? `'use client';\n${code}` : '')).length;
    for (const code of [
      "import {\n  // the site's languages; all four\n  SUPPORTED_LOCALES,\n} from '@diboas/i18n/server';",
      "import { type A, b } from '@diboas/i18n/server';",
      "export * from '@diboas/i18n';",
      "import '@diboas/i18n/server';",
      "import(/* webpackChunkName: 'x' */ '@diboas/i18n/server');",
      'import(`@diboas/i18n/server`);',
      "require('@diboas/i18n/server');",
      "import{X}from'@diboas/i18n/server';",
      "import { x } from '../../../../../packages/i18n/src/server';",
      "import en from '../../../../../packages/i18n/translations/en/stories.json';",
    ])
      expect(scan(code), code).toBe(1);
    for (const code of [
      "// import { x } from '@diboas/i18n/server';",
      "/** Not `import x from '@diboas/i18n/server'`. */",
      "export enum E { A }\nimport type { L } from '@diboas/i18n/server';",
      "type S = typeof import('@diboas/i18n/server');",
    ])
      expect(scan(code), code).toBe(0);
  });

  it('should start at the browser entry file too, which has no directive', () => {
    expect(files).toContain(BROWSER_ENTRY);
    expect(
      leaks([BROWSER_ENTRY], (f) => (f === BROWSER_ENTRY ? "import '@diboas/i18n/server';" : ''))
    ).toHaveLength(1);
  });

  it('should follow the workspace packages', () => {
    const link = path.join(SRC, 'components/UI/LocaleLink.tsx');
    const ui = path.join(PACKAGES, 'ui/src/index.ts');
    const read = (f: string) =>
      f === link
        ? "'use client';\nimport { x } from '@diboas/ui';"
        : f === ui
          ? "export * from '@diboas/i18n/server';"
          : '';
    expect(leaks([link], read)).toHaveLength(1);
  });
});
