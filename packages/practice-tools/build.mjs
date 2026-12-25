/** Packs src/entry.tsx and the website's calculators into dist/tools.js. See README.md. */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { build } from 'esbuild';

const HERE = import.meta.dirname;
const WEB = join(HERE, '../../apps/web');
const TRANSLATIONS = join(HERE, '../i18n/translations');

/** Whole blocks of a catalogue, never single keys: a new key inside them is packed by itself. */
const TEXTS = {
  'tools-emergency-fund': ['inputs', 'output', 'contextual'],
  'tools-inflation-impact': ['inputs', 'contextual'],
  'tools-shared': ['inputs', 'scenarios', 'labels', 'warnings'],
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

const flat = (value, path) =>
  typeof value === 'string'
    ? [[path, value]]
    : Object.entries(value).flatMap(([key, inner]) => flat(inner, `${path}.${key}`));

function texts() {
  return Object.fromEntries(
    ['en', 'pt-BR', 'es', 'de'].map((locale) => [
      locale,
      Object.fromEntries(
        Object.entries(TEXTS).flatMap(([name, blocks]) => {
          const file = JSON.parse(readFileSync(join(TRANSLATIONS, locale, `${name}.json`), 'utf8'));
          return blocks.flatMap((block) => flat(file[block], `${name}.${block}`));
        })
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
    '*{box-sizing:border-box}input,button,select{font:inherit;min-height:44px;max-width:100%}';
  // The panel is narrower than the window, so widths are measured on the panel.
  // Fields as in the Practice form: an outline of 3:1, and 16px, below which an iPhone zooms the page.
  const fields = 'input[type][id]{border-color:var(--color-slate-500);font-size:max(16px,1rem)}';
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
