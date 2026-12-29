/** Text (4.5:1) and control (3:1) contrast of the Learn start page, from the tokens; and tokens only. */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (file: string) => readFileSync(path.resolve(__dirname, file), 'utf8');
const css = read('../LearnLibrary.module.css');
const tokens = read('../../../../styles/design-tokens.css');
function colour(name: string): string {
  const value = tokens.match(new RegExp(`^\\s*--${name}:\\s*([^;]+);`, 'm'))?.[1].trim() ?? '';
  const alias = value.match(/^var\(--([\w-]+)\)$/)?.[1];
  return alias ? colour(alias) : value;
}
const channels = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const luminanceOf = (rgb: number[]) => {
  const [r, g, b] = rgb
    .map((v) => v / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const between = (x: number, y: number) => {
  const [hi, lo] = [x, y].sort((p, q) => q - p);
  return (hi + 0.05) / (lo + 0.05);
};
const ratio = (a: string, b: string) =>
  between(luminanceOf(channels(colour(a))), luminanceOf(channels(colour(b))));

/** A shade token, `rgb(r g b / a%)`, as its colour and its opacity. */
function shade(name: string) {
  const m = colour(name).match(/^rgb\((\d+) (\d+) (\d+) \/ (\d+)%\)$/);
  expect(m, name).not.toBeNull();
  const [, r, g, b, a] = m!.map(Number);
  return { rgb: [r, g, b], alpha: a / 100 };
}
/** White text over the shade, with the lightest photo possible (white) beneath: the worst case. */
const whiteOverShade = (rgb: number[], alpha: number) =>
  between(1, luminanceOf(rgb.map((v) => alpha * v + (1 - alpha) * 255)));

describe('Learn start page colours', () => {
  it.each([
    // The three areas are white cards with one ink (docs #456 LUX-02).
    ['color-teal-700', 'color-white', 4.5],
    ['color-slate-700', 'color-white', 4.5],
    ['color-slate-600', 'color-white', 4.5],
    ['color-teal-700', 'color-slate-50', 4.5],
    ['color-slate-700', 'color-slate-50', 4.5],
    ['color-white', 'color-teal-700', 4.5],
    ['color-slate-500', 'color-slate-50', 3],
  ] as [string, string, number][])('should give %s on %s at least %s:1', (front, back, least) => {
    for (const name of [front, back]) expect(colour(name), name).toMatch(/^#[0-9a-f]{6}$/i);
    expect(ratio(front, back)).toBeGreaterThanOrEqual(least);
  });

  it.each(['learn-photo-shade-strong', 'learn-photo-shade-mid'])(
    'should keep white text readable on %s over the lightest photo',
    (name) => {
      const { rgb, alpha } = shade(name);
      expect(whiteOverShade(rgb, alpha)).toBeGreaterThanOrEqual(4.5);
    }
  );

  it('should keep the shade darkest where the text can stand on a wide screen', () => {
    // From the left edge to the stop, the strong shade; then it fades towards the soft one at the right edge.
    const stops = css.match(
      /\.photoHead::after \{[^}]*var\(--learn-photo-shade-strong\) 0%,\s*var\(--learn-photo-shade-strong\) (\d+)%,\s*var\(--learn-photo-shade-soft\) 100%/
    );
    expect(stops).not.toBeNull();
    const strongUntil = Number(stops![1]) / 100;
    const strong = shade('learn-photo-shade-strong');
    const soft = shade('learn-photo-shade-soft');
    // learnLibrary.spec.ts holds the text's right edge within TEXT_REACH of the photo's width from 768 px.
    const TEXT_REACH = 0.72;
    const t = Math.max(0, (TEXT_REACH - strongUntil) / (1 - strongUntil));
    const alpha = strong.alpha + (soft.alpha - strong.alpha) * t;
    expect(strong.rgb).toEqual(soft.rgb);
    expect(whiteOverShade(strong.rgb, alpha)).toBeGreaterThanOrEqual(4.5);
  });

  it('should take every colour from a token', () => {
    const rules = css.replace(/\/\*[\s\S]*?\*\//g, '');
    expect(rules).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(|oklch\(/i);
    for (const [, name] of rules.matchAll(/var\(--([\w-]+)/g))
      expect(tokens, name).toMatch(new RegExp(`--${name}:`));
  });

  it('should leave no colour of its own to an area', () => {
    expect(tokens).not.toMatch(/--learn-(conversations|stories|tools)-(ground|line|ink):/);
    expect(css).not.toMatch(/\.(conversations|stories|tools) \{/);
  });
});
