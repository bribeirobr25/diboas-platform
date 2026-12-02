/**
 * Our tunnel handler stays the one that answers `/api/monitoring` (plan P16-2).
 *
 * The browser SDK posts to `/api/monitoring?o=…&p=…`. `withSentryConfig` adds its own rewrite of
 * that exact path straight to `o<org>.ingest.sentry.io`. Our handler (`src/app/api/monitoring/
 * route.ts`, with its per-IP rate limit, 1 MB cap and DSN host allowlist) wins only because:
 *  1. there is no `app/sentry-tunnel/route.*` file. From `@sentry/nextjs` 10.77.1 such a file makes
 *     Sentry rewrite the tunnel path to it, in `beforeFiles`; and
 *  2. the composed config's `rewrites()` returns a plain array, so Sentry's rules land in
 *     `afterFiles`, which Next tries only after the filesystem routes (our app route). If the
 *     config, or a BotID update, ever returns the object form with `beforeFiles`, Sentry puts its
 *     rules there and every client event skips our handler.
 * We build with `silent: true`, so no build log would say either. See docs/tech/MONITORING_OPS.md
 * § Tunnel route.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { stripComments } from '@diboas/test-support';

const require = createRequire(import.meta.url);
const WEB = resolve(__dirname, '../../../..');
const CONFIG_PATH = join(WEB, 'next.config.js');
const ROUTE = join(WEB, 'src/app/api/monitoring/route.ts');

interface Rewrite {
  source: string;
  destination: string;
}
type Rewrites =
  Rewrite[] | { beforeFiles?: Rewrite[]; afterFiles?: Rewrite[]; fallback?: Rewrite[] };

async function composedRewrites(): Promise<Rewrites> {
  vi.stubEnv('NODE_ENV', 'production');
  // A DSN the SDK accepts, so the config goes through withSentryConfig as production builds do.
  vi.stubEnv(
    'NEXT_PUBLIC_SENTRY_DSN',
    'https://0123456789abcdef0123456789abcdef@o0.ingest.sentry.io/0'
  );
  delete require.cache[require.resolve(CONFIG_PATH)];
  const config = require(CONFIG_PATH) as { rewrites?: () => Promise<Rewrites> };
  if (typeof config.rewrites !== 'function') throw new Error('next.config.js has no rewrites()');
  return config.rewrites();
}

/** Rewrites whose source is the tunnel path, in the phase that runs before our routes. */
function tunnelRulesBeforeFiles(rewrites: Rewrites): Rewrite[] {
  const before = Array.isArray(rewrites) ? [] : (rewrites.beforeFiles ?? []);
  return before.filter((rule) => rule.source.startsWith('/api/monitoring'));
}

afterEach(() => {
  vi.unstubAllEnvs();
  delete require.cache[require.resolve(CONFIG_PATH)];
});

describe('Sentry tunnel handler', { timeout: 20_000 }, () => {
  it('should keep our own tunnel route handler, exporting POST', () => {
    expect(existsSync(ROUTE)).toBe(true);
    expect(stripComments(readFileSync(ROUTE, 'utf8'), ROUTE)).toMatch(
      /export\s+async\s+function\s+POST\s*\(/
    );
  });

  it('should have no sentry-tunnel route that Sentry would rewrite the tunnel to', () => {
    const offenders = ['app', 'src/app']
      .map((dir) => join(WEB, dir, 'sentry-tunnel'))
      .filter((dir) => existsSync(dir))
      .flatMap((dir) => readdirSync(dir).map((name) => join(dir, name)));
    expect(offenders).toEqual([]);
  });

  it("should keep Sentry's tunnel rewrites out of beforeFiles in the composed config", async () => {
    const rewrites = await composedRewrites();
    const all = Array.isArray(rewrites)
      ? rewrites
      : [
          ...(rewrites.beforeFiles ?? []),
          ...(rewrites.afterFiles ?? []),
          ...(rewrites.fallback ?? []),
        ];
    // Not blind: Sentry's tunnel rules are there (they are what would bypass us).
    expect(all.some((rule) => rule.source.startsWith('/api/monitoring'))).toBe(true);
    expect(tunnelRulesBeforeFiles(rewrites)).toEqual([]);
  });

  it('should flag tunnel rules placed in beforeFiles', () => {
    const rule = { source: '/api/monitoring(/?)', destination: 'https://o0.ingest.sentry.io/' };
    expect(tunnelRulesBeforeFiles({ beforeFiles: [rule], afterFiles: [] })).toEqual([rule]);
    expect(tunnelRulesBeforeFiles([rule])).toEqual([]);
  });
});
