/**
 * Two promises the lockfile keeps: runtime singletons resolve once (register `5.1083`, plan P16-2),
 * and no version with a known fixed vulnerability comes back (gate `VULN-FLOOR-1`, `5.1053`, plan
 * P23; see `KNOWN_VULNERABLE` below).
 *
 * Dependabot's #1002 re-resolved a dev tree and the lockfile ended with two `@opentelemetry/api`
 * (1.9.1 and 1.10.0) and extra `next` variants, with every check green. Some packages must exist
 * once: OpenTelemetry's api is one global registry (a second copy loses spans and context between
 * Sentry and Next), two `next` variants are two module graphs, React and react-intl carry context
 * across packages, and two `@sentry/core` copies in the website are two Sentry hubs. So:
 *  (a) each WHOLE-INSTALL singleton resolves to exactly one version in `packages:`, and `next` to
 *      exactly one variant in `snapshots:`;
 *  (b) the installed `@opentelemetry/api` satisfies every range the lockfile records for it;
 *  (c) no root override targets a whole-install singleton, except the two named pins below. An
 *      override makes pnpm rewrite every consumer's recorded range to the forced version, so (b)
 *      could not see a version a consumer excludes; this check is what closes that gap;
 *  (d) inside the website's PRODUCTION closure (apps/web's dependencies, walked through
 *      `snapshots:`), the runtime packages Lighthouse also installs in another major
 *      (`@sentry/core`, OpenTelemetry's logs api, the module hooks, react-intl) resolve once;
 *  (e) the pins of `next` agree everywhere they are written, with its lint rules and `postcss`;
 *  (h) what is installed satisfies the range each package.json asks for. A root override rewrites the
 *      range the lockfile records, so a raised range can install nothing new with every check green
 *      (Dependabot's #1142 asked for esbuild ^0.28.0 and kept 0.25.12).
 * (f) and (g), known-vulnerable versions and one webpack, are described where they are checked.
 * Limits: (h) reads dependencies and devDependencies, not peer or optional ones; (b) reads peer
 * ranges only, because the lockfile does not record dependency ranges (the three tightest
 * `@opentelemetry/api` ranges are Sentry's dependencies); (c) is what covers them.
 * The reader fails loudly on a key or range it cannot read, naming where, so a lockfile format
 * change cannot turn this guard vacuous.
 */
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const yaml = require('js-yaml') as { load: (text: string) => unknown };

const REPO = path.resolve(__dirname, '../../../../..');

/** Must resolve once in the whole install. */
const RUNTIME_SINGLETONS = [
  'react',
  'react-dom',
  'next',
  '@opentelemetry/api',
  '@opentelemetry/semantic-conventions',
  'decimal.js',
  '@babel/core',
];
/** Must resolve once inside the website's production closure (Lighthouse brings other majors). */
const WEB_RUNTIME_SINGLETONS = [
  '@sentry/core',
  '@opentelemetry/api-logs',
  'import-in-the-middle',
  'require-in-the-middle',
  'react-intl',
];
/**
 * Overrides allowed on a singleton, by name: `next` is the version policy (CLAUDE.md, three
 * places), semantic-conventions the documented leftover pin (implementation-notes.md).
 */
const ALLOWED_SINGLETON_OVERRIDES = ['next', '@opentelemetry/semantic-conventions'];

/**
 * Every affected range of the advisories the root overrides lift us out of, as GitHub lists them
 * (2026-12-22), other majors and minors included: a later move to `vite` 8.3 must not bring the
 * same critical back. An installed version inside one fails, and so does an override whose lowest
 * allowed version is inside one, even when nothing matches it: three of our own pins had become
 * the reason a vulnerable version stayed (`glob`, `minimatch`, `brace-expansion`).
 * Limits: it knows no advisory published after its last edit (the audit job finds those), and it
 * reads the lockfile, so it cannot see code a package carries inside itself: `glob` 14 bundles its
 * own `minimatch` and `brace-expansion`, so an advisory on either means raising `glob` too.
 */
