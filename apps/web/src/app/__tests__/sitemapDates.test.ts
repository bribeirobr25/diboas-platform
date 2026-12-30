/**
 * The sitemap carries no dates (docs #501 P1, #491 SD-01): the moment of generation marked every unchanged page as
 * updated, and no page records when its content last changed (a timeline's reviewedAt is when its sources were checked;
 * on 2026-12-29 all three timelines changed and it did not move: plan L28 auditor). Two generations at different clocks
 * give the same entries.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import sitemap from '../sitemap';

afterEach(() => vi.useRealTimers());

describe('the sitemap dates', () => {
  it('should not change when only the clock changes', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-29T16:08:30Z'));
    const first = sitemap();
    vi.setSystemTime(new Date('2027-03-01T09:00:00Z'));
    expect(sitemap()).toEqual(first);
  });

  it('should date no page', () => {
    const entries = sitemap();
    expect(entries.length).toBeGreaterThan(100);
    expect(entries.filter((e) => 'lastModified' in e).map((e) => e.url)).toEqual([]);
  });
});
