/**
 * Shared sendEmail utility
 *
 * Sends an email without making the visitor wait: the server stays alive until it is done.
 * Failures are logged but never propagated to the caller.
 *
 * Usage:
 *   sendEmailAsync('welcome', recipientEmail, data, locale);
 *
 * One place for the delivery row and `runAfterResponse`, instead of one per route. Trying again is
 * the provider's work (`packages/email/src/providers/ResendProvider.ts`, 5.1184).
 */

import { runAfterResponse } from '@/lib/api/runAfterResponse';
import { Logger } from '@/lib/monitoring/Logger';
import { logEmailDelivery, type DeliveryTemplate } from '@/lib/email/deliveryLogger';

type EmailServiceMethod =
  'sendWelcome' | 'sendReferralSuccess' | 'sendDeletionConfirmation' | 'sendDeletionComplete';

/** Type-safe accessor for email service methods that accept (to, data) args */
type EmailSendFn = (
  email: string,
  payload: Record<string, unknown>
) => Promise<{ success: boolean; messageId?: string; error?: string; tries?: number }>;

/** An email never waits longer for its optional extra data, and is never lost for want of it. */
const EXTRA_DATA_MS = 2000;

async function readExtraData(
  read: () => Promise<Record<string, unknown>>,
  template: DeliveryTemplate
): Promise<Record<string, unknown>> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const tooLate = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error('no answer in time')), EXTRA_DATA_MS);
    });
    return await Promise.race([read(), tooLate]);
  } catch (error) {
    Logger.warn(`[Email] ${template} email goes out without its extra data`, {
      error: error instanceof Error ? error.message : String(error),
    });
    return {};
  } finally {
    clearTimeout(timer);
  }
}

interface SendEmailOptions {
  /** The email service method to call */
  method: EmailServiceMethod;
  /** Recipient email address */
  recipient: string;
  /** Template name for delivery logging (its subject is pinned in `DELIVERY_SUBJECTS`) */
  template: DeliveryTemplate;
  /** Locale for delivery logging */
  locale: string;
  /**
   * Whether the send writes a delivery row. Required, so every call site states it (P14, E4):
   * the deletion-complete email goes to a person already erased and is never recorded.
   */
  recordDelivery: boolean;
  /** Data payload passed to the email service method */
  data: Record<string, unknown>;
  /** Data the email can do without (the founding-member count); it goes out even if this fails. */
  enrichData?: () => Promise<Record<string, unknown>>;
}

/**
 * Start sending an email and return at once. The sending and its delivery row go through
 * `runAfterResponse`, so the server is kept alive until both are done (5.1045). Errors are caught
 * and logged but never thrown to the caller.
 */
export function sendEmailAsync(options: SendEmailOptions): void {
  const { method, recipient, template, locale, data, enrichData, recordDelivery } = options;

  const execute = async (): Promise<void> => {
    const { createEmailService, sendViaResend } = await import('@diboas/email');

    const finalData = enrichData
      ? { ...data, ...(await readExtraData(enrichData, template)) }
      : data;

    const emailService = createEmailService({ send: sendViaResend });
    const serviceFn = emailService[method] as unknown as EmailSendFn | undefined;

    if (!serviceFn) {
      Logger.error(`[Email] Unknown email service method: ${method}`);
      return;
    }

    const result = await serviceFn.call(emailService, recipient, finalData);

    if (result.success) {
      Logger.info(`[Email] ${template} email sent`, { email: recipient });
      // The only trace of a mail service in trouble before emails are lost.
      if ((result.tries ?? 1) > 1)
        Logger.warn(`[Email] ${template} email needed more than one try`, { tries: result.tries });
    } else {
      Logger.error(`[Email] ${template} email failed`, {
        email: recipient,
        error: result.error,
        tries: result.tries,
      });
    }

    if (recordDelivery) {
      await logEmailDelivery({
        recipientEmail: recipient,
        template,
        locale,
        providerId: result.messageId,
        status: result.success ? 'sent' : 'failed',
      });
    }
  };

  runAfterResponse(`email:${template}`, async () => {
    try {
      await execute();
    } catch (err) {
      Logger.error(
        `[Email] Failed to send ${template} email`,
        {},
        err instanceof Error ? err : undefined
      );
    }
  });
}
