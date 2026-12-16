import { describe, it, expect } from 'vitest';
import { makeEuLandingConfig, EU_SHARED_ANCHORS, type EuLocale } from '../landing-b2c-eu';
import { PRACTICE_APP_URL } from '../practiceApp';

/**
 * Phase B regression oracle (audit B-5).
 *
 * Freezes the exact analytics ids and scroll anchors the live en/de/es landing
 * shipped with (captured from the pre-refactor LandingEn/De/Es compositions),
 * independent of the EU_VARIANTS source. Any drift here is an analytics-id or
 * anchor regression — it must fail CI, not reach production. Traps it guards:
 *  - B-1: `how-it-works-{loc}` has NO `-section-` infix (unlike the other five).
 *  - B-2: the `founder` anchor is shared (`#founder`) while its section-id is
 *         locale-suffixed; the other anchors are translated per locale.
 *  - hero CTA target stays in lockstep with the per-locale howItWorks anchor.
 */
const EXPECTED = {
  en: {
    ids: {
      tension: 'tension-section-en',
      sidePocket: 'sidepocket-section-en',
      neverHold: 'neverhold-section-en',
      upside: 'upside-section-en',
      pictureFuture: 'picture-future-section-en',
      howItWorks: 'how-it-works-en',
      catch: 'catch-section-en',
      founder: 'founder-section-en',
    },
    anchors: {
      tension: 'what-is-this-for',
      sidePocket: 'a-place-of-its-own',
      neverHold: 'we-never-hold',
      upside: 'the-upside',
      pictureFuture: 'picture',
      howItWorks: 'how-it-works',
      catch: 'the-catch',
    },
    pictureCta: ['compound-interest', 'idle-cash', 'practice'],
  },
  de: {
    ids: {
      tension: 'tension-section-de',
      sidePocket: 'sidepocket-section-de',
      neverHold: 'neverhold-section-de',
      upside: 'upside-section-de',
      pictureFuture: 'picture-future-section-de',
      howItWorks: 'how-it-works-de',
      catch: 'catch-section-de',
      founder: 'founder-section-de',
    },
    anchors: {
      tension: 'wofuer-dieses-geld',
      sidePocket: 'ein-eigener-platz',
      neverHold: 'wir-halten-nie',
      upside: 'der-gewinn',
      pictureFuture: 'stell-dir-vor',
      howItWorks: 'so-funktioniert',
      catch: 'haken',
    },
    pictureCta: ['inflation-impact', 'compound-interest', 'practice'],
  },
  es: {
    ids: {
      tension: 'tension-section-es',
      sidePocket: 'sidepocket-section-es',
      neverHold: 'neverhold-section-es',
      upside: 'upside-section-es',
      pictureFuture: 'picture-future-section-es',
      howItWorks: 'how-it-works-es',
      catch: 'catch-section-es',
      founder: 'founder-section-es',
    },
    anchors: {
      tension: 'para-que-este-dinero',
      sidePocket: 'un-lugar-propio',
      neverHold: 'nunca-guardamos',
      upside: 'el-rendimiento',
      pictureFuture: 'imagina',
      howItWorks: 'como-funciona',
      catch: 'la-trampa',
    },
    pictureCta: ['inflation-impact', 'compound-interest', 'practice'],
  },
} as const;

const LOCALES: EuLocale[] = ['en', 'de', 'es'];

