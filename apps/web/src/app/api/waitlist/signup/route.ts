/**
 * Waitlist Signup API Route
 *
 * Thin HTTP adapter — delegates orchestration to
 * `WaitlistApplicationService.submitSignup()`. This route owns only
 * HTTP-layer concerns (idempotency, CSRF, rate limit, body parsing,
 * field validation, response shaping).
 *
 * Phase 2 M4 (audit/2026-05-08): refactored from 383 LoC of inline
 * orchestration to a thin adapter. Domain logic now lives in the service.
 */

import { NextRequest, NextResponse } from 'next/server';
import { getIdempotentResponse, cacheIdempotentResponse } from '@/lib/security';
import {
  applyRateLimit,
  applyCsrf,
  validateEmail,
  emitErrorEvent,
  readJsonObject,
} from '@/lib/api/routeHelpers';
import {
  applyNoteConsent,
  isValidLocale,
  isValidSource,
  sanitizeTags,
  isValidName,
} from '@/lib/api/validators';
import { logRequestStart, logRequestEnd } from '@/lib/api/requestLogger';
import { runAfterResponse } from '@/lib/api/runAfterResponse';
import { Logger } from '@/lib/monitoring/Logger';
import { classifyRequest } from '@/lib/security/verifyHuman';
import { waitlistApplicationService } from '@/lib/waitingList/WaitlistApplicationService';
import type { WaitlistTier } from '@/lib/waitingList/store';
import type { WaitlistSignupBody } from '@/lib/waitingList/store/types';

/** The one request shape the clients build with `satisfies` (`5.979`, plan P11 D3). */

interface SignupResponse {
  success: boolean;
  position?: number;
  referralCode?: string;
  referralUrl?: string;
  tier?: WaitlistTier;
  error?: string;
  errorCode?: string;
}

/**
 * A refused request: 400 with its fixed code, and one log line naming that code (`5.979`,
 * plan P11 D6). Before, a refusal left no application log line, which is how every modal
 * signup could be refused for eight months unseen. The code only: never the body.
 */
function validationError(
  startTime: number,
  error: string,
  errorCode: string
): NextResponse<SignupResponse> {
  logRequestEnd('POST', '/api/waitlist/signup', 400, startTime, { code: errorCode });
  return NextResponse.json({ success: false, error, errorCode }, { status: 400 });
}

/**
 * Detect country from CDN geo-IP headers with Accept-Language fallback.
 * Does NOT store IP addresses — only derives a country code from headers.
 */
function detectCountry(request: NextRequest): string | undefined {
  const vercel = request.headers.get('x-vercel-ip-country');
  if (vercel && vercel !== 'XX') return vercel;

  const cf = request.headers.get('cf-ipcountry');
  if (cf && cf !== 'XX') return cf;

  const acceptLang = request.headers.get('accept-language');
  if (acceptLang) {
    const primary = acceptLang.split(',')[0]?.trim().toLowerCase();
    if (primary?.startsWith('pt-br')) return 'BR';
    if (primary?.startsWith('de')) return 'DE';
    if (primary?.startsWith('es')) return 'ES';
    if (primary?.startsWith('fr')) return 'FR';
    if (primary?.startsWith('en-gb')) return 'GB';
  }

  return undefined;
}

