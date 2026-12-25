/** Text (4.5:1) and control (3:1) contrast of the Learn start page, from the tokens; and tokens only. */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (file: string) => readFileSync(path.resolve(__dirname, file), 'utf8');
const css = read('../LearnLibrary.module.css') + read('../LearnFeatured.module.css');
const tokens = read('../../../../styles/design-tokens.css');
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
const AREAS = ['conversations', 'stories', 'tools'];

describe('Learn start page colours', () => {
  it.each([
    ...AREAS.flatMap((area) => [
      [`learn-${area}-ink`, `learn-${area}-ground`, 4.5],
      ['color-slate-700', `learn-${area}-ground`, 4.5],
    ]),
    ['color-teal-700', 'color-slate-50', 4.5],
    ['color-slate-700', 'color-slate-50', 4.5],
    ['color-slate-600', 'color-white', 4.5],
    ['color-white', 'color-teal-700', 4.5],
    ['color-slate-500', 'color-slate-50', 3],
  ] as [string, string, number][])('should give %s on %s at least %s:1', (front, back, least) => {
    for (const name of [front, back]) expect(colour(name), name).toMatch(/^#[0-9a-f]{6}$/i);
    expect(ratio(front, back)).toBeGreaterThanOrEqual(least);
  });

  it('should take every colour from a token', () => {
    const rules = css.replace(/\/\*[\s\S]*?\*\//g, '');
    expect(rules).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(|oklch\(/i);
    const local = new Set(['ground', 'line', 'ink']);
    for (const [, name] of rules.matchAll(/var\(--([\w-]+)/g))
      if (!local.has(name)) expect(tokens, name).toMatch(new RegExp(`--${name}:`));
  });

  it('should show pictures whole', () => {
    expect(css).toMatch(/\.image \{[^}]*object-fit: contain;/);
  });
});
