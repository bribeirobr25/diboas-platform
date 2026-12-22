/**
 * AFTER-RESPONSE-1 · a caught server error keeps the server alive until Sentry has it (5.1045).
 * The SDK does not do this for a Node function in our build.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createRequestScope } from '@/test/requestScope';

const captureException = vi.fn();
const flush = vi.fn();
vi.mock('@sentry/nextjs', () => ({
  captureException: (...a: unknown[]) => captureException(...a),
  flush: (...a: unknown[]) => flush(...a),
}));
vi.unmock('@/lib/monitoring/Logger');

import { Logger } from '../Logger';
import { connectServerErrorSink } from '../serverErrorSink';

describe('serverErrorSink · the flush', () => {
  beforeEach(() => {
    captureException.mockReset();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    connectServerErrorSink();
    return () => Logger.setErrorSink(undefined);
  });

  it('should keep one flush alive per error, started after the capture', async () => {
    let sent!: (ok: boolean) => void;
    flush.mockReset().mockReturnValue(new Promise<boolean>((r) => (sent = r)));
    const scope = createRequestScope();
    scope.run(() => Logger.error('insert failed', {}));
    expect(captureException).toHaveBeenCalledTimes(1);
    expect(flush).toHaveBeenCalledTimes(1);
    expect(flush).toHaveBeenCalledWith(2000);
    expect(flush.mock.invocationCallOrder[0]).toBeGreaterThan(
      captureException.mock.invocationCallOrder[0]
    );
    expect(scope.kept).toBe(1);
    expect(await scope.pending()).toBe(1);
    sent(true);
    expect(await scope.pending()).toBe(0);
  });

  it('should say so once, without a loop, when the request cannot wait', () => {
    flush.mockReset().mockResolvedValue(true);
    const scope = createRequestScope({ withoutWaitUntil: true });
    expect(() => scope.run(() => Logger.error('insert failed', {}))).not.toThrow();
    expect(captureException).toHaveBeenCalledTimes(1);
    expect(console.error).toHaveBeenCalledWith(
      '[ServerErrorSink] The server was not asked to wait',
      expect.any(Error)
    );
  });
});
