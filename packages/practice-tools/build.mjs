/** Packs src/entry.tsx and the website's calculators into dist/tools.js. See README.md. */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { build } from 'esbuild';

const HERE = import.meta.dirname;
const WEB = join(HERE, '../../apps/web');
const TRANSLATIONS = join(HERE, '../i18n/translations');

/**
 * Whole blocks of a catalogue: a new key inside them is packed by itself. Money Jobs by key, because its blocks also
 * hold the sentences of its business side and of its sign-up form; the list is the website's own for the talks
 * (`lib/tools/panels.ts`) without the bar, and a test holds the two together.
 */
const TEXTS = {
  'tools-emergency-fund': ['inputs', 'output', 'contextual'],
  'tools-inflation-impact': ['inputs', 'contextual'],
  'tools-money-jobs': [
    'contextual',
    'inputs.incomeLabel',
    'inputs.essentialsLabel',
    'inputs.essentialsHelp',
    'inputs.savingsLabel',
    'inputs.savingsHelp',
    'headline.kicker',
    'jobs.essentials.label',
    'jobs.working.label',
    'jobs.emergencyFund.label',
    'dignity.headline',
    'dignity.body',
    'disclaimer',
  ],
  'tools-shared': ['inputs', 'scenarios', 'labels', 'warnings'],
};
/**
 * Said differently in Practice. "Working money" reads as "invest it" beside a catalogue of products, and the example
 * follows the language, not the country of the person; and the part for
 * the emergency fund comes out of the amount left. Approved by hand: change them only with a new yes.
 */
const OWN_TEXTS = {
  en: {
    'tools-money-jobs.contextual.headline':
      '{amount} remains after estimated essential expenses in this example.',
    'tools-money-jobs.inputs.essentialsLabel': 'Monthly essential expenses',
    'tools-money-jobs.jobs.essentials.label': 'Essential expenses',
    'tools-money-jobs.jobs.working.label': 'Left after essential expenses',
    'tools-money-jobs.inputs.essentialsHelp': 'Estimated for this example. Adjust to your reality.',
    'tools-money-jobs.contextual.emergencyFund':
      'Comes out of the amount left, not on top of it. In this example, this part goes to an emergency fund first. Example target: {target}. Already there: {current}.',
  },
  'pt-BR': {
    'tools-money-jobs.inputs.essentialsLabel': 'Despesas essenciais do mês',
    'tools-money-jobs.jobs.essentials.label': 'Despesas essenciais',
    'tools-money-jobs.jobs.working.label': 'Sobra após as despesas essenciais',
    'tools-money-jobs.inputs.essentialsHelp': 'Estimado para este exemplo. Ajuste à sua realidade.',
    'tools-money-jobs.contextual.emergencyFund':
      'Sai do valor que sobra, não é um valor a mais. Neste exemplo, vai primeiro para uma reserva de emergência. Meta do exemplo: {target}. Já guardado: {current}.',
  },
  es: {
    'tools-money-jobs.inputs.essentialsLabel': 'Gastos esenciales del mes',
    'tools-money-jobs.jobs.essentials.label': 'Gastos esenciales',
    'tools-money-jobs.jobs.working.label': 'Lo que queda tras los gastos esenciales',
    'tools-money-jobs.inputs.essentialsHelp': 'Estimado para este ejemplo. Ajústalo a tu realidad.',
    'tools-money-jobs.contextual.emergencyFund':
      'Sale del importe que queda, no se suma a él. En este ejemplo, va primero a un fondo de emergencia. Objetivo del ejemplo: {target}. Ya ahorrado: {current}.',
  },
  de: {
    'tools-money-jobs.inputs.essentialsLabel': 'Notwendige Ausgaben im Monat',
    'tools-money-jobs.jobs.essentials.label': 'Notwendige Ausgaben',
    'tools-money-jobs.jobs.working.label': 'Übrig nach den notwendigen Ausgaben',
    'tools-money-jobs.inputs.essentialsHelp':
      'Für dieses Beispiel geschätzt. Passe es an deine Realität an.',
    'tools-money-jobs.contextual.emergencyFund':
      'Ist Teil des Betrags, der übrig bleibt, und kommt nicht noch dazu. In diesem Beispiel geht dieser Teil zuerst in einen Notgroschen. Ziel im Beispiel: {target}. Schon vorhanden: {current}.',
  },
};
const STAND_INS = new Set([
  '@/components/Providers',
  '@/components/UI',
  '@/hooks/useCalculatorAnalytics',
  '@/lib/monitoring/Logger',
  '@/lib/events/ApplicationEventBus',
]);
/** Website code that may never reach the Practice page. */
const FORBIDDEN =
  /src\/lib\/(monitoring|analytics|events|seo|security)\/|src\/config\/|src\/hooks\/|node_modules\/(next|posthog-js|@sentry)\//;

const flat = (value, path) => {
  if (value === undefined) throw new Error(`no text ${path}`);
  return typeof value === 'string'
    ? [[path, value]]
    : Object.entries(value).flatMap(([key, inner]) => flat(inner, `${path}.${key}`));
};
const at = (value, path) => path.split('.').reduce((inner, key) => inner?.[key], value);

function own(packed, locale) {
  for (const [key, text] of Object.entries(OWN_TEXTS[locale])) {
    if (!packed[key]) throw new Error(`no text ${key} to say differently`);
    packed[key] = text;
  }
  return packed;
}

