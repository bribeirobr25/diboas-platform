/**
 * humanCheckFetch — a request the robot check protects always leaves the browser (5.1182).
 *
 * BotID wraps `window.fetch` and holds a protected request until its script has answered. When the
 * script does not load, the first try fails and every later one waits for ever: no request, no
 * message, a button that stays on "loading". The check only records its answer, so it must never
 * stop a person.
 *
 * BotID therefore never holds the real request. It gets a stand-in without a body; the gate under it
 * hands the headers BotID added back to us, and ONE line here sends the real request, with those
 * headers or, after `WAIT_MS` or a failure, without them. A late answer finds nobody waiting, so a
 * request can never leave twice.
 *
 * ⚑ If the check ever refuses people (BotID stage 2, register 5.22), a request without the headers
 * would be refused too. Decide what happens to people whose script did not load before switching it on.
 * Limits: `fetch` only (nothing posts a protected request through XMLHttpRequest).
 */

const STAND_IN = 'x-human-check-stand-in';
const WAIT_MS = 3000;

export interface ProtectedRequest {
  path: string;
  method: string;
}

type Fetch = typeof window.fetch;
type Input = RequestInfo | URL;

function headersOf(input: Input, init?: RequestInit): Headers {
  return new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
}

function isProtected(input: Input, init: RequestInit | undefined, target: ProtectedRequest) {
  const url = new URL(input instanceof Request ? input.url : input, window.location.origin);
  const method = init?.method ?? (input instanceof Request ? input.method : 'GET');
  return (
    url.origin === window.location.origin &&
    url.pathname === target.path &&
    method.toUpperCase() === target.method
  );
}

/**
 * Runs `install` (which wraps `window.fetch`) so that it can delay `target` by at most `WAIT_MS`.
 * When `install` throws or wraps nothing (development), the `fetch` that was there before is put back.
 */
export function installHumanCheck(install: () => void, target: ProtectedRequest): void {
  const previousFetch = window.fetch;
  const waiting = new Map<string, (answer: Headers) => void>();
  let lastId = 0;

  const gate: Fetch = (input, init) => {
    const headers = headersOf(input, init);
    const id = headers.get(STAND_IN);
    if (id === null) return previousFetch.call(window, input, init);
    headers.delete(STAND_IN);
    waiting.get(id)?.(headers);
    return Promise.resolve(new Response(null, { status: 204 }));
  };

  window.fetch = gate;
  try {
    install();
  } catch {
    window.fetch = previousFetch;
    return;
  }
  const checked = window.fetch;
  if (checked === gate) {
    window.fetch = previousFetch;
    return;
  }

  /** The headers the check adds, or null when it failed or took too long. */
  const askCheck = (signal?: AbortSignal | null) =>
    new Promise<Headers | null>((resolve, reject) => {
      const id = String((lastId += 1));
      const finish = (settle: () => void) => {
        clearTimeout(timer);
        waiting.delete(id);
        signal?.removeEventListener('abort', onAbort);
        settle();
      };
      const onAbort = () => finish(() => reject(signal?.reason));
      const timer = setTimeout(() => finish(() => resolve(null)), WAIT_MS);
      if (signal?.aborted) {
        onAbort();
        return;
      }
      signal?.addEventListener('abort', onAbort, { once: true });
      waiting.set(id, (answer) => finish(() => resolve(answer)));
      checked
        .call(window, target.path, { method: target.method, headers: { [STAND_IN]: id } })
        .catch(() => finish(() => resolve(null)));
    });

  window.fetch = async (input, init) => {
    // A stand-in comes back through here when BotID loads its second script: not a new request.
    if (headersOf(input, init).has(STAND_IN) || !isProtected(input, init, target)) {
      return checked.call(window, input, init);
    }
    const signal = init?.signal ?? (input instanceof Request ? input.signal : undefined);
    const answer = await askCheck(signal);
    const headers = headersOf(input, init);
    answer?.forEach((value, name) => headers.set(name, value));
    return previousFetch.call(window, input, { ...init, headers });
  };
}
