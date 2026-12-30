/**
 * Registry invariants (Phase 0 + Phase 1 of the learn redesign plan).
 *
 * The registry is the single source of truth for the 7-talk series; these
 * tests make every remaining hand-maintained sync point fail loudly:
 *  - LIVE lessons: i18n namespace registered in SUPPORTED_NAMESPACES and a
 *    PAGE_SEO_CONFIG entry (drives sitemap + metadata). Announced lessons
 *    must have NEITHER (they'd leak into the sitemap / break i18n loading).
 *  - Slugs unique; namespace follows the learn-<slug> convention.
 *  - The prev/next spine is mutually consistent and covers all 7 talks.
 *  - Illustrations (when present) follow the /assets/learn/ convention.
 */

import { describe, it, expect } from 'vitest';
import { SUPPORTED_NAMESPACES } from '@diboas/i18n/config';
import { LESSONS, getActiveLessons, getLessonBySlug } from '../registry';
import { PAGE_SEO_CONFIG } from '@/lib/seo/constants';

const lessons = Object.values(LESSONS);
const namespaceSet = SUPPORTED_NAMESPACES as readonly string[];

describe('lesson registry invariants', () => {
  it('should register the full 7-talk series with at least one live', () => {
    expect(lessons.filter((l) => l.kind === 'core')).toHaveLength(7);
    expect(getActiveLessons().length).toBeGreaterThan(0);
  });

  it('should keep the extra talks off the spine, unnumbered, in pairs A-B and C-D, in their own group (docs #465, #482)', () => {
    const extras = lessons.filter((l) => l.kind === 'extra');
    expect(extras.map((l) => l.id)).toEqual([
      'where-saving-can-come-from',
      'saving-at-your-pace',
      'received-money',
      'money-paths',
    ]);
    for (const l of extras) expect([l.prev, l.next], l.id).toEqual([undefined, undefined]);
    // Every pair is symmetric, and no pair reaches across to another (plan L30).
    for (const l of extras) {
      if (l.pair?.next) expect(LESSONS[l.pair.next].pair?.prev, l.id).toBe(l.id);
      if (l.pair?.prev) expect(LESSONS[l.pair.prev].pair?.next, l.id).toBe(l.id);
    }
    expect(LESSONS['where-saving-can-come-from'].pair).toEqual({ next: 'saving-at-your-pace' });
    expect(LESSONS['saving-at-your-pace'].pair).toEqual({ prev: 'where-saving-can-come-from' });
    expect(LESSONS['received-money'].pair).toEqual({ next: 'money-paths' });
    expect(LESSONS['money-paths'].pair).toEqual({ prev: 'received-money' });
    // Only an extra talk is in the practice group, and only a core talk has a place on the spine.
    for (const l of lessons) expect(l.kind === 'extra', l.id).toBe(l.group === 'practice');
    for (const l of lessons.filter((x) => x.kind === 'core')) expect(l.pair, l.id).toBeUndefined();
  });

  it('should have unique slugs that resolve via getLessonBySlug', () => {
    const slugs = lessons.map((l) => l.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const lesson of lessons) {
      expect(getLessonBySlug(lesson.slug)?.id).toBe(lesson.id);
    }
  });

  it.each(lessons.map((l) => [l.id, l] as const))(
    'lesson "%s" satisfies its per-status sync points',
    (_id, lesson) => {
      expect(lesson.readTimeMinutes).toBeGreaterThan(0);
      expect(lesson.namespace).toBe(`learn-${lesson.slug}`);

      const seoKey = `learn/${lesson.slug}`;
      const hasSeo = Object.prototype.hasOwnProperty.call(PAGE_SEO_CONFIG, seoKey);
      const hasNamespace = namespaceSet.includes(lesson.namespace);

      if (lesson.status === 'live') {
        expect(hasNamespace, `SUPPORTED_NAMESPACES missing "${lesson.namespace}"`).toBe(true);
        expect(hasSeo, `PAGE_SEO_CONFIG missing "${seoKey}" (sitemap + metadata)`).toBe(true);
      } else {
        // Announced talks must not leak: no sitemap entry until they go live.
        expect(hasSeo, `announced "${lesson.id}" must not have PAGE_SEO_CONFIG yet`).toBe(false);
      }

      if (lesson.illustration) {
        expect(lesson.illustration).toMatch(/^\/assets\/learn\//);
      }
    }
  );

  it('should have a mutually-consistent prev/next spine covering the series', () => {
    for (const lesson of lessons) {
      if (lesson.next) {
        const next = LESSONS[lesson.next];
        expect(next, `"${lesson.id}".next points at unknown "${lesson.next}"`).toBeDefined();
        expect(next.prev, `spine broken between "${lesson.id}" and "${lesson.next}"`).toBe(
          lesson.id
        );
      }
      if (lesson.prev) {
        const prev = LESSONS[lesson.prev];
        expect(prev, `"${lesson.id}".prev points at unknown "${lesson.prev}"`).toBeDefined();
        expect(prev.next, `spine broken between "${lesson.prev}" and "${lesson.id}"`).toBe(
          lesson.id
        );
      }
    }
    // Exactly one head (no prev) and one tail (no next) among the seven numbered talks.
    const core = lessons.filter((l) => l.kind === 'core');
    expect(core.filter((l) => !l.prev)).toHaveLength(1);
    expect(core.filter((l) => !l.next)).toHaveLength(1);
  });
});
