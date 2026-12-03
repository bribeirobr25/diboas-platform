/**
 * WaitlistApplicationService
 *
 * Domain-Driven Design: Application service that orchestrates the three
 * waitlist flows — signup, GDPR deletion request, GDPR deletion confirmation —
 * behind discriminated-result methods. API route handlers become thin HTTP
 * adapters that:
 *   1. Run HTTP-layer concerns (CSRF, rate limit, idempotency, validation)
 *   2. Pack a typed input
 *   3. Delegate to this service
 *   4. Map the discriminated result to an HTTP response
 *
 * The service itself trusts that the route has already validated and
 * normalized inputs (email shape, locale shape, etc.); its only checks are
 * minimal preconditions for domain operations (presence of email, GDPR flag).
 *
 * Phase 2 M4 (audit/2026-05-08): wired into both routes; no longer dead code.
 */

import { REFERRAL_CONFIG } from '@/lib/waitingList/constants';
import { sanitizeUserName } from '@/lib/utils/sanitize';
import {
  generateReferralCode,
  generateReferralUrl,
  isValidReferralCode,
} from '@/lib/waitingList/helpers';
import {
  addEntry,
  exists,
  getByEmail,
  getByReferralCode,
  processReferral,
  checkEmailOptOut,
  resetEmailOptOut,
  getFoundingMemberCount,
  type WaitlistSource,
  type WaitlistTier,
} from '@/lib/waitingList/store';
import { Logger } from '@/lib/monitoring/Logger';
import { logAuditEvent } from '@/lib/audit/AuditService';
import { sendEmailAsync } from '@/lib/email/sendEmail';
import { buildUnsubscribeUrls } from '@/lib/email/unsubscribeUrl';
import { encrypt, decrypt } from '@/lib/security/encryption';
import { hashEmailAddress } from '@/lib/security/hashEmailAddress';
import { generateDeletionToken, hashToken } from '@/lib/security';
import { checkOutboundEmailRateLimit } from '@/lib/security/rateLimiter';
import { sql } from '@/lib/database/client';
import {
  PrivacyPersonErasureService,
  privacyPersonErasureService,
} from '@/lib/privacy/PrivacyPersonErasureService';
import { applicationEventBus, ApplicationEventType } from '@/lib/events/ApplicationEventBus';
import { DuplicateEntryError, EncryptionUnavailableError } from '@/lib/errors/domainErrors';

// ---------------------------------------------------------------------------
// Shared types
// ---------------------------------------------------------------------------

interface AuditContext {
  /** From `x-request-id` header, set by middleware */
  correlationId?: string;
  /** From `x-forwarded-for` header (first hop) */
  actorIp?: string;
  /** From `user-agent` header */
  actorUserAgent?: string;
}

// ---------------------------------------------------------------------------
// Signup
// ---------------------------------------------------------------------------

export interface SubmitSignupInput extends AuditContext {
  /** Pre-validated, lowercased + trimmed by the caller. */
  email: string;
  name?: string;
  /** Pre-validated locale code; defaults to 'en' inside the service. */
  locale?: string;
  gdprAccepted: boolean;
  referredBy?: string;
  source?: WaitlistSource;
  tags?: string[];
  /** Country detected from CDN geo-IP headers; pure passthrough. */
  country?: string;
}

export interface SubmitSignupSuccess {
  ok: true;
  data: {
    position: number;
    referralCode: string;
    referralUrl: string;
    tier: WaitlistTier;
  };
}

export type SubmitSignupError =
  | { ok: false; code: 'EMAIL_REQUIRED' }
  | { ok: false; code: 'CONSENT_REQUIRED' }
  | { ok: false; code: 'PROCESSING_ERROR'; cause?: unknown }
  | { ok: false; code: 'SERVER_ERROR'; cause?: unknown };

export type SubmitSignupResult = SubmitSignupSuccess | SubmitSignupError;

// ---------------------------------------------------------------------------
// Deletion — request + confirmation
// ---------------------------------------------------------------------------

const DELETION_TOKEN_TTL_MS = 15 * 60 * 1000;

export interface RequestDeletionInput extends AuditContext {
  /** Pre-validated, lowercased + trimmed by the caller. */
  email: string;
}

