/**
 * Text (4.5:1) and control (3:1) contrast of every story timeline's colour pairs, from the tokens; tokens only; and each
 * palette whole, worn by the page and by its dialogs (which stand outside the page), on the ground of its own drawings.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { crisesTimeline } from '@/lib/financial-crises/data';
import { goldTimeline } from '@/lib/gold-history/data';
import { paymentTimeline } from '@/lib/payment-history/data';
import type { TimelineDefinition } from '@/lib/timelines/types';

const css = readFileSync(path.resolve(__dirname, '../StoryTimeline.module.css'), 'utf8');
const WEB = path.resolve(__dirname, '../../../../..');
const tokens = readFileSync(
  path.resolve(__dirname, '../../../../styles/design-tokens.css'),
  'utf8'
);
const rules = css.replace(/\/\*[\s\S]*?\*\//g, '');
const TIMELINES: readonly TimelineDefinition[] = [goldTimeline, paymentTimeline, crisesTimeline];
const PALETTE = ['accent', 'ground', 'line', 'mark', 'panel'];
/** By hand: a colour that is merely readable is not yet the approved one. */
const APPROVED: Record<string, Record<string, string>> = {
  'gold-history': {
    'timeline-panel': 'gold-history-forest',
    'timeline-ground': 'gold-history-ground',
    'timeline-line': 'gold-history-line',
    'timeline-accent': 'gold-history-accent',
    'timeline-mark': 'accent-gold',
  },
  'payment-history': {
    'timeline-panel': 'payment-history-panel',
    'timeline-ground': 'payment-history-ground',
    'timeline-line': 'payment-history-line',
    'timeline-accent': 'payment-history-accent',
    'timeline-mark': 'payment-history-mark',
  },
  'financial-crises': {
    'timeline-panel': 'financial-crises-panel',
    'timeline-ground': 'financial-crises-ground',
    'timeline-line': 'financial-crises-line',
    'timeline-accent': 'financial-crises-accent',
    'timeline-mark': 'financial-crises-mark',
  },
};
/** What a palette class sets: `--timeline-ground` to the token it names. */
const palette = (namespace: string) =>
  new Map(
    [
      ...(rules.match(new RegExp(`^\\.${namespace} \\{([^}]*)\\}`, 'm'))?.[1] ?? '').matchAll(
        /--(timeline-[a-z]+): var\(--([\w-]+)\);/g
      ),
    ].map(([, name, token]) => [name, token])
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

/** How many drawings each timeline still has while plan L25 replaces them with photographs and AI illustrations. */
const DRAWINGS_LEFT: Record<string, number> = {
  'gold-history': 0,
  'payment-history': 9,
  'financial-crises': 12,
};

describe.each(TIMELINES)('the colours of $namespace', ({ namespace, events }) => {
  const own = palette(namespace);

  it.each([
    ['text-on-paper', 'surface-paper', 4.5],
    ['text-on-paper-muted', 'surface-paper', 4.5],
    ['text-on-paper', 'surface-paper-deep', 4.5],
    ['accent-action-text', 'surface-paper', 4.5],
    ['text-on-ink', 'timeline-panel', 4.5],
    ['text-on-ink', 'timeline-ground', 4.5],
    ['timeline-accent', 'timeline-ground', 4.5],
    // Also the hint in the archive's search field.
    ['editorial-muted', 'surface-paper', 4.5],
    ['timeline-panel', 'surface-paper', 3],
    ['timeline-line', 'timeline-ground', 3],
    // The current mark on the chronology stands on the panel, inside a ring; as the notes' border on paper it is
    // decoration beside a heading, and only has to be seen.
    ['timeline-mark', 'timeline-panel', 3],
    ['timeline-mark', 'text-on-ink', 1.5],
    ['timeline-mark', 'surface-paper', 1.5],
  ])('should give %s on %s at least %s:1', (front, back, least) => {
    const [a, b] = [front, back].map((name) => own.get(name) ?? name);
    expect(colour(a)).toMatch(/^#[0-9a-f]{6}$/i);
    expect(ratio(a, b)).toBeGreaterThanOrEqual(least);
  });

  it('should set every colour a timeline has, on the page and on its dialogs', () => {
    expect([...own.keys()].sort()).toEqual(PALETTE.map((name) => `timeline-${name}`));
    expect(Object.fromEntries(own)).toEqual(APPROVED[namespace]);
    // Once: a second block, for example inside a media query, would change the colours unseen.
    expect(rules.match(new RegExp(`\\.${namespace}(?![\\w-])`, 'g'))).toHaveLength(1);
    for (const name of PALETTE)
      expect(rules.match(new RegExp(`--timeline-${name}:`, 'g'))).toHaveLength(TIMELINES.length);
    const source = (file: string) => readFileSync(path.resolve(__dirname, '..', file), 'utf8');
    expect(source('StoryTimeline.tsx')).toContain('`${styles.root} ${styles[namespace]}`');
    expect(source('TimelineDialog.tsx')).toContain(
      '`${styles.backdrop} ${styles[timeline.namespace]}`'
    );
  });

  it('should stand on the ground of its own drawings, so that a drawing has no visible edge', () => {
    const drawings = events.filter((e) => e.image.kind === 'drawing');
    // Plan L25 replaces the drawings timeline by timeline: Gold has none left. A drawing that came back would be held
    // here too, and must then stand on the ground.
    expect(drawings.length).toBe(DRAWINGS_LEFT[namespace]);
    const ground = colour(own.get('timeline-ground') as string).toLowerCase();
    for (const { image } of drawings)
      expect(
        readFileSync(path.join(WEB, 'public', image.file), 'utf8').match(
          /<rect width="1440" height="810" fill="(#[0-9a-f]{6})"/i
        )?.[1],
        image.file
      ).toBe(ground);
  });
});

describe('the style of a story timeline', () => {
  it('should hold every timeline to these rules', () => {
    const lib = path.join(WEB, 'src/lib');
    const files = readdirSync(lib).filter((d) => existsSync(path.join(lib, d, 'timeline.json')));
    expect(TIMELINES.map((t) => t.namespace).sort()).toEqual(files.sort());
  });

  it('should show pictures whole', () => {
    expect(css).toMatch(/\.picture \{[^}]*object-fit: contain;/);
  });

  it('should never draw a photograph or an illustration larger than its own pixels (plan L25)', () => {
    const picture = readFileSync(path.resolve(__dirname, '../TimelinePicture.tsx'), 'utf8');
    const flat = picture.replace(/\s+/g, ' ');
    expect(flat).toMatch(
      /style=\{\s?image\.kind === 'drawing' \? undefined : \{ maxWidth: image\.width, maxHeight: image\.height \}\s?\}/
    );
  });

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
    // The place of a picture on the stage is a number of its own, set in TimelineStage.tsx.
    const own = ['offset', 'distance', ...PALETTE.map((name) => `timeline-${name}`)];
    for (const [, name] of rules.matchAll(/var\(--([\w-]+)/g))
      if (!own.includes(name)) expect(tokens, name).toMatch(new RegExp(`--${name}:`));
  });
});