const KNOWN_VULNERABLE: Readonly<Record<string, { ranges: string[]; advisories: string }>> = {
  vite: {
    ranges: ['<6.4.6', '>=7.0.0 <7.3.8', '>=8.0.0 <8.1.7', '>=8.2.0 <8.2.5', '>=8.3.0 <8.3.7'],
    advisories: 'GHSA-p4f5-76q4-ffq7 (critical)',
  },
  'cross-spawn': {
    ranges: ['<6.0.8', '>=7.0.0 <7.1.1'],
    advisories: 'GHSA-ghv9-86vm-4v8m (critical), GHSA-w3gc-668g-rf8f',
  },
  ws: {
    ranges: ['<5.2.8', '>=6.0.0 <6.2.7', '>=7.0.0 <7.5.14', '>=8.0.0 <8.23.0'],
    advisories: 'GHSA-37g9-w4hg-h9qr',
  },
  zod: { ranges: ['<4.6.6'], advisories: 'GHSA-mrhx-c7xc-m3w5' },
  'smol-toml': { ranges: ['<1.9.0'], advisories: 'GHSA-7w5x-hrqm-74c2, GHSA-r4xh-jqrq-34v2' },
  glob: {
    ranges: ['>=9.0.0 <13.0.7', '>=13.0.5 <14.0.6'],
    advisories: 'GHSA-3g3m-2fjr-6pw4, GHSA-qxr8-q827-836c, GHSA-c6wh-w8c3-cv3g',
  },
  minimatch: {
    ranges: ['<3.1.4', '>=4.0.0 <4.2.5', '>=5.0.0 <5.1.8', '>=6.0.0 <6.2.2', '>=7.0.0 <11.0.10'],
    advisories:
      'GHSA-23c5-xmqv-rm74, GHSA-7r86-cg39-jmmj, GHSA-3ppc-4f35-3m26, GHSA-g3hv-75wg-m249, ' +
      'GHSA-cf2h-pxjq-68xw, GHSA-hqmv-qgp3-jx75, GHSA-c859-jr93-m5j4, GHSA-3924-r96c-gp9w',
  },
  'brace-expansion': {
    ranges: ['<1.1.21', '>=2.0.0 <2.1.7', '>=3.0.0 <3.0.9', '>=4.0.0 <5.0.12'],
    advisories:
      'GHSA-q2hr-2g5m-vwhr, GHSA-rgw5-rvv9-x895, GHSA-qhr7-859c-m2p7, GHSA-6j4f-fj2g-mc7p',
  },
  semver: {
    ranges: ['<5.7.3', '>=6.0.0 <6.3.2', '>=7.0.0 <7.8.6'],
    advisories: 'GHSA-rfgr-cjwv-66j6',
  },
  terser: { ranges: ['<4.8.2', '>=5.0.0 <5.51.3'], advisories: 'GHSA-6jpm-p5cq-9q44' },
  pbkdf2: { ranges: ['<3.1.7'], advisories: 'GHSA-477h-4r7f-fvrx' },
  'postcss-selector-parser': {
    ranges: ['<6.1.5', '>=7.0.0 <7.1.6'],
    advisories: 'GHSA-rj75-hqrm-r3gf',
  },
  'css-what': {
    ranges: ['>=2.0.0 <8.1.0'],
    advisories: 'GHSA-2xp8-p559-r942, GHSA-4x64-245j-54h4, GHSA-9j36-46c5-8qff',
  },
  'js-yaml': {
    ranges: ['<3.15.2', '>=4.0.0 <4.3.2'],
    advisories:
      'GHSA-2883-xcg3-v3hh, GHSA-5p4m-2wfm-xmqj, GHSA-52cp-r559-cp3m, GHSA-h67p-54hq-rp68',
  },
  'serialize-javascript': {
    ranges: ['<7.1.3'],
    advisories: 'GHSA-qj8w-gfj5-8c6v, GHSA-m5mm-p8h7-m29v, GHSA-5c6j-r48x-rmvq',
  },
  next: {
    ranges: ['>=13.0.0 <15.5.31', '>=16.0.0 <16.5.2'],
    advisories:
      'GHSA-4f2j-f7g9-g3gf, GHSA-rq6j-fh97-5944, GHSA-88fg-wmqf-r2vf, GHSA-8887-pcm3-cj28, ' +
      'GHSA-7v27-pfr2-q832, GHSA-v7pf-f7p7-pj9g, GHSA-v3w4-h9c5-whmh, GHSA-ccxq-p9j9-rxm5',
  },
  tmp: {
    ranges: ['<0.2.7'],
    advisories: 'GHSA-7c78-jf6q-g5cm, GHSA-ph9p-34f9-6g65, GHSA-52f5-9888-hmc6',
  },
};

