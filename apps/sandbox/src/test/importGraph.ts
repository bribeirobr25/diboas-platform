import { dirname, join, normalize } from 'node:path';

/**
 * Module-import reading shared by the source guards `CI-N3` and `PRU-1`.
 *
 * ⛑ ONE PARSER, EVERY SPELLING IT CAN RESOLVE (R4-7 / R4-8, independent review 2026-10-16).
 * `PRU-1` matched FX modules by substring against the `@/` alias only, so
 * `lib/goalValue.ts` importing `./networkFee` passed; `CI-N3` had already
 * learned that lesson for relative imports, in its own copy. Both now read
 * imports here, through the TypeScript parser: static imports, re-exports,
 * `import()`, `require()` and `import x = require()`, alias `@/` or relative,
 * with or without a written `.js`/`.ts` extension. Type-only imports carry no
 * runtime capability and are excluded. SCOPE LIMIT (stated): a computed path
 * (`import(\`${base}/ledgerClient\`)`) is read by its static head only, and a
 * package specifier (`@diboas/…`) is outside the app and not followed.
 */
export { runtimeImports } from '@diboas/test-support';

/**
 * The `src/`-relative module a specifier names, WITHOUT an extension — or null
 * for a package import. Independent of whether the file exists, so a guard can
 * fail closed on a spelling it cannot resolve.
 */
export function moduleBase(fromRel: string, spec: string): string | null {
  /* ⛑ A written extension is the same module (R4 correction): under `moduleResolution: bundler`,
     `@/lib/ledgerClient.js` resolves to `ledgerClient.ts`, and it used to resolve to nothing. */
  const bare = spec.replace(/\.(?:[cm]?js|jsx|tsx?)$/, '');
  if (bare.startsWith('@/')) return normalize(bare.slice(2));
  if (bare.startsWith('.')) return normalize(join(dirname(fromRel), bare));
  return null;
}

/** The existing `src/`-relative source file a specifier resolves to, or null. */
export function resolveModule(
  fromRel: string,
  spec: string,
  exists: (rel: string) => boolean
): string | null {
  const base = moduleBase(fromRel, spec);
  if (base === null) return null;
  for (const c of [base, `${base}.ts`, `${base}.tsx`, `${base}/index.ts`, `${base}/index.tsx`])
    if (/\.tsx?$/.test(c) && exists(c)) return c;
  return null;
}
