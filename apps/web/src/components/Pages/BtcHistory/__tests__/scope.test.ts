/**
 * Gate BTC-SCOPE-1 (plan P18, D-A6): btc-history's styles cannot reach any other diBoaS page. Every selector of the
 * page's stylesheet starts with the CSS module's `.root` (a class only this page renders), no rule targets the
 * document (`html`, `body`, `:root`) or a sibling of the page root, and no font, import, registered property, cascade
 * layer or global keyframes name is declared; the generator's own rules are checked too.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import postcss from 'postcss';
import { describe, expect, it } from 'vitest';
import { scopeCss, scopeSelector } from '../../../../../scripts/btc-history/scope-css.mjs';

const MODULE = path.resolve(__dirname, '../BtcHistory.module.css');

function unscopedSelectors(css: string): string[] {
  const bad: string[] = [];
  const root = postcss.parse(css);
  root.walkAtRules((at) => {
    // Global by nature: a font, an import, a registered property or a cascade layer; a global keyframes name.
    if (['font-face', 'import', 'property', 'layer'].includes(at.name)) bad.push(`@${at.name}`);
    if (/keyframes$/.test(at.name) && /:global/.test(at.params))
      bad.push(`@${at.name} ${at.params}`);
  });
  root.walkRules((rule) => {
    if (rule.parent?.type === 'atrule' && /keyframes$/.test((rule.parent as postcss.AtRule).name))
      return;
    for (const sel of rule.selectors) {
      // `.root` must be followed by a descendant/child step or a pseudo of itself, never a sibling combinator that
      // reaches past the page (`.root ~ :global(footer)`).
      if (!/^\.root(?![\w-])/.test(sel.trim()) || /^\.root\s*[~+]/.test(sel.trim())) bad.push(sel);
      else if (/(^|[\s>+~(,])(html|body)(?![\w-])|:root\b/.test(sel)) bad.push(sel);
    }
  });
  return bad;
}

describe('BTC-SCOPE-1 · the page stylesheet stays on the page', () => {
  const css = readFileSync(MODULE, 'utf8');

  it('should start every selector with .root and load no font or import', () => {
    expect(postcss.parse(css).nodes.length).toBeGreaterThan(300);
    expect(unscopedSelectors(css)).toEqual([]);
  });

  it('should catch an unscoped rule, a document rule and a font (detector self-test)', () => {
    expect(unscopedSelectors('.cinema-toolbar{color:red}')).toEqual(['.cinema-toolbar']);
    expect(unscopedSelectors('.root body{margin:0}')).toEqual(['.root body']);
    expect(unscopedSelectors('.root :global(html) a{x:y}')).toEqual(['.root :global(html) a']);
    expect(unscopedSelectors('@font-face{font-family:x}')).toEqual(['@font-face']);
    expect(unscopedSelectors('.rooted{x:y}')).toEqual(['.rooted']);
    expect(unscopedSelectors('@keyframes k{from{opacity:0}to{opacity:1}}')).toEqual([]);
    expect(unscopedSelectors('.root ~ :global(footer){x:y}')).toEqual(['.root ~ :global(footer)']);
    expect(unscopedSelectors('.root+:global(.x){x:y}')).toEqual(['.root+:global(.x)']);
    expect(unscopedSelectors('@keyframes :global(spin){from{opacity:0}}')).toEqual([
      '@keyframes :global(spin)',
    ]);
    expect(unscopedSelectors('@property --x{syntax:"*";inherits:false}')).toEqual(['@property']);
    expect(unscopedSelectors('@layer base{.root a{x:y}}')).toEqual(['@layer']);
  });

  it('should scope, re-root and drop as the generator promises', () => {
    const live = new Set(['history-cinema', 'archive-row']);
    expect(scopeSelector('.history-cinema .x', new Set([...live, 'x']))).toBe(
      '.root :global(.history-cinema) :global(.x)'
    );
    expect(scopeSelector(':root', live)).toBe('.root');
    expect(scopeSelector('.never-rendered', live)).toBeNull();
    const { css: out } = scopeCss(
      'html{scroll-behavior:smooth}body{margin:0}@font-face{font-family:x}.archive-row h3{font:24px Georgia}.archive-row span{color:red}',
      live
    );
    expect(unscopedSelectors(out)).toEqual([]);
    expect(out).toContain('.archive-row-title');
    expect(out).toContain('span:not(:global(.archive-row-title))');
    expect(out).not.toMatch(/font-face|Georgia|html|body/);
  });
});
