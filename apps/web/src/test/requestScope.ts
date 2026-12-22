/**
 * Run code as Next runs a route handler, with a recording `waitUntil`, so a test sees what the real
 * `after()` asks the platform to wait for (AFTER-RESPONSE-1, 5.1045). Outside this scope `after()`
 * throws and `runAfterResponse` takes its fallback, which proves nothing about the server staying up.
 *
 * Import this file before anything that loads `next/server`.
 *
 * It uses Next's internals: a Next upgrade may need a change here, never in the assertions.
 */
import 'next/dist/server/node-environment-baseline';
import { AfterContext } from 'next/dist/server/after/after-context';
import { workAsyncStorage } from 'next/dist/server/app-render/work-async-storage.external';
import { workUnitAsyncStorage } from 'next/dist/server/app-render/work-unit-async-storage.external';

export interface RequestScope {
  run<T>(handler: () => T): T;
  /** How many promises the platform was asked to wait for. */
  readonly kept: number;
  /** How many of them have not settled yet. */
  pending(): Promise<number>;
}

const turn = () => new Promise<void>((resolve) => setImmediate(resolve));

export function createRequestScope(options: { withoutWaitUntil?: boolean } = {}): RequestScope {
  let kept = 0;
  let settled = 0;
  const afterContext = new AfterContext({
    waitUntil: options.withoutWaitUntil
      ? undefined
      : (promise: Promise<unknown>) => {
          kept++;
          void promise.finally(() => settled++);
        },
    onClose: () => undefined,
    onTaskError: undefined,
  });
  const work = { afterContext } as unknown as Parameters<typeof workAsyncStorage.run>[0];
  const unit = { type: 'request', phase: 'action' } as unknown as Parameters<
    typeof workUnitAsyncStorage.run
  >[0];
  return {
    run: (handler) => workAsyncStorage.run(work, () => workUnitAsyncStorage.run(unit, handler)),
    get kept() {
      return kept;
    },
    async pending() {
      for (let i = 0; i < 5; i++) await turn();
      return kept - settled;
    },
  };
}
