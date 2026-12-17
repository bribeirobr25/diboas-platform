/**
 * Every rate limiter in both apps is a sliding window (plan P16-1, five-auditor round 2026-12-02).
 *
 * `@upstash/ratelimit` 2.2.2 made `tokenBucket` (and the reset helper) throw for a few reserved
 * identifiers (`dynamic:global`, `denyList:all`, `events:<ts>`, …). The prefix does not protect us:
 * the library strips it before comparing, and two limiters key on a raw client header (the web
 * general limiter's address key, the sandbox `clientKey`). We are safe only because every limiter we build uses
 * `slidingWindow`, which has no such check. This test keeps that true: a `new Ratelimit(` whose
 * `limiter` is anything else fails, and so does finding fewer limiters than exist today.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { stripComments } from '@diboas/test-support';

const REPO = resolve(__dirname, '../../../../../..');
const ROOTS = ['apps/web/src', 'apps/sandbox/src'];

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === '__tests__' ? [] : sourceFiles(path);
    return /\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : [];
  });
}

/** The argument text of each `new Ratelimit(...)`, found by bracket depth. */
function ratelimitConstructions(text: string): string[] {
  const out: string[] = [];
  const marker = 'new Ratelimit(';
  let from = 0;
  for (;;) {
    const start = text.indexOf(marker, from);
    if (start < 0) return out;
    let depth = 1;
    let i = start + marker.length;
    while (i < text.length && depth > 0) {
      if (text[i] === '(') depth += 1;
      else if (text[i] === ')') depth -= 1;
      i += 1;
    }
    out.push(text.slice(start + marker.length, i - 1));
    from = i;
  }
}

/** Why a construction is not a sliding window, or null when it is. */
function notSlidingWindow(args: string): string | null {
  const limiter = /\blimiter\s*:\s*([A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*)\s*\(/.exec(args);
  if (!limiter) return 'no `limiter:` call found';
  return limiter[1] === 'Ratelimit.slidingWindow' ? null : `limiter is ${limiter[1]}`;
}

const found = ROOTS.flatMap((root) =>
  sourceFiles(join(REPO, root)).flatMap((file) =>
    ratelimitConstructions(stripComments(readFileSync(file, 'utf8'), file)).map((args) => ({
      file: relative(REPO, file),
      args,
    }))
  )
);

describe('rate limiter algorithm', () => {
  it('should find the limiters of both apps (the scan is not blind)', () => {
    expect(found.length).toBeGreaterThanOrEqual(4);
    expect(new Set(found.map((f) => f.file.split('/')[1]))).toEqual(new Set(['web', 'sandbox']));
  });

  it('should build every Ratelimit with Ratelimit.slidingWindow', () => {
    const offenders = found
      .map((f) => ({ file: f.file, why: notSlidingWindow(f.args) }))
      .filter((f) => f.why !== null);
    expect(offenders).toEqual([]);
  });

  it('should flag a token bucket, a fixed window and a limiter it cannot read', () => {
    expect(notSlidingWindow('{ redis, limiter: Ratelimit.tokenBucket(1, "1s", 1) }')).toBe(
      'limiter is Ratelimit.tokenBucket'
    );
    expect(notSlidingWindow('{ redis, limiter: Ratelimit.fixedWindow(5, "10 s") }')).toBe(
      'limiter is Ratelimit.fixedWindow'
    );
    expect(notSlidingWindow('{ redis, limiter: chosen }')).toBe('no `limiter:` call found');
    expect(
      notSlidingWindow('{ redis, limiter: Ratelimit.slidingWindow(limit, `${w}ms`) }')
    ).toBeNull();
  });

  it('should read a construction whose arguments contain nested calls', () => {
    const text =
      'x = new Ratelimit({ redis: make(a(b)), limiter: Ratelimit.slidingWindow(f(1), "1 s") });';
    expect(ratelimitConstructions(text)).toEqual([
      '{ redis: make(a(b)), limiter: Ratelimit.slidingWindow(f(1), "1 s") }',
    ]);
  });
});
