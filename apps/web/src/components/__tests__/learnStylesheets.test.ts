/**
 * The stylesheets of Learn keep nothing they no longer use (audit of docs #456, 2026-12-29): the dead-code check reads
 * no CSS, and removed parts left their classes, their tokens and once a half-comment that swallowed rules behind.
 * For each stylesheet: every class it defines is named by a component beside it (as `styles.x`, `styles['x']` or a
 * string the component passes to `styles[...]`); no comment holds a rule; and every `--learn-*` token is read.
 */
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { stripComments } from '@diboas/test-support';
import { crisesTimeline } from '@/lib/financial-crises/data';
import { goldTimeline } from '@/lib/gold-history/data';
import { paymentTimeline } from '@/lib/payment-history/data';

const SRC = path.resolve(__dirname, '../..');
const COMPONENTS = path.resolve(__dirname, '..');

/** The stylesheets of the Learn pages and their shared parts, with the folders whose components read them. */
const SHEETS = [
  'UI/Disclosure/Disclosure.module.css',
  'UI/PairedNav/PairedNav.module.css',
  'UI/LessonHero/LessonHero.module.css',
  'Sections/Lesson/variants/LessonThreeBeat/LessonThreeBeat.module.css',
  'Sections/TalkQuiz/variants/TalkQuizDefault/TalkQuizDefault.module.css',
  'Sections/LearnLibrary/LearnLibrary.module.css',
  'Pages/StoryArticle/StoryArticle.module.css',
  'Pages/StoryTimeline/StoryTimeline.module.css',
];

/** Classes a component picks from data: each timeline's palette is `styles[timeline.namespace]`. */
const PICKED_BY_DATA: Readonly<Record<string, readonly string[]>> = {
  'Pages/StoryTimeline/StoryTimeline.module.css': [
    goldTimeline,
    paymentTimeline,
    crisesTimeline,
  ].map((t) => t.namespace),
};

const read = (file: string) => readFileSync(file, 'utf8');
const comments = (css: string) => css.match(/\/\*[\s\S]*?\*\//g) ?? [];
const withoutComments = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, '');
/** Every class a stylesheet defines, read from its selectors only (not from values such as `url(a.b)`). */
const defined = (css: string) => {
  const selectors = withoutComments(css)
    .split('{')
    .slice(0, -1)
    .map((part) => part.split(/[;}]/).pop() ?? '');
  return new Set(
    selectors.flatMap((s) => [...s.matchAll(/\.([a-zA-Z_][\w-]*)/g)].map((m) => m[1]))
  );
};
/** The components that import a stylesheet: every .tsx in the folder tree that names its file. */
function readers(sheet: string): string[] {
  const name = path.basename(sheet);
  const files = readdirSync(COMPONENTS, { recursive: true, encoding: 'utf8' })
    .filter((f) => f.endsWith('.tsx') && !/__tests__|\.stories\./.test(f))
    .map((f) => path.join(COMPONENTS, f));
  return files.filter((f) => read(f).includes(`/${name}'`) || read(f).includes(`/${name}"`));
}
/** Classes a component names: styles.x, styles['x'], and any string literal it might pass to styles[...]. */
const named = (tsx: string) => {
  const code = stripComments(tsx);
  return new Set([
    ...[...code.matchAll(/styles\.([a-zA-Z_][\w]*)/g)].map((m) => m[1]),
    ...[...code.matchAll(/['"`]([a-zA-Z_][\w-]*)['"`]/g)].map((m) => m[1]),
  ]);
};

describe.each(SHEETS)('the stylesheet %s', (sheet) => {
  const css = read(path.join(COMPONENTS, sheet));

  it('should be read by at least one component', () => {
    expect(readers(sheet).length).toBeGreaterThan(0);
  });

  it('should define no class that no component beside it names', () => {
    const used = new Set([
      ...readers(sheet).flatMap((f) => [...named(read(f))]),
      ...(PICKED_BY_DATA[sheet] ?? []),
    ]);
    expect([...defined(css)].filter((c) => !used.has(c)).sort()).toEqual([]);
  });

  it('should hold no rule inside a comment', () => {
    expect(comments(css).filter((c) => /[{}]|:\s*var\(/.test(c))).toEqual([]);
  });
});

describe('the Learn tokens', () => {
  it('should each be read by a stylesheet or a component', () => {
    const tokens = read(path.join(SRC, 'styles/design-tokens.css'));
    const names = [...withoutComments(tokens).matchAll(/^\s*--(learn-[\w-]+):/gm)].map((m) => m[1]);
    expect(names.length).toBeGreaterThan(0);
    const everything = readdirSync(SRC, { recursive: true, encoding: 'utf8' })
      .filter(
        (f) => /\.(css|tsx?)$/.test(f) && !f.endsWith('design-tokens.css') && !/__tests__/.test(f)
      )
      .map((f) => read(path.join(SRC, f)))
      .join('\n');
    expect(names.filter((n) => !everything.includes(`--${n}`))).toEqual([]);
  });
});
