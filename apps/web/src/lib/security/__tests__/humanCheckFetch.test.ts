// @vitest-environment happy-dom
/**
 * ⛑ 5.1182 · HUMAN-CHECK-1: a signup leaves the browser exactly once, whatever BotID's script does.
 *
 * The REAL `botid/client/core` runs here; only its two scripts are played. A mocked BotID would have
 * stayed green through the defect: the wait that never ended is inside the package.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { initBotId } from 'botid/client/core';
import { installHumanCheck } from '../humanCheckFetch';

const SIGNUP = { path: '/api/waitlist/signup', method: 'POST' };
const POST = { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"e":1}' };
const install = () => initBotId({ protect: [SIGNUP] });

type ScriptPlay = (script: HTMLScriptElement) => void;
type BotWindow = Window & { V_C?: { push: (answer: () => unknown) => void }; KPSDK?: unknown };

const page = window as unknown as BotWindow;
const originalFetch = window.fetch;
const sent = vi.fn<typeof window.fetch>();
let challenge: ScriptPlay;
let secondScript: ScriptPlay;

const answerWith = (value: unknown) => page.V_C?.push(() => value);
const loads = (script: HTMLScriptElement) => script.onload?.(new Event('load'));
const blocked: ScriptPlay = (script) => script.onerror?.(new Event('error'));
const works: ScriptPlay = (script) => {
  answerWith({ b: 1, d: 0 });
  loads(script);
};
const asksForSecondScript: ScriptPlay = (script) => {
  answerWith({ b: 0, d: 1 });
  loads(script);
};
const headersSent = (call = 0) => new Headers(sent.mock.calls[call]?.[1]?.headers);

beforeEach(() => {
  vi.useFakeTimers();
  delete page.V_C;
  document.head.innerHTML = '';
  sent.mockReset().mockImplementation(async () => new Response('{}', { status: 200 }));
  window.fetch = sent;
  challenge = works;
  secondScript = blocked;
  const append = document.head.appendChild.bind(document.head);
  vi.spyOn(document.head, 'appendChild').mockImplementation(((node: HTMLScriptElement) => {
    const src = node.src;
    node.type = 'text/plain'; // happy-dom must not fetch it
    append(node);
    queueMicrotask(() => (src.includes('/p.js') ? secondScript : challenge)(node));
    return node;
  }) as typeof document.head.appendChild);
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  delete page.KPSDK;
  window.fetch = originalFetch;
});

describe('the defect, in BotID alone', () => {
  it('should still hang on the second try, or this module can go', async () => {
    challenge = blocked;
    install();
    await expect(window.fetch(SIGNUP.path, POST)).rejects.toBeDefined();
    const settled = vi.fn();
    void window.fetch(SIGNUP.path, POST).then(settled, settled);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(settled).not.toHaveBeenCalled();
    expect(sent).not.toHaveBeenCalled();
  });
});

describe('installHumanCheck', () => {
  it("should send the request with the check's headers when the script works", async () => {
    installHumanCheck(install, SIGNUP);
    const { signal } = new AbortController();
    const stopListening = vi.spyOn(signal, 'removeEventListener');
    const response = await window.fetch(SIGNUP.path, { ...POST, signal });
    expect(response.status).toBe(200);
    expect(sent).toHaveBeenCalledTimes(1);
    // the form can still give up while its request is on the way
    expect(sent.mock.calls[0]?.[1]?.signal).toBe(signal);
    // nothing is left behind
    expect(stopListening).toHaveBeenCalledWith('abort', expect.any(Function));
    expect(vi.getTimerCount()).toBe(0);
    expect(sent.mock.calls[0]?.[1]?.body).toBe(POST.body);
    expect([...headersSent().keys()].sort()).toEqual([
      'content-type',
      'x-is-human',
      'x-method',
      'x-path',
    ]);
  });

  it('should send each try once, without the check, when the script is blocked', async () => {
    challenge = blocked;
    installHumanCheck(install, SIGNUP);
    await window.fetch(SIGNUP.path, POST);
    expect(sent).toHaveBeenCalledTimes(1);
    const second = window.fetch(SIGNUP.path, POST);
    await vi.advanceTimersByTimeAsync(499);
    expect(sent).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect((await second).status).toBe(200);
    expect(sent).toHaveBeenCalledTimes(2);
    expect([...headersSent(1).keys()]).toEqual(['content-type']);
    expect(sent.mock.calls[1]?.[1]?.body).toBe(POST.body);
  });

  it.each([
    ['loads but never answers', loads],
    ['answers with a promise that never ends', () => answerWith(new Promise(() => {}))],
  ] as [string, ScriptPlay][])('should send after the wait when the script %s', async (_, play) => {
    challenge = play;
    installHumanCheck(install, SIGNUP);
    const request = window.fetch(SIGNUP.path, POST);
    await vi.advanceTimersByTimeAsync(2999);
    expect(sent).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect((await request).status).toBe(200);
    expect(sent).toHaveBeenCalledTimes(1);
  });

  it('should wait the full time again once the check has answered', async () => {
    challenge = blocked;
    installHumanCheck(install, SIGNUP);
    await window.fetch(SIGNUP.path, POST);
    challenge = works;
    window.dispatchEvent(new Event('online')); // BotID forgets its dead script
    await window.fetch(SIGNUP.path, POST);
    expect(headersSent(1).has('x-is-human')).toBe(true);
    challenge = loads;
    window.dispatchEvent(new Event('online'));
    const third = window.fetch(SIGNUP.path, POST);
    await vi.advanceTimersByTimeAsync(2999);
    expect(sent).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(1);
    await third;
    expect(sent).toHaveBeenCalledTimes(3);
  });

  it('should drop an answer that comes after the request has left', async () => {
    challenge = (script) => setTimeout(() => works(script), 4000);
    installHumanCheck(install, SIGNUP);
    const request = window.fetch(SIGNUP.path, POST);
    await vi.advanceTimersByTimeAsync(10_000);
    await request;
    expect(sent).toHaveBeenCalledTimes(1);
  });

  it('should send once when BotID calls fetch again after its second script', async () => {
    challenge = asksForSecondScript;
    secondScript = () => {
      page.KPSDK = { configure: () => {} };
      document.dispatchEvent(new Event('kpsdk-load'));
      document.dispatchEvent(new Event('kpsdk-ready'));
    };
    sent.mockImplementation(
      () => new Promise((resolve) => setTimeout(() => resolve(new Response('{}')), 4000))
    );
    installHumanCheck(install, SIGNUP);
    const request = window.fetch(SIGNUP.path, POST);
    await vi.advanceTimersByTimeAsync(10_000);
    await request;
    expect(sent).toHaveBeenCalledTimes(1);
    expect(headersSent().has('x-is-human')).toBe(true);
  });

  it.each([
    ['never becomes ready', () => {}],
    ['is blocked', blocked],
  ] as [string, ScriptPlay][])('should send once when the second script %s', async (_, play) => {
    challenge = asksForSecondScript;
    secondScript = play;
    installHumanCheck(install, SIGNUP);
    const request = window.fetch(SIGNUP.path, POST);
    await vi.advanceTimersByTimeAsync(10_000);
    await request;
    expect(sent).toHaveBeenCalledTimes(1);
  });

  it('should send two requests made at the same time once each', async () => {
    challenge = blocked;
    installHumanCheck(install, SIGNUP);
    const both = Promise.all([
      window.fetch(SIGNUP.path, { ...POST, body: 'a' }),
      window.fetch(SIGNUP.path, { ...POST, body: 'b' }),
    ]);
    await vi.advanceTimersByTimeAsync(3000);
    await both;
    expect(sent.mock.calls.map((call) => call[1]?.body).sort()).toEqual(['a', 'b']);
  });

  it('should give each of two requests its own check headers', async () => {
    installHumanCheck(install, SIGNUP);
    await Promise.all([
      window.fetch(SIGNUP.path, { ...POST, body: 'a' }),
      window.fetch(SIGNUP.path, { ...POST, body: 'b' }),
    ]);
    expect(sent).toHaveBeenCalledTimes(2);
    expect([0, 1].map((call) => headersSent(call).has('x-is-human'))).toEqual([true, true]);
  });

  it('should pass an error of the network on and not send again', async () => {
    sent.mockRejectedValue(new TypeError('network'));
    installHumanCheck(install, SIGNUP);
    await expect(window.fetch(SIGNUP.path, POST)).rejects.toThrow('network');
    expect(sent).toHaveBeenCalledTimes(1);
  });

  it('should send nothing when the form gives up before or during the wait', async () => {
    challenge = loads;
    installHumanCheck(install, SIGNUP);
    const gone = AbortSignal.abort(new Error('gone'));
    await expect(window.fetch(SIGNUP.path, { ...POST, signal: gone })).rejects.toThrow('gone');
    const controller = new AbortController();
    const request = window.fetch(SIGNUP.path, { ...POST, signal: controller.signal });
    const outcome = expect(request).rejects.toThrow('left');
    await vi.advanceTimersByTimeAsync(500);
    controller.abort(new Error('left'));
    await outcome;
    await vi.advanceTimersByTimeAsync(10_000);
    expect(sent).not.toHaveBeenCalled();
  });

  it('should accept a Request object, with its method, headers and body', async () => {
    installHumanCheck(install, SIGNUP);
    const request = new Request(new URL(SIGNUP.path, window.location.href), POST);
    await window.fetch(request);
    expect(sent).toHaveBeenCalledTimes(1);
    expect(sent.mock.calls[0]?.[0]).toBe(request);
    expect(headersSent().get('content-type')).toBe('application/json');
    expect(headersSent().has('x-is-human')).toBe(true);
  });

  it('should leave every other request exactly as it was', async () => {
    challenge = blocked;
    installHumanCheck(install, SIGNUP);
    const init = { method: 'POST', body: 'x' };
    await window.fetch('/api/consent', init);
    await window.fetch(SIGNUP.path);
    await window.fetch(`https://example.org${SIGNUP.path}`, POST);
    expect(sent.mock.calls).toEqual([
      ['/api/consent', init],
      [SIGNUP.path, undefined],
      [`https://example.org${SIGNUP.path}`, POST],
    ]);
  });

  it('should not read the headers of another request (some can be read only once)', async () => {
    installHumanCheck(install, SIGNUP);
    const headers = vi.fn(() => ({ 'x-a': '1' }));
    const init = Object.defineProperty({}, 'headers', { get: headers, enumerable: true });
    await window.fetch('/probe', init);
    expect(sent.mock.calls[0]?.[1]).toBe(init);
    expect(headers).not.toHaveBeenCalled();
  });

  it.each([
    ['wraps nothing (development)', () => {}],
    [
      'throws',
      () => {
        throw new Error('init');
      },
    ],
  ])('should put the fetch that was there before back when the check %s', (_, init) => {
    installHumanCheck(init, SIGNUP);
    expect(window.fetch).toBe(sent);
  });

  it("should replace a Request's headers with init.headers, as the browser does", async () => {
    installHumanCheck(install, SIGNUP);
    const request = new Request(new URL(SIGNUP.path, window.location.href), POST);
    await window.fetch(request, { headers: { 'x-b': '2' } });
    expect(headersSent().get('content-type')).toBeNull();
    expect(headersSent().get('x-b')).toBe('2');
  });

  it("should keep every option of the form's request and its signal", async () => {
    installHumanCheck(install, SIGNUP);
    const { signal } = new AbortController();
    const off = vi.spyOn(signal, 'removeEventListener');
    const options = { ...POST, credentials: 'omit', keepalive: true, signal } as const;
    await window.fetch(SIGNUP.path, options);
    expect(sent.mock.calls[0]?.[1]).toMatchObject({ ...options, headers: expect.anything() });
    expect(off).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('should stop waiting when the signal of a Request object ends', async () => {
    challenge = loads;
    installHumanCheck(install, SIGNUP);
    const controller = new AbortController();
    const url = new URL(SIGNUP.path, window.location.href);
    const outcome = expect(
      window.fetch(new Request(url, { ...POST, signal: controller.signal }))
    ).rejects.toBeDefined();
    controller.abort(new Error('left'));
    await outcome;
    await vi.advanceTimersByTimeAsync(10_000);
    expect(sent).not.toHaveBeenCalled();
  });

  it('should not throw when the browser has locked fetch', () => {
    Object.defineProperty(window, 'fetch', { value: sent, writable: false, configurable: true });
    try {
      expect(() => installHumanCheck(install, SIGNUP)).not.toThrow();
      expect(window.fetch).toBe(sent);
    } finally {
      Object.defineProperty(window, 'fetch', { value: sent, writable: true, configurable: true });
    }
  });

  it('should ignore the signal of a Request object when the call says there is none', async () => {
    challenge = loads;
    installHumanCheck(install, SIGNUP);
    const controller = new AbortController();
    const url = new URL(SIGNUP.path, window.location.href);
    const request = new Request(url, { ...POST, signal: controller.signal });
    const outcome = window.fetch(request, { signal: null });
    controller.abort(new Error('left'));
    await vi.advanceTimersByTimeAsync(3000);
    await outcome;
    expect(sent).toHaveBeenCalledTimes(1);
  });

  it('should read the headers of the request once (some can be read only once)', async () => {
    installHumanCheck(install, SIGNUP);
    const headers = vi.fn(() => ({ 'x-a': '1' }));
    const init = Object.defineProperty({ method: 'POST' }, 'headers', { get: headers });
    await window.fetch(SIGNUP.path, init);
    expect(headersSent().get('x-a')).toBe('1');
    expect(headers).toHaveBeenCalledTimes(1);
  });

  it('should send a request that has no headers of its own', async () => {
    installHumanCheck(install, SIGNUP);
    await window.fetch(SIGNUP.path, { method: 'POST' });
    expect(sent).toHaveBeenCalledTimes(1);
    expect([...headersSent().keys()].sort()).toEqual(['x-is-human', 'x-method', 'x-path']);
  });

  it("should not swallow a signup made through BotID's own fetch, kept by other code", async () => {
    let kept = window.fetch;
    installHumanCheck(() => {
      install();
      kept = window.fetch;
    }, SIGNUP);
    await kept(SIGNUP.path, POST);
    expect(sent).toHaveBeenCalledTimes(1);
    expect(sent.mock.calls[0]?.[1]?.body).toBe(POST.body);
  });
});