describe('EU landing config — id/anchor preservation (Phase B)', () => {
  it.each(LOCALES)('%s: section-ids match the frozen inventory', (locale) => {
    const cfg = makeEuLandingConfig(locale);
    const exp = EXPECTED[locale];

    // Locale-suffixed section-ids (single source of truth used by the spine JSX).
    expect(cfg.ids).toEqual(exp.ids);
    // Each ProseSection's analytics.sectionId must equal the spine id.
    expect(cfg.tension.analytics?.sectionId).toBe(exp.ids.tension);
    expect(cfg.sidePocket.analytics?.sectionId).toBe(exp.ids.sidePocket);
    expect(cfg.neverHold.analytics?.sectionId).toBe(exp.ids.neverHold);
    expect(cfg.upside.analytics?.sectionId).toBe(exp.ids.upside);
    expect(cfg.pictureFuture.analytics?.sectionId).toBe(exp.ids.pictureFuture);
    // (howItWorks is now the visual HowItWorks 3-up section, not a ProseSection on
    //  this config — only its id/anchor remain here, asserted via cfg.ids + below.)
    expect(cfg.catch.analytics?.sectionId).toBe(exp.ids.catch);
    expect(cfg.founder.analytics?.sectionId).toBe(exp.ids.founder);
    // Shared, non-locale ids.
    expect(cfg.hero.cinematic?.sectionId).toBe('hero-b2c');
    expect(cfg.waitlist.sectionId).toBe('waitlist-section-b2c');
    // B-1: how-it-works carries no `-section-` infix.
    expect(exp.ids.howItWorks).toBe(`how-it-works-${locale}`);
    expect(exp.ids.howItWorks).not.toContain('-section-');
  });

  it.each(LOCALES)('%s: anchors match (translated + shared founder)', (locale) => {
    const cfg = makeEuLandingConfig(locale);
    expect(cfg.anchors).toEqual(EXPECTED[locale].anchors);
  });

  it('B-2: the founder anchor is shared `#founder` across all locales', () => {
    expect(EU_SHARED_ANCHORS.founder).toBe('founder');
  });

  // P19 B2 (founder 2026-12-15): the hero's one button opens the App; "See the path" is gone.
  it.each(LOCALES)('%s: hero CTA opens the App and has no second button', (locale) => {
    const cfg = makeEuLandingConfig(locale);
    expect(cfg.hero.content.ctaText).toBe('common.navigation.openApp');
    expect(cfg.hero.content.ctaHref).toBe('https://app.diboas.com');
    expect(cfg.hero.content.secondaryCtaText).toBeUndefined();
    expect(cfg.hero.content.secondaryCtaHref).toBeUndefined();
  });

  it.each(LOCALES)('%s: pictureFuture rotating CTA set', (locale) => {
    const cfg = makeEuLandingConfig(locale);
    expect(cfg.pictureFuture.cta?.map((c) => c.id)).toEqual(EXPECTED[locale].pictureCta);
  });

  /* P13 (D7, guard 8): the demo section is removed, not replaced; its tool CTA opens Practice. */
  it.each(LOCALES)(
    '%s: should keep no demo section and send the play-money CTA to Practice',
    (locale) => {
      const cfg = makeEuLandingConfig(locale);
      expect('demo' in cfg).toBe(false);
      expect('demo' in EU_SHARED_ANCHORS).toBe(false);
      const practice = cfg.pictureFuture.cta?.find((c) => c.id === 'practice');
      expect(practice?.href).toBe(PRACTICE_APP_URL);
      expect(practice?.text).toBe('landing-b2c.toolCtas.practice');
      expect(cfg.pictureFuture.cta?.some((c) => c.href.includes('/demo'))).toBe(false);
    }
  );

  it.each(LOCALES)('%s: full ordered 12-id inventory is unique and complete', (locale) => {
    const cfg = makeEuLandingConfig(locale);
    const ordered = [
      'hero-section-b2c',
      'wedge-section-b2c',
      cfg.ids.neverHold,
      cfg.ids.upside,
      cfg.ids.pictureFuture,
      cfg.ids.howItWorks,
      cfg.ids.catch,
      'fees-section-b2c',
      'comparison-section-b2c',
      cfg.ids.founder,
      'waitlist-section-b2c',
      'faq-section-b2c',
    ];
    expect(ordered).toHaveLength(12);
    expect(new Set(ordered).size).toBe(12);
  });
});
