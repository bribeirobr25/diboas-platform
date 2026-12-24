/**
 * Gate I18N-CLIENT-1: no browser code reaches `@diboas/i18n` or `@diboas/i18n/server`.
 *
 * Both load catalogues, so one such import puts every translation file of the site (42 x 4) into the browser build. It
 * happened until 2026-12-24: 239 files and 5,236 KB instead of 71 and 3,419. Browser code takes the language list from
 * `@diboas/i18n/config` and texts from `@diboas/i18n/client`.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const SRC = path.resolve(__dirname, '../../..');
const SERVER = new Set(['@diboas/i18n', '@diboas/i18n/server']);
const SPECIFIER =
  /(?:import|export)\s+(?!type\b)([^;'"]*?)from\s*['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]|import\s+['"]([^'"]+)['"]/g;

/** What a file loads when it runs: type-only imports are left out. */
export function runtimeImports(source: string): string[] {
  return [...source.matchAll(SPECIFIER)].flatMap(([, names = '', from, dynamic, bare]) => {
    const list = /^\{([^}]*)\}\s*$/
      .exec(names.trim())?.[1]
      .split(',')
      .filter((n) => n.trim());
    if (list?.length && list.every((n) => /^\s*type\s/.test(n))) return [];
    return [from ?? dynamic ?? bare];
  });
}

function resolve(from: string, spec: string): string | undefined {
  const base = spec.startsWith('@/')
    ? path.join(SRC, spec.slice(2))
    : spec.startsWith('.')
      ? path.resolve(path.dirname(from), spec)
      : undefined;
  if (!base) return undefined;
  return [`${base}.ts`, `${base}.tsx`, `${base}/index.ts`, `${base}/index.tsx`, base].find(
    (f) => existsSync(f) && statSync(f).isFile()
  );
}

/** Every way from a 'use client' file to a server module, as a readable path. */
export function leaks(files: string[], read: (file: string) => string): string[] {
  const from = new Map<string, string | null>();
  for (const f of files) if (/^\s*['"]use client['"]/m.test(read(f))) from.set(f, null);
  const roots = from.size;
  const found: string[] = [];
  for (const f of from.keys())
    for (const spec of runtimeImports(read(f))) {
      if (SERVER.has(spec)) {
        const way = [spec];
        for (let at: string | null | undefined = f; at; at = from.get(at))
          way.unshift(path.relative(SRC, at));
        found.push(way.join(' > '));
      }
      const next = resolve(f, spec);
      if (next && !from.has(next)) from.set(next, f);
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
});
