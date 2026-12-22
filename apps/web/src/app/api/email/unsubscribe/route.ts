/**
 * Email Unsubscribe API Route
 *
 * GET  — redirects to branded email-preferences page
 * POST — processes unsubscribe/resubscribe (RFC 8058 one-click + page fetch)
 *
 * URL formats (both supported):
 *   New: /api/email/unsubscribe?t={base64url(id:token)}
 *   Legacy: /api/email/unsubscribe?id={emailHash}&token={hmacOfEmailHash}
 *
 * Security: HMAC-signed tokens, no PII in URLs, rate limited, audit logged
 */

import { NextRequest, NextResponse } from 'next/server';
import { detectPreferredLocale } from '@diboas/i18n/config';
import { extractEmailLinkId, verifyEmailLinkToken } from '@/lib/email/emailLinkToken';
import { applyRateLimit, readJsonObject } from '@/lib/api/routeHelpers';
import { recordAuditEvent } from '@/lib/audit/AuditService';
import { Logger } from '@/lib/monitoring/Logger';
import { sql } from '@/lib/database/client';

/**
 * GET — Redirect to branded email-preferences page.
 * Handles pre-RFC 8058 email clients that GET the List-Unsubscribe URL.
 */
export async function GET(request: NextRequest) {
  const rateLimited = await applyRateLimit(request, 'unsubscribe', 'standard');
  if (rateLimited) return rateLimited;

  const { searchParams } = request.nextUrl;
  const params = extractEmailLinkId(searchParams);

  if (!params) {
    return NextResponse.json({ success: false, error: 'Invalid link' }, { status: 400 });
  }

  // Detect locale from Accept-Language header for a localized experience
  const locale = detectPreferredLocale(null, request.headers.get('Accept-Language'));

  // Re-encode as `t` param for the redirect
  const t = Buffer.from(`${params.id}:${params.token}`).toString('base64url');
  const pageUrl = `/${locale}/email-preferences?t=${t}`;
  return NextResponse.redirect(new URL(pageUrl, request.url));
}

/**
 * POST — Process unsubscribe or resubscribe.
 *
 * Two callers:
 * 1. RFC 8058 one-click: email client POSTs with body "List-Unsubscribe=One-Click",
 *    id/token in URL query params (via `t` or legacy format)
 * 2. Page fetch: EmailPreferencesContent sends JSON body with { id, token, action }
 */
export async function POST(request: NextRequest) {
  const rateLimited = await applyRateLimit(request, 'unsubscribe', 'standard');
  if (rateLimited) return rateLimited;

  try {
    const { searchParams } = request.nextUrl;
    // 5.847: `null` (or any non-object) is valid JSON; it reads as an empty body, not a 500.
    const body = await readJsonObject(request);
    // W-D1 (spec §3.6): a missing or empty action is the one-click unsubscribe (RFC 8058's body
    // parses to {}); any other value than the two known actions is refused, never read as one.
    const action = body.action === undefined || body.action === '' ? 'unsubscribe' : body.action;
    if (action !== 'unsubscribe' && action !== 'resubscribe') {
      return NextResponse.json({ success: false, error: 'Invalid request' }, { status: 400 });
    }

    const params = extractEmailLinkId(searchParams, body);

    if (!params || !verifyEmailLinkToken(params.id, params.token)) {
      return NextResponse.json({ success: false, error: 'Invalid request' }, { status: 400 });
    }

    const { id } = params;

    // @deprecated: resubscribe action kept as safety net.
    // Primary re-subscribe path is now via waitlist signup form (resets email_opted_out).
    const optOut = action !== 'resubscribe';

    await sql`
      UPDATE waitlist_entries
      SET email_opted_out = ${optOut}, updated_at = ${new Date().toISOString()}
      WHERE email_hash = ${id}
    `;

    const eventType = optOut ? 'EMAIL_UNSUBSCRIBED' : 'EMAIL_RESUBSCRIBED';
    recordAuditEvent({
      eventType,
      entityType: 'waitlist_entry',
      entityId: id.substring(0, 16),
      details: { action },
    });

    Logger.info(`Email ${eventType.toLowerCase()}`, { emailHash: `${id.substring(0, 8)}...` });

    const message = optOut
      ? 'You have been unsubscribed. Your waitlist position is preserved.'
      : 'You have been re-subscribed to diBoaS emails.';

    return NextResponse.json({ success: true, message });
  } catch (error) {
    Logger.error(
      'Unsubscribe error',
      {},
      error instanceof Error ? error : new Error(String(error))
    );
    return NextResponse.json({ success: false, error: 'An error occurred' }, { status: 500 });
  }
}
