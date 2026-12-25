/**
 * EMAIL-RETRY-1 · an email that Resend does not accept at once is tried again (register 5.1184).
 *
 * The real `resend` package talks to a server in this file, so the test sees what the package makes
 * of each failure. The provider is read from its source, not from its build.
 */
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

type Answer = (res: http.ServerResponse) => void;
const json =
  (status: number, body: unknown): Answer =>
  (res) =>
    res.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(body));
const refusal = (statusCode: number, name: string) =>
  json(statusCode, { statusCode, name, message: `about ${name}` });
const SENT = json(200, { id: 'mail-1' });
const DROPPED: Answer = (res) => res.destroy();
const SILENT: Answer = () => undefined;
const HTML_502: Answer = (res) => res.writeHead(502).end('<html>Bad gateway</html>');

let answers: Answer[] = [];
let keys: (string | undefined)[] = [];
const server = http.createServer((req, res) => {
  keys.push(req.headers['idempotency-key'] as string | undefined);
  req.resume().on('end', () => (answers.shift() ?? SENT)(res));
});

const PAYLOAD = { to: 'ana@example.com', subject: 'Hello', html: '<p>Hello</p>' };
const FAST = { tryMs: 250, waitsMs: [5, 5] };
type Provider = typeof import('../../../../../../packages/email/src/providers/ResendProvider');
let sendViaResend: Provider['sendViaResend'];

const load = async () =>
  (await import('../../../../../../packages/email/src/providers/ResendProvider')).sendViaResend;

describe('EMAIL-RETRY-1 · sendViaResend', () => {
  beforeAll(async () => {
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    vi.stubEnv('RESEND_BASE_URL', `http://127.0.0.1:${(server.address() as AddressInfo).port}`);
    vi.stubEnv('RESEND_API_KEY', 'test-key');
    vi.spyOn(console, 'error').mockImplementation(() => undefined); // the package logs each refusal
    sendViaResend = await load();
  });
  beforeEach(() => {
    answers = [];
    keys = [];
  });
  afterAll(async () => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  });

  it.each<[string, Answer]>([
    ['the line drops', DROPPED],
    ['no answer comes in time', SILENT],
    ['a gateway answers with HTML', HTML_502],
    ['Resend has a fault', refusal(500, 'application_error')],
    ['there are too many requests', refusal(429, 'rate_limit_exceeded')],
    ['our last try is still in work', refusal(409, 'concurrent_idempotent_requests')],
    ['the answer carries no id', json(200, {})],
    ['the answer is empty', json(500, null)],
  ])('should send on the third try, with one key, when %s twice', async (_name, answer) => {
    answers = [answer, answer, SENT];
    expect(await sendViaResend(PAYLOAD, FAST)).toEqual({ success: true, messageId: 'mail-1' });
    expect(keys).toHaveLength(3);
    expect(keys[0]).toMatch(/^[0-9a-f-]{36}$/);
    expect(new Set(keys).size).toBe(1);
  });

  it.each([
    [400, 'validation_error'],
    [401, 'missing_api_key'],
    [403, 'invalid_api_key'],
    [409, 'invalid_idempotent_request'],
    [422, 'invalid_parameter'],
    [429, 'daily_quota_exceeded'],
    [429, 'monthly_quota_exceeded'],
  ])('should ask once and say why when the answer is %i %s', async (status, name) => {
    answers = [refusal(status, name)];
    expect(await sendViaResend(PAYLOAD, FAST)).toEqual({
      success: false,
      error: `${name} (${status}): about ${name}`,
    });
    expect(keys).toHaveLength(1);
  });

  it('should stop after three tries and name the last failure', async () => {
    answers = [HTML_502, HTML_502, DROPPED, SENT];
    const result = await sendViaResend(PAYLOAD, FAST);
    expect(result.success).toBe(false);
    expect(result.error).toMatch(/^application_error \(no answer\)/);
    expect(keys).toHaveLength(3);
  });

  it('should use a new key when it sends the next email', async () => {
    await sendViaResend(PAYLOAD, FAST);
    await sendViaResend(PAYLOAD, FAST);
    expect(new Set(keys).size).toBe(2);
  });

  it('should fit three silent tries into 15 seconds when nobody sets the times', async () => {
    const limits: number[] = [];
    const timeout = vi.spyOn(AbortSignal, 'timeout').mockImplementation((ms) => {
      limits.push(ms);
      return AbortSignal.abort();
    });
    vi.useFakeTimers();
    const started = Date.now();
    try {
      const done = sendViaResend(PAYLOAD);
      await vi.runAllTimersAsync();
      expect((await done).success).toBe(false);
      const pauses = Date.now() - started;
      expect(limits).toHaveLength(3);
      expect(pauses + limits.reduce((sum, ms) => sum + ms, 0)).toBeLessThanOrEqual(15_000);
    } finally {
      vi.useRealTimers();
      timeout.mockRestore();
    }
  });

  it('should fail at once and ask nobody when the key is missing', async () => {
    vi.resetModules();
    vi.stubEnv('RESEND_API_KEY', '');
    const withoutKey = await load();
    const started = Date.now();
    const result = await withoutKey(PAYLOAD);
    expect(result).toEqual({ success: false, error: 'RESEND_API_KEY is not configured' });
    expect(Date.now() - started).toBeLessThan(500);
    expect(keys).toHaveLength(0);
  });
});
