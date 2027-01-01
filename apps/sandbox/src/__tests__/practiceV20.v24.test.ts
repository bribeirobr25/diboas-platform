import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const DIR = join(__dirname, '../../public/practice-v20');
const APP = readdirSync(DIR).find((f) => /^app\.[0-9a-f]{16}\.js$/.test(f)) ?? '';
const page = readFileSync(join(DIR, 'index.html'), 'utf8');
const program = readFileSync(join(DIR, APP), 'utf8');
const fixture = JSON.parse(readFileSync(join(__dirname, 'practiceV20.v24.json'), 'utf8')) as {
  v231: { page: string; program: string };
  page: [string, string][];
  program: [string, string][];
};
const sha = (s: string) => createHash('sha256').update(s).digest('hex');
const undo = (text: string) =>
  fixture.page.reduce((out, [now, was]) => {
    if (out.split(now).length !== 2) throw new Error('Visual undo pair is not unique');
    return out.replace(now, () => was);
  }, text);

describe('Practice visual shell', () => {
  it('keeps the program, data and prior markup byte identical; only a reversible CSS block changes', () => {
    expect(fixture.program).toEqual([]);
    expect(fixture.page).toHaveLength(1);
    expect(fixture.page[0][1]).toBe('');
    expect(fixture.page[0][0]).toMatch(/^<style>\n[\s\S]+<\/style>$/);
    expect(sha(program)).toBe(fixture.v231.program);
    expect(sha(undo(page))).toBe(fixture.v231.page);
    expect(page.match(/<style>/g)?.length).toBe((undo(page).match(/<style>/g)?.length ?? 0) + 1);
  });
  it('rejects a duplicated or missing undo block and detects nonvisual edits', () => {
    expect(() => undo(page + fixture.page[0][0])).toThrow('not unique');
    expect(() => undo(undo(page))).toThrow('not unique');
    expect(sha(undo(page.replace('<main id="app"', '<main id="changed"')))).not.toBe(
      fixture.v231.page
    );
  });
});
