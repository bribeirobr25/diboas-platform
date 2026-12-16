import { BRAND } from '../config';

/**
 * Locale-specific risk lines at the foot of every email.
 *
 * pt-BR says only that investing carries risk and past returns are no guarantee. Its line saying
 * the services are regulated by Brazil's securities regulator and central bank was removed by the
 * founder as owner of Legal (2026-12-16, register 5.1129): no authorisation supports it, and the
 * website no longer carries the notice that said the opposite. `emailRegulatorClaim.test.ts`
 * fails if any email claims regulation again.
 */
const REGULATORY_DISCLAIMERS: Record<string, string> = {
  'pt-BR': 'Investimentos envolvem riscos. Rentabilidade passada não garante rentabilidade futura.',
  de: 'Investitionen sind mit Risiken verbunden. Vergangene Renditen garantieren keine zukünftigen Ergebnisse. Krypto-Assets unterliegen der MiCA-Verordnung (EU) 2023/1114.',
  es: 'Las inversiones implican riesgos. El rendimiento pasado no garantiza resultados futuros.',
  en: 'Investments involve risk. Past performance does not guarantee future results. Not FDIC insured.',
};

function getDisclaimer(locale: string): string {
  return REGULATORY_DISCLAIMERS[locale] || REGULATORY_DISCLAIMERS['en'];
}

/**
 * The footer in the reader's language, linking to the legal pages in that language (fifteenth
 * audit: every email linked /en/legal/… with English labels). The labels are the site's own:
 * common.json `copyright`, `privacyPolicy` and the Terms page title. The settings link (W-D1, G4)
 * opens the email-preferences page, where the reader can unsubscribe or remove the signup note,
 * so it is named "Email settings", not "Unsubscribe"; the List-Unsubscribe header is unchanged.
 */
const FOOTER: Record<
  string,
  { rights: string; privacy: string; terms: string; unsubscribe: string; transactional: string }
> = {
  en: {
    rights: 'All rights reserved.',
    privacy: 'Privacy Policy',
    terms: 'Terms of Use',
    unsubscribe: 'Email settings',
    transactional: 'This is a transactional email related to your diBoaS waitlist membership.',
  },
  'pt-BR': {
    rights: 'Todos os direitos reservados.',
    privacy: 'Política de Privacidade',
    terms: 'Termos de Uso',
    unsubscribe: 'Configurações de e-mail',
    transactional:
      'Este é um e-mail transacional sobre a sua inscrição na lista de espera do diBoaS.',
  },
  es: {
    rights: 'Todos los derechos reservados.',
    privacy: 'Política de Privacidad',
    terms: 'Términos de Uso',
    unsubscribe: 'Configuración de correo',
    transactional:
      'Este es un correo transaccional sobre tu inscripción en la lista de espera de diBoaS.',
  },
  de: {
    rights: 'Alle Rechte vorbehalten.',
    privacy: 'Datenschutzerklärung',
    terms: 'Nutzungsbedingungen',
    unsubscribe: 'E-Mail-Einstellungen',
    transactional:
      'Dies ist eine Transaktions-E-Mail zu deiner Anmeldung auf der diBoaS-Warteliste.',
  },
};

/** The site's locale for a link: one of the four, else English. */
const linkLocale = (locale: string): string => (FOOTER[locale] ? locale : 'en');

export function wrapInLayout(
  content: string,
  options?: { unsubscribeUrl?: string; locale?: string }
): string {
  const unsubscribeUrl = options?.unsubscribeUrl;
  const locale = options?.locale || 'en';
  const disclaimer = getDisclaimer(locale);
  const footer = FOOTER[linkLocale(locale)];
  const legal = (page: 'privacy' | 'terms') => `${BRAND.url}/${linkLocale(locale)}/legal/${page}`;

  return `<!DOCTYPE html>
<html lang="${locale}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${BRAND.name}</title>
</head>
<body style="margin:0;padding:0;background-color:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#f1f5f9;">
    <tr>
      <td align="center" style="padding:40px 20px;">
        <table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background-color:${BRAND.bgColor};border-radius:12px;overflow:hidden;">
          <!-- Header -->
          <tr>
            <td style="padding:32px 40px 24px;text-align:center;background-color:${BRAND.headerColor};">
              <span style="font-size:28px;font-weight:700;color:#ffffff;letter-spacing:-0.5px;">${BRAND.name}</span>
            </td>
          </tr>
          <!-- Content -->
          <tr>
            <td style="padding:32px 40px;">
              ${content}
            </td>
          </tr>
          <!-- Footer -->
          <tr>
            <td style="padding:24px 40px;background-color:${BRAND.footerBg};border-top:1px solid #e2e8f0;">
              <p style="margin:0 0 8px;font-size:12px;color:#94a3b8;text-align:center;">
                &copy; ${new Date().getFullYear()} ${BRAND.name}. ${footer.rights}
              </p>
              <p style="margin:0 0 8px;font-size:12px;color:#94a3b8;text-align:center;">
                <a href="${legal('privacy')}" style="color:#94a3b8;text-decoration:underline;">${footer.privacy}</a>
                &nbsp;&bull;&nbsp;
                <a href="${legal('terms')}" style="color:#94a3b8;text-decoration:underline;">${footer.terms}</a>
                ${unsubscribeUrl ? `&nbsp;&bull;&nbsp;<a href="${unsubscribeUrl}" style="color:#94a3b8;text-decoration:underline;">${footer.unsubscribe}</a>` : ''}
              </p>
              <p style="margin:0 0 8px;font-size:11px;color:#64748b;text-align:center;">
                ${disclaimer}
              </p>
              <p style="margin:0;font-size:11px;color:#64748b;text-align:center;">
                ${footer.transactional}
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}
