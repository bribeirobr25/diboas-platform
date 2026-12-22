/**
 * SENTRY-LABELS-1 · a Sentry event says where it happened and which commit it ran
 * (register 5.1043, 5.1137; plan P21).
 *
 * Until 2026-12 every production-mode build reported as `production`, laptops included, and every
 * live event said release `0.1.0`: our own `release` option overrode the commit the SDK injects.
 *
 * - The table: which builds may call themselves `production`.
 * - The real `next.config.js`: the label and the SDK's release reach the build.
 * - The real SDK, in its browser, Node and Edge builds, with our real config files: the client's
 *   options and a recorded envelope carry both labels; a local build sends nothing from a server.
 * - Source: no config file passes a `release` or labels by NODE_ENV; turbo.json lists VERCEL_ENV.
 *
 * Limit: it cannot see what Vercel sets on a real build. The production read covers that.
 *
 * @vitest-environment happy-dom
 */
import { createRequire } from 'node:module';
import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { promisify } from 'node:util';
import { stripComments } from '@diboas/test-support';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const require = createRequire(import.meta.url);
const WEB = resolve(__dirname, '../../../..');
const CONFIG_PATH = join(WEB, 'next.config.js');
const SDK = join(dirname(require.resolve('@sentry/nextjs/package.json')), 'build/esm');
const STUB_DSN = 'https://0123456789abcdef0123456789abcdef@o0.ingest.sentry.io/0';
const COMMIT = '516e87ca39960d1d941e52768256aa60199e1b61';
/** Shaped like an organization token, plainly not one. */
const TOKEN = `sntrys_${'x'.repeat(20)}`;

const build = require(join(WEB, 'scripts/sentry-build-env.cjs')) as {
  deployEnvironment: (env: Record<string, string | undefined>) => string;
  missingUploadVariables: (env: Record<string, string | undefined>) => string[];
  buildWarnings: (env: Record<string, string | undefined>, release?: string) => string[];
  reportUploadError: (error: unknown, env?: Record<string, string | undefined>) => void;
};

type Runtime = 'browser' | 'node' | 'edge';
const RUNTIMES: Record<Runtime, { sdk: string; config: string }> = {
  browser: { sdk: 'index.client.js', config: 'src/instrumentation-client.ts' },
  node: { sdk: 'index.server.js', config: 'sentry.server.config.ts' },
  edge: { sdk: 'edge/index.js', config: 'sentry.edge.config.ts' },
};

vi.mock('botid/client/core', () => ({ initBotId: vi.fn() }));

afterEach(() => {
  vi.doUnmock('@sentry/nextjs');
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  delete require.cache[CONFIG_PATH];
});

describe('SENTRY-LABELS-1 · which build may say production', () => {
  it.each([
    ['production', 'production', 'production'],
    ['production', 'preview', 'preview'],
    ['production', 'development', 'local'],
    ['production', '', 'local'],
    ['production', undefined, 'local'],
    ['development', undefined, 'development'],
    ['development', 'production', 'development'],
    ['test', undefined, 'test'],
    [undefined, undefined, 'development'],
  ])('should label NODE_ENV=%s with VERCEL_ENV=%s as %s', (NODE_ENV, VERCEL_ENV, label) => {
    expect(build.deployEnvironment({ NODE_ENV, VERCEL_ENV })).toBe(label);
  });
});

describe('SENTRY-LABELS-1 · a Vercel build that lost VERCEL_ENV', () => {
  const env = { NODE_ENV: 'production', VERCEL: '1', NEXT_PUBLIC_SENTRY_DSN: STUB_DSN };

  it('should be unknown, which still sends, and say so in the build log', () => {
    expect(build.deployEnvironment(env)).toBe('unknown');
    expect(build.buildWarnings(env, COMMIT).join()).toContain('VERCEL_ENV');
  });

  it('should stay local on a laptop whose pulled file sets VERCEL and development', () => {
    expect(build.deployEnvironment({ ...env, VERCEL_ENV: 'development' })).toBe('local');
  });
});