export async function POST(request: NextRequest): Promise<NextResponse<SignupResponse>> {
  const startTime = logRequestStart('POST', '/api/waitlist/signup');

  // Idempotency check
  const idempotencyKey = request.headers.get('idempotency-key');
  const cachedResponse = await getIdempotentResponse(idempotencyKey);
  if (cachedResponse) return cachedResponse as NextResponse<SignupResponse>;

  // CSRF protection
  const csrfError = applyCsrf(request);
  if (csrfError) return csrfError as NextResponse<SignupResponse>;

  try {
    const rateLimited = await applyRateLimit(request, 'signup', 'strict');
    if (rateLimited) return rateLimited as NextResponse<SignupResponse>;
    // BotID Stage 1 (5.22): LOG-ONLY classification — placed AFTER the rate-limit
    // early-return so rate-limited requests never trigger the (billed) check.
    // Never awaited: the answer does not depend on it (fail-open, unit-proven).
    runAfterResponse('botid:waitlist-signup', () =>
      classifyRequest('waitlist-signup', request.headers)
    );

    const body = await readJsonObject<WaitlistSignupBody>(request);

    // ---- Validation (HTTP layer) -------------------------------------------
    if (!body.email) return validationError(startTime, 'Email is required', 'EMAIL_REQUIRED');

    const email = validateEmail(body.email);
    if (!email) return validationError(startTime, 'Invalid email address', 'INVALID_EMAIL');

    // Consent is the boolean `true`, never a truthy stand-in such as the string "false".
    if (body.gdprAccepted !== true)
      return validationError(startTime, 'Consent is required', 'CONSENT_REQUIRED');

    if (body.locale && !isValidLocale(body.locale))
      return validationError(startTime, 'Invalid locale', 'INVALID_LOCALE');
    if (body.source && !isValidSource(body.source))
      return validationError(startTime, 'Invalid source', 'INVALID_SOURCE');
    // Malformed tags refuse the request (now including `null`, `""` and `0`, which used to skip
    // the check); a bad tag inside a well-formed list is dropped and counted, never logged.
    const sanitized = body.tags === undefined ? undefined : sanitizeTags(body.tags);
    if (sanitized === null) return validationError(startTime, 'Invalid tags', 'INVALID_TAGS');
    if (sanitized && sanitized.dropped > 0) {
      Logger.info('Waitlist signup: tags dropped', { dropped: sanitized.dropped });
    }
    // The note's tags only under a ticked box of the current version, plus the server's one
    // evidence tag (W-D1, CONSENT-EVIDENCE-1); dropped tags are counted, never logged.
    const note = applyNoteConsent(sanitized?.tags, body.attributionConsent, new Date());
    if (note.dropped > 0)
      Logger.info('Waitlist signup: note tags dropped', { dropped: note.dropped });
    const tags = note.tags.length > 0 ? note.tags : undefined;
    if (body.name && !isValidName(body.name))
      return validationError(startTime, 'Invalid name', 'INVALID_NAME');

    // ---- Delegate to application service -----------------------------------
    const result = await waitlistApplicationService.submitSignup({
      email,
      name: body.name,
      locale: body.locale,
      gdprAccepted: body.gdprAccepted,
      referredBy: body.referredBy,
      source: body.source,
      tags,
      country: detectCountry(request),
      correlationId: request.headers.get('x-request-id') || undefined,
      actorIp: request.headers.get('x-forwarded-for')?.split(',')[0]?.trim(),
      actorUserAgent: request.headers.get('user-agent') ?? undefined,
    });

    // ---- Map result -> HTTP response ---------------------------------------
    if (result.ok) {
      const responseBody: SignupResponse = {
        success: true,
        position: result.data.position,
        referralCode: result.data.referralCode,
        referralUrl: result.data.referralUrl,
        tier: result.data.tier,
      };
      await cacheIdempotentResponse(idempotencyKey, 200, responseBody);
      logRequestEnd('POST', '/api/waitlist/signup', 200, startTime);
      return NextResponse.json(responseBody);
    }

    // Failure mapping — keep the same status/error contract callers expect.
    if (result.code === 'EMAIL_REQUIRED') {
      return validationError(startTime, 'Email is required', 'EMAIL_REQUIRED');
    }
    if (result.code === 'CONSENT_REQUIRED') {
      return validationError(startTime, 'Consent is required', 'CONSENT_REQUIRED');
    }
    if (result.code === 'PROCESSING_ERROR') {
      // Duplicate-race condition — generic 500 to prevent enumeration.
      emitErrorEvent('waitlist', 'signup', result.cause);
      logRequestEnd('POST', '/api/waitlist/signup', 500, startTime);
      return NextResponse.json(
        {
          success: false,
          error: 'Unable to process request. Please try again.',
          errorCode: 'PROCESSING_ERROR',
        },
        { status: 500 }
      );
    }

    // SERVER_ERROR
    emitErrorEvent('waitlist', 'signup', result.cause);
    logRequestEnd('POST', '/api/waitlist/signup', 500, startTime);
    return NextResponse.json(
      { success: false, error: 'Internal server error', errorCode: 'SERVER_ERROR' },
      { status: 500 }
    );
  } catch (error) {
    Logger.error('Waitlist signup error', {}, error instanceof Error ? error : undefined);
    emitErrorEvent('waitlist', 'signup', error);
    logRequestEnd('POST', '/api/waitlist/signup', 500, startTime);
    return NextResponse.json(
      { success: false, error: 'Internal server error', errorCode: 'SERVER_ERROR' },
      { status: 500 }
    );
  }
}
