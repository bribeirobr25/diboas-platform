/**
 * The server scenario both envelope suites feed the real SDK (plan P16-2; P15 B1c). Not a test
 * file: `sentryEnvelope.server.test.ts` runs it as configured, `sentryEnvelope.server.sampled.test.ts`
 * with a test-only sampler that forces sampling. They are two files because the SDK's
 * OpenTelemetry tracer keeps the first init's sampler for the life of the process.
 */
export const LEAKS = {
  deletionLink: 'LEAKDELETIONMARKER',
  unsubscribeLink: 'LEAKUNSUBSCRIBEMARKER',
  bodyField: 'LEAKBODYMARKER',
  // Free text under a key no redaction recognises: only dropping the body itself protects it.
  bodyText: 'LEAKBODYTEXT',
  email: 'leaky.person@example.com',
  ip: '2001:db8:85a3::8a2e:370:7334',
  referer: 'LEAKREFERER',
  routerState: 'LEAKROUTERSTATE',
  cookie: 'LEAKCOOKIE',
} as const;

/** A DSN the SDK accepts (the key is word characters only); no such project exists. */
export const STUB_DSN = 'https://0123456789abcdef0123456789abcdef@o0.ingest.sentry.io/0';

export const RECORDED = '__sentryEnvelopeTestSent';
export const FORCE_SAMPLE = '__sentryEnvelopeTestForceSample';
export const recorded = () => (globalThis as unknown as Record<string, unknown[]>)[RECORDED];
export const store = globalThis as unknown as Record<string, unknown>;

/** An incoming request's trace header that says "sampled". */
export const SAMPLED_TRACE = {
  sentryTrace: '0123456789abcdef0123456789abcdef-0123456789abcdef-1',
  baggage: 'sentry-sampled=true,sentry-sample_rate=1',
};

/** Our config's options, unchanged (sampling forced only when the flag is set), recording instead of sending. */
export function recordingInit(actualInit: (options: Record<string, unknown>) => unknown) {
  return (options: Record<string, unknown>) =>
    actualInit({
      ...options,
      ...(store[FORCE_SAMPLE] ? { tracesSampler: () => 1 } : {}),
      transport: () => ({
        send: async (envelope: unknown) => {
          (store[RECORDED] as unknown[]).push(envelope);
          return {};
        },
        flush: async () => true,
      }),
    });
}

/** Loads the real SDK and our real server config, then feeds it what production feeds. */
export async function feed(): Promise<typeof import('@sentry/nextjs')> {
  store[RECORDED] = [];
  const sdk = await import('@sentry/nextjs');
  await import('../../../../sentry.server.config');

  const deletion = `https://diboas.com/en/delete-confirm?token=${LEAKS.deletionLink}`;
  const unsubscribe = `https://diboas.com/en/email-preferences?t=${LEAKS.unsubscribeLink}&email=${encodeURIComponent(LEAKS.email)}`;
  const target = unsubscribe.replace('https://diboas.com', '');
  const body = JSON.stringify({
    unsubscribeToken: LEAKS.bodyField,
    email: LEAKS.email,
    note: LEAKS.bodyText,
  });

  sdk.withIsolationScope((scope) => {
    scope.setSDKProcessingMetadata({
      normalizedRequest: {
        url: unsubscribe,
        method: 'POST',
        query_string: target.split('?')[1],
        data: body,
        headers: {
          host: 'diboas.com',
          'x-vercel-proxied-for': LEAKS.ip,
          'x-forwarded-for': LEAKS.ip,
          referer: `https://referrer.example/inbox?mail=${LEAKS.referer}`,
          'next-router-state-tree': LEAKS.routerState,
          cookie: `session=${LEAKS.cookie}`,
          'sentry-trace': SAMPLED_TRACE.sentryTrace,
          baggage: SAMPLED_TRACE.baggage,
        },
      },
    });
    scope.setContext('nextjs', { request_path: target });
    sdk.addBreadcrumb({
      category: 'http',
      type: 'http',
      data: { url: deletion, method: 'GET', 'http.query': `token=${LEAKS.deletionLink}` },
    });
    // The incoming header says "sampled": the request continues that trace.
    sdk.continueTrace(SAMPLED_TRACE, () =>
      sdk.startSpan(
        {
          // As Next names a server request span: the raw target, SERVER kind, no source.
          name: `POST ${target}`,
          kind: 1,
          attributes: {
            'http.method': 'POST',
            'http.target': target,
            'url.full': unsubscribe,
            'http.client_ip': LEAKS.ip,
            'http.request.body.data': body,
            'next.span_type': 'BaseServer.handleRequest',
          },
        },
        () => {
          sdk.startSpan(
            {
              name: `GET https://api.example/check?token=${LEAKS.deletionLink}`,
              kind: 2,
              attributes: {
                'http.method': 'GET',
                'url.full': `https://api.example/check?token=${LEAKS.deletionLink}`,
                'http.query': `token=${LEAKS.deletionLink}`,
              },
            },
            () => undefined
          );
          sdk.captureException(
            new Error(`unsubscribe failed for ${LEAKS.email} at ${unsubscribe}`)
          );
        }
      )
    );
  });
  await sdk.flush(2000);
  return sdk;
}
