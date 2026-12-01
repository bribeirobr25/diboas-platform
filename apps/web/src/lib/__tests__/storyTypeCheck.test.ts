/**
 * STORY-TC-1 (C2-S G1, `5.909`): stories are type-checked.
 *
 * `tsconfig.json` excludes `*.stories.tsx`, and `build-storybook` runs with
 * `typescript.check: false`, so eleven story type errors had piled up unseen (one story passed a
 * prop the calculator no longer has). `pnpm type-check` now runs a second config,
 * `tsconfig.stories.json`, over every story, `.storybook` and `src/types`. This test fails if
 * that second run, or its reach, is removed; the type-check itself fails on a story error
 * (sabotage: a wrong prop in a story).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const WEB = join(__dirname, '../../..');
const read = (file: string) => JSON.parse(readFileSync(join(WEB, file), 'utf8'));

describe('STORY-TC-1: stories are type-checked', () => {
  it('should run the stories config in the type-check script', () => {
    const script: string = read('package.json').scripts['type-check'];
    const runs = script.split('&&').map((part) => part.trim());
    expect(runs).toContain('tsc --noEmit');
    expect(runs).toContain('tsc --noEmit -p tsconfig.stories.json');
  });

  it('should reach every story, the Storybook config and the shared types, and exclude none', () => {
    const config = read('tsconfig.stories.json');
    expect(config.extends).toBe('./tsconfig.json');
    expect(config.include).toEqual(
      expect.arrayContaining([
        'src/**/*.stories.ts',
        'src/**/*.stories.tsx',
        '.storybook/**/*.ts',
        '.storybook/**/*.tsx',
        'src/types/**/*.ts',
      ])
    );
    expect(config.exclude).toEqual(['node_modules']);
  });

  // G1 audit: a config can stay "included" yet check nothing. No option here may turn the
  // check off or weaken it below the main config's.
  it('should not switch the check off or relax it', () => {
    const own = read('tsconfig.stories.json').compilerOptions ?? {};
    for (const key of [
      'noCheck',
      'skipLibCheck',
      'checkJs',
      'strict',
      'noImplicitAny',
      'strictNullChecks',
    ])
      expect(own, `tsconfig.stories.json must not set ${key}`).not.toHaveProperty(key);
    expect(read('tsconfig.json').compilerOptions.strict).toBe(true);
  });
});
