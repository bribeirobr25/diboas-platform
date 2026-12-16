/**
 * Register 5.1127 · plan P19 B2 — the home page's hidden sections stay hidden, and nothing links
 * to them (founder 2026-12-15, DR-2026-12-16-site-header-home-footer-founder-decisions).
 *
 * 1. The switch reads "off" for both sections.
 * 2. Both home layouts render each section only through the switch, written exactly as
 *    `{HOME_SECTIONS.<flag> ? ( … ) : null}`: no negated or derived form, and every JSX use of a
 *    component bound to the fees or waitlist sections (under any local name, static or dynamic
 *    import) and every occurrence of their section ids sits inside its block.
 * 3. While the waitlist is off, nothing links to the home waitlist: no `#waitlist` hash that is
 *    not the business page's, in any spelling the scan can see (plain, after a locale, built
 *    with `+`, a template or a `${'waitlist'}` part), across code, catalogues and public files.
 *    Comments are stripped; test-only paths are excluded by path, never by content.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { stripComments } from '@diboas/test-support';
import { describe, expect, it } from 'vitest';
import { HOME_SECTIONS } from '../homeSections';

const REPO = join(__dirname, '../../../../..');
const SRC = join(REPO, 'apps/web/src');
const LAYOUTS = ['components/Pages/LandingEuSpine.tsx', 'components/Pages/LandingPtBR.tsx'];

type Flag = keyof typeof HOME_SECTIONS;
/** What each switch hides: the components (by import name or module path) and the section ids. */
const HIDDEN: Record<Flag, { components: RegExp; ids: readonly string[] }> = {
  fees: {
    components: /\b(FeeTable|ComparisonTable)\b/,
    ids: ['fees-section-b2c', 'comparison-section-b2c'],
  },
  waitlist: {
    components: /\b(WaitlistSection|WaitingList\w*)\b/,
    ids: ['waitlist-section-b2c'],
  },
};