/**
 * Known-bad versions, written by hand and not derived from the table above, so a row that is
 * deleted, narrowed or shifted fails: what `main` installed on 2026-12-22, the first version of
 * each later range, and the last one before a fix.
 */
const MUST_BE_REPORTED = [
  ...['vite@8.1.4', 'vite@8.0.0', 'vite@8.1.6', 'vite@8.2.0', 'vite@8.2.4', 'vite@8.3.0'],
  ...['vite@8.3.6', 'vite@7.0.0', 'vite@7.3.7', 'vite@6.4.5'],
  ...['cross-spawn@7.0.6', 'cross-spawn@7.0.0', 'cross-spawn@7.1.0', 'cross-spawn@6.0.7'],
  ...['ws@8.22.2', 'ws@8.0.0', 'ws@7.0.0', 'ws@7.5.13', 'ws@6.0.0', 'ws@6.2.6', 'ws@5.2.7'],
  ...['zod@4.4.3', 'zod@4.6.5', 'smol-toml@1.7.0', 'smol-toml@1.8.0'],
  ...['glob@10.5.0', 'glob@9.0.0', 'glob@13.0.6', 'glob@13.0.7', 'glob@14.0.5'],
  ...['minimatch@9.0.9', 'minimatch@10.2.3', 'minimatch@11.0.8', 'minimatch@11.0.9'],
  ...['minimatch@7.0.0', 'minimatch@6.0.0', 'minimatch@6.2.1', 'minimatch@5.0.0'],
  ...['minimatch@5.1.7', 'minimatch@4.0.0', 'minimatch@4.2.4', 'minimatch@3.1.3'],
  ...['brace-expansion@5.0.8', 'brace-expansion@5.0.11', 'brace-expansion@4.0.0'],
  ...['brace-expansion@3.0.0', 'brace-expansion@3.0.8', 'brace-expansion@2.0.0'],
  ...['brace-expansion@2.1.6', 'brace-expansion@1.1.20'],
  ...['semver@7.8.5', 'semver@7.0.0', 'semver@6.3.1', 'semver@6.0.0', 'semver@5.7.2'],
  ...['terser@5.49.0', 'terser@5.51.2', 'terser@5.0.0', 'terser@4.8.1'],
  ...['pbkdf2@3.1.6', 'postcss-selector-parser@6.1.4', 'postcss-selector-parser@7.1.4'],
  ...['postcss-selector-parser@7.0.0', 'postcss-selector-parser@7.1.5'],
  ...['css-what@6.2.2', 'css-what@2.0.0', 'css-what@8.0.0'],
  ...['js-yaml@4.0.0', 'js-yaml@4.3.1', 'js-yaml@3.15.1'],
  ...['serialize-javascript@7.0.3', 'serialize-javascript@7.1.2', 'tmp@0.2.6'],
  ...['next@16.4.5', 'next@16.5.1', 'next@16.0.0', 'next@15.5.29', 'next@14.2.35', 'next@13.0.0'],
];

interface Snapshot {
  dependencies?: Record<string, string>;
  optionalDependencies?: Record<string, string>;
}
interface Lockfile {
  overrides?: Record<string, string>;
  importers: Record<
    string,
    {
      dependencies?: Record<string, { version: string }>;
      devDependencies?: Record<string, { version: string }>;
    }
  >;
  packages: Record<string, { peerDependencies?: Record<string, string> } | null>;
  snapshots: Record<string, Snapshot | null>;
}

const KEY = /^((?:@[^/@]+\/)?[^@/][^@]*)@([^@()]+)(\(.*\))?$/;

/** `name@version(peers…)` → parts; throws on a key it cannot read. */
function splitKey(key: string): { name: string; version: string } {
  const m = KEY.exec(key);
  if (!m) throw new Error(`unreadable lockfile key: ${key}`);
  return { name: m[1], version: m[2] };
}

type Version = [number, number, number];
function parseVersion(text: string): Version {
  const m = /^(\d+)\.(\d+)\.(\d+)$/.exec(text.trim());
  if (!m) throw new Error(`unreadable version: ${text}`);
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}
const compare = (a: Version, b: Version) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2];

