/**
 * The website's calculators as the Practice page gets them (register `5.1165`): the packed file
 * itself, drawn in the four languages, and the build settings that keep it fresh.
 *
 * @vitest-environment happy-dom
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { runInThisContext } from 'node:vm';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { INTERNAL_WORDS } from '../test/internalNotes';

const REPO = join(__dirname, '../../../..');
const read = (path: string) => readFileSync(join(REPO, path), 'utf8');
const json = (path: string) => JSON.parse(read(path));
const FILE = 'packages/practice-tools/dist/tools.js';
if (!existsSync(join(REPO, FILE)))
  throw new Error(`${FILE} is missing: run the tests through turbo (pnpm test), which builds it`);
const code = read(FILE);

type Tools = {
  ids: string[];
  open: (
    host: HTMLElement,
    id: string,
    locale: string,
    onLater?: () => void,
    country?: string | false
  ) => Promise<() => void>;
};
const tools = () => (globalThis as unknown as { diboasTools: Tools }).diboasTools;
const LOCALES = ['en', 'pt-BR', 'es', 'de'];

async function show(id: string, locale: string, country?: string | false) {
  const host = document.body.appendChild(document.createElement('div'));
  const remove = await tools().open(host, id, locale, undefined, country);
  const box = host.shadowRoot!.lastElementChild as HTMLElement;
  const type = async (...values: string[]) => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
    [...box.querySelectorAll('input')].slice(0, values.length).forEach((input, i) => {
      setter.call(input, values[i]);
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await new Promise((done) => setTimeout(done, 20));
  };
  /** Leaving a field shows its message, which needs a text of its own. */
  const leave = async () => {
    box
      .querySelectorAll('input')
      .forEach((input) => input.dispatchEvent(new Event('focusout', { bubbles: true })));
    await new Promise((done) => setTimeout(done, 20));
  };
  return { host, box, remove, type, leave, text: () => box.textContent ?? '' };
}

beforeAll(() => {
  runInThisContext(code);
});
afterEach(() => document.body.replaceChildren());

describe('the packed calculators', () => {
  it('should offer exactly the ones the page opens', () => {
    const program = read(
      `apps/sandbox/public${/src="(\/practice-v20\/app\.\w+\.js)"/.exec(read('apps/sandbox/public/practice-v20/index.html'))![1]}`
    );
    const opened = [...program.matchAll(/tool23\('([\w-]+)'/g)].map((m) => m[1]);
    expect([...opened].sort()).toEqual(['emergency-fund', 'inflation-impact']);
    expect([...tools().ids].sort()).toEqual([...opened].sort());
  });

  const STATES = {
    'emergency-fund': [
      ['1500', '400'],
      ['3000', '20'],
      ['900000', '1'],
      ['1500', '0'],
      ['2.70x', '270'],
    ],
    'inflation-impact': [
      ['1500', '1'],
      ['3000', '3'],
      ['90000000', '40'],
      ['0', '5'],
      ['2.70x', '5'],
    ],
  };
  it.each(LOCALES.flatMap((locale) => Object.keys(STATES).map((id) => [id, locale] as const)))(
    'should draw %s in %s in every state, with neutral words',
    async (id, locale) => {
      const page = await show(id, locale);
      const seen = new Set<string>();
      for (const values of STATES[id as keyof typeof STATES]) {
        await page.type(...values);
        await page.leave();
        const text = page.text();
        seen.add(text);
        expect(text.length).toBeGreaterThan(150);
        expect(text).not.toMatch(/tools-|\{|undefined|NaN/);
        expect(text).not.toMatch(/conserv|konserv/i);
        // The company's name belongs in the legal sentence at the end, nowhere else.
        expect(text.match(/diBoaS/g)?.length ?? 0).toBeLessThanOrEqual(1);
      }
      expect(seen.size).toBeGreaterThan(3);
      page.remove();
      expect(page.text()).toBe('');
    }
  );

  it('should read a grouped amount as the Practice form does', async () => {
    const page = await show('emergency-fund', 'pt-BR');
    await page.type('2.700', '270');
    expect(page.text()).toContain('16.200');
  });

  it('should begin with the country the page names, or with the one of the language', async () => {
    const chosen = async (locale: string, country?: string | false) => {
      const page = await show('inflation-impact', locale, country);
      return page.box.querySelector('[aria-pressed="true"]')?.textContent;
    };
    expect(await chosen('en', 'de')).toBe('Germany (EUR)');
    // An older page names none; a market without data here gives `undefined`, no choice `false`.
    for (const none of [undefined, false, 'fr', 'constructor'] as const)
      expect(await chosen('es', none)).toBe('España (EUR)');
  });

  it('should say nothing about investing beside a goal', async () => {
    for (const locale of LOCALES) {
      const page = await show('inflation-impact', locale);
      expect(page.text()).not.toMatch(/invest|diBoaS|2010/i);
    }
  });

  it('should refuse what it does not have, so the page can say so', async () => {
    const host = document.createElement('div');
    await expect(tools().open(host, 'unknown', 'en')).rejects.toThrow();
    await expect(tools().open(host, 'constructor', 'en')).rejects.toThrow();
    await expect(tools().open(host, 'emergency-fund', 'fr')).rejects.toThrow();
  });

  it('should carry no internal note, no storage and no reporting', () => {
    const found = INTERNAL_WORDS.exec(code);
    expect(found && code.slice(found.index - 60, found.index + 60)).toBeNull();
    for (const word of ['localStorage', 'sessionStorage', 'indexedDB', 'sendBeacon', '.cookie'])
      expect(code).not.toContain(word);
  });
});

describe('the build that keeps them fresh', () => {
  it('should rebuild when the website or its texts change', () => {
    // The hosting skips a build when no package an app uses has changed: `web` must be named.
    expect(json('packages/practice-tools/package.json').devDependencies.web).toBe('workspace:*');
    expect(json('apps/sandbox/package.json').dependencies['@diboas/practice-tools']).toBe(
      'workspace:*'
    );
    expect(json('packages/practice-tools/turbo.json').tasks.build.inputs).toEqual(
      expect.arrayContaining([
        '$TURBO_ROOT$/apps/web/src/**',
        '$TURBO_ROOT$/packages/i18n/translations/**',
      ])
    );
  });

  it('should never build the whole website first, in no task', () => {
    // The package names `web`; a task that waits for `^build` would run a full `next build`,
    // in CI outside the retry for the font download.
    const own = json('packages/practice-tools/turbo.json').tasks;
    const root = json('turbo.json').tasks as Record<string, { dependsOn?: string[] }>;
    const waiting = Object.keys(root).filter((task) => root[task].dependsOn?.includes('^build'));
    expect(waiting).toContain('lint');
    for (const task of waiting) {
      expect(own[task]?.dependsOn, task).toBeInstanceOf(Array);
      expect(own[task].dependsOn.join(), task).not.toMatch(/\^|web/);
    }
  });

  it('should put the file beside the page, also when a stored build is reused', () => {
    // A reused build brings back its declared outputs only.
    expect(json('apps/sandbox/turbo.json').tasks.build.outputs).toEqual([
      ...json('turbo.json').tasks.build.outputs.filter((path: string) => path !== 'dist/**'),
      'public/practice-v20/tools.js',
    ]);
    const { build, dev } = json('apps/sandbox/package.json').scripts;
    for (const script of [build, dev])
      expect(script).toMatch(/^node scripts\/practice-tools\.mjs && next /);
  });
});
