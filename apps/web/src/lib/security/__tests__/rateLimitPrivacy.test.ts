/**
 * Rate limiting keeps no visitor IPs beyond its own window (5.937) and no two routes share a
 * counter by accident (5.939). Fifteenth audit, agent A.
 *
 * Upstash's `analytics: true` records every identifier (`<operation>:<IP>`) in hourly keys that
 * never expire; nothing in the code reads them, and the privacy policy keeps an IP for at most
 * 90 days. Every limiter must say `analytics: false` explicitly (the library default could
 * change), so the source is scanned, comments stripped (5.623).
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { stripComments } from '@diboas/test-support';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const REPO = resolve(__dirname, '../../../../../..');

function sourceFiles(dir: string): string[] {
  return (readdirSync(dir, { recursive: true }) as string[])
    .map((f) => f.replace(/\\/g, '/'))
    .filter(
      (f) => /\.(ts|tsx|mjs|js)$/.test(f) && !/(__tests__|\.test\.|node_modules|\.next)/.test(f)
    )
    .map((f) => join(dir, f));
}

/** Every `new Ratelimit({ … })` with the text of its options object. */
export function limiterOptions(code: string): string[] {
  return constructorOptions(code, 'Ratelimit');
}

/** Every `new <ctor>({ … })` with the text of its options object. */
export function constructorOptions(code: string, ctor: string): string[] {
  const out: string[] = [];
  for (const m of code.matchAll(new RegExp(`new\\s+${ctor}\\s*\\(\\s*\\{`, 'g'))) {
    let depth = 0;
    let i = m.index! + m[0].length - 1;
    const start = i;
    for (; i < code.length; i += 1) {
      if (code[i] === '{') depth += 1;
      else if (code[i] === '}' && --depth === 0) break;
    }
    out.push(code.slice(start, i + 1));
  }
  return out;
}

const unsafe = (options: string) => !/\banalytics\s*:\s*false\b/.test(options);

describe('rate limiting stores no visitor IPs for analytics (5.937)', () => {
  const found = ['apps/web/src', 'apps/sandbox/src', 'packages']
    .flatMap((d) => sourceFiles(join(REPO, d)))
    .flatMap((file) =>
      limiterOptions(stripComments(readFileSync(file, 'utf8'))).map((o) => ({ file, o }))
    );

  it('should find the limiters (the scan is not vacuous)', () => {
    expect(found.length).toBeGreaterThanOrEqual(3);
  });

  it('should build every Upstash limiter with analytics: false', () => {
    expect(found.filter(({ o }) => unsafe(o)).map(({ file }) => file)).toEqual([]);
  });

  it.each([
    ['analytics: true', '{ redis, limiter: x, analytics: true, prefix: p }', true],
    ['analytics left out (the library default)', '{ redis, limiter: x, prefix: p }', true],
    ['analytics: false', '{ redis, limiter: x, analytics: false, prefix: p }', false],
  ])('should judge %s', (_label, options, isUnsafe) => {
    expect(unsafe(limiterOptions(`new Ratelimit(${options})`)[0])).toBe(isUnsafe);
  });
});

/**
 * RL-TIMEOUT-1, source half (P15 B1b, 5.1085): every website limiter waits
 * `RATE_LIMIT_TIMEOUT_MS`, not the library's 5000 ms fail-open, and every website Redis client
 * aborts each request with the FUNCTION form of the signal (a fixed signal aborts once and then
 * fails every later request). The sandbox's market limiter sets the timeout and no abort
 * (registered as a similar case), so this scan reads apps/web.
 */
