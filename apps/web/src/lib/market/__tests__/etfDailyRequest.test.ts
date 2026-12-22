/**
 * E1 — provider request safeguards (2026-10-20): the key never leaves the
 * provider's origin, retries are bounded, and every attempt keeps its own
 * evidence. Synthetic only: a fake fetch, or two local HTTP servers for the
 * redirect case. No provider is contacted and no real key is used.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  EvidenceStorageError,
  ProviderStopped,
  REQUEST_POLICY,
  createEvidenceStore,
  fetchProviderJson,
} from '../../../../scripts/market-refresh/etf-daily/request.mjs';
import {
  ETF_PROVIDERS,
  collectProvider,
} from '../../../../scripts/market-refresh/etf-daily/providers.mjs';

// A stand-in, deliberately not key-shaped (the secrets scan must stay quiet).
const KEY = 'x'.repeat(20);
const ORIGIN = 'https://api.example.test';
const URL_OK = `${ORIGIN}/v1/flows`;
const noSleep = async () => {};

const dirs: string[] = [];
const servers: http.Server[] = [];
afterEach(async () => {
  for (const d of dirs.splice(0)) fs.rmSync(d, { recursive: true, force: true });
  await Promise.all(servers.splice(0).map((s) => new Promise((r) => s.close(() => r(null)))));
});

function store() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'etf-evidence-'));
  dirs.push(dir);
  return { dir, evidence: createEvidenceStore(dir, [KEY]) };
}
const manifest = (dir: string) =>
  fs
    .readFileSync(path.join(dir, 'manifest.jsonl'), 'utf8')
    .split('\n')
    .filter(Boolean)
    .map((l) => JSON.parse(l));

type Answer = { status?: number; body?: string; throws?: string };
function fakeFetch(answers: Answer[]) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fn = async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    const a = answers.shift();
    if (!a) throw new Error('no answer left');
    if (a.throws) throw new TypeError(a.throws);
    return new Response(a.body ?? '{}', { status: a.status ?? 200 });
  };
  return { fn: fn as unknown as typeof fetch, calls };
}

const call = (
  fetchImpl: typeof fetch,
  evidence: ReturnType<typeof createEvidenceStore>,
  url = URL_OK
) =>
  fetchProviderJson({
    provider: 'cryptoetf',
    url,
    allowedOrigin: ORIGIN,
    headers: { 'X-API-Key': KEY },
    evidence,
    secrets: [KEY],
    fetchImpl,
    sleep: noSleep,
  });

describe('origin and redirects — the key never reaches another host', () => {
  it('should refuse a URL on another origin before sending anything', async () => {
    const { evidence } = store();
    const f = fakeFetch([{ body: '{}' }]);
    await expect(call(f.fn, evidence, 'https://evil.example.test/v1/flows')).rejects.toThrow(
      /refused to send a request to another origin/
    );
    expect(f.calls).toEqual([]);
  });

  it('should ask fetch to refuse redirects and send the key only in its header', async () => {
    const { evidence } = store();
    const f = fakeFetch([{ body: '{"ok":true}' }]);
    await expect(call(f.fn, evidence)).resolves.toMatchObject({ json: { ok: true } });
    expect(f.calls[0].init).toMatchObject({ redirect: 'error', headers: { 'X-API-Key': KEY } });
    expect(f.calls[0].url).not.toContain(KEY);
  });

  it('should not send the key to the target of a real cross-origin redirect (and the control proves the danger)', async () => {
    const seenByOther: http.IncomingHttpHeaders[] = [];
    const listen = (handler: http.RequestListener) =>
      new Promise<string>((resolve) => {
        const s = http.createServer(handler);
        servers.push(s);
        s.listen(0, '127.0.0.1', () =>
          resolve(`http://127.0.0.1:${(s.address() as { port: number }).port}`)
        );
      });
    const other = await listen((req, res) => {
      seenByOther.push(req.headers);
      res.end('{}');
    });
    let providerHits = 0;
    const provider = await listen((_req, res) => {
      providerHits += 1;
      res.writeHead(302, { location: `${other}/collect` });
      res.end();
    });
    const { dir, evidence } = store();
    const request = (fetchImpl: typeof fetch) =>
      fetchProviderJson({
        provider: 'cryptoetf',
        url: `${provider}/v1/flows`,
        allowedOrigin: provider,
        headers: { 'X-API-Key': KEY },
        evidence,
        secrets: [KEY],
        fetchImpl,
        sleep: noSleep,
      });

    await expect(request(fetch)).rejects.toThrow(/request failed, redirect refused/);
    expect(seenByOther).toHaveLength(0);
    // A refused redirect is not retried, and the evidence says what happened.
    expect(providerHits).toBe(1);
    expect(manifest(dir)[0].error).toContain('unexpected redirect');

    // Control: the same request with redirects followed hands the key over.
    const following = ((u: string, init: RequestInit) =>
      fetch(u, { ...init, redirect: 'follow' })) as typeof fetch;
    await request(following);
    expect(seenByOther[0]?.['x-api-key']).toBe(KEY);
  });
});

describe('bounded retries, one evidence file per attempt', () => {
  it('should retry a 500 once, keep both bodies, and return the 200', async () => {
    const { dir, evidence } = store();
    const f = fakeFetch([
      { status: 500, body: 'first failure' },
      { status: 200, body: '{"days":[]}' },
    ]);
    await expect(call(f.fn, evidence)).resolves.toMatchObject({ json: { days: [] } });
    const rows = manifest(dir);
    expect(rows.map((r) => [r.attempt, r.status])).toEqual([
      [1, 500],
      [2, 200],
    ]);
    expect(rows[0].saved_as).not.toBe(rows[1].saved_as);
    const first = fs.readFileSync(path.join(dir, rows[0].saved_as), 'utf8');
    expect(first).toBe('first failure');
    expect(crypto.createHash('sha256').update(first).digest('hex')).toBe(rows[0].sha256);
  });

  it('should stop after two 500s and keep both', async () => {
    const { dir, evidence } = store();
    const f = fakeFetch([{ status: 500 }, { status: 503 }]);
    await expect(call(f.fn, evidence)).rejects.toThrow(/HTTP 503/);
    expect(manifest(dir).map((r) => r.status)).toEqual([500, 503]);
    expect(f.calls).toHaveLength(REQUEST_POLICY.maxAttempts);
  });

  it('should retry a network error once and record the error without a body', async () => {
    const { dir, evidence } = store();
    const f = fakeFetch([{ throws: 'fetch failed' }, { body: '{}' }]);
    await call(f.fn, evidence);
    const [failed, ok] = manifest(dir);
    expect(failed).toMatchObject({ attempt: 1, status: null, saved_as: null });
    expect(failed.error).toContain('fetch failed');
    expect(ok).toMatchObject({ attempt: 2, status: 200 });
  });

  it.each([401, 403, 429])('should stop the provider on %i without retrying', async (status) => {
    const { dir, evidence } = store();
    const f = fakeFetch([{ status }, { body: '{}' }]);
    await expect(call(f.fn, evidence)).rejects.toBeInstanceOf(ProviderStopped);
    expect(f.calls).toHaveLength(1);
    expect(manifest(dir)).toHaveLength(1);
  });

  it('should refuse a 200 that is not JSON and name its evidence', async () => {
    const { evidence } = store();
    await expect(call(fakeFetch([{ body: '<html>' }]).fn, evidence)).rejects.toThrow(
      /not JSON \(evidence .+-cryptoetf-/
    );
  });

  it('should never overwrite an earlier body file', () => {
    const { dir, evidence } = store();
    const a = evidence.record({
      provider: 'cryptoetf',
      url: URL_OK,
      attempt: 1,
      retrievedAt: '2026-10-19T05:00:00.000Z',
      status: 200,
      body: 'A',
    });
    const b = evidence.record({
      provider: 'cryptoetf',
      url: URL_OK,
      attempt: 1,
      retrievedAt: '2026-10-19T05:00:00.000Z',
      status: 200,
      body: 'B',
    });
    expect(a.saved_as).not.toBeNull();
    expect(a.saved_as).not.toBe(b.saved_as);
    expect(fs.readFileSync(path.join(dir, String(a.saved_as)), 'utf8')).toBe('A');
  });
});

describe('secrets stay out of evidence and errors', () => {
  it('should redact a key the provider echoes in its body, and in error messages', async () => {
    const { dir, evidence } = store();
    const f = fakeFetch([{ throws: `boom ${KEY}` }, { body: `{"echo":"${KEY}"}` }]);
    await call(f.fn, evidence);
    const text = fs.readFileSync(path.join(dir, 'manifest.jsonl'), 'utf8');
    const bodies = fs
      .readdirSync(path.join(dir, 'bodies'))
      .map((n) => fs.readFileSync(path.join(dir, 'bodies', n), 'utf8'));
    expect(text).not.toContain(KEY);
    expect(bodies.join('')).not.toContain(KEY);
    expect(bodies.join('')).toContain('[REDACTED]');
  });

  it('should refuse to collect without the key, naming the variable but never a value', async () => {
    const { evidence } = store();
    await expect(collectProvider('cryptoetf', { env: {}, evidence, tickers: [] })).rejects.toThrow(
      'cryptoetf: CRYPTOETF_API_KEY is not set'
    );
  });

  it('should collect SoSoValue per fund, paced, through the same safeguards', async () => {
    const { evidence } = store();
    const urls: string[] = [];
    const paced: number[] = [];
    const fetchImpl = (async (u: string, init: RequestInit) => {
      urls.push(u);
      expect(init).toMatchObject({ redirect: 'error', headers: { 'x-soso-api-key': KEY } });
      const t = u.split('/etfs/')[1].split('/')[0];
      return new Response(
        JSON.stringify({ code: 0, data: [{ date: '2026-10-15', ticker: t, net_inflow: 1 }] })
      );
    }) as unknown as typeof fetch;
    const out = await collectProvider('sosovalue', {
      env: { SOSOVALUE_API_KEY: KEY },
      evidence,
      tickers: ['IBIT', 'FBTC'],
      fetchImpl,
      sleep: async (ms: number) => {
        paced.push(ms);
      },
    });
    expect(urls).toEqual([
      'https://openapi.sosovalue.com/openapi/v1/etfs/IBIT/history',
      'https://openapi.sosovalue.com/openapi/v1/etfs/FBTC/history',
    ]);
    expect(paced).toEqual([3_500]);
    expect(out.rows).toHaveLength(2);
  });
});

// 2026-10-21 (Codex audit of #739): fetch resolving with headers is not a
// completed response. The body can still fail (reset, abort, timeout), and
// that failure must be recorded, redacted and retried like any other.
type BodyAnswer = { status: number; body?: string; bodyError?: { name: string; message: string } };
function bodyFetch(answers: BodyAnswer[]) {
  const calls: string[] = [];
  const fn = async (url: string) => {
    calls.push(url);
    const a = answers.shift();
    if (!a) throw new Error('no answer left');
    return {
      status: a.status,
      text: async () => {
        if (a.bodyError)
          throw Object.assign(new Error(a.bodyError.message), { name: a.bodyError.name });
        return a.body ?? '{}';
      },
    } as unknown as Response;
  };
  return { fn: fn as unknown as typeof fetch, calls };
}
const reset = { name: 'TypeError', message: `terminated: other side closed (${KEY})` };

describe('a body that fails after the headers arrived', () => {
  it('should record the failed attempt without a body or hash, then retry and succeed', async () => {
    const { dir, evidence } = store();
    const f = bodyFetch([
      { status: 200, bodyError: reset },
      { status: 200, body: '{"ok":true}' },
    ]);
    await expect(call(f.fn, evidence)).resolves.toMatchObject({ json: { ok: true } });
    expect(f.calls).toHaveLength(2);
    const [failed, ok] = manifest(dir);
    expect(failed).toMatchObject({
      attempt: 1,
      status: 200,
      saved_as: null,
      sha256: null,
      bytes: null,
    });
    expect(failed.error).toContain('body read failed');
    expect(ok).toMatchObject({ attempt: 2, status: 200 });
    expect(fs.readdirSync(path.join(dir, 'bodies'))).toHaveLength(1); // only the complete body
  });

  it('should stop after two body failures with a redacted error, keeping both attempts', async () => {
    const { dir, evidence } = store();
    const f = bodyFetch([
      { status: 200, bodyError: reset },
      { status: 503, bodyError: reset },
    ]);
    const err = await call(f.fn, evidence).catch((e: Error) => e);
    expect(err).toBeInstanceOf(Error);
    expect((err as Error).message).toMatch(/HTTP 503, body read failed/);
    expect((err as Error).message).not.toContain(KEY);
    expect(f.calls).toHaveLength(2);
    expect(manifest(dir).map((r) => [r.status, r.saved_as])).toEqual([
      [200, null],
      [503, null],
    ]);
    expect(fs.readFileSync(path.join(dir, 'manifest.jsonl'), 'utf8')).not.toContain(KEY);
  });

  it.each([
    ['TimeoutError', 'The operation was aborted due to timeout'],
    ['AbortError', 'This operation was aborted'],
  ])(
    'should treat a %s while reading the body as a failed, retried attempt',
    async (name, message) => {
      const { dir, evidence } = store();
      const f = bodyFetch([
        { status: 200, bodyError: { name, message } },
        { status: 200, body: '{}' },
      ]);
      await call(f.fn, evidence);
      expect(manifest(dir)[0].error).toBe(`body read failed: ${name}: ${message}`);
      expect(f.calls).toHaveLength(2);
    }
  );

  it.each([401, 403, 429])(
    'should still stop at once on %i when its body fails too',
    async (status) => {
      const { dir, evidence } = store();
      const f = bodyFetch([
        { status, bodyError: reset },
        { status: 200, body: '{}' },
      ]);
      await expect(call(f.fn, evidence)).rejects.toBeInstanceOf(ProviderStopped);
      expect(f.calls).toHaveLength(1);
      expect(manifest(dir)).toEqual([expect.objectContaining({ status, saved_as: null })]);
    }
  );

  it('should end at once, without retrying, on another 4xx whose body fails', async () => {
    const { evidence } = store();
    const f = bodyFetch([
      { status: 404, bodyError: reset },
      { status: 200, body: '{}' },
    ]);
    await expect(call(f.fn, evidence)).rejects.toThrow(/HTTP 404, body read failed/);
    expect(f.calls).toHaveLength(1);
  });
});

describe('evidence that cannot be written', () => {
  const failingStore = () => ({
    manifest: '/nowhere',
    record: () => {
      throw Object.assign(new Error(`EACCES: permission denied (${KEY})`), { code: 'EACCES' });
    },
  });

  it('should fail as a storage error, never as a success and never retried as a request', async () => {
    const f = fakeFetch([{ body: '{"ok":true}' }, { body: '{"ok":true}' }]);
    const err = await call(f.fn, failingStore() as never).catch((e: Error) => e);
    expect(err).toBeInstanceOf(EvidenceStorageError);
    expect((err as Error).message).not.toContain(KEY);
    expect(f.calls).toHaveLength(1);
  });

  it('should not turn a storage failure on the failure path into a request retry', async () => {
    const f = fakeFetch([{ throws: 'fetch failed' }, { body: '{}' }]);
    await expect(call(f.fn, failingStore() as never)).rejects.toBeInstanceOf(EvidenceStorageError);
    expect(f.calls).toHaveLength(1);
  });
});

describe('a fund that changed its ticker', () => {
  type Row = { session: string; ticker: string; observation: string; netFlowUsd: number | null };
  type Reply = number | 'refused' | Record<string, number | null>;
  const DAY = '2026-12-21';
  /** What each name answers: an HTTP status, a refusal, or its figures by day. */
  const run = async (
    byName: Record<string, Reply>,
    {
      tickers = ['ARKB'],
      deadlineMs,
      rowName,
    }: { tickers?: string[]; deadlineMs?: number; rowName?: string } = {}
  ) => {
    const { evidence } = store();
    const asked: string[] = [];
    const pauses: number[] = [];
    let t = 0;
    const out = await collectProvider('sosovalue', {
      env: { SOSOVALUE_API_KEY: KEY },
      evidence,
      tickers,
      fetchImpl: (async (u: string) => {
        const name = u.split('/etfs/')[1].split('/')[0];
        asked.push(name);
        t += 1_000;
        const reply = byName[name] ?? { [DAY]: 1 };
        if (typeof reply === 'number') return new Response('{}', { status: reply });
        if (reply === 'refused') return new Response(JSON.stringify({ code: 1 }));
        const data = Object.entries(reply).map(([date, net_inflow]) => ({
          date,
          ticker: rowName ?? name,
          net_inflow,
        }));
        return new Response(JSON.stringify({ code: 0, data }));
      }) as unknown as typeof fetch,
      sleep: async (ms: number) => {
        pauses.push(ms);
      },
      now: () => new Date(t),
      deadlineMs,
    });
    const rows = out.rows as Row[];
    return {
      asked,
      pauses,
      out,
      kinds: (out.problems as { kind: string }[]).map((p) => p.kind),
      figures: Object.fromEntries(
        rows.filter((r) => r.ticker === 'ARKB').map((r) => [r.session, r.netFlowUsd])
      ),
      funds: [...new Set(rows.map((r) => r.ticker))],
    };
  };

  it('should join both names day by day, each row with the evidence of its own answer', async () => {
    const r = await run({
      TBIT: { '2026-12-21': 4, '2026-12-18': 3, '2026-12-11': null },
      ARKB: { '2026-12-18': 3, '2026-12-11': 2, '2026-12-10': 1 },
    });
    expect(r.asked).toEqual(['TBIT', 'ARKB']);
    expect(r.figures).toEqual({
      '2026-12-21': 4,
      '2026-12-18': 3,
      '2026-12-11': 2,
      '2026-12-10': 1,
    });
    expect(r.kinds).toEqual([]);
    expect(r.out.incomplete).toBe(false);
    const groups = r.out.groups as { evidence: { url: string }; rows: Row[] }[];
    expect(
      groups.map((g) => [g.evidence.url.includes('/TBIT/'), g.rows.map((x) => x.session)])
    ).toEqual([
      [true, ['2026-12-21', '2026-12-18']],
      [false, ['2026-12-11', '2026-12-10']],
    ]);
  });

  it('should trust neither name when the two answers differ, a zero included', async () => {
    for (const TBIT of [{ [DAY]: 4 }, { [DAY]: 0 }]) {
      const r = await run({ TBIT, ARKB: { [DAY]: 9 } });
      expect(r.out.rows).toEqual([
        expect.objectContaining({ observation: 'invalid', issue: 'contradictory' }),
      ]);
      expect(r.kinds).toEqual(['duplicate-conflict']);
    }
  });

  it('should keep a day pending when the other answer holds only a zero for it', async () => {
    for (const [TBIT, ARKB] of [
      [null, 0],
      [0, null],
    ]) {
      const r = await run({ TBIT: { [DAY]: TBIT }, ARKB: { [DAY]: ARKB } });
      expect(r.out.rows).toEqual([expect.objectContaining({ observation: 'pending' })]);
    }
  });

  it('should not count a zero while another name of the fund could not be read', async () => {
    const zero = { [DAY]: 0 };
    const cases: [Record<string, Reply>, { deadlineMs?: number }?][] = [
      [{ TBIT: 500, ARKB: zero }],
      [{ TBIT: 'refused', ARKB: zero }],
      [{ TBIT: zero, ARKB: 429 }],
      [{ TBIT: zero }, { deadlineMs: 1_000 }],
    ];
    for (const [byName, options] of cases)
      expect((await run(byName, options)).figures).toEqual({ [DAY]: null });
    // an unknown name hides nothing, and a fund with one name is not in doubt
    expect((await run({ TBIT: zero, ARKB: 404 })).figures).toEqual({ [DAY]: 0 });
    const other = await run({ IBIT: zero, ARKB: 500 }, { tickers: ['IBIT', 'ARKB'] });
    expect(other.out.rows).toContainEqual(
      expect.objectContaining({ ticker: 'IBIT', netFlowUsd: 0 })
    );
  });

  it('should join two answers whose rows carry the same name', async () => {
    const r = await run({ TBIT: { [DAY]: null }, ARKB: { [DAY]: 5 } }, { rowName: 'TBIT' });
    expect(r.figures).toEqual({ [DAY]: 5 });
    expect(r.kinds).toEqual([]);
  });

  it('should read either name alone, whichever way the other says it is unknown', async () => {
    for (const unknown of [404, 400, 410, 422, {}] as Reply[])
      for (const name of ['TBIT', 'ARKB']) {
        const r = await run({ [name]: unknown });
        expect(r.figures).toEqual({ [DAY]: 1 });
        expect(r.out.incomplete).toBe(false);
        expect(r.kinds).toEqual([]);
      }
  });

  it('should keep the figures and still report an outage or a refusal of one name', async () => {
    for (const status of [500, 408, 425]) {
      const outage = await run({ TBIT: status });
      expect(outage.figures).toEqual({ [DAY]: 1 });
      expect(outage.kinds).toEqual(['request-failed']);
      expect(outage.out.incomplete).toBe(true); // never green: days may be missing
    }
    const refused = await run({ TBIT: 'refused' });
    expect(refused.figures).toEqual({ [DAY]: 1 });
    expect(refused.kinds).toEqual(['bad-payload']);
    expect(refused.out.incomplete).toBe(true);
  });

  it('should be incomplete, with a reason, when no name gives a row', async () => {
    for (const [byName, kinds] of [
      [{ TBIT: 404, ARKB: 404 }, ['request-failed']],
      [{ TBIT: {}, ARKB: 404 }, ['request-failed']],
      [{ TBIT: {}, ARKB: {} }, ['no-rows']],
      [{ TBIT: 'refused', ARKB: {} }, ['bad-payload']],
    ] as [Record<string, Reply>, string[]][]) {
      const r = await run(byName, { tickers: ['ARKB', 'IBIT'] });
      expect(r.funds).toEqual(['IBIT']);
      expect(r.out.incomplete).toBe(true);
      expect(r.kinds).toEqual(kinds);
    }
  });

  it('should pause between the names, and ask for no other past the time budget', async () => {
    expect((await run({}, { deadlineMs: 60_000 })).pauses).toEqual([
      ETF_PROVIDERS.sosovalue.paceMs,
    ]);
    const late = await run({}, { deadlineMs: 1_000 }); // reached while the new name was asked
    expect(late.asked).toEqual(['TBIT']);
    expect(late.figures).toEqual({ [DAY]: 1 });
    expect(late.kinds).toEqual(['deadline']);
    expect(late.out.incomplete).toBe(true);
  });

  it('should ask every fund once before any older name', async () => {
    const { asked } = await run({}, { tickers: ['IBIT', 'ARKB', 'FBTC'] });
    expect(asked).toEqual(['IBIT', 'TBIT', 'FBTC', 'ARKB']);
  });

  it('should end on a stop status, keeping every fund when only an older name was refused', async () => {
    await expect(run({ TBIT: 429 })).rejects.toBeInstanceOf(ProviderStopped);
    for (const status of [401, 403, 429]) {
      const r = await run({ ARKB: status }, { tickers: ['IBIT', 'ARKB', 'FBTC'] });
      expect(r.funds).toEqual(['IBIT', 'ARKB', 'FBTC']);
      expect(r.kinds).toEqual(['stopped']);
      expect(r.out.incomplete).toBe(true);
    }
  });

  it('should call CryptoETF incomplete when a fund is listed under none of its names', async () => {
    const crypto = async (names: string[]) => {
      const funds = names.map((ticker) => ({ ticker, netFlowUsdM: 1 }));
      const out = await collectProvider('cryptoetf', {
        env: { CRYPTOETF_API_KEY: KEY },
        evidence: store().evidence,
        tickers: ['IBIT', 'ARKB'],
        fetchImpl: (async () =>
          new Response(
            JSON.stringify({ days: [{ date: DAY, funds }] })
          )) as unknown as typeof fetch,
        sleep: noSleep,
      });
      return out.incomplete;
    };
    expect(await crypto(['IBIT', 'ARKB'])).toBe(false);
    expect(await crypto(['IBIT', 'TBIT'])).toBe(false);
    expect(await crypto(['IBIT'])).toBe(true);
  });
});