/** Whether `version` satisfies `range`: `||`, `>=`/`>`/`<=`/`<`/`=`, `^`, `~`, exact. */
function satisfies(version: string, range: string, where = 'a range'): boolean {
  const v = parseVersion(version);
  return range.split('||').some((alternative) =>
    alternative
      .trim()
      .split(/\s+/)
      .every((comparator) => {
        const m = /^(>=|<=|>|<|=|\^|~)?(\d+\.\d+\.\d+)$/.exec(comparator);
        if (!m) throw new Error(`unreadable range "${range}" in ${where}`);
        const [op = '=', bound] = [m[1], parseVersion(m[2])];
        const c = compare(v, bound);
        switch (op) {
          case '>=':
            return c >= 0;
          case '>':
            return c > 0;
          case '<=':
            return c <= 0;
          case '<':
            return c < 0;
          case '^':
            return (
              c >= 0 &&
              (bound[0] > 0
                ? v[0] === bound[0]
                : bound[1] > 0
                  ? v[0] === 0 && v[1] === bound[1]
                  : v[0] === 0 && v[1] === 0 && v[2] === bound[2])
            );
          case '~':
            return c >= 0 && v[0] === bound[0] && v[1] === bound[1];
          default:
            return c === 0;
        }
      })
  );
}

/** (a) Every whole-install singleton that does not resolve to exactly one version or variant. */
function singletonProblems(lock: Lockfile): string[] {
  const versions = new Map<string, Set<string>>();
  for (const key of Object.keys(lock.packages)) {
    const { name, version } = splitKey(key);
    if (!versions.has(name)) versions.set(name, new Set());
    versions.get(name)!.add(version);
  }
  const problems: string[] = [];
  for (const name of RUNTIME_SINGLETONS) {
    const found = [...(versions.get(name) ?? [])];
    if (found.length !== 1)
      problems.push(`${name} resolves to ${found.length} versions (${found.join(', ')})`);
  }
  const nextVariants = Object.keys(lock.snapshots).filter((key) => splitKey(key).name === 'next');
  if (nextVariants.length !== 1) problems.push(`next has ${nextVariants.length} variants`);
  return problems;
}

/** (b) Every recorded peer range for `@opentelemetry/api` that the installed version breaks. */
function otelRangeProblems(lock: Lockfile): string[] {
  const installed = Object.keys(lock.packages)
    .map(splitKey)
    .filter((k) => k.name === '@opentelemetry/api')
    .map((k) => k.version);
  if (installed.length === 0)
    return ['@opentelemetry/api is not installed (the check would be vacuous)'];
  const ranges = Object.entries(lock.packages).flatMap(([key, entry]) => {
    const range = entry?.peerDependencies?.['@opentelemetry/api'];
    return range ? [{ consumer: key, range }] : [];
  });
  if (ranges.length === 0)
    return ['no recorded range for @opentelemetry/api (the check would be vacuous)'];
  return installed.flatMap((version) =>
    ranges
      .filter(({ consumer, range }) => !satisfies(version, range, consumer))
      .map(({ consumer, range }) => `${consumer} needs ${range}, installed ${version}`)
  );
}

/**
 * The package an override selector targets: `a>b@<2` → `b`, `@s/p@>=1` → `@s/p`. A parent `>`
 * sits between two names; a range's `>` follows `@` or a space, so it never splits.
 */
function overrideTarget(selector: string): string {
  const last = selector.split(/(?<=[\w.-])>(?=[@a-zA-Z])/).pop() ?? selector;
  const at = last.indexOf('@', last.startsWith('@') ? 1 : 0);
  return at > 0 ? last.slice(0, at) : last;
}

/** A dependency's snapshot key: `name@version`, or the alias target (`alias: real@1.2.3`). */
function snapshotKey(name: string, version: string): string {
  return /^\d/.test(version) ? `${name}@${version}` : version;
}

/** (c) Overrides that force a whole-install singleton, outside the named pins. */
function overrideProblems(lock: Lockfile): string[] {
  if (!lock.overrides) return [];
  return Object.keys(lock.overrides)
    .filter((selector) => {
      const target = overrideTarget(selector);
      return RUNTIME_SINGLETONS.includes(target) && !ALLOWED_SINGLETON_OVERRIDES.includes(target);
    })
    .map((selector) => `override "${selector}" forces a runtime singleton`);
}

/** The ranges `name@version` is inside; names `what` when the version cannot be read. */
function vulnerableRanges(name: string, version: string, what: string): string[] {
  const entry = Object.hasOwn(KNOWN_VULNERABLE, name) ? KNOWN_VULNERABLE[name] : undefined;
  if (!entry) return [];
  if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error(`cannot judge the version of ${what}`);
  return entry.ranges
    .filter((range) => satisfies(version, range))
    .map((range) => `${what}, inside ${range} (${entry.advisories})`);
}

