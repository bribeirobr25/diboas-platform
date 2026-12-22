/**
 * AFTER-RESPONSE-1 · the helper (5.1045): the platform is asked to wait until the work is done, and
 * no failure is silent. Next's real `after()` runs here, inside a real request scope.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createRequestScope } from '@/test/requestScope';
import { Logger } from '@/lib/monitoring/Logger';
import { keepAlive, runAfterResponse, SLOW_WORK_MS } from '../runAfterResponse';

function deferred() {
  let resolve!: () => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<void>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const TIMERS_ONLY: Array<'setTimeout' | 'clearTimeout'> = ['setTimeout', 'clearTimeout'];

describe('runAfterResponse', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('should start the work at once and keep the server alive exactly until it ends', async () => {
    const scope = createRequestScope();
    const job = deferred();
    const work = vi.fn(() => job.promise);
    scope.run(() => runAfterResponse('job', work));
    expect(work).toHaveBeenCalledTimes(1);
    expect(scope.kept).toBe(1);
    expect(await scope.pending()).toBe(1);
    job.resolve();
    expect(await scope.pending()).toBe(0);
    expect(Logger.error).not.toHaveBeenCalled();
  });

  it('should log a failing work once under its label and never reject', async () => {
    const scope = createRequestScope();
    const cause = new Error('insert failed');
    scope.run(() => runAfterResponse('job', () => Promise.reject(cause)));
    expect(await scope.pending()).toBe(0);
    expect(Logger.error).toHaveBeenCalledTimes(1);
    expect(Logger.error).toHaveBeenCalledWith(expect.any(String), { work: 'job' }, cause);
  });

  it('should log a rejection that is not an Error', async () => {
    const scope = createRequestScope();
    scope.run(() => runAfterResponse('job', () => Promise.reject('refused')));
    expect(await scope.pending()).toBe(0);
    expect(Logger.error).toHaveBeenCalledWith(expect.any(String), { work: 'job' }, undefined);
  });

  it('should not throw when the work throws before its first await', async () => {
    const scope = createRequestScope();
    const boom = () => {
      throw new Error('sync');
    };
    expect(() => scope.run(() => runAfterResponse('job', boom))).not.toThrow();
    expect(await scope.pending()).toBe(0);
    expect(Logger.error).toHaveBeenCalledTimes(1);
  });

  it('should report slow work once and still wait for it', async () => {
    vi.useFakeTimers({ toFake: TIMERS_ONLY });
    const scope = createRequestScope();
    const job = deferred();
    scope.run(() => runAfterResponse('job', () => job.promise));
    vi.advanceTimersByTime(SLOW_WORK_MS - 1);
    expect(Logger.error).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(Logger.error).toHaveBeenCalledTimes(1);
    expect(Logger.error).toHaveBeenCalledWith(expect.stringMatching(/still running/), {
      work: 'job',
    });
    expect(await scope.pending()).toBe(1);
    job.resolve();
    expect(await scope.pending()).toBe(0);
  });

  it('should leave no timer behind when the work ends in time', async () => {
    vi.useFakeTimers({ toFake: TIMERS_ONLY });
    const scope = createRequestScope();
    scope.run(() => runAfterResponse('job', () => Promise.resolve()));
    expect(await scope.pending()).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('should leave time for the report before the 30 s limit of a request', () => {
    expect(SLOW_WORK_MS).toBeLessThanOrEqual(15_000);
  });

  it('should simply run the work, silently, outside a request', async () => {
    const work = vi.fn(() => Promise.resolve());
    expect(() => runAfterResponse('job', work)).not.toThrow();
    expect(work).toHaveBeenCalledTimes(1);
    expect(Logger.error).not.toHaveBeenCalled();
  });

  it('should run the work and log an error when a request cannot wait', () => {
    const scope = createRequestScope({ withoutWaitUntil: true });
    const work = vi.fn(() => Promise.resolve());
    expect(() => scope.run(() => runAfterResponse('job', work))).not.toThrow();
    expect(work).toHaveBeenCalledTimes(1);
    expect(Logger.error).toHaveBeenCalledTimes(1);
    expect(Logger.error).toHaveBeenCalledWith(
      expect.stringMatching(/not asked to wait/),
      { work: 'job' },
      expect.any(Error)
    );
  });
});

describe('keepAlive', () => {
  it('should return the reason and log nothing, so the error sink cannot loop', () => {
    const scope = createRequestScope({ withoutWaitUntil: true });
    expect(scope.run(() => keepAlive(Promise.resolve()))).toBeInstanceOf(Error);
    expect(keepAlive(Promise.resolve())).toBeNull();
    expect(Logger.error).not.toHaveBeenCalled();
  });
});