describe('one failing fund does not discard the others (SoSoValue)', () => {
  const sosoAnswer = (t: string) =>
    new Response(
      JSON.stringify({ code: 0, data: [{ date: '2026-10-15', ticker: t, net_inflow: 1 }] })
    );

  it('should keep the rows already collected and report the failed fund', async () => {
    const { evidence } = store();
    const fetchImpl = (async (u: string) => {
      const t = u.split('/etfs/')[1].split('/')[0];
      return t === 'FBTC' ? new Response('down', { status: 500 }) : sosoAnswer(t);
    }) as unknown as typeof fetch;
    const out = await collectProvider('sosovalue', {
      env: { SOSOVALUE_API_KEY: KEY },
      evidence,
      tickers: ['IBIT', 'FBTC', 'ARKB'],
      fetchImpl,
      sleep: noSleep,
    });
    expect((out.rows as { ticker: string }[]).map((r) => r.ticker)).toEqual(['IBIT', 'ARKB']);
    expect(out.problems).toEqual([
      expect.objectContaining({ kind: 'request-failed', ticker: 'FBTC' }),
    ]);
  });

  it('should still end the collection on a stop status', async () => {
    const { evidence } = store();
    const fetchImpl = (async (u: string) =>
      u.includes('/FBTC/')
        ? new Response('no', { status: 429 })
        : sosoAnswer('IBIT')) as unknown as typeof fetch;
    await expect(
      collectProvider('sosovalue', {
        env: { SOSOVALUE_API_KEY: KEY },
        evidence,
        tickers: ['IBIT', 'FBTC', 'ARKB'],
        fetchImpl,
        sleep: noSleep,
      })
    ).rejects.toBeInstanceOf(ProviderStopped);
  });
});
