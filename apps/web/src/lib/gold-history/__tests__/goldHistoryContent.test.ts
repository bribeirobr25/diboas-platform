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

  it('should keep the six authentic pictures with their rights and a dated caption', () => {
    const originals = goldEvents.filter((e) => e.image.kind === 'original');
    expect(originals.map((e) => e.id)).toEqual([
      'egypt-gold-jewellery',
      'lydia-gold-coin',
      'gupta-gold-coin',
      'california-gold-rush',
      'bretton-woods',
      'gold-window-1971',
    ]);
    // The picture's own date, which is not always the story's.
    const years = ['1887', '560', '376', '1850', '1944', '1971'];
    const holders = [
      'Metropolitan Museum',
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
});