/** (f) Installed versions, and override targets, inside a known-vulnerable range. */
function vulnerableProblems(lock: Lockfile): string[] {
  const installed = Object.keys(lock.packages)
    .map(splitKey)
    .flatMap(({ name, version }) =>
      vulnerableRanges(name, version, `${name}@${version} (installed)`)
    );
  const allowed = Object.entries(lock.overrides ?? {}).flatMap(([selector, target]) => {
    // `foo: npm:minimatch@9.0.9` installs minimatch, whatever the selector says.
    const alias = /^npm:((?:@[^/@]+\/)?[^@/]+)@(.+)$/.exec(target);
    const name = alias ? alias[1] : overrideTarget(selector);
    // `^1.2.3`, `~1.2.3`, `>=1.2.3` and `1.2.3` all allow 1.2.3 and nothing lower.
    const lowest = (alias ? alias[2] : target).trim().replace(/^(?:\^|~|>=)/, '');
    return vulnerableRanges(name, lowest, `override "${selector}": "${target}"`);
  });
  return [...installed, ...allowed];
}

/** (g) webpack's peer variants: two graphs break `build-storybook` (`5.734`). */
function webpackVariants(lock: Lockfile): string[] {
  return Object.keys(lock.snapshots).filter((key) => splitKey(key).name === 'webpack');
}

/**
 * The production closure of one importer, as snapshot keys. A workspace package (`link:`) is
 * followed into its own importer, so the website's `@diboas/*` packages count too.
 */
function productionClosure(lock: Lockfile, importer: string): Set<string> {
  const seen = new Set<string>();
  const importersSeen = new Set<string>();
  const queue: string[] = [];
  const addImporter = (id: string) => {
    if (importersSeen.has(id)) return;
    importersSeen.add(id);
    if (!lock.importers[id]) throw new Error(`no importer ${id} in the lockfile`);
    const deps = lock.importers[id].dependencies ?? {};
    if (id === importer && Object.keys(deps).length === 0)
      throw new Error(`importer ${id} has no production dependencies`);
    for (const [name, { version }] of Object.entries(deps)) {
      if (version.startsWith('link:'))
        addImporter(path.posix.normalize(path.posix.join(id, version.slice('link:'.length))));
      else queue.push(snapshotKey(name, version));
    }
  };
  addImporter(importer);
  while (queue.length > 0) {
    const key = queue.pop()!;
    if (seen.has(key)) continue;
    seen.add(key);
    const snapshot = lock.snapshots[key];
    for (const deps of [snapshot?.dependencies, snapshot?.optionalDependencies])
      for (const [name, version] of Object.entries(deps ?? {}))
        if (!version.startsWith('link:')) queue.push(snapshotKey(name, version));
  }
  return seen;
}

/** (d) Website-runtime singletons with more or fewer than one version in its production closure. */
function webClosureProblems(lock: Lockfile): string[] {
  const versions = new Map<string, Set<string>>();
  for (const key of productionClosure(lock, 'apps/web')) {
    const { name, version } = splitKey(key);
    if (!versions.has(name)) versions.set(name, new Set());
    versions.get(name)!.add(version);
  }
  return WEB_RUNTIME_SINGLETONS.flatMap((name) => {
    const found = [...(versions.get(name) ?? [])];
    return found.length === 1
      ? []
      : [
          `${name} resolves to ${found.length} versions in apps/web production (${found.join(', ')})`,
        ];
  });
}

const lockfile = yaml.load(fs.readFileSync(path.join(REPO, 'pnpm-lock.yaml'), 'utf8')) as Lockfile;

const apiVersion = () =>
  splitKey(Object.keys(lockfile.packages).find((k) => splitKey(k).name === '@opentelemetry/api')!)
    .version;

