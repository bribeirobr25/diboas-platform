/**
 * Register 5.1127 · plan P19 B2 — the home page's hidden sections stay hidden, and nothing links
 * to them (founder 2026-12-15, DR-2026-12-16-site-header-home-footer-founder-decisions).
 *
 * 1. The switch reads "off" for both sections.
 * 2. Both home layouts render each section only through the switch: the section ids appear in
 *    the source only inside a `HOME_SECTIONS.<name> ? (...) : null` block.
 * 3. While the waitlist is off, no source file (tests excluded by path) links to the home
 *    waitlist: not "/#waitlist", not a bare "#waitlist" on a home page, and no lesson default.
 *    The business page's "/business#waitlist" and its own "#waitlist" stay.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { stripComments } from '@diboas/test-support';
import { describe, expect, it } from 'vitest';
import { HOME_SECTIONS } from '../homeSections';

const SRC = join(__dirname, '../..');
const LAYOUTS = ['components/Pages/LandingEuSpine.tsx', 'components/Pages/LandingPtBR.tsx'];
/** The business page's own form keeps its in-page anchor. */
const BUSINESS_FILES = new Set(['config/landing-b2b.ts']);

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) {
      return name === '__tests__' || name === 'node_modules' ? [] : sourceFiles(path);
    }
    return /\.(ts|tsx)$/.test(name) && !/\.(test|spec|stories)\.tsx?$/.test(name) ? [path] : [];
  });
}

/** The text of every `HOME_SECTIONS.<flag> ? (` block, matched to its `) : null`. */
function gatedBlocks(source: string, flag: string): string[] {
  const blocks: string[] = [];
  const open = `HOME_SECTIONS.${flag} ? (`;
  for (let i = source.indexOf(open); i !== -1; i = source.indexOf(open, i + 1)) {
    const end = source.indexOf(') : null', i);
    if (end !== -1) blocks.push(source.slice(i, end));
  }
  return blocks;
}

describe('the home page sections the founder hid (P19 B2)', () => {
  it('should switch the fees and waitlist sections off', () => {
    expect(HOME_SECTIONS).toEqual({ fees: false, waitlist: false });
  });

  it.each(LAYOUTS)(
    'should render the fees and waitlist ids only through the switch in %s',
    (file) => {
      const source = stripComments(readFileSync(join(SRC, file), 'utf8'));
      const cases = [
        ['fees', ['fees-section-b2c', 'comparison-section-b2c', '<FeeTable', '<ComparisonTable']],
        ['waitlist', ['waitlist-section-b2c', '<WaitlistSection']],
      ] as const;
      for (const [flag, markers] of cases) {
        const blocks = gatedBlocks(source, flag);
        expect(blocks, `${file} ${flag}`).toHaveLength(1);
        for (const marker of markers) {
          const everywhere = source.split(marker).length - 1;
          expect(everywhere, `${file} ${marker}`).toBeGreaterThan(0);
          // every occurrence sits inside the switched block
          expect(blocks[0]!.split(marker).length - 1, `${file} ${marker}`).toBe(everywhere);
        }
      }
    }
  );

  it('should leave no link to the home waitlist while it is hidden', () => {
    const offenders: string[] = [];
    for (const path of sourceFiles(SRC)) {
      const rel = relative(SRC, path).split(sep).join('/');
      const source = stripComments(readFileSync(path, 'utf8'));
      if (/['"`]\/#waitlist['"`]/.test(source)) offenders.push(`${rel}: "/#waitlist"`);
      if (!BUSINESS_FILES.has(rel) && /['"`]#waitlist['"`]/.test(source)) {
        offenders.push(`${rel}: "#waitlist"`);
      }
    }
    expect(HOME_SECTIONS.waitlist).toBe(false);
    expect(offenders).toEqual([]);
  });
});
