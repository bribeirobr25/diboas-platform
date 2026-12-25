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

/** One try, and the pauses before the second and the third. With both around it, a send fits in the 30 s a request may run. */
export interface SendTimes {
  tryMs: number;
  waitsMs: readonly number[];
}
const TIMES: SendTimes = { tryMs: 4000, waitsMs: [1000, 2000] };

interface Refusal {
  name?: string;
  message?: string;
  statusCode?: number | null;
}

/** Resend can also answer without an error and without an id (register 5.1184). */
const NO_ID: Refusal = { name: 'no_id', message: 'The answer carried no email id' };

/**
 * No answer, too many requests, or a fault on Resend's side: another try can help. A used-up quota
 * is also a 429, but lasts for hours. "Concurrent" is our own last try, still in work there.
 */
function isWorthAnotherTry({ name, statusCode }: Refusal): boolean {
  if (name?.endsWith('_quota_exceeded')) return false;
  if (name === 'concurrent_idempotent_requests') return true;
  return statusCode == null || statusCode === 429 || statusCode >= 500;
}

const describe = ({ name, message, statusCode }: Refusal) =>
  `${name ?? 'unknown'} (${statusCode ?? 'no answer'}): ${message ?? ''}`;

const delay = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Send one email, up to three times (register 5.1184, gate EMAIL-RETRY-1). All tries carry one
 * random key: Resend answers a repeated key with the first result, so nobody gets the email twice.
 */
export async function sendViaResend(
  payload: EmailPayload,
  { tryMs, waitsMs }: SendTimes = TIMES
): Promise<DeliveryResult> {
  const config = getEmailConfig();
  const idempotencyKey = crypto.randomUUID();

  try {
    const client = getClient();
    for (let attempt = 0; ; attempt++) {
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
        { idempotencyKey, signal: AbortSignal.timeout(tryMs) }
      );
      if (data?.id) return { success: true, messageId: data.id };

      const refusal: Refusal = error ?? NO_ID;
      if (attempt >= waitsMs.length || !isWorthAnotherTry(refusal))
        return { success: false, error: describe(refusal) };
      await delay(waitsMs[attempt]);
    }
  } catch (err) {
    // The package returns what goes wrong while sending; what it throws (no key) stays wrong.
    return { success: false, error: err instanceof Error ? err.message : String(err) };
  }
}