describe('SENTRY-LABELS-1 · the build says what is missing', () => {
  const complete = {
    NODE_ENV: 'production',
    VERCEL_ENV: 'production',
    NEXT_PUBLIC_SENTRY_DSN: STUB_DSN,
    SENTRY_AUTH_TOKEN: 'stub-token',
    SENTRY_ORG: 'stub-org-value',
    SENTRY_PROJECT: 'stub-project-value',
  };

  it('should print nothing when the production build is complete', () => {
    expect(build.buildWarnings(complete, COMMIT)).toEqual([]);
  });

  it.each(['SENTRY_AUTH_TOKEN', 'SENTRY_ORG', 'SENTRY_PROJECT'])(
    'should name %s, and no value, when it is unset',
    (name) => {
      const text = build.buildWarnings({ ...complete, [name]: undefined }, COMMIT).join('\n');
      expect(text).toContain(name);
      expect(text).not.toMatch(/stub-/);
    }
  );

  it('should not ask for the organization when the token carries it', () => {
    const env = { ...complete, SENTRY_AUTH_TOKEN: TOKEN, SENTRY_ORG: undefined };
    expect(build.missingUploadVariables(env)).toEqual([]);
  });

  it('should say so when no release name was found', () => {
    expect(build.buildWarnings(complete, undefined).join()).toContain('No release name');
  });

  it('should stay silent on a local build and without a DSN', () => {
    const bare = { NODE_ENV: 'production', NEXT_PUBLIC_SENTRY_DSN: STUB_DSN };
    expect(build.buildWarnings(bare)).toEqual([]);
    expect(build.buildWarnings({ NODE_ENV: 'production', VERCEL_ENV: 'production' })).toEqual([]);
  });

  it('should report a failed upload without throwing or printing a token', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const env = { SENTRY_AUTH_TOKEN: 'plain-stub' };
    build.reportUploadError(new Error(`401 for ${TOKEN} and plain-stub`), env);
    const stored = { SENTRY_AUTH_TOKEN: 'plain+/=\n' };
    build.reportUploadError(new Error('plain+/= and plain%2B%2F%3D'), stored);
    build.reportUploadError(new Error(`${TOKEN}%3D%3D_TAIL`), {});
    build.reportUploadError(undefined, {});
    build.reportUploadError(Object.create(null), {});
    expect(warn).toHaveBeenCalledTimes(5);
    const printed = warn.mock.calls.flat().join('\n');
    expect(printed).toContain('401 for [token] and [token]');
    expect(printed).not.toMatch(/sntrys_|plain|TAIL/);
  });
});

describe('SENTRY-LABELS-1 · the real next.config.js', () => {
  function loadConfig(vercelEnv: string) {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('VERCEL_ENV', vercelEnv);
    vi.stubEnv('NEXT_PUBLIC_SENTRY_DSN', STUB_DSN);
    // The top-ranked name: on GitHub's runners GITHUB_SHA would outrank Vercel's.
    vi.stubEnv('SENTRY_RELEASE', COMMIT);
    vi.stubEnv('SENTRY_AUTH_TOKEN', '');
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    delete require.cache[CONFIG_PATH];
    const config = require(CONFIG_PATH) as { env: Record<string, string> };
    return { env: config.env, warned: warn.mock.calls.flat().join('\n') };
  }

  it('should hand the label and the commit to a production build, and name what is missing', () => {
    const { env, warned } = loadConfig('production');
    expect(env.SENTRY_DEPLOY_ENVIRONMENT).toBe('production');
    expect(env._sentryRelease).toBe(COMMIT);
    expect(warned).toContain('SENTRY_AUTH_TOKEN');
  });

  it('should label a laptop build with a pulled development file as local, silently', () => {
    const { env, warned } = loadConfig('development');
    expect(env.SENTRY_DEPLOY_ENVIRONMENT).toBe('local');
    expect(warned).not.toContain('[sentry]');
  });
});

/**
 * The build tool's own hook, from our real config, in a child process (it starts the real upload
 * tool). Its Sentry address is a closed local port, so nothing leaves the machine and the upload
 * always fails.
 */
describe('SENTRY-LABELS-1 · a failed upload in the real build hook', { timeout: 60_000 }, () => {
  it('should be named in the build log, print no token, and let the build go on', async () => {
    const distDir = mkdtempSync(join(tmpdir(), 'sentry-labels-'));
    try {
      const chunks = join(distDir, 'static/chunks');
      mkdirSync(chunks, { recursive: true });
      writeFileSync(join(chunks, 'a.js'), 'var a=1;\n//# sourceMappingURL=a.js.map\n');
      writeFileSync(
        join(chunks, 'a.js.map'),
        '{"version":3,"sources":[],"names":[],"mappings":""}'
      );
      const script = `
        const config = require(${JSON.stringify(CONFIG_PATH)});
        config.compiler.runAfterProductionCompile({ distDir: ${JSON.stringify(distDir)}, projectDir: ${JSON.stringify(WEB)} })
          .then(() => console.log('BUILD-WENT-ON'));`;
      const { stdout, stderr } = await promisify(execFile)(process.execPath, ['-e', script], {
        cwd: WEB,
        env: {
          PATH: process.env.PATH,
          HOME: distDir,
          NODE_ENV: 'production',
          VERCEL_ENV: 'production',
          TURBOPACK: '1',
          NEXT_PUBLIC_SENTRY_DSN: STUB_DSN,
          SENTRY_RELEASE: COMMIT,
          SENTRY_URL: 'http://127.0.0.1:9/',
          SENTRY_ORG: 'stub',
          SENTRY_PROJECT: 'stub',
          SENTRY_AUTH_TOKEN: TOKEN,
        } as unknown as NodeJS.ProcessEnv,
      });
      expect(stdout).toContain('BUILD-WENT-ON');
      expect(stderr).toContain('[sentry] The release or the source-map upload failed');
      expect(stdout + stderr).not.toContain(TOKEN);
      expect(existsSync(join(chunks, 'a.js.map'))).toBe(false);
    } finally {
      rmSync(distDir, { recursive: true, force: true });
    }
  });
});

