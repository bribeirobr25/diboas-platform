/**
 * DARK-1 (source) and STATUS-TEXT-1 (source) · plan P15 B1a, registers 5.1073 and 5.1072(c).
 *
 * The website has no dark theme (P15 D2; Brand canon 10 §5 "Functional mode" is not designed or
 * built here), yet OS-dark rules recoloured parts of pages that stay white: the legal text fell to
 * 1.42:1 and the footer language switcher flipped on every route. So no CSS under apps/web/src may
 * follow `prefers-color-scheme: dark`, Tailwind's `dark:` must follow a selector (never the OS),
 * and the page declares `color-scheme: only light`. Status colours (`--theme-status-*`) are for
 * borders and rings; text uses the accessible tokens, which the dark-section block redefines.
 * The rendered half of both gates is tests/e2e/darkMode.spec.ts.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { stripComments } from '@diboas/test-support';

const WEB = resolve(__dirname, '../../..');

function cssFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === 'node_modules' ? [] : cssFiles(path);
    return name.endsWith('.css') ? [path] : [];
  });
}

const files = cssFiles(join(WEB, 'src')).map((file) => ({
  file: relative(WEB, file),
  text: stripComments(readFileSync(file, 'utf8'), file),
}));

describe('no OS-driven dark mode on the website (DARK-1, 5.1073)', () => {
  it('should read the website stylesheets when scanning (the scan is not blind)', () => {
    expect(files.length).toBeGreaterThan(80);
    expect(files.some((f) => f.file === 'src/styles/design-tokens.css')).toBe(true);
  });

  it('should have no prefers-color-scheme media in any stylesheet when the site is light only', () => {
    // Any form (": dark", "not (…: light)", any case) is a scheme switch the site does not have.
    // Comments are stripped by the TypeScript-based reader, which would read a `url(https://…)`
    // as starting a comment; no such url sits on a line with a media query today.
    const offenders = files.filter((f) => /prefers-color-scheme/i.test(f.text)).map((f) => f.file);
    expect(offenders).toEqual([]);
  });

  it('should read no OS colour-scheme preference in script when the site is light only (matchMedia, <source media>, <style>)', () => {
    const scripts = (dir: string): string[] =>
      readdirSync(dir).flatMap((name) => {
        const path = join(dir, name);
        if (statSync(path).isDirectory()) return name === '__tests__' ? [] : scripts(path);
        return /\.(ts|tsx)$/.test(name) && !/\.(test|stories)\.tsx?$/.test(name) ? [path] : [];
      });
    const offenders = scripts(join(WEB, 'src')).filter((file) => {
      const raw = readFileSync(file, 'utf8');
      return (
        /prefers-color-scheme/i.test(raw) && /prefers-color-scheme/i.test(stripComments(raw, file))
      );
    });
    expect(offenders.map((f) => relative(WEB, f))).toEqual([]);
  });

  it('should make Tailwind dark: classes follow a selector when one is ever used', () => {
    const config = stripComments(
      readFileSync(join(WEB, 'tailwind.config.ts'), 'utf8'),
      'tailwind.config.ts'
    );
    expect(config).toMatch(/darkMode:\s*['"]selector['"]/);
  });

  it('should declare color-scheme: only light on the root and in the viewport metadata when served', () => {
    const globals = files.find((f) => f.file === 'src/app/globals.css')!.text;
    expect(globals).toMatch(/color-scheme:\s*only light/);
    const layout = stripComments(
      readFileSync(join(WEB, 'src/app/layout.tsx'), 'utf8'),
      'src/app/layout.tsx'
    );
    expect(layout).toMatch(/colorScheme:\s*['"]only light['"]/);
    expect(layout).not.toMatch(/prefers-color-scheme:\s*dark/);
  });
});

describe('status colours never colour text (STATUS-TEXT-1, 5.1072(c))', () => {
  it('should use no --theme-status-* token as a text colour when styling text', () => {
    const offenders = files.flatMap((f) =>
      [...f.text.matchAll(/(?<![-\w])color\s*:\s*var\(\s*--theme-status-[\w-]+/g)].map(
        (m) => `${f.file}: ${m[0]}`
      )
    );
    expect(offenders).toEqual([]);
  });

  it('should redefine the accessible status text tokens when inside a dark section', () => {
    const tokens = files.find((f) => f.file === 'src/styles/design-tokens.css')!.text;
    const dark = /\[data-theme='dark'\]\s*\{([^}]*)\}/.exec(tokens)?.[1] ?? '';
    for (const token of [
      '--text-error-accessible',
      '--text-success-accessible',
      '--text-warning-accessible',
    ])
      expect(dark, `${token} in the dark-section block`).toMatch(new RegExp(`${token}\\s*:`));
  });
});
