/**
 * No email claims that diBoaS's services are regulated (register 5.1129; the founder as owner of
 * Legal, 2026-12-16). Every Portuguese email ended "Serviços regulados conforme …" naming Brazil's
 * securities regulator and central bank, which no authorisation supports. Every template ends in
 * the shared layout's footer, so each one is rendered in every locale and the whole message is read.
 */
import {
  renderDeletionComplete,
  renderDeletionConfirmation,
  renderReferralSuccess,
  renderWelcome,
} from '@diboas/email';
import { describe, expect, it } from 'vitest';

const LOCALES = ['en', 'pt-BR', 'es', 'de', 'fr'] as const;

/** A statement that the services, or diBoaS, are regulated or authorised, in the four languages. */
const REGULATED_CLAIM =
  /servi[çc]os\s+regulad|regulad[oa]s?\s+(?:conforme|pel[ao]|por)|(?:services|diboas)\s+(?:is|are)\s+(?:regulated|authori[sz]ed)|regulated\s+(?:by|under)|\breguliert\b|beaufsichtigt|regulad[oa]s?\s+por/i;

const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

const render = (locale: string): Record<string, string> => ({
  welcome: renderWelcome({
    position: 12,
    referralCode: 'ABC123',
    referralUrl: 'https://diboas.com/r/ABC123',
    locale,
    tier: 'standard',
    unsubscribeUrl: 'https://diboas.com/email-preferences',
  }).html,
  referral: renderReferralSuccess({
    referralCount: 1,
    tier: 'standard',
    invitesRemaining: 2,
    locale,
    referralUrl: 'https://diboas.com/r/ABC123',
    referralCode: 'ABC123',
  }).html,
  deletionConfirmation: renderDeletionConfirmation({
    locale,
    confirmationUrl: 'https://diboas.com/delete-confirm?t=x',
    expiresInMinutes: 30,
  }).html,
  deletionComplete: renderDeletionComplete({ locale }).html,
});

describe('5.1129 · no email claims the services are regulated', () => {
  it.each(LOCALES)('should make no regulation claim in any %s email', (locale) => {
    for (const [name, html] of Object.entries(render(locale))) {
      expect(text(html), `${locale} ${name}`).not.toMatch(REGULATED_CLAIM);
    }
  });

  it('should still end the pt-BR emails with the risk line', () => {
    expect(text(render('pt-BR').welcome)).toContain(
      'Investimentos envolvem riscos. Rentabilidade passada não garante rentabilidade futura.'
    );
  });

  it('should catch the removed line (the pattern is not blind to it)', () => {
    expect('Serviços regulados conforme a autoridade.').toMatch(REGULATED_CLAIM);
    expect('Our services are regulated by the authority.').toMatch(REGULATED_CLAIM);
    expect('Unsere Dienste sind reguliert.').toMatch(REGULATED_CLAIM);
  });
});