export type RequestDeletionResult =
  { ok: true; entryExists: boolean } | { ok: false; code: 'SERVER_ERROR'; cause?: unknown };

export interface ConfirmDeletionInput extends AuditContext {
  token: string;
}

export type ConfirmDeletionResult =
  | { ok: true; deleted: boolean }
  | { ok: false; code: 'INVALID_TOKEN' }
  | { ok: false; code: 'SERVER_ERROR'; cause?: unknown };

// ---------------------------------------------------------------------------
// Service
// ---------------------------------------------------------------------------

export class WaitlistApplicationService {
  /** P14 E3′: the one statement that consumes a deletion link and erases the person. */
  constructor(
    private readonly erasure: PrivacyPersonErasureService = privacyPersonErasureService
  ) {}

  // -------------------------------------------------------------------------
  // Signup
  // -------------------------------------------------------------------------

  async submitSignup(input: SubmitSignupInput): Promise<SubmitSignupResult> {
    if (!input.email) return { ok: false, code: 'EMAIL_REQUIRED' };
    if (!input.gdprAccepted) return { ok: false, code: 'CONSENT_REQUIRED' };

    const locale = input.locale || 'en';

    try {
      // --- Existing email — return same shape to prevent enumeration -----
      if (await exists(input.email)) {
        const existing = await getByEmail(input.email);
        if (existing) {
          await this.handleResubscribe(existing.id, input.email, locale);
          const referralUrl = generateReferralUrl(
            REFERRAL_CONFIG.referralBaseUrl,
            existing.referralCode
          );
          return {
            ok: true,
            data: {
              position: existing.position,
              referralCode: existing.referralCode,
              referralUrl,
              tier: existing.tier,
            },
          };
        }
      }

      // --- Referral validation ------------------------------------------
      let referredBy: string | undefined;
      if (input.referredBy && isValidReferralCode(input.referredBy, REFERRAL_CONFIG.codePrefix)) {
        referredBy = input.referredBy.toUpperCase();
      }

      // --- Insert the new entry -----------------------------------------
      const referralCode = generateReferralCode(
        REFERRAL_CONFIG.codePrefix,
        REFERRAL_CONFIG.codeLength
      );

      const entry = await addEntry({
        email: input.email,
        name: input.name ? sanitizeUserName(input.name) : undefined,
        referralCode,
        referredBy,
        locale,
        source: input.source || (referredBy ? 'referral' : 'direct'),
        tags: input.tags || [],
        country: input.country,
      });

      // --- Audit + observability -----------------------------------------
      logAuditEvent({
        eventType: 'waitlist.signup',
        entityType: 'waitlist_entry',
        entityId: String(entry.id),
        actorIp: input.actorIp,
        actorUserAgent: input.actorUserAgent,
        correlationId: input.correlationId,
        details: {
          locale,
          source: input.source || 'direct',
          hasReferral: !!referredBy,
        },
      });

      // --- Referrer credit + notification --------------------------------
      // Inline-awaited to preserve the original route's behaviour. The
      // outer try/catch funnels any failure here into SERVER_ERROR — same
      // as before the M4 refactor. `sendEmailAsync` itself is internally
      // fire-and-forget, so the email send never blocks the response.
      if (referredBy) {
        await this.creditReferrer(referredBy, locale);
      }

      const referralUrl = generateReferralUrl(REFERRAL_CONFIG.referralBaseUrl, referralCode);

      // --- Welcome email (opt-out aware, awaited check) ------------------
      // Same pattern as the original route: opt-out check is awaited
      // inline; the email send itself is internally fire-and-forget.
      const welcomeName = input.name ? sanitizeUserName(input.name) : undefined;
      const emailHash = hashEmailAddress(input.email);
      const isOptedOut = emailHash ? await checkEmailOptOut(emailHash) : false;
      if (!isOptedOut && (await this.allowOutboundEmail(input.email, 'welcome'))) {
        const unsubUrls = buildUnsubscribeUrls(input.email, locale);
        sendEmailAsync({
          method: 'sendWelcome',
          recipient: input.email,
          template: 'welcome',
          recordDelivery: true,
          locale,
          data: {
            position: entry.position,
            referralCode,
            referralUrl,
            locale,
            name: welcomeName,
            tier: entry.tier,
            unsubscribeUrl: unsubUrls?.pageUrl,
            unsubscribeApiUrl: unsubUrls?.apiUrl,
          },
          enrichData: async () => {
            const foundingMember = await getFoundingMemberCount();
            return {
              foundingMemberSpotsRemaining: Math.max(0, foundingMember.cap - foundingMember.count),
            };
          },
        });
      }

      // --- Domain event for analytics + audit trail ---------------------
      applicationEventBus.emit(ApplicationEventType.WAITLIST_SIGNUP_COMPLETED, {
        domain: 'waitlist',
        source: 'waitlist',
        timestamp: Date.now(),
        correlationId: input.correlationId,
        submissionId: entry.id,
        locale,
        hasName: !!input.name,
        referralCode: referredBy,
        metadata: {
          position: entry.position,
          hasReferral: !!referredBy,
          signupSource: input.source || (referredBy ? 'referral' : 'direct'),
        },
      });

      return {
        ok: true,
        data: {
          position: entry.position,
          referralCode: entry.referralCode,
          referralUrl,
          tier: entry.tier,
        },
      };
    } catch (error) {
      Logger.error(
        'WaitlistApplicationService.submitSignup failed',
        {},
        error instanceof Error ? error : undefined
      );

      applicationEventBus.emit(ApplicationEventType.WAITLIST_SIGNUP_FAILED, {
        domain: 'waitlist',
        source: 'waitlist',
        timestamp: Date.now(),
        correlationId: input.correlationId,
        metadata: {
          errorType: error instanceof DuplicateEntryError ? 'duplicate' : 'unknown',
        },
      });

      if (error instanceof DuplicateEntryError) {
        return { ok: false, code: 'PROCESSING_ERROR', cause: error };
      }
      return { ok: false, code: 'SERVER_ERROR', cause: error };
    }
  }

