/**
 * The talk page's links show a focus ring of at least 3:1 against the page (WCAG 1.4.11; audit of #1207: teal-500
 * was 2.4:1). Read from the CSS module and the design tokens, so a lighter colour fails here.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = join(__dirname, '../../../../');
const css = readFileSync(
  join(ROOT, 'components/Sections/Lesson/variants/LessonThreeBeat/LessonThreeBeat.module.css'),
  'utf8'
);
const tokens = readFileSync(join(ROOT, 'styles/design-tokens.css'), 'utf8');

const hex = (name: string) => tokens.match(new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})`))?.[1];
const luminance = (h: string) => {
  const [r, g, b] = [1, 3, 5]
    .map((i) => parseInt(h.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
  const [l1, l2] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
};

describe('focus rings on the talk page', () => {
  it('should be at least 3:1 against the page background for every focusable link it styles', () => {
    const rule = css.match(/\.allTalks:focus-visible,[\s\S]*?\{([\s\S]*?)\}/);
    expect(rule, 'the shared focus rule').not.toBeNull();
    expect(rule![0]).toMatch(/\.toolLink a:focus-visible/);
    const token = rule![1].match(/outline:\s*2px solid var\(--([\w-]+)\)/)?.[1];
    expect(token).toBeDefined();
    const page = '#f9fafb'; // the talk page's background (gray-50)
    expect(contrast(hex(token!)!, page)).toBeGreaterThanOrEqual(3);
  });
});
