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
const sha = (text: string) => createHash('sha256').update(text).digest('hex');
const undo = (text: string, pairs: [string, string][]) =>
  pairs.reduce((out, [now, was]) => {
    if (out.split(now).length !== 2) throw new Error('Visual undo pair is not unique');
    return out.replace(now, () => was);
  }, text);
describe('Practice refined visual shell', () => {
  it('restores V23.1 page and program byte for byte, including all functional and data code', () => {
    expect(readFileSync(join(__dirname, 'practiceV20.v24.json'), 'utf8')).toBe(
      JSON.stringify(fixture, null, 2) + '\n'
    );
    expect(fixture.page).toHaveLength(1);
    expect(fixture.program).toHaveLength(5);
    expect(fixture.page[0][1]).toBe('');
    expect(fixture.page[0][0]).toMatch(/^<style>[\s\S]+<\/style>$/);
    expect(fixture.program[0][1]).toBe('function render(top=true,first=false){');
    expect(fixture.program[1][1]).toBe(" $('app').innerHTML=content\n");
    expect(fixture.program[2][1]).toBe(
      " document.documentElement.style.setProperty('--nav22',h+'px');document.documentElement.style.setProperty('--floor',Math.ceil(h+18+bar)+'px')\n}"
    );
    expect(fixture.program[3][1]).toBe(
      ` return '<div class="box outside18">'+(phone?'':land)+'<h2>'`
    );
    expect(fixture.program[4][1]).toBe(`+'</summary>'+land+(many?Object.entries(sums)`);
    expect(sha(undo(program, fixture.program))).toBe(fixture.v231.program);
    expect(sha(undo(page, fixture.page).replace(APP, 'app.dbb712badb8432b7.js'))).toBe(
      fixture.v231.page
    );
  });
  it('restores the accepted refined C page and program byte for byte before the follow-up', () => {
    const path = join(__dirname, 'practiceV20.v24-refinement.json');
    const prior = JSON.parse(readFileSync(path, 'utf8')) as {
      previousC: { page: string; program: string };
      page: [string, string][];
      program: [string, string][];
    };
    expect(readFileSync(path, 'utf8')).toBe(JSON.stringify(prior, null, 2) + '\n');
    expect(prior.previousC).toEqual({
      page: 'a220b2009435c3a8612867c84eef7956398985a3fd5f2e427da3797fa013f387',
      program: 'f4bd52765cff30e171eee2dd7346a8becb3bf0357ae662479476bbc7fb2c09ec',
    });
    expect(sha(undo(program, prior.program))).toBe(prior.previousC.program);
    expect(sha(undo(page, prior.page).replace(APP, 'app.f4bd52765cff30e1.js'))).toBe(
      prior.previousC.page
    );
    expect(() => undo(program + prior.program[0][0], prior.program)).toThrow('not unique');
  });
  it('restores the immediately preceding artwork refinement byte for byte', () => {
    const path = join(__dirname, 'practiceV20.v24-art-height.json');
    const prior = JSON.parse(readFileSync(path, 'utf8')) as {
      previousRefinement: { page: string; program: string };
      page: [string, string][];
      program: [string, string][];
    };
    expect(readFileSync(path, 'utf8')).toBe(JSON.stringify(prior, null, 2) + '\n');
    expect(prior.previousRefinement).toEqual({
      page: '0e2f629d67e5bd78a79bb59e2b29a7c9240a2fbf9bc70cb994630c0497f49ad9',
      program: '30438b9e0d7d2f6ba88424a1671fbe171a7fe3cce9584aa018b6d12a1ea2efeb',
    });
    expect(prior.page).toHaveLength(3);
    expect(prior.program).toHaveLength(1);
    expect(sha(undo(program, prior.program))).toBe(prior.previousRefinement.program);
    expect(sha(undo(page, prior.page).replace(APP, 'app.30438b9e0d7d2f6b.js'))).toBe(
      prior.previousRefinement.page
    );
    expect(() => undo(program + prior.program[0][0], prior.program)).toThrow('not unique');
  });
  it('rejects duplicated and missing pairs and notices changes outside visual insertions', () => {
    expect(() => undo(page + fixture.page[0][0], fixture.page)).toThrow('not unique');
    expect(() => undo(undo(program, fixture.program), fixture.program)).toThrow('not unique');
    expect(
      sha(undo(program.replace('const build7=213,', 'const build7=999,'), fixture.program))
    ).not.toBe(fixture.v231.program);
  });
});
