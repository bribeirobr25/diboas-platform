import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * V22.1 (step 21), a fix-forward on V22: the Profile shortcut rows carry only their words and the arrow (row20), so the
 * page's `#app .box .item>span:first-child{flex:1}` gives the words the row instead of stretching an icon chip. The layout
 * itself is measured in e2e/practice-v22.spec.ts. Build stays 212.
 */
const DIR = join(__dirname, '../../public/practice-v20');
const APP = readdirSync(DIR).find((f) => /^app\.[0-9a-f]{16}\.js$/.test(f)) ?? '';
const program = readFileSync(join(DIR, APP), 'utf8');
const page = readFileSync(join(DIR, 'index.html'), 'utf8');
const V221 = JSON.parse(readFileSync(join(__dirname, 'practiceV20.v221.json'), 'utf8')) as {
  v22: { program: string; page: string };
  page: [string, string][];
  program: [string, string][];
};
/** V23 step 22: each pair is [published text, V22.1 text]; undone first, so the V22.1 pairs below apply to V22.1. */
const V23 = JSON.parse(readFileSync(join(__dirname, 'practiceV20.v23.json'), 'utf8')) as {
  page: [string, string][];
  program: [string, string][];
};
/** V23.1 step 23 (plan P44): each pair is [published text, V23 text]; undone before V23's own pairs. */
const V24 = JSON.parse(readFileSync(join(__dirname, 'practiceV20.v24.json'), 'utf8')) as {
  page: [string, string][];
  program: [string, string][];
};
const V231 = JSON.parse(readFileSync(join(__dirname, 'practiceV20.v231.json'), 'utf8')) as {
  page: [string, string][];
  program: [string, string][];
};
const sha = (t: string) => createHash('sha256').update(t).digest('hex');
const undo = (text: string, pairs: [string, string][]) =>
  pairs.reduce((p, [now, was]) => {
    expect(p.split(now).length - 1, was.slice(0, 60)).toBe(1);
    return p.replace(now, () => was);
  }, text);

describe('V22.1 (step 21) on V22', () => {
  it('step 21 undoes to the released V22 byte for byte (program and page)', () => {
    expect(
      sha(undo(program, [...V24.program, ...V231.program, ...V23.program, ...V221.program]))
    ).toBe(V221.v22.program);
    expect(
      sha(
        undo(page, [...V24.page, ...V231.page, ...V23.page, ...V221.page]).replace(
          `/practice-v20/${APP}`,
          '/practice-v20/app.d368627d77b00dd3.js'
        )
      )
    ).toBe(V221.v22.page);
    // one page pair: the arrow of a plain row must not grow
    expect(V221.page).toEqual([
      [
        '.item .badge{margin-inline:4px}.item>span:nth-child(2){flex:1}.item>span.arrow{flex:none}',
        '.item .badge{margin-inline:4px}.item>span:nth-child(2){flex:1}',
      ],
    ]);
    expect(readFileSync(join(__dirname, 'practiceV20.v221.json'), 'utf8')).toBe(
      JSON.stringify(V221, null, 2) + '\n'
    );
  });

  it('should keep build 212 and render the four shortcuts as plain rows (no chip), nothing else using row20', () => {
    const p221 = undo(program, [...V24.program, ...V231.program, ...V23.program]);
    expect(p221).toContain('const build7=212,');
    expect(p221).toContain(
      'row20=(name,desc,act)=>b(`<span>${name}${small(desc)}</span><span class="arrow" aria-hidden="true">›</span>`,act,\'item\')'
    );
    expect(p221.split('row20(').length - 1).toBe(4);
    const i = p221.indexOf('function profile18(){');
    const p = p221.slice(i, p221.indexOf('\n}\n', i));
    expect(p).not.toMatch(/\bitem\(/);
  });
});
