/**
 * btc-history content invariants in diBoaS (port of btc-history tests/content-check.mjs + period-navigation-check.mjs;
 * plan P18 D-A17, gate BTC-INVARIANTS-1). Counts are derived from the data and pinned by the `contentShape` snapshot
 * the sync writes, so an unexpected change still fails. Research fields (sort dates, evidence status) stay in
 * btc-history, whose own checks the sync requires to pass.
 */
import { describe, expect, it } from 'vitest';
import contentShape from '../data/contentShape.json';
import { eventIds, events, historical, imageFor, milestones, proposals, timeline } from '../data';
import { INTERVAL, scheduledSatsThrough, shareOfCap, subsidySats } from '../issuance';
import { PERIODS, periodForIndex } from '../periods';

describe('btc-history content', () => {
  it('should match the contentShape snapshot the sync wrote', () => {
    expect({
      events: events.length,
      history: historical.length,
      milestones: milestones.length,
      proposals: proposals.length,
      paths: timeline.paths.length,
      sources: timeline.sources.length,
    }).toEqual({
      events: contentShape.events,
      history: contentShape.history,
      milestones: contentShape.milestones,
      proposals: contentShape.proposals,
      paths: contentShape.paths,
      sources: contentShape.sources,
    });
  });

  it('should keep unique ids and the order history, then milestones, then proposals', () => {
    expect(new Set(eventIds).size).toBe(events.length);
    const order = ['history', 'milestone', 'proposal'];
    let phase = 0;
    for (const e of events) {
      const n = order.indexOf(e.kind);
      expect(n, e.id).toBeGreaterThanOrEqual(phase);
      phase = n;
    }
  });

  it('should keep the historical years in chronological order', () => {
    const years = historical.map((e) => Number(e.year));
    expect(years.every((y, i) => Number.isInteger(y) && (i === 0 || y >= years[i - 1]))).toBe(true);
  });

  it('should give every forward-looking record an assumption and every record its evidence limits', () => {
    for (const e of events) {
      if (e.kind !== 'history') expect(e.hasAssumption, e.id).toBe(true);
      expect(e.sectionKeys.length, e.id).toBeGreaterThanOrEqual(2);
      expect(e.sectionKeys, e.id).toContain('whatTheEvidenceDoesNotProve');
    }
  });

  it('should mark exactly one story as developing', () => {
    expect(events.filter((e) => e.developing)).toHaveLength(1);
  });

  it('should cite only known https sources, each source cited, none twice in one story', () => {
    const known = new Set(timeline.sources.map((s) => s.id));
    const cited = new Set(events.flatMap((e) => e.sources));
    for (const e of events) {
      expect(e.sources.length, e.id).toBeGreaterThan(0);
      expect(
        e.sources.every((id) => known.has(id)),
        e.id
      ).toBe(true);
      expect(new Set(e.sources).size, e.id).toBe(e.sources.length);
    }
    for (const s of timeline.sources) {
      expect(cited.has(s.id), s.id).toBe(true);
      expect(new URL(s.url).protocol, s.id).toBe('https:');
    }
  });

  it('should keep every reading path non-empty, unique and made of known stories', () => {
    for (const p of timeline.paths) {
      expect(p.members.length, p.id).toBeGreaterThan(0);
      expect(new Set(p.members).size, p.id).toBe(p.members.length);
      expect(
        p.members.every((id) => eventIds.includes(id)),
        p.id
      ).toBe(true);
    }
  });

  it('should give every story a reviewed image', () => {
    for (const e of events) expect(() => imageFor(e.art), e.id).not.toThrow();
  });

  it('should keep review date and cutoff distinct', () => {
    expect(timeline.metadata.cutoff).not.toBe(timeline.metadata.reviewedAt);
  });
});

describe('issuance schedule', () => {
  it('should hit the exact subsidy boundaries and the theoretical total', () => {
    expect(subsidySats(1_049_999)).toBe(312_500_000);
    expect(subsidySats(1_050_000)).toBe(156_250_000);
    expect(subsidySats(6_929_999)).toBe(1);
    expect(subsidySats(6_930_000)).toBe(0);
    expect(subsidySats(64 * INTERVAL + 5)).toBe(0);
    expect(scheduledSatsThrough(6_929_999)).toBe(BigInt('2099999997690000'));
    expect(scheduledSatsThrough(6_930_000)).toBe(scheduledSatsThrough(6_929_999));
    expect(scheduledSatsThrough(0)).toBe(BigInt(5_000_000_000));
    expect(shareOfCap(BigInt(2_100_000_000_000_000))).toBe(100);
  });
});

describe('period navigation', () => {
  const anchors = PERIODS.map((p) => events.findIndex((e) => e.id === p.eventId));

  it('should anchor every period on a story, in order', () => {
    expect(anchors.every((n, i) => n >= 0 && (i === 0 || n > anchors[i - 1]))).toBe(true);
  });

  it('should switch period exactly at each anchor and keep the tail in Future', () => {
    anchors.forEach((index, i) => {
      expect(periodForIndex(events, index).id).toBe(PERIODS[i].id);
      if (i) expect(periodForIndex(events, index - 1).id).toBe(PERIODS[i - 1].id);
    });
    expect(periodForIndex(events, events.length - 1).id).toBe('future');
    expect(events[anchors[4]].kind).toBe('milestone');
  });
});
