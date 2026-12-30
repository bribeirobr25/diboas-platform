/**
 * The sitemap's dates are content dates, never the moment it is generated (docs #501 P1, #491 SD-01): two generations
 * at different clocks give the same entries; only pages with a recorded revision carry a date.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { crisesTimeline } from '@/lib/financial-crises/data';
import { goldTimeline } from '@/lib/gold-history/data';
import { paymentTimeline } from '@/lib/payment-history/data';
import sitemap, { CONTENT_DATES } from '../sitemap';

afterEach(() => vi.useRealTimers());

describe('the sitemap dates', () => {
  it('should not change when only the clock changes', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-29T16:08:30Z'));
    const first = sitemap();
    vi.setSystemTime(new Date('2027-03-01T09:00:00Z'));
    expect(sitemap()).toEqual(first);
  });

  it('should date a story timeline by its review and leave every other page undated', () => {
    const dated = sitemap().filter((e) => e.lastModified !== undefined);
    const want: Record<string, string> = {
      'gold-history': goldTimeline.reviewedAt,
      'payment-history': paymentTimeline.reviewedAt,
      'financial-crises': crisesTimeline.reviewedAt,
    };
    // Three timelines × four languages, each with its own review date.
    expect(dated).toHaveLength(12);
    for (const entry of dated) {
      const name = Object.keys(want).find((n) => entry.url.endsWith(`/learn/${n}`));
      expect(name, entry.url).toBeDefined();
      expect(entry.lastModified).toBe(want[name!]);
    }
    expect(Object.keys(CONTENT_DATES)).toHaveLength(3);
  });
});