describe('lockfile runtime singletons (5.1083)', () => {
  it('should read every packages and snapshots key (the reader is not blind)', () => {
    expect(Object.keys(lockfile.packages).length).toBeGreaterThan(500);
    expect(() => Object.keys(lockfile.packages).forEach(splitKey)).not.toThrow();
    expect(() => Object.keys(lockfile.snapshots).forEach(splitKey)).not.toThrow();
    expect(productionClosure(lockfile, 'apps/web').size).toBeGreaterThan(50);
  });

  it('should resolve each runtime singleton to exactly one version, and next to one variant', () => {
    expect(singletonProblems(lockfile)).toEqual([]);
  });

  it('should install an @opentelemetry/api that every recorded range accepts', () => {
    expect(otelRangeProblems(lockfile)).toEqual([]);
  });

  it('should force no runtime singleton through an override outside the named pins', () => {
    expect(overrideProblems(lockfile)).toEqual([]);
  });

  it("should resolve the website's runtime singletons once in its production closure", () => {
    expect(webClosureProblems(lockfile)).toEqual([]);
  });

  it('should fail a second @opentelemetry/api, a second next variant and a missing singleton', () => {
    const version = apiVersion();
    const [major, minor] = parseVersion(version);
    const nextMinor = `${major}.${minor + 1}.0`;
    const nextKey = Object.keys(lockfile.snapshots).find((k) => splitKey(k).name === 'next')!;

    const splitApi: Lockfile = {
      ...lockfile,
      packages: { ...lockfile.packages, [`@opentelemetry/api@${nextMinor}`]: {} },
    };
    expect(singletonProblems(splitApi)).toEqual([
      `@opentelemetry/api resolves to 2 versions (${version}, ${nextMinor})`,
    ]);

    const splitNext: Lockfile = {
      ...lockfile,
      snapshots: { ...lockfile.snapshots, [`${nextKey}(@extra/peer@1.0.0)`]: {} },
    };
    expect(singletonProblems(splitNext)).toEqual(['next has 2 variants']);

    const withoutReact: Lockfile = {
      ...lockfile,
      packages: Object.fromEntries(
        Object.entries(lockfile.packages).filter(([k]) => splitKey(k).name !== 'react')
      ),
    };
    expect(singletonProblems(withoutReact)).toEqual(['react resolves to 0 versions ()']);
  });

  it('should fail an installed @opentelemetry/api that a recorded range excludes', () => {
    const version = apiVersion();
    const excluding: Lockfile = {
      ...lockfile,
      packages: {
        ...lockfile.packages,
        'future-consumer@1.0.0': { peerDependencies: { '@opentelemetry/api': `>${version}` } },
      },
    };
    expect(otelRangeProblems(excluding)).toEqual([
      `future-consumer@1.0.0 needs >${version}, installed ${version}`,
    ]);
  });

  it('should fail an override that forces a singleton, and allow the named pins', () => {
    const forced: Lockfile = {
      ...lockfile,
      overrides: {
        ...lockfile.overrides,
        '@opentelemetry/api': '1.10.0',
        'some>react@<19': '18.0.0',
      },
    };
    expect(overrideProblems(forced)).toEqual([
      'override "@opentelemetry/api" forces a runtime singleton',
      'override "some>react@<19" forces a runtime singleton',
    ]);
    expect(overrideTarget('rollup@>=4.0.0 <4.59.0')).toBe('rollup');
    expect(overrideTarget('lighthouse>axe-core')).toBe('axe-core');
    expect(overrideTarget('@opentelemetry/semantic-conventions')).toBe(
      '@opentelemetry/semantic-conventions'
    );
  });

  it("should fail a second @sentry/core inside the website's production closure", () => {
    const webSentry = Object.entries(lockfile.importers['apps/web'].dependencies ?? {}).find(
      ([name]) => name === '@sentry/nextjs'
    )!;
    const sentryKey = `@sentry/nextjs@${webSentry[1].version}`;
    const snapshot = lockfile.snapshots[sentryKey]!;
    const tampered: Lockfile = {
      ...lockfile,
      snapshots: {
        ...lockfile.snapshots,
        [sentryKey]: {
          ...snapshot,
          dependencies: { ...snapshot.dependencies, '@sentry/core': '10.0.0', extra: '1.0.0' },
        },
        '@sentry/core@10.0.0': {},
        'extra@1.0.0': { dependencies: { '@sentry/core': snapshot.dependencies!['@sentry/core'] } },
      },
    };
    expect(webClosureProblems(tampered)).toEqual([
      expect.stringMatching(/^@sentry\/core resolves to 2 versions in apps\/web production/),
    ]);
  });

  it('should read the range forms the lockfile uses, and name where it cannot read one', () => {
    expect(satisfies('1.9.1', '>=1.0.0 <1.10.0')).toBe(true);
    expect(satisfies('1.10.0', '>=1.0.0 <1.10.0')).toBe(false);
    expect(satisfies('1.9.1', '^1.3.0')).toBe(true);
    expect(satisfies('2.0.0', '^1.3.0')).toBe(false);
    expect(satisfies('1.9.1', '~1.9.0 || 2.0.0')).toBe(true);
    expect(() => satisfies('1.9.1', '1.x', 'pkg@1.0.0')).toThrow(
      'unreadable range "1.x" in pkg@1.0.0'
    );
  });
});