  // -------------------------------------------------------------------------
  // Deletion — request
  // -------------------------------------------------------------------------

  async requestDeletion(input: RequestDeletionInput): Promise<RequestDeletionResult> {
    try {
      // 5.824 + twelfth audit: seal BEFORE the lookup. Refusing only after finding an entry
      // made "encryption unavailable" a 500 for known emails and a 202 for unknown ones.
      const sealed = this.sealEmail(input.email);
      const entry = await getByEmail(input.email);

      if (!entry) {
        // Anti-enumeration: route adds artificial delay; service simply
        // reports that no entry was found.
        return { ok: true, entryExists: false };
      }

      // Generate + persist token (15 min TTL, encrypted email at rest).
      const token = generateDeletionToken();
      const tokenHash = hashToken(token);
      await this.persistDeletionToken(tokenHash, sealed);

      Logger.info('[GDPR] Deletion requested for email, token generated');

      logAuditEvent({
        eventType: 'gdpr.deletion.request',
        entityType: 'waitlist_entry',
        actorIp: input.actorIp,
        actorUserAgent: input.actorUserAgent,
        correlationId: input.correlationId,
      });

      applicationEventBus.emit(ApplicationEventType.WAITLIST_DELETION_REQUESTED, {
        domain: 'waitlist',
        source: 'waitlist',
        timestamp: Date.now(),
        correlationId: input.correlationId,
        reason: 'user_request',
        metadata: { tokenExpiry: Date.now() + DELETION_TOKEN_TTL_MS },
      });

      const locale = entry.locale || 'en';
      const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://diboas.com';
      const confirmationUrl = `${baseUrl}/${locale}/delete-confirm?token=${token}`;

      if (await this.allowOutboundEmail(input.email, 'deletion-confirmation')) {
        sendEmailAsync({
          method: 'sendDeletionConfirmation',
          recipient: input.email,
          template: 'deletion-confirmation',
          recordDelivery: true,
          locale,
          data: {
            locale,
            confirmationUrl,
            expiresInMinutes: 15,
            name: entry.name,
          },
        });
      }

      return { ok: true, entryExists: true };
    } catch (error) {
      Logger.error('[GDPR] Deletion request error', {
        error: error instanceof Error ? error.message : String(error),
      });
      return { ok: false, code: 'SERVER_ERROR', cause: error };
    }
  }

