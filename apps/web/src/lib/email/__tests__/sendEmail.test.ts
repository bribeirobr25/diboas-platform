/**
 * ⛑ RETENTION-1 guard 5 · no record after erasure (plan P14, E4; register `5.863`).
 *
 * `sendEmailAsync` writes a delivery row only when its caller says so; `recordDelivery` is
 * required, so every call site states it. The deletion-complete email goes to a person already
 * erased and passes `false` (pinned in WaitlistApplicationService.test.ts).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const send = vi.fn();
vi.mock('@diboas/email', () => ({
  createEmailService: () => ({ sendWelcome: send }),
  sendViaResend: vi.fn(),
}));
const logEmailDelivery = vi.fn();
vi.mock('@/lib/email/deliveryLogger', () => ({
  logEmailDelivery: (...a: unknown[]) => logEmailDelivery(...a),
}));
vi.mock('@/lib/monitoring/Logger', () => ({
  Logger: { info: vi.fn(), error: vi.fn(), warn: vi.fn(), debug: vi.fn() },
}));

import { Logger } from '@/lib/monitoring/Logger';
import { createRequestScope } from '@/test/requestScope';
import { sendEmailAsync } from '../sendEmail';

const settle = () => new Promise((r) => setTimeout(r, 20));
const BASE = {
  method: 'sendWelcome' as const,
  recipient: 'ana@example.com',
  template: 'welcome' as const,
  locale: 'en',
  data: {},
};

describe('RETENTION-1 guard 5 · sendEmailAsync records only when told to', () => {
  beforeEach(() => {
    send.mockReset();
    logEmailDelivery.mockReset();
  });

  it.each([
    ['sent', { success: true, messageId: 'm1' }],
    ['failed', { success: false, error: 'Mailbox ana@example.com rejected' }],
  ])(
    'should write no delivery row when recordDelivery is false and the send %s',
    async (_l, result) => {
      send.mockResolvedValue(result);
      sendEmailAsync({ ...BASE, recordDelivery: false });
      await settle();
      expect(send).toHaveBeenCalledTimes(1);
      expect(logEmailDelivery).not.toHaveBeenCalled();
    }
  );

  it('should record the outcome, never the provider text, when recordDelivery is true', async () => {
    send.mockResolvedValue({ success: false, error: 'Mailbox ana@example.com rejected' });
    sendEmailAsync({ ...BASE, recordDelivery: true });
    await settle();
    expect(logEmailDelivery).toHaveBeenCalledWith({
      recipientEmail: 'ana@example.com',
      template: 'welcome',
      locale: 'en',
      providerId: undefined,
      status: 'failed',
    });
    expect(JSON.stringify(logEmailDelivery.mock.calls)).not.toMatch(/rejected/);
  });

  it('should require every call site to state recordDelivery (type level)', () => {
    // @ts-expect-error recordDelivery is required
    const missing: Parameters<typeof sendEmailAsync>[0] = { ...BASE };
    expect(missing).toBeDefined();
  });
});

describe('AFTER-RESPONSE-1 · an email and its delivery row are one kept piece of work', () => {
  it('should keep the server alive until the delivery row is written, not only until the send', async () => {
    send.mockReset().mockResolvedValue({ success: true, messageId: 'm1' });
    let written!: () => void;
    logEmailDelivery.mockReset().mockReturnValue(new Promise<void>((r) => (written = r)));
    const scope = createRequestScope();
    scope.run(() => sendEmailAsync({ ...BASE, recordDelivery: true }));
    await vi.waitFor(() => expect(logEmailDelivery).toHaveBeenCalledTimes(1));
    expect(scope.kept).toBe(1);
    expect(await scope.pending()).toBe(1);
    written();
    expect(await scope.pending()).toBe(0);
  });

  it('should keep a failing send until it is reported, and never throw', async () => {
    send.mockReset().mockRejectedValue(new Error('401 no key'));
    const scope = createRequestScope();
    expect(() => scope.run(() => sendEmailAsync({ ...BASE, recordDelivery: true }))).not.toThrow();
    await vi.waitFor(async () => expect(await scope.pending()).toBe(0));
    expect(Logger.error).toHaveBeenCalledWith(
      expect.stringMatching(/Failed to send welcome/),
      {},
      expect.any(Error)
    );
  });
});

describe('EMAIL-RETRY-1 · sendEmailAsync leaves the tries to the provider', () => {
  beforeEach(() => {
    send.mockReset();
    logEmailDelivery.mockReset();
    vi.mocked(Logger.warn).mockClear();
  });
  afterEach(() => vi.useRealTimers());

  it('should call the provider for every email, also after many failures', async () => {
    send.mockResolvedValue({ success: false, error: 'application_error (500): x' });
    for (let i = 0; i < 5; i++) sendEmailAsync({ ...BASE, recordDelivery: true });
    await settle();
    expect(send).toHaveBeenCalledTimes(5);
    expect(logEmailDelivery).toHaveBeenCalledTimes(5);
  });

  it('should call the provider once per email when it throws every time', async () => {
    vi.useFakeTimers();
    send.mockRejectedValue(new Error('away'));
    for (let i = 0; i < 5; i++) {
      sendEmailAsync({ ...BASE, recordDelivery: true });
      await vi.advanceTimersByTimeAsync(20_000);
    }
    expect(send).toHaveBeenCalledTimes(5);
  });

  it('should log why an email was lost, after how many tries', async () => {
    const error = 'application_error (500): x';
    send.mockResolvedValue({ success: false, error, tries: 4 });
    sendEmailAsync({ ...BASE, recordDelivery: false });
    await settle();
    expect(Logger.error).toHaveBeenCalledWith(
      '[Email] welcome email failed',
      expect.objectContaining({ error, tries: 4 })
    );
  });

  it("should keep the provider's id in the delivery row", async () => {
    send.mockResolvedValue({ success: true, messageId: 'm1', tries: 2 });
    sendEmailAsync({ ...BASE, recordDelivery: true });
    await settle();
    expect(logEmailDelivery).toHaveBeenCalledWith(
      expect.objectContaining({ providerId: 'm1', status: 'sent' })
    );
  });

  it.each([
    [1, 0],
    [3, 1],
  ])(
    'should leave a trace without the address when %i tries were needed',
    async (tries, traces) => {
      send.mockResolvedValue({ success: true, messageId: 'm1', tries });
      sendEmailAsync({ ...BASE, recordDelivery: false });
      await settle();
      expect(Logger.warn).toHaveBeenCalledTimes(traces);
      if (traces) expect(vi.mocked(Logger.warn).mock.lastCall?.[1]).toEqual({ tries });
    }
  );

  it('should send without the extra data when it cannot be read', async () => {
    send.mockResolvedValue({ success: true, messageId: 'm1' });
    const enrichData = () => Promise.reject(new Error('database away'));
    sendEmailAsync({ ...BASE, data: { position: 7 }, recordDelivery: false, enrichData });
    await settle();
    expect(send).toHaveBeenCalledWith(BASE.recipient, { position: 7 });
    expect(Logger.warn).toHaveBeenCalledTimes(1);
  });

  it('should wait no more than two seconds for the extra data', async () => {
    vi.useFakeTimers();
    send.mockResolvedValue({ success: true, messageId: 'm1' });
    const enrichData = () => new Promise<never>(() => undefined);
    sendEmailAsync({ ...BASE, data: { position: 7 }, recordDelivery: false, enrichData });
    await vi.advanceTimersByTimeAsync(1_900);
    expect(send).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(200);
    expect(send).toHaveBeenCalledWith(BASE.recipient, { position: 7 });
  });

  it('should send with the extra data when it is there', async () => {
    send.mockResolvedValue({ success: true, messageId: 'm1' });
    const enrichData = async () => ({ spots: 3 });
    sendEmailAsync({ ...BASE, data: { position: 7 }, recordDelivery: false, enrichData });
    await settle();
    expect(send).toHaveBeenCalledWith(BASE.recipient, { position: 7, spots: 3 });
    expect(Logger.warn).not.toHaveBeenCalled();
  });
});
