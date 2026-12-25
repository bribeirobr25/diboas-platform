import { Resend } from 'resend';
import type { EmailPayload, DeliveryResult } from '../types';
import { getEmailConfig } from '../config';

let _client: Resend | null = null;

function getClient(): Resend {
  if (_client) return _client;
  const config = getEmailConfig();
  if (!config.apiKey) {
    throw new Error('RESEND_API_KEY is not configured');
  }
  _client = new Resend(config.apiKey);
  return _client;
}

export interface SendTimes {
  /** The longest one try may take. */
  tryMs: number;
  /** The pauses between the tries. */
  waitsMs: readonly number[];
  /** All tries and pauses together. */
  totalMs: number;
}
/**
 * A fault that answers at once gets four tries over ten seconds, a silent server two long ones.
 * Either way the send ends before `SLOW_WORK_MS` (15 s) reports it as stuck, and leaves time for
 * the delivery row within the 30 s a request may run.
 */
const TIMES: SendTimes = { tryMs: 6000, waitsMs: [1000, 3000, 6000], totalMs: 14_500 };

interface Refusal {
  /** The package hands on what the answer said, so this may be anything. */
  name?: unknown;
  message?: string;
  statusCode?: number | null;
}

/** Resend can also answer without an error and without an id (register 5.1184). */
const NO_ID: Refusal = { name: 'no_id', message: 'The answer carried no email id' };

/**
 * No status (mostly no answer), too many requests, or a fault on Resend's side: another try can help. A used-up quota
 * is also a 429, but lasts for hours. "Concurrent" is our own last try, still in work there.
 */
function isWorthAnotherTry({ name, statusCode }: Refusal): boolean {
  if (typeof name === 'string' && name.endsWith('_quota_exceeded')) return false;
  if (name === 'concurrent_idempotent_requests') return true;
  return statusCode == null || statusCode === 429 || statusCode >= 500;
}

const describe = ({ name, message, statusCode }: Refusal) =>
  `${name ?? 'unknown'} (${statusCode ?? 'no status'}): ${message ?? ''}`;

const delay = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Send one email, trying again while that can help (register 5.1184, gate EMAIL-RETRY-1). All tries carry one
 * random key: Resend answers a repeated key with the first result, so nobody gets the email twice.
 */
export async function sendViaResend(
  payload: EmailPayload,
  { tryMs, waitsMs, totalMs }: SendTimes = TIMES
): Promise<DeliveryResult> {
  const config = getEmailConfig();
  const idempotencyKey = crypto.randomUUID();

  try {
    const client = getClient();
    const endsAt = Date.now() + totalMs;
    for (let tries = 1; ; tries++) {
      const { data, error } = await client.emails.send(
        {
          from: `${config.fromName} <${config.fromAddress}>`,
          to: [payload.to],
          subject: payload.subject,
          html: payload.html,
          text: payload.text,
          replyTo: payload.replyTo || config.replyTo,
          tags: payload.tags?.map((t) => ({ name: t, value: 'true' })),
          headers: payload.headers,
        },
        { idempotencyKey, signal: AbortSignal.timeout(Math.min(tryMs, endsAt - Date.now())) }
      );
      if (data?.id) return { success: true, messageId: data.id, tries };

      const refusal: Refusal = error ?? NO_ID;
      const pause = waitsMs[tries - 1];
      // A try with less than half its time left is not worth starting.
      const isTooLate = pause === undefined || Date.now() + pause + tryMs / 2 > endsAt;
      if (isTooLate || !isWorthAnotherTry(refusal))
        return { success: false, error: describe(refusal), tries };
      await delay(pause);
    }
  } catch (err) {
    // The package returns what goes wrong while sending; what it throws (no key) stays wrong.
    return { success: false, error: err instanceof Error ? err.message : String(err) };
  }
}
