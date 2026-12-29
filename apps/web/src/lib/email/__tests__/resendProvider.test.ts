/**
 * EMAIL-RETRY-1 · an email that Resend does not accept at once is tried again (register 5.1184).
 *
 * The real `resend` package talks to a server in this file, so the test sees what the package makes
 * of each failure. The provider is read from its source, not from its build.
 */
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import { SLOW_WORK_MS } from '@/lib/api/runAfterResponse';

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
let bodies: string[] = [];
const server = http.createServer((req, res) => {
  keys.push(req.headers['idempotency-key'] as string | undefined);
  let body = '';
  req
    .on('data', (part) => (body += part))
    .on('end', () => {
      bodies.push(body);
      (answers.shift() ?? SENT)(res);
    });
});

const PAYLOAD = { to: 'ana@example.com', subject: 'Hello', html: '<p>Hello</p>' };
const FAST = { tryMs: 250, waitsMs: [5, 5, 5], totalMs: 5000 };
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
    bodies = [];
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
    ['the error has no readable name', json(500, { statusCode: 500, name: { odd: 1 } })],
  ])('should send on the third try, with one key, when %s twice', async (_name, answer) => {
    answers = [answer, answer, SENT];
    expect(await sendViaResend(PAYLOAD, FAST)).toEqual({
      success: true,
      messageId: 'mail-1',
      tries: 3,
    });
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
    [429, 'some_new_quota_exceeded'],
  ])('should ask once and say why when the answer is %i %s', async (status, name) => {
    answers = [refusal(status, name)];
    expect(await sendViaResend(PAYLOAD, FAST)).toEqual({
      success: false,
      error: `${name} (${status}): about ${name}`,
      tries: 1,
    });
    expect(keys).toHaveLength(1);
  });

  it('should stop after four tries and name the last failure', async () => {
    answers = [HTML_502, HTML_502, HTML_502, DROPPED, SENT];
    const result = await sendViaResend(PAYLOAD, FAST);
    expect(result.success).toBe(false);
    expect(result.error).toMatch(/^application_error \(no status\)/);
    expect(keys).toHaveLength(4);
  });

  it('should hand on the whole email, the same on every try', async () => {
    answers = [HTML_502, SENT];
    const headers = { 'List-Unsubscribe': '<https://diboas.com/u>' };
    const extra = { text: 'Hello', replyTo: 'us@example.com', tags: ['welcome'], headers };
    await sendViaResend({ ...PAYLOAD, ...extra }, FAST);
    expect(bodies).toHaveLength(2);
    expect(bodies[1]).toBe(bodies[0]);
    expect(JSON.parse(bodies[0])).toEqual({
      from: expect.stringMatching(/^diBoaS <.+@.+>$/),
      to: [PAYLOAD.to],
      subject: PAYLOAD.subject,
      html: PAYLOAD.html,
      text: 'Hello',
      reply_to: 'us@example.com',
      tags: [{ name: 'welcome', value: 'true' }],
      headers,
    });
  });

  it('should use a new key when it sends the next email', async () => {
    await sendViaResend(PAYLOAD, FAST);
    await sendViaResend(PAYLOAD, FAST);
    expect(new Set(keys).size).toBe(2);
  });

  /** The real times, without waiting for them: what each try may take, and when it starts. */
  async function schedule(answersAt: (limit: number) => number) {
    const tries: { at: number; limit: number }[] = [];
    vi.useFakeTimers();
    const started = Date.now();
    const timeout = vi.spyOn(AbortSignal, 'timeout').mockImplementation((limit) => {
      tries.push({ at: Date.now() - started, limit });
      vi.setSystemTime(Date.now() + answersAt(limit));
      return AbortSignal.abort();
    });
    try {
      const done = sendViaResend(PAYLOAD);
      await vi.runAllTimersAsync();
      expect((await done).success).toBe(false);
      return { tries, ended: Date.now() - started };
    } finally {
      vi.useRealTimers();
      timeout.mockRestore();
    }
  }

  it('should keep trying for ten seconds when the failures come at once', async () => {
    const { tries } = await schedule(() => 0);
    expect(tries.map(({ at }) => at)).toEqual([0, 1000, 4000, 10_000]);
    // A shorter limit would give up on emails that Resend takes a moment to accept.
    expect(tries.slice(0, 3).map(({ limit }) => limit)).toEqual([6000, 6000, 6000]);
    expect(tries[3].limit).toBeGreaterThanOrEqual(3000);
    // Silence on the last try must not carry the send past its end.
    expect(tries[3].at + tries[3].limit).toBeLessThan(SLOW_WORK_MS);
  });

  it.each([
    ['nothing answers', (limit: number) => limit],
    ['every failure takes 2 s', () => 2000],
    ['every failure takes 4 s', () => 4000],
  ])('should end before the work counts as stuck when %s', async (_name, answersAt) => {
    const { tries, ended } = await schedule(answersAt);
    expect(tries.length).toBeGreaterThanOrEqual(2);
    expect(ended).toBeLessThan(SLOW_WORK_MS);
    for (const { at, limit } of tries) expect(at + limit).toBeLessThan(SLOW_WORK_MS);
  });

  it('should fail at once and ask nobody when the key is missing', async () => {
    vi.resetModules();
    vi.stubEnv('RESEND_API_KEY', '');
    onTestFinished(() => void vi.stubEnv('RESEND_API_KEY', 'test-key'));
    const withoutKey = await load();
    const started = Date.now();
    const result = await withoutKey(PAYLOAD);
    expect(result).toEqual({ success: false, error: 'RESEND_API_KEY is not configured' });
    expect(Date.now() - started).toBeLessThan(500);
    expect(keys).toHaveLength(0);
  });
});
