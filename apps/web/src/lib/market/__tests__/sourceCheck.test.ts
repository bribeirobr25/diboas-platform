import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  ask,
  judge,
  LAST_DAY,
  main,
  MAX_BYTES,
  recentTradingDay,
  sources,
} from '../../../../scripts/market-catalogue/source-check.mjs';

/** 5.1147 step J0: temporary, removed together with the script and its workflow. */

const NOW = new Date('2026-12-28T10:37:00Z');
const PHRASES = ['answered', 'page opens', 'answered, no value', 'refused', 'no answer'];
const yes = { value: () => true };

const run = async (fetchFn: unknown, now = NOW) => {
  const lines: string[] = [];
  const code = await main({
    now,
    fetchFn: fetchFn as typeof fetch,
    print: (l: string) => lines.push(l),
  });
  return { code, text: lines.join('\n') };
};

afterEach(() => vi.restoreAllMocks());

describe('judge', () => {
  it('should call a refusal a refusal and never a missing value', () => {
    for (const status of [401, 403, 407, 429, 451])
      expect(judge(status, Buffer.from(''), yes)).toBe('refused');
    expect(judge(503, Buffer.from(''), yes)).toBe('no answer');
    expect(judge(404, Buffer.from(''), yes)).toBe('answered, no value');
  });

  it('should see a page that stops programs, also with status 200, and only when the value is missing', () => {
    const page = Buffer.from('<title>Just a moment...</title>');
    expect(judge(200, page, { value: () => false })).toBe('refused');
    expect(judge(503, page, yes)).toBe('refused');
    expect(judge(202, Buffer.from(''), { value: () => false })).toBe('refused');
    expect(judge(200, Buffer.from('a value, captcha'), yes)).toBe('answered');
  });

  it('should not read a value into a page that names the site and holds loose numbers', () => {
    const page = (host: string) =>
      Buffer.from(
        `<meta content="initial-scale=1.0"><script src="https://${host}/jquery-3.6.0.js"></script>` +
          `<div style="flex:33.33">Sorry, ${host} is not available. Error 1.0 {"code":15.5}</div>`
      );
    for (const [name, source] of Object.entries(sources(NOW))) {
      const { value, url } = source as { value: (b: Buffer) => boolean; url: string };
      expect(value(page(new URL(url).host)), name).toBe(false);
    }
  });

  it('should claim a value only when the answer holds one', () => {
    expect(judge(200, Buffer.from('x'), yes)).toBe('answered');
    expect(judge(200, Buffer.from('x'), { value: () => false })).toBe('answered, no value');
    expect(judge(200, Buffer.from('x'), { value: () => true, pageOnly: true })).toBe('page opens');
  });
});

describe('recentTradingDay', () => {
  it('should skip weekends and the holidays without exchange files', () => {
    expect(recentTradingDay(NOW)).toEqual({ y: '2026', m: '12', d: '23' });
    expect(recentTradingDay(new Date('2027-01-12T10:00:00Z')).d).toBe('08'); // Saturday to Friday
    expect(recentTradingDay(new Date('2027-01-04T10:00:00Z'))).toEqual({
      y: '2026',
      m: '12',
      d: '30',
    });
  });
});

