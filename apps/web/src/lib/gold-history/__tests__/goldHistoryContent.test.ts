/**
 * What is true of the gold timeline only (docs #392, gate GOLD-INVARIANTS-1); the rules it shares with the other
 * timelines are in `lib/timelines/__tests__/timelineContent.test.ts`.
 */
import { describe, expect, it } from 'vitest';
import { SUPPORTED_LOCALES } from '@diboas/i18n/server';
import { catalogue } from '@/lib/timelines/__tests__/catalogue';
import { firstOfPeriod } from '@/lib/timelines/define';
import { goldEvents, goldTimeline } from '../data';

const goldEventIds = goldTimeline.eventIds;

describe('gold timeline', () => {
  it('should hold 22 stories in six periods, from the necklace to the reserves report', () => {
    expect(goldEventIds).toHaveLength(22);
    expect(goldEventIds[0]).toBe('egypt-gold-jewellery');
    expect(goldEventIds[21]).toBe('gold-reserves-report-2026');
    expect(goldTimeline.periods).toHaveLength(6);
    expect(firstOfPeriod(goldTimeline, 'today')).toBe(goldEventIds.indexOf('zimbabwe-zig'));
  });

  it('should lead from Bretton Woods to 1971 and back, and explain the troy ounce where it is used', () => {
    const story = (id: string) => goldEvents.find((e) => e.id === id);
    expect(story('bretton-woods')?.related).toContain('gold-window-1971');
    expect(story('gold-window-1971')?.related).toContain('bretton-woods');
    for (const id of ['us-gold-reserve-act', 'bretton-woods', 'gold-window-1971'])
      expect(story(id)?.terms, id).toContain('troyOunce');
  });

  it('should keep the five authentic pictures served as their holders gave them, with rights and a dated caption', () => {
    const originals = goldEvents.filter((e) => e.image.kind === 'original');
    expect(originals.map((e) => e.id)).toEqual([
      'lydia-gold-coin',
      'gupta-gold-coin',
      'california-gold-rush',
      'bretton-woods',
      'gold-window-1971',
    ]);
    // The picture's own date, which is not always the story's.
    const years = ['560', '376', '1850', '1944', '1971'];
    const holders = [
      'Metropolitan Museum',
      'Metropolitan Museum',
      'Getty',
      'FRASER',
      'Nixon Presidential Library',
    ];
    originals.forEach((e, i) => {
      if (e.image.kind !== 'original') return;
      expect(e.image.credit, e.id).toContain(holders[i]);
      expect(e.image.license, e.id).toMatch(/^(CC0|Public domain|Unrestricted)/);
      expect(new URL(e.image.source).protocol).toBe('https:');
      for (const locale of SUPPORTED_LOCALES)
        expect(
          catalogue('gold-history', locale).stories[e.id].caption,
          `${locale} ${e.id}`
        ).toContain(years[i]);
    });
  });

  it('should show the crown, credited and licensed as its holder asks, and name no necklace anywhere (plan L25)', () => {
    const crown = goldEvents.find((e) => e.id === 'egypt-gold-jewellery');
    expect(crown?.image).toMatchObject({
      kind: 'photo',
      credit: 'Udimu',
      license: 'CC BY-SA 4.0',
      licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0',
      source: 'https://commons.wikimedia.org/wiki/File:Crown_of_Sithathoriunet.png',
    });
    expect(crown?.sources.map((source) => source.url)).toEqual([
      'https://www.metmuseum.org/art/collection/search/656816',
      'https://archive.org/details/lahun-i.-the-treasure',
    ]);
    // Plurals and the other words for a necklace too (audit of plan L25).
    const NECKLACE =
      /necklace|colar(es)?\b|collar(es)?\b|halskette|gargantill|pectoral|peitoral|brustschmuck/i;
    for (const locale of SUPPORTED_LOCALES)
      expect(JSON.stringify(catalogue('gold-history', locale)), locale).not.toMatch(NECKLACE);
    expect(JSON.stringify(goldEvents)).not.toMatch(NECKLACE);
  });

  it('should credit every photograph by its holder, with its licence and source, and label every AI illustration (plan L25)', () => {
    for (const e of goldEvents) {
      const { image } = e;
      if (image.kind === 'photo') {
        expect(image.credit.trim().length, e.id).toBeGreaterThan(2);
        expect(new URL(image.source).protocol, e.id).toBe('https:');
        // A licence with its own page is linked; a rights statement is plain text.
        expect(Boolean(image.licenseUrl), e.id).toBe(
          /^(CC |CC0)|Open Government Licence/.test(image.license)
        );
        if (image.licenseUrl) expect(new URL(image.licenseUrl).protocol, e.id).toBe('https:');
      }
      if (image.kind === 'illustration')
        for (const locale of SUPPORTED_LOCALES)
          expect(
            catalogue('gold-history', locale).stories[e.id].caption,
            `${locale} ${e.id}`
          ).toMatch(AI_SAID[locale]);
    }
    expect(
      goldEvents.filter((e) => !['original', 'photo', 'illustration'].includes(e.image.kind))
    ).toEqual([]);
  });
});

/** How each language says that a picture was made with AI, in its caption. */
const AI_SAID: Record<string, RegExp> = {
  en: /AI-generated/,
  'pt-BR': /gerada por IA/,
  es: /generada con IA/,
  de: /KI-generiert/,
};
