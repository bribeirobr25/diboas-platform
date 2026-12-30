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
    // The fields in their order; the slider beside one of them is no field of its own.
    [...box.querySelectorAll('input:not([type=range])')]
      .slice(0, values.length)
      .forEach((input, i) => {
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
    // V20.9 opens Money Jobs in two places (the goal form and CH-04's first prompt): one calculator, counted once
    const opened = [...new Set([...program.matchAll(/tool23\('([\w-]+)'/g)].map((m) => m[1]))];
    expect([...opened].sort()).toEqual(['emergency-fund', 'inflation-impact', 'money-jobs']);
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
    'money-jobs': [
      ['2000', '1000', '0'],
      ['2000', '1000', '900000'],
      ['2000', '2000', '0'],
      ['2000', '2.70x', '0'],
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

  /** Beside a 10% rule another share of the income, or "working money", would read as advice (plan P33). */
  it.each([
    [
      'en',
      'Left after essential expenses',
      'Estimated for this example. Adjust to your reality.',
      'Essential expenses',
      'Monthly essential expenses',
      'Comes out of the amount left, not on top of it. In this example, this part goes to an emergency fund first. Example target: $6,000. Already there: $0.',
    ],
    [
      'pt-BR',
      'Sobra após as despesas essenciais',
      'Estimado para este exemplo. Ajuste à sua realidade.',
      'Despesas essenciais',
      'Despesas essenciais do mês',
      'Sai do valor que sobra, não é um valor a mais. Neste exemplo, vai primeiro para uma reserva de emergência. Meta do exemplo: R$ 6.000. Já guardado: R$ 0.',
    ],
    [
      'es',
      'Lo que queda tras los gastos esenciales',
      'Estimado para este ejemplo. Ajústalo a tu realidad.',
      'Gastos esenciales',
      'Gastos esenciales del mes',
      'Sale del importe que queda, no se suma a él. En este ejemplo, va primero a un fondo de emergencia. Objetivo del ejemplo: 6000 €. Ya ahorrado: 0 €.',
    ],
    [
      'de',
      'Übrig nach den notwendigen Ausgaben',
      'Für dieses Beispiel geschätzt. Passe es an deine Realität an.',
      'Notwendige Ausgaben',
      'Notwendige Ausgaben im Monat',
      'Ist Teil des Betrags, der übrig bleibt, und kommt nicht noch dazu. In diesem Beispiel geht dieser Teil zuerst in einen Notgroschen. Ziel im Beispiel: 6.000 €. Schon vorhanden: 0 €.',
    ],
  ])(
    'should show Money Jobs in %s without its bar and in the words of Practice',
    async (l, ...words) => {
      const page = await show('money-jobs', l);
      await page.type('2000', '1000', '0');
      const file = json(`packages/i18n/translations/${l}/tools-money-jobs.json`);
      const seen = () => page.text().replace(/\s/g, ' ');
      const heard = `${file.jobs.emergencyFund.label}:`;
      expect(seen()).toContain(heard);
      for (const word of words) expect(seen()).toContain(word);
      for (const gone of [
        file.jobs.working.label,
        file.inputs.essentialsHelp,
        file.band.explainer,
        file.contextual.modelled,
        file.contextual.maximum,
      ])
        expect(page.text()).not.toContain(gone);
      // Never more than is missing: 1 of 6,000.
      await page.type('2000', '1000', '5999');
      const one = { en: '$1', 'pt-BR': 'R$ 1' }[l] ?? '1 €';
      expect(seen()).toMatch(new RegExp(`${heard} ${one.replace('$', '\\$')}(?!\\d|[.,]\\d)`));
      // A full fund: no card that sends 0 somewhere, and nothing about it for a screen reader.
      await page.type('2000', '1000', '900000');
      expect(page.text()).toContain(words[0]);
      expect(page.text()).not.toContain(words[4].split('.')[0]);
      expect(seen()).not.toContain(heard);
    }
  );

  it('should pack the Money Jobs texts the talks use, without the bar and the business side', () => {
    const list = (source: string) =>
      [
        ...source.matchAll(
          /'((?:contextual|inputs|headline|jobs|band|dignity|disclaimer)[\w.]*)'/g
        ),
      ].map((m) => m[1]);
    const panels = read('apps/web/src/lib/tools/panels.ts');
    const talks = list(
      panels.slice(
        panels.indexOf('MONEY_JOBS_TEXTS = '),
        panels.indexOf('`tools-money-jobs.${key}`')
      )
    );
    const build = read('packages/practice-tools/build.mjs');
    const packed = list(
      build.slice(build.indexOf("'tools-money-jobs': ["), build.indexOf("'tools-shared':"))
    );
    expect(packed.length).toBeGreaterThan(10);
    expect([...packed, 'band.explainer'].sort()).toEqual([...talks].sort());
    expect(code).not.toMatch(/tools-money-jobs\.(gate|plan|share|runway|costLine|landing)/);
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