describe('the run', () => {
  it('should ask each source exactly once, also when it refuses or fails', async () => {
    for (const status of [403, 404, 429, 500, 503]) {
      const fetchFn = vi.fn(async () => new Response('', { status }));
      const { code, text } = await run(fetchFn);
      expect(fetchFn).toHaveBeenCalledTimes(Object.keys(sources(NOW)).length);
      expect(text).toContain('0 answered with a value');
      expect(code).toBe(1);
    }
  });

  it('should print no address, no answer and no error text', async () => {
    const direct = [
      ...(['log', 'error', 'warn', 'info'] as const).map((m) => vi.spyOn(console, m)),
      vi.spyOn(process.stdout, 'write'),
      vi.spyOn(process.stderr, 'write'),
    ];
    for (const spy of direct) spy.mockImplementation((() => true) as never);
    let n = 0;
    const { text } = await run(async (url: string) => {
      if (n++ % 2) throw new Error(`failed at ${url}`);
      return new Response('SECRET-VALUE 123.45');
    });
    const calls = direct.map((spy) => spy.mock.calls.length);
    vi.restoreAllMocks();
    expect(calls).toEqual(direct.map(() => 0));
    expect(text).not.toMatch(/https?:|www\.|SECRET|123\.45|failed at/);
    const rows = text.split('\n').filter((l) => /^\| (?!Source|---)/.test(l));
    expect(rows).toHaveLength(Object.keys(sources(NOW)).length);
    for (const row of rows) {
      const [, name, phrase, status] = row.split('|').map((c) => c.trim());
      expect(name).toMatch(/^[a-z0-9-]+$/);
      expect(PHRASES).toContain(phrase);
      expect(status).toMatch(/^(\d{3}|-)$/);
    }
  });

  it('should ask once when the request fails, with a time limit and the method the source needs', async () => {
    const asked: [string, RequestInit][] = [];
    await run(async (url: string, init: RequestInit) => {
      asked.push([url, init]);
      throw new Error('down');
    });
    expect(asked).toHaveLength(Object.keys(sources(NOW)).length);
    expect(asked.every(([, i]) => i.signal instanceof AbortSignal)).toBe(true);
    const posts = asked.filter(([, i]) => i.method === 'POST');
    expect(posts).toHaveLength(4);
    expect(posts.every(([, i]) => JSON.parse(String(i.body)))).toBe(true);
  });

  it('should stop reading an answer that is far too long', async () => {
    let sent = 0;
    const long = new ReadableStream({
      pull(c) {
        sent += 1_000_000;
        c.enqueue(new Uint8Array(1_000_000));
        if (sent >= 20_000_000) c.close();
      },
    });
    const got = await ask(
      { url: 'https://example.com', value: () => false },
      (async () => new Response(long)) as never
    );
    expect(got.word).toBe('answered, no value');
    expect(sent).toBeLessThan(MAX_BYTES + 3_000_000);
  });

  it('should pass when at least one source answers', async () => {
    const { code } = await run(async (url: string) =>
      url.includes('kraken')
        ? new Response('{"error":[],"result":{}}')
        : new Response('', { status: 500 })
    );
    expect(code).toBe(0);
  });

  it('should ask nothing after its last day', async () => {
    const fetchFn = vi.fn();
    const { code } = await run(fetchFn, new Date('2027-02-01T00:00:00Z'));
    expect(LAST_DAY).toBe('2027-01-31');
    expect(fetchFn).not.toHaveBeenCalled();
    expect(code).toBe(0);
    fetchFn.mockResolvedValue(new Response(''));
    await run(fetchFn, new Date('2027-01-31T23:00:00Z'));
    expect(fetchFn).toHaveBeenCalled();
  });

  it('should count a source that never answers as no answer', async () => {
    const silent = async () => {
      throw new DOMException('timed out', 'TimeoutError');
    };
    expect(await ask({ url: 'https://example.com', value: () => true }, silent as never)).toEqual({
      word: 'no answer',
      status: null,
    });
  });
});

describe('the workflow', () => {
  const workflow = readFileSync(
    resolve(__dirname, '../../../../../..', '.github/workflows/market-source-check.yml'),
    'utf8'
  );
  it('should run daily, read-only and without a secret', () => {
    expect(workflow).toMatch(/- cron: '\d+ \d+ \* \* \*'/);
    expect(workflow).toMatch(/run: node apps\/web\/scripts\/market-catalogue\/source-check\.mjs$/m);
    expect(workflow).toMatch(/permissions:\n {2}contents: read\n\n/);
    expect(workflow).not.toMatch(
      /secrets\b|github\.token|continue-on-error|pull_request|push:|: write/
    );
  });
});