describe('the next version is one decision, written in five places (5.867)', () => {
  interface Manifest {
    dependencies?: Record<string, string>;
    devDependencies?: Record<string, string>;
    pnpm?: { overrides?: Record<string, string> };
  }
  const manifest = (dir: string) =>
    JSON.parse(fs.readFileSync(path.join(REPO, dir, 'package.json'), 'utf8')) as Manifest;
  const installed = (name: string) =>
    Object.keys(lockfile.packages)
      .map(splitKey)
      .filter((k) => k.name === name)
      .map((k) => k.version);

  it('should pin the same exact version in both apps and the root override, and install it', () => {
    const pins = [
      manifest('apps/web').dependencies?.next,
      manifest('apps/sandbox').dependencies?.next,
      manifest('.').pnpm?.overrides?.next,
    ];
    expect(pins[0]).toMatch(/^\d+\.\d+\.\d+$/);
    expect(pins).toEqual([pins[0], pins[0], pins[0]]);
    expect(installed('next')).toEqual([pins[0]]);
    expect(lockfile.overrides?.next).toBe(pins[0]);
  });

  it("should lint with next's own minor version, and pin postcss to the one next uses", () => {
    const [next] = installed('next');
    const minor = (v: string) => v.split('.').slice(0, 2).join('.');
    expect(installed('eslint-config-next').map(minor)).toEqual([minor(next)]);
    for (const app of ['apps/web', 'apps/sandbox'])
      expect(manifest(app).devDependencies?.['eslint-config-next'], app).toBe(
        `^${installed('eslint-config-next')[0]}`
      );
    const nextKey = Object.keys(lockfile.snapshots).find((k) => splitKey(k).name === 'next')!;
    expect(manifest('apps/web').devDependencies?.postcss).toBe(
      lockfile.snapshots[nextKey]?.dependencies?.postcss
    );
  });
});

describe('lockfile known-vulnerable versions (VULN-FLOOR-1, 5.1053)', () => {
  it('should install no version, and allow none by override, inside a known-vulnerable range', () => {
    expect(vulnerableProblems(lockfile)).toEqual([]);
  });

  it('should report every known-bad version, installed or allowed by an override', () => {
    const judge = (lock: Partial<Lockfile>) =>
      vulnerableProblems({ ...lockfile, packages: {}, overrides: {}, ...lock }).length > 0;
    const missed = MUST_BE_REPORTED.filter((key) => {
      const { name, version } = splitKey(key);
      return (
        !judge({ packages: { [key]: {} } }) || !judge({ overrides: { [name]: `^${version}` } })
      );
    });
    expect(missed).toEqual([]);
    // Every row has a known-bad version, so a new row needs one too.
    const named = new Set(MUST_BE_REPORTED.map((key) => splitKey(key).name));
    expect(Object.keys(KNOWN_VULNERABLE).filter((name) => !named.has(name))).toEqual([]);
  });

  it('should name the version, the range and the advisory when one comes back', () => {
    const planted: Lockfile = {
      ...lockfile,
      packages: { ...lockfile.packages, 'vite@8.3.0': {} },
      overrides: { ...lockfile.overrides, 'a>tmp@<1.0.0': '>=0.2.6', x: 'npm:minimatch@9.0.9' },
    };
    expect(vulnerableProblems(planted)).toEqual([
      expect.stringMatching(/^vite@8\.3\.0 \(installed\), inside >=8\.3\.0 <8\.3\.7 .*GHSA-p4f5/),
      expect.stringMatching(/^override "a>tmp@<1\.0\.0": ">=0\.2\.6", inside <0\.2\.7/),
      expect.stringMatching(/^override "x": "npm:minimatch@9\.0\.9", inside >=7\.0\.0/),
    ]);
  });

  it('should accept the first fixed version of every range (the bounds are not too wide)', () => {
    const fixed = Object.entries(KNOWN_VULNERABLE).flatMap(([name, { ranges }]) =>
      ranges.map((range) => `${name}@${range.split('<')[1]}`)
    );
    const packages = Object.fromEntries(fixed.map((key) => [key, {}]));
    // glob 13.0.7 fixes one advisory and is inside the next; every other bound is clean.
    expect(vulnerableProblems({ ...lockfile, overrides: {}, packages })).toEqual([
      expect.stringMatching(/^glob@13\.0\.7 \(installed\), inside >=13\.0\.5 <14\.0\.6/),
    ]);
  });

  it('should refuse a version it cannot read for a listed package, and ignore other packages', () => {
    const withOverride = (overrides: Record<string, string>) => () =>
      vulnerableProblems({ ...lockfile, overrides });
    for (const target of ['latest', '<15.0.0', '15.0.0-rc.1', '>=14.0.6 <15.0.0'])
      expect(withOverride({ glob: target })).toThrow(
        `cannot judge the version of override "glob": "${target}"`
      );
    expect(withOverride({ 'left-pad': '-', constructor: 'workspace:*' })()).toEqual([]);
  });

  it('should keep one webpack variant (5.734), and see a second', () => {
    expect(webpackVariants(lockfile)).toHaveLength(1);
    const [only] = webpackVariants(lockfile);
    const split = {
      ...lockfile,
      snapshots: { ...lockfile.snapshots, [`${only}(@x/y@1.0.0)`]: {} },
    };
    expect(webpackVariants(split)).toHaveLength(2);
  });
});