/** Local binding -> imported name and module, for static and `nextDynamic(() => import())` imports. */
function bindings(source: string): Array<{ local: string; imported: string; from: string }> {
  const out: Array<{ local: string; imported: string; from: string }> = [];
  for (const m of source.matchAll(
    /const\s+(\w+)\s*=\s*(?:nextDynamic|dynamic)\(\s*\(\)\s*=>\s*import\(\s*['"]([^'"]+)['"]\s*\)(?:\.then\([^)]*=>\s*\(\{\s*default:\s*m\.(\w+))?/g
  )) {
    out.push({ local: m[1]!, imported: m[3] ?? m[1]!, from: m[2]! });
  }
  for (const m of source.matchAll(/import\s+(\w+)\s+from\s+['"]([^'"]+)['"]/g)) {
    out.push({ local: m[1]!, imported: m[1]!, from: m[2]! });
  }
  for (const m of source.matchAll(/import\s*(?:type\s*)?\{([^}]*)\}\s*from\s*['"]([^'"]+)['"]/g)) {
    for (const part of m[1]!.split(',')) {
      const [imported, local] = part.trim().split(/\s+as\s+/);
      if (imported)
        out.push({ local: (local ?? imported).trim(), imported: imported.trim(), from: m[2]! });
    }
  }
  return out;
}

/** Every `{HOME_SECTIONS.<flag> ? ( … ) : null}` block, by flag, with its exact span. */
function gatedBlocks(source: string): Array<{ flag: string; start: number; end: number }> {
  const blocks: Array<{ flag: string; start: number; end: number }> = [];
  for (const m of source.matchAll(/\{\s*HOME_SECTIONS\.(\w+)\s*\?\s*\(/g)) {
    let depth = 1;
    let i = m.index! + m[0].length;
    for (; i < source.length && depth > 0; i += 1) {
      if (source[i] === '(') depth += 1;
      else if (source[i] === ')') depth -= 1;
    }
    const tail = /^\s*:\s*null\s*\}/.exec(source.slice(i));
    if (tail) blocks.push({ flag: m[1]!, start: m.index!, end: i + tail[0].length });
  }
  return blocks;
}

function positions(source: string, needle: RegExp): number[] {
  return [...source.matchAll(needle)].map((m) => m.index!);
}

describe('the home page sections the founder hid (P19 B2)', () => {
  it('should switch the fees and waitlist sections off', () => {
    expect(HOME_SECTIONS).toEqual({ fees: false, waitlist: false });
  });

  it.each(LAYOUTS)('should render the hidden sections only through the switch in %s', (file) => {
    const source = stripComments(readFileSync(join(SRC, file), 'utf8'));
    const blocks = gatedBlocks(source);
    expect(blocks.map((b) => b.flag).sort()).toEqual(['fees', 'waitlist']);
    // The import plus the two blocks: no negated, aliased or derived use of the switch.
    expect(positions(source, /\bHOME_SECTIONS\b/g)).toHaveLength(3);

    const bound = bindings(source);
    for (const [flag, hidden] of Object.entries(HIDDEN) as Array<[Flag, (typeof HIDDEN)[Flag]]>) {
      const block = blocks.find((b) => b.flag === flag)!;
      const inside = (at: number) => at >= block.start && at < block.end;
      const locals = bound
        .filter((b) => hidden.components.test(b.imported) || hidden.components.test(b.from))
        .map((b) => b.local);
      // The detector found what it guards (a broken extractor cannot pass by finding nothing).
      expect(locals.length, `${file} ${flag}: bindings`).toBeGreaterThan(0);
      for (const local of locals) {
        const uses = positions(source, new RegExp(`<${local}\\b`, 'g'));
        expect(uses.length, `${file} <${local}>`).toBeGreaterThan(0);
        expect(
          uses.filter((at) => !inside(at)),
          `${file} <${local}> outside the switch`
        ).toEqual([]);
      }
      for (const id of hidden.ids) {
        const at = positions(source, new RegExp(id, 'g'));
        expect(at.length, `${file} ${id}`).toBeGreaterThan(0);
        expect(
          at.filter((p) => !inside(p)),
          `${file} ${id} outside the switch`
        ).toEqual([]);
      }
    }
  });

  describe('no link to the home waitlist while it is hidden', () => {
    const ROOTS = [
      'apps/web/src',
      'apps/web/public',
      'apps/web/next.config.js',
      'packages/i18n/translations',
      'packages/ui/src',
      'packages/email/src',
    ];
    const CODE = /\.(ts|tsx|js|mjs|cjs)$/;
    const READ = /\.(ts|tsx|js|mjs|cjs|json|txt|html|md)$/;
    /** Test-only paths, excluded by path. */
    const TEST_ONLY = /(^|\/)(__tests__|test|fixtures)\/|\.(test|spec|stories)\.[cm]?[jt]sx?$/;
    /** A hash on the waitlist, in the spellings code and copy use. */
    const HASH = /#\s*(?:['"`]\s*\+\s*['"`])?\s*(?:\$\{\s*['"`])?waitlist\b/gi;
    /** The business page's own form keeps its in-page anchor. */
    const BUSINESS_FILES = new Set(['apps/web/src/config/landing-b2b.ts']);

    function files(path: string): string[] {
      const abs = join(REPO, path);
      if (!statSync(abs).isDirectory()) return [path];
      return readdirSync(abs).flatMap((name) =>
        name === 'node_modules' || name.startsWith('.') ? [] : files(`${path}/${name}`)
      );
    }

    /** True when what precedes the hash names the business page (`/business`, ROUTES.BUSINESS). */
    function isBusiness(before: string): boolean {
      return /business$/i.test(before.replace(/[\s'"`+}]+$/, ''));
    }

    function offenders(rel: string, text: string): string[] {
      if (BUSINESS_FILES.has(rel)) return [];
      return [...text.matchAll(HASH)]
        .filter((m) => !isBusiness(text.slice(Math.max(0, m.index! - 60), m.index!)))
        .map((m) => `${rel}: …${text.slice(Math.max(0, m.index! - 30), m.index! + m[0].length)}`);
    }

    it('should find none in the code, catalogues and public files', () => {
      const scanned = ROOTS.flatMap(files).filter((f) => READ.test(f) && !TEST_ONLY.test(f));
      expect(scanned.length).toBeGreaterThan(500);
      const found = scanned.flatMap((rel) => {
        const raw = readFileSync(join(REPO, rel), 'utf8');
        // Stripping comments can only remove a match, never add one: a file that never says
        // "waitlist" cannot offend, so only the files that do are parsed (the scan stays fast
        // under coverage instrumentation).
        if (!/waitlist/i.test(raw)) return [];
        return offenders(rel, CODE.test(rel) ? stripComments(raw) : raw);
      });
      expect(HOME_SECTIONS.waitlist).toBe(false);
      expect(found).toEqual([]);
    });

    it.each([
      ["'/#waitlist'", 1],
      ["'/en#waitlist'", 1],
      ["'/en/#waitlist?from=learn'", 1],
      ['`/${locale}#waitlist`', 1],
      ['`${ROUTES.HOME}#waitlist`', 1],
      ["ROUTES.HOME + '#' + 'waitlist'", 1],
      ['`/#${"waitlist"}`', 1],
      ['"href": "/#waitlist"', 1],
      ["'/business#waitlist'", 0],
      ['`${ROUTES.BUSINESS}#waitlist`', 0],
      ["ROUTES.BUSINESS + '#waitlist'", 0],
    ] as const)('should flag %s %i time(s)', (snippet, count) => {
      expect(offenders('apps/web/src/example.ts', `const x = ${snippet};`)).toHaveLength(count);
    });
  });
});