describe('every website limiter has the timeout and every Redis client the abort (RL-TIMEOUT-1)', () => {
  const web = sourceFiles(join(REPO, 'apps/web/src')).map((file) => ({
    file,
    code: stripComments(readFileSync(file, 'utf8')),
  }));
  const limiters = web.flatMap(({ file, code }) =>
    constructorOptions(code, 'Ratelimit').map((o) => ({ file, o }))
  );
  const clients = web.flatMap(({ file, code }) =>
    constructorOptions(code, 'Redis').map((o) => ({ file, o }))
  );
  const timed = (o: string) =>
    /\btimeout\s*:\s*RATE_LIMIT_TIMEOUT_MS\s*[,}]/.test(o) && !/\.\.\./.test(o);
  const aborted = (o: string) =>
    /\bsignal\s*:\s*\(\s*\)\s*=>\s*AbortSignal\.timeout\(\s*REDIS_REQUEST_ABORT_MS\s*\)\s*[,}]/.test(
      o
    ) && !/\.\.\./.test(o);

  // Every file of the website, not only src: middleware, config and scripts too.
  const WEB = join(REPO, 'apps/web');
  const everyWebFile = [
    ...readdirSync(WEB)
      .filter((f) => /\.(ts|tsx|mjs|js)$/.test(f))
      .map((f) => join(WEB, f)),
    ...['src', 'scripts'].flatMap((d) => sourceFiles(join(WEB, d))),
  ];
  const LIMITER_FILE = join(WEB, 'src/lib/security/rateLimiter.ts');

  it('should import the Upstash packages only in rateLimiter.ts when scanning all of apps/web', () => {
    // Only files whose raw text names the scope are parsed: an import needs the literal
    // `@upstash`, and parsing every file of apps/web timed out under coverage (as 5.1103).
    const importers = everyWebFile.filter((file) => {
      const raw = readFileSync(file, 'utf8');
      return (
        raw.includes('@upstash') &&
        /(from\s*|import\(\s*|require\(\s*)['"]@upstash\/(ratelimit|redis)/.test(stripComments(raw))
      );
    });
    expect(importers).toEqual([LIMITER_FILE]);
  });

  it('should see every construction (inline options, no fromEnv, exact counts) when reading rateLimiter.ts', () => {
    const code = stripComments(readFileSync(LIMITER_FILE, 'utf8'));
    expect(code.match(/new\s+Ratelimit\s*\(/g)?.length).toBe(
      constructorOptions(code, 'Ratelimit').length
    );
    expect(code.match(/new\s+Redis\s*\(/g)?.length).toBe(constructorOptions(code, 'Redis').length);
    expect(code).not.toMatch(/\bfromEnv\b/);
    expect(code).toMatch(/import\s*\{\s*Ratelimit\s*\}\s*from\s*'@upstash\/ratelimit'/);
    expect(code).toMatch(/import\s*\{\s*Redis\s*\}\s*from\s*'@upstash\/redis'/);
    expect(constructorOptions(code, 'Ratelimit')).toHaveLength(3);
    expect(constructorOptions(code, 'Redis')).toHaveLength(2);
  });

  /* P15 B1c (TUNNEL-OPEN-1): the Sentry relay keeps its own memory window, so the dedicated
   * Upstash limiter has one caller, the email limiter. A second call site would put a route back
   * on a store that refuses in production when Upstash is missing. */
  it('should call createDedicatedLimiter once, for the email limiter only', () => {
    const code = stripComments(readFileSync(LIMITER_FILE, 'utf8'));
    const calls = [...code.matchAll(/\bcreateDedicatedLimiter\s*\(([^)]*)\)/g)]
      .map((m) => m[1])
      .filter((args) => !/:\s*number/.test(args)); // the declaration's own parameter list
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatch(/'signup:email:'/);
  });

  it('should find the three limiters and the two Redis clients (the scan is not vacuous)', () => {
    expect(limiters.length).toBeGreaterThanOrEqual(3);
    expect(clients.length).toBeGreaterThanOrEqual(2);
  });

  it('should give every limiter timeout: RATE_LIMIT_TIMEOUT_MS', () => {
    expect(limiters.filter(({ o }) => !timed(o)).map(({ file }) => file)).toEqual([]);
  });

  it('should give every Redis client the function-form abort signal', () => {
    expect(clients.filter(({ o }) => !aborted(o)).map(({ file }) => file)).toEqual([]);
  });

  it.each([
    ['the timeout', '{ redis, analytics: false, timeout: RATE_LIMIT_TIMEOUT_MS }', true],
    ['no timeout (the library default)', '{ redis, analytics: false }', false],
    ['a literal timeout', '{ redis, timeout: 5000 }', false],
  ])('should judge a limiter with %s', (_label, options, ok) => {
    expect(timed(constructorOptions(`new Ratelimit(${options})`, 'Ratelimit')[0])).toBe(ok);
  });

  it.each([
    [
      'the function form',
      '{ url, token, signal: () => AbortSignal.timeout(REDIS_REQUEST_ABORT_MS) }',
      true,
    ],
    [
      'a fixed signal',
      '{ url, token, signal: AbortSignal.timeout(REDIS_REQUEST_ABORT_MS) }',
      false,
    ],
    ['no signal', '{ url, token }', false],
  ])('should judge a Redis client with %s', (_label, options, ok) => {
    expect(aborted(constructorOptions(`new Redis(${options})`, 'Redis')[0])).toBe(ok);
  });
});

const checkRateLimit = vi.fn();
vi.mock('@/lib/security/rateLimiter', () => ({
  checkRateLimit: (...a: unknown[]) => checkRateLimit(...a),
  getClientIP: () => '198.51.100.1',
  createRateLimitHeaders: () => ({}),
}));

describe('each OG route has its own rate-limit counter (5.939)', () => {
  beforeEach(() => {
    checkRateLimit
      .mockReset()
      .mockResolvedValue({ success: false, limit: 1, remaining: 0, reset: 0 });
  });

  it('should key /api/og/[page] and /api/og/share apart', async () => {
    const page = await import('@/app/api/og/[page]/route');
    await page.GET(new Request('https://diboas.com/api/og/about'), {
      params: Promise.resolve({ page: 'about' }),
    });
    const share = await import('@/app/api/og/share/route');
    const { NextRequest } = await import('next/server');
    await share.GET(new NextRequest('https://diboas.com/api/og/share?type=waitlist&position=5'));
    const keys = checkRateLimit.mock.calls.map((c) => c[0]);
    expect(keys).toEqual(['og-page:198.51.100.1', 'og-share:198.51.100.1']);
  });
});
