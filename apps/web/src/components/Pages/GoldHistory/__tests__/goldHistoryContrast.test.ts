/** Text (4.5:1) and control (3:1) contrast of the gold page's colour pairs, from the tokens; and tokens only. */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(path.resolve(__dirname, '../GoldHistory.module.css'), 'utf8');
const tokens = readFileSync(
  path.resolve(__dirname, '../../../../styles/design-tokens.css'),
  'utf8'
);
function colour(name: string): string {
  const value = tokens.match(new RegExp(`^\\s*--${name}:\\s*([^;]+);`, 'm'))?.[1].trim() ?? '';
  const alias = value.match(/^var\(--([\w-]+)\)$/)?.[1];
  return alias ? colour(alias) : value;
}
const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a: string, b: string) => {
  const [x, y] = [luminance(colour(a)), luminance(colour(b))].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

describe('gold history colours', () => {
  it.each([
    ['text-on-paper', 'surface-paper', 4.5],
    ['text-on-paper-muted', 'surface-paper', 4.5],
    ['text-on-paper', 'surface-paper-deep', 4.5],
    ['accent-action-text', 'surface-paper', 4.5],
    ['text-on-ink', 'gold-history-forest', 4.5],
    ['text-on-ink', 'gold-history-ground', 4.5],
    ['gold-history-accent', 'gold-history-ground', 4.5],
    ['editorial-muted', 'surface-paper', 3],
    ['gold-history-forest', 'surface-paper', 3],
    ['gold-history-line', 'gold-history-ground', 3],
  ])('should give %s on %s at least %s:1', (front, back, least) => {
    expect(colour(front)).toMatch(/^#[0-9a-f]{6}$/i);
    expect(ratio(front, back)).toBeGreaterThanOrEqual(least);
  });

  it('should show pictures whole', () => {
    expect(css).toMatch(/\.picture \{[^}]*object-fit: contain;/);
  });

  const rules = css.replace(/\/\*[\s\S]*?\*\//g, '');

  it('should take every size and named colour from a token too', () => {
    const wrong = [...rules.matchAll(/^\s+([\w-]+):\s*([^;{]+);/gm)]
      .map(([, property, value]) => [property, value.replace(/var\([^)]*\)/g, '')])
      .filter(([property, value]) =>
        /color$|^background$|^(border|outline)$/.test(property)
          ? /\b(?!solid|none|transparent|inherit|Highlight|radial|ellipse|at|center)[a-z]{3,}\b(?!-)/i.test(
              value.replace(/radial-gradient|px\b/g, '')
            )
          : /^(font-size|margin|padding|border-radius|gap|column-gap|row-gap)/.test(property) &&
            /[1-9]\d*(px|rem|em)/.test(value)
      );
    expect(wrong).toEqual([]);
  });

  it('should take every colour from a token', () => {
    expect(rules).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(|oklch\(/i);
    // The place of a picture on the stage is a number of its own, set in GoldStage.tsx.
    const own = ['offset', 'distance'];
    for (const [, name] of rules.matchAll(/var\(--([\w-]+)/g))
      if (!own.includes(name)) expect(tokens, name).toMatch(new RegExp(`--${name}:`));
  });
});
