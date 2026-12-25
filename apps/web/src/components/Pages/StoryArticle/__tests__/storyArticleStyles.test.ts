/** What the article's styles must keep: values from tokens, and a dashed sample like the dashed line it explains. */
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (file: string) => readFileSync(path.resolve(__dirname, file), 'utf8');
const rules = read('../StoryArticle.module.css').replace(/\/\*[\s\S]*?\*\//g, '');
const tokens = read('../../../../styles/design-tokens.css');
const [normal, forced] = rules.split('@media (forced-colors: active)');

describe('story article styles', () => {
  it('should take every colour from a token that exists', () => {
    expect(rules).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(|oklch\(/i);
    for (const [, name] of rules.matchAll(/var\(--([\w-]+)/g))
      expect(tokens, name).toMatch(new RegExp(`--${name}:`));
  });

  it('should draw the sample of the dashed line dashed and in its colour, also in forced colours', () => {
    const colour = /\.barLine \{[^}]*stroke: ([^;]+);/.exec(normal)?.[1];
    expect(colour).toBeTruthy();
    expect(normal).toMatch(/\.barLine \{[^}]*stroke-dasharray:/);
    expect(/\.baselineSample \{[^}]*border-top: 1px dashed ([^;]+);/.exec(normal)?.[1]).toBe(
      colour
    );
    expect(forced).toMatch(/\.barLine \{\s*stroke: CanvasText;/);
    expect(forced).toMatch(/\.baselineSample \{\s*border-color: CanvasText;/);
  });

  it('should define every class the article asks for', () => {
    const files = ['..', '../figures'].flatMap((folder) =>
      readdirSync(path.resolve(__dirname, folder))
        .filter((f) => f.endsWith('.tsx'))
        .map((f) => `${folder}/${f}`)
    );
    expect(files.length).toBeGreaterThan(8);
    const asked = files.flatMap((f) =>
      [...read(f).matchAll(/styles\.(\w+)/g)].map(([, name]) => name)
    );
    expect(asked.length).toBeGreaterThan(20);
    for (const name of asked) expect(rules, name).toMatch(new RegExp(`\\.${name}\\b`));
  });
});