type Manifest = Partial<Record<'dependencies' | 'devDependencies', Record<string, string>>>;

/** (h) Every range a package.json asks for that the installed version does not satisfy. */
function unmetRanges(lock: Lockfile, manifests: Record<string, Manifest>): string[] {
  const problems: string[] = [];
  let read = 0;
  for (const [dir, manifest] of Object.entries(manifests))
    for (const field of ['dependencies', 'devDependencies'] as const)
      for (const [name, range] of Object.entries(manifest[field] ?? {})) {
        if (/^(?:workspace|link):/.test(range)) continue;
        const version = lock.importers[dir]?.[field]?.[name]?.version.split('(')[0];
        read += 1;
        if (!version) problems.push(`${dir} asks for ${name}, which is not installed`);
        else {
          const asked = `${dir} asks for ${name} ${range}`;
          try {
            if (!satisfies(version, range)) problems.push(`${asked}, installed ${version}`);
          } catch {
            problems.push(`${asked}, installed ${version}: this check cannot read one of them`);
          }
        }
      }
  return read > 0 ? problems : ['no range read (the check would be vacuous)'];
}

describe('what is installed is what the package files ask for (5.1153)', () => {
  const readManifests = (): Record<string, Manifest> =>
    Object.fromEntries(
      Object.keys(lockfile.importers).map((dir) => [
        dir,
        JSON.parse(fs.readFileSync(path.join(REPO, dir, 'package.json'), 'utf8')) as Manifest,
      ])
    );

  it('should install a version every package.json accepts', () => {
    expect(unmetRanges(lockfile, readManifests())).toEqual([]);
  });

  it('should read the package files of the root, both apps and the packages', () => {
    expect(Object.keys(readManifests())).toEqual(
      expect.arrayContaining(['.', 'apps/web', 'apps/sandbox', 'packages/email'])
    );
  });

  it('should report a raised range an override keeps from installing (#1142)', () => {
    const manifests = readManifests();
    manifests['packages/practice-tools'].devDependencies!.esbuild = '^999.0.0';
    expect(unmetRanges(lockfile, manifests).join()).toMatch(
      /practice-tools asks for esbuild \^999\.0\.0, installed \d/
    );
  });

  it('should name the package when it cannot read a range, and go on', () => {
    const manifests = { 'packages/email': { dependencies: { resend: '6.x', gone: '^1.0.0' } } };
    expect(unmetRanges(lockfile, manifests)).toEqual([
      expect.stringMatching(/email asks for resend 6\.x, installed .*cannot read/),
      'packages/email asks for gone, which is not installed',
    ]);
  });

  it('should report a package that is asked for and not installed, and an empty read', () => {
    const manifests = { 'apps/web': { dependencies: { 'not-there': '^1.0.0' } } };
    expect(unmetRanges(lockfile, manifests)).toEqual([
      'apps/web asks for not-there, which is not installed',
    ]);
    expect(unmetRanges(lockfile, {})).toEqual(['no range read (the check would be vacuous)']);
  });
});