  // -------------------------------------------------------------------------
  // Deletion — confirmation
  // -------------------------------------------------------------------------

  async confirmDeletion(input: ConfirmDeletionInput): Promise<ConfirmDeletionResult> {
    try {
      const tokenHash = hashToken(input.token);
      const link = await this.erasure.findLink(tokenHash);
      if (!link) return { ok: false, code: 'INVALID_TOKEN' };

      // P14 E3′: a link whose address cannot be decrypted is erased by its stored hash; the
      // ciphertext is never treated as an address (5.824).
      const address = link.encryptedEmail ? decrypt(link.encryptedEmail) : null;
      if (!address) {
        Logger.error('[GDPR] Deletion link address unreadable; erasing by the stored hash', {});
      }
      const personHash = link.emailHash ?? (address ? hashEmailAddress(address) : null);
      if (!personHash) {
        Logger.error('[GDPR] Deletion link has no usable hash; nothing erased', {});
        return { ok: false, code: 'SERVER_ERROR', cause: new Error('no person hash') };
      }

      // Capture the entry before erasure for the completion email.
      const entryBefore = address ? await getByEmail(address) : undefined;
      const locale = entryBefore?.locale || 'en';
      const name = entryBefore?.name;

      let erasedEntry: boolean;
      try {
        const result = await this.erasure.consumeAndErase(tokenHash, personHash, {
          correlationId: input.correlationId,
        });
        // Expired or consumed by a concurrent request since `findLink`: nothing was erased.
        if (!result.consumed) return { ok: false, code: 'INVALID_TOKEN' };
        erasedEntry = result.entryId !== null;
      } catch (error) {
        // A timeout does not cancel the query: the statement may have committed late. It did
        // only if the entry existed before and the link and the entry are both gone now.
        if (!entryBefore || !(await this.erasure.isErased(tokenHash, personHash))) throw error;
        Logger.warn('[GDPR] Erasure committed after a reported failure', {});
        erasedEntry = true;
      }

      if (erasedEntry) {
        Logger.info('[GDPR] Data deleted successfully');

        logAuditEvent({
          eventType: 'gdpr.deletion.completed',
          entityType: 'waitlist_entry',
          actorIp: input.actorIp,
          actorUserAgent: input.actorUserAgent,
          correlationId: input.correlationId,
          details: { method: 'token_confirmation' },
        });

        // The GDPR deletion record is written by the erasure statement itself (P14).

        applicationEventBus.emit(ApplicationEventType.WAITLIST_DELETION_COMPLETED, {
          domain: 'waitlist',
          source: 'waitlist',
          timestamp: Date.now(),
          correlationId: input.correlationId,
          reason: 'gdpr',
          metadata: { method: 'token_confirmation' },
        });

        if (address && (await this.allowOutboundEmail(address, 'deletion-complete'))) {
          sendEmailAsync({
            method: 'sendDeletionComplete',
            recipient: address,
            template: 'deletion-complete',
            recordDelivery: false, // P14 E4: sent to a person already erased; never recorded
            locale,
            data: { locale, name },
          });
        }
      }

      return { ok: true, deleted: erasedEntry };
    } catch (error) {
      Logger.error('[GDPR] Deletion confirmation error', {
        error: error instanceof Error ? error.message : String(error),
      });
      return { ok: false, code: 'SERVER_ERROR', cause: error };
    }
  }

  // -------------------------------------------------------------------------
  // Private helpers
  // -------------------------------------------------------------------------

  /**
   * F8 (Bar R2 exception, 2026-06-02): per-email-address outbound rate limit.
   * Caps confirmation/notification emails to a single address (anti
   * email-bombing). Returns true if the send is allowed. Only the HMAC hash
   * reaches the limiter — the raw email never leaves this process.
   */
  private async allowOutboundEmail(email: string, template: string): Promise<boolean> {
    const emailHash = hashEmailAddress(email);
    // No usable key: the hash is null only where personal-data writes refuse (production, or a
    // configured database; 5.865), so refuse the send too: the anti-bombing limit fails closed.
    // (Development without a database gets an unkeyed hash, never null.)
    if (!emailHash) return false;
    const result = await checkOutboundEmailRateLimit(emailHash);
    if (!result.success) {
      // The real cause: the limiter could not ask Redis (it fails closed in production), or
      // this address reached its limit.
      Logger.warn(
        result.reason === 'unavailable'
          ? '[Email] Rate limiter unavailable — skipping send'
          : '[Email] Per-address rate limit hit — skipping send',
        {
          template,
          emailHash: `${emailHash.slice(0, 12)}…`,
          reset: result.reset,
        }
      );
    }
    return result.success;
  }