/** Our real config file on the SDK's own build for that runtime; envelopes are recorded, not sent. */
async function load(runtime: Runtime, label: string | undefined) {
  const { sdk, config } = RUNTIMES[runtime];
  const sent: unknown[] = [];
  const transport = () => ({
    send: async (envelope: unknown) => (sent.push(envelope), {}),
    flush: async () => true,
  });
  vi.doMock('@sentry/nextjs', async () => {
    const real = await import(/* @vite-ignore */ join(SDK, sdk));
    return {
      ...real,
      makeFetchTransport: transport,
      init: (options: Record<string, unknown>) =>
        real.init(runtime === 'browser' ? options : { ...options, transport }),
    };
  });
  vi.stubEnv('NEXT_PUBLIC_SENTRY_DSN', STUB_DSN);
  vi.stubEnv('NODE_ENV', 'production');
  vi.stubEnv('NEXT_PUBLIC_APP_VERSION', '0.1.0');
  vi.stubEnv('_sentryRelease', COMMIT);
  vi.stubEnv('SENTRY_DEPLOY_ENVIRONMENT', label);
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  const Sentry = await import('@sentry/nextjs');
  await import(/* @vite-ignore */ join(WEB, config));
  return { client: Sentry.getClient(), Sentry, sent, warn };
}

describe('SENTRY-LABELS-1 · the real SDK in each runtime', { timeout: 30_000 }, () => {
  beforeEach(() => {
    // The client lives on the global and survives a module reset: without this a case would
    // read the previous case's client.
    delete (globalThis as Record<string, unknown>).__SENTRY__;
    vi.resetModules();
  });

  it.each(['browser', 'node', 'edge'] as const)(
    'should send the commit and the label from %s',
    async (runtime) => {
      const { client, Sentry, sent } = await load(runtime, 'production');
      const options = client!.getOptions();
      expect(options.release).toBe(COMMIT);
      expect(options.environment).toBe('production');

      Sentry.captureException(new Error('label probe'));
      await Sentry.flush(2000);
      const event = (sent as [unknown, [{ type: string }, Record<string, unknown>][]][])
        .flatMap(([, items]) => items)
        .find(([header]) => header.type === 'event')?.[1];
      expect(event).toMatchObject({ release: COMMIT, environment: 'production' });
    }
  );

  it('should run the Edge build in the Edge case, not the Node one', async () => {
    const { client } = await load('edge', 'production');
    const runtime = (client!.getOptions() as { runtime?: { name: string } }).runtime?.name;
    expect(runtime).toBe('vercel-edge');
  });

  it.each(['node', 'edge'] as const)(
    'should not start %s in a local production build, and say so once',
    async (runtime) => {
      const { client, warn } = await load(runtime, 'local');
      expect(client).toBeUndefined();
      expect(warn.mock.calls.filter(([m]) => String(m).includes('[sentry]'))).toHaveLength(1);
    }
  );

  it('should still start the browser in a local production build, labelled local', async () => {
    const { client } = await load('browser', 'local');
    expect(client!.getOptions().environment).toBe('local');
  });

  it.each(['browser', 'node', 'edge'] as const)(
    'should send from %s as unknown when the label is absent',
    async (runtime) => {
      const { client } = await load(runtime, undefined);
      expect(client!.getOptions().environment).toBe('unknown');
    }
  );
});

describe('SENTRY-LABELS-1 · the source', () => {
  it.each(Object.values(RUNTIMES).map(({ config }) => config))(
    'should find no release option and no NODE_ENV or package-version label in %s',
    (file) => {
      const code = stripComments(readFileSync(join(WEB, file), 'utf8'), file);
      expect(code).toContain('Sentry.init(');
      expect(code).not.toMatch(/\brelease\b|NODE_ENV|NEXT_PUBLIC_APP_VERSION/);
    }
  );

  it('should list VERCEL_ENV in the build key, so no cached build carries another label', () => {
    const turbo = JSON.parse(readFileSync(join(WEB, '../../turbo.json'), 'utf8'));
    expect(turbo.tasks.build.env).toContain('VERCEL_ENV');
  });
});
