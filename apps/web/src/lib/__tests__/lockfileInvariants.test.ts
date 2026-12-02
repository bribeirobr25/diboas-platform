/**
 * Runtime singletons resolve once (register `5.1083`, plan P16-2).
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
 *      (`@sentry/core`, OpenTelemetry's logs api, the module hooks, react-intl) resolve once.
 * Limits: (b) reads peer ranges only, because the lockfile does not record dependency ranges (the
 * three tightest `@opentelemetry/api` ranges are Sentry's dependencies); (c) is what covers them.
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

interface Snapshot {
  dependencies?: Record<string, string>;
  optionalDependencies?: Record<string, string>;
}
interface Lockfile {
  overrides?: Record<string, string>;
  importers: Record<string, { dependencies?: Record<string, { version: string }> }>;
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