  private async handleResubscribe(entryId: string, email: string, locale: string): Promise<void> {
    const hash = hashEmailAddress(email);
    if (!hash) return;
    const wasOptedOut = await checkEmailOptOut(hash);
    if (!wasOptedOut) return;
    const didReset = await resetEmailOptOut(hash);
    if (!didReset) return;
    logAuditEvent({
      eventType: 'EMAIL_RESUBSCRIBED',
      entityType: 'waitlist_entry',
      entityId: entryId,
      details: { method: 'waitlist_re_signup', locale },
    });
  }

  /**
   * Look up the referrer, increment their invite count, and queue the
   * referral-success email. Awaited by `submitSignup()` so any failure
   * surfaces through the outer try/catch — matches the pre-M4 route's
   * behaviour exactly. The email send itself is internally fire-and-forget.
   */
  private async creditReferrer(referredBy: string, locale: string): Promise<void> {
    const referrer = await getByReferralCode(referredBy);
    if (!referrer) return;

    const updatedReferrer = await processReferral(referrer.email);
    if (!updatedReferrer) return;

    const referrerHash = hashEmailAddress(referrer.email);
    const referrerOptedOut = referrerHash ? await checkEmailOptOut(referrerHash) : false;
    if (referrerOptedOut) return;

    const referrerLocale = updatedReferrer.locale || referrer.locale || locale;
    const referrerUnsubUrls = buildUnsubscribeUrls(referrer.email, referrerLocale);

    if (await this.allowOutboundEmail(referrer.email, 'referral-success')) {
      sendEmailAsync({
        method: 'sendReferralSuccess',
        recipient: referrer.email,
        template: 'referral-success',
        recordDelivery: true,
        locale: referrerLocale,
        data: {
          locale: referrerLocale,
          name: updatedReferrer.name,
          referralCount: updatedReferrer.referralCount,
          tier: updatedReferrer.tier,
          invitesRemaining: Math.max(0, 5 - updatedReferrer.referralCount),
          referralCode: referrer.referralCode,
          referralUrl: generateReferralUrl(REFERRAL_CONFIG.referralBaseUrl, referrer.referralCode),
          unsubscribeUrl: referrerUnsubUrls?.pageUrl,
          unsubscribeApiUrl: referrerUnsubUrls?.apiUrl,
        },
      });
    }
  }

  /**
   * The email as stored at rest: ciphertext plus blind index. 5.824: never in clear or under an
   * empty blind index. Both are null only in production without a usable key; refuse as
   * `addEntry` does (repository.ts).
   */
  private sealEmail(email: string): { emailEnc: string; emailHmac: string } {
    const emailEnc = encrypt(email);
    const emailHmac = hashEmailAddress(email);
    if (!emailEnc || !emailHmac) throw new EncryptionUnavailableError();
    return { emailEnc, emailHmac };
  }

  private async persistDeletionToken(
    tokenHash: string,
    { emailEnc, emailHmac }: { emailEnc: string; emailHmac: string }
  ): Promise<void> {
    const expiresAt = new Date(Date.now() + DELETION_TOKEN_TTL_MS).toISOString();

    await sql`
      INSERT INTO deletion_tokens (token_hash, email, email_hash, expires_at)
      VALUES (${tokenHash}, ${emailEnc}, ${emailHmac}, ${expiresAt})
      ON CONFLICT (token_hash) DO UPDATE SET
        email = ${emailEnc},
        email_hash = ${emailHmac},
        expires_at = ${expiresAt}
    `;
  }
}

/** Singleton instance */
export const waitlistApplicationService = new WaitlistApplicationService();