function texts() {
  return Object.fromEntries(
    ['en', 'pt-BR', 'es', 'de'].map((locale) => [
      locale,
      own(
        Object.fromEntries(
          Object.entries(TEXTS).flatMap(([name, blocks]) => {
            const file = JSON.parse(
              readFileSync(join(TRANSLATIONS, locale, `${name}.json`), 'utf8')
            );
            return blocks.flatMap((block) => flat(at(file, block), `${name}.${block}`));
          })
        ),
        locale
      ),
    ])
  );
}

const pack = (css) =>
  build({
    absWorkingDir: HERE,
    entryPoints: ['src/entry.tsx'],
    outfile: 'dist/tools.js',
    tsconfig: 'tsconfig.json',
    bundle: true,
    minify: true,
    write: false,
    metafile: true,
    format: 'iife',
    target: 'es2022',
    define: { 'process.env.NODE_ENV': '"production"', 'process.env': '{}' },
    logLevel: 'error',
    plugins: [
      {
        name: 'practice-tools',
        setup(b) {
          b.onResolve({ filter: /^virtual:/ }, ({ path }) => ({ path, namespace: 'virtual' }));
          b.onLoad({ filter: /.*/, namespace: 'virtual' }, ({ path }) => ({
            contents: `export default ${JSON.stringify(path === 'virtual:css' ? css : texts())}`,
          }));
          // The website loads its long price series only for calculators that are not packed here.
          b.onLoad({ filter: /market-data\/data\/monthly\w+\.json$/ }, () => ({
            contents: "throw new Error('this series is not packed')",
            loader: 'js',
          }));
          // A website module nobody uses here (page metadata behind a barrel) drops out of the file.
          b.onResolve(
            { filter: /^(@\/|\.)/ },
            async ({ path, importer, resolveDir, kind, pluginData }) => {
              if (pluginData === 'seen') return undefined;
              if (STAND_INS.has(path)) return { path: join(HERE, 'src/standIns.tsx') };
              if (!path.startsWith('@/') && !importer.startsWith(join(WEB, 'src')))
                return undefined;
              const found = await b.resolve(path, {
                resolveDir,
                kind,
                importer,
                pluginData: 'seen',
              });
              return { ...found, sideEffects: found.path.endsWith('.css') };
            }
          );
        },
      },
    ],
  });

/** The website's design values that `css` uses, directly or through another value. */
function tokens(css) {
  const all = {};
  const file = readFileSync(join(WEB, 'src/styles/design-tokens.css'), 'utf8');
  for (const [, name, value] of file.matchAll(/^\s*(--[\w-]+):\s*([^;]+);/gm)) all[name] ??= value;
  const used = new Map();
  const add = (text) => {
    for (const [, name] of text.matchAll(/var\((--[\w-]+)/g)) {
      if (used.has(name)) continue;
      if (!all[name]) throw new Error(`no value for ${name}`);
      // Text sizes follow the reader's own text size, as everywhere in Practice.
      const px = name.startsWith('--font-size') && /^(\d+)px$/.exec(all[name]);
      used.set(name, px ? `${Number(px[1]) / 16}rem` : all[name]);
      add(all[name]);
    }
  };
  add(css);
  return [...used].map(([name, value]) => `${name}:${value}`).join(';');
}

/** `all:initial` first: hyphenation and word breaking would otherwise leak in from the page. A word breaks only where it does not fit. */
function styles(css) {
  const base =
    ':host{all:initial;display:block;overflow-wrap:break-word;container-type:inline-size;color:var(--color-slate-900);' +
    'font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}' +
    '*{box-sizing:border-box}input,button,select{font:inherit;min-height:44px;max-width:100%}' +
    // The website's class for a line that is only heard.
    '.sr-only{position:absolute;width:1px;height:1px;margin:-1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}';
  // The panel is narrower than the window, so widths are measured on the panel.
  // Fields as in the Practice form: an outline of 3:1, and 16px, below which an iPhone zooms the page.
  const fields =
    'input[type][id]{border-color:var(--color-slate-500);font-size:max(16px,1rem)}' +
    'input[type=range]{min-height:44px}' +
    // The website leaves the slider to the browser; the fields around it have a green outline.
    'input[type=range]:focus-visible{outline:2px solid var(--text-brand-accessible);outline-offset:2px}';
  // A choice of up to four: whole rows, and the chosen one marked with an outline of 3:1 as well.
  const choices =
    '[role=group]{display:grid;grid-template-columns:minmax(0,1fr)}' +
    '@container (min-width:300px){[role=group]{grid-template-columns:repeat(2,minmax(0,1fr))}}' +
    '[role=group]>[aria-pressed=true]{box-shadow:inset 0 0 0 2px var(--color-slate-500)}' +
    // High contrast drops shadows and backgrounds.
    '@media (forced-colors:active){[role=group]>[aria-pressed=true]{border:2px solid Highlight}}';
  const own =
    base + css.replace(/@media ?\((max|min)-width:/g, '@container ($1-width:') + fields + choices;
  return `:host{${tokens(own)}}${own}`;
}

const output = (result, end) => result.outputFiles.find(({ path }) => path.endsWith(end));

const css = styles(output(await pack(''), '.css').text);
const result = await pack(css);
const [, { inputs }] = Object.entries(result.metafile.outputs).find(([path]) =>
  path.endsWith('.js')
);
const forbidden = Object.keys(inputs).filter((path) => FORBIDDEN.test(path));
if (forbidden.length) {
  throw new Error(`website code that may not reach the Practice page:\n${forbidden.join('\n')}`);
}
mkdirSync(join(HERE, 'dist'), { recursive: true });
writeFileSync(join(HERE, 'dist/tools.js'), output(result, '.js').contents);
