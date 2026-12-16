/**
 * ATTR-1 · which button sent a person to the waitlist, recorded honestly (market clean-up W-C,
 * rewritten by W-D1: registers 5.923, 5.924; spec §3.1).
 *
 *   * Every button holds its label in MEMORY only (the attribution hold), with no consent check:
 *     the signup form's note box decides whether it is ever stored. Nothing is written to the
 *     device, under any consent.
 *   * An unknown label is never held (the server drops it too, `sanitizeTags`).
 *   * The analytics reader sees the label only under analytics consent; withdrawal does not
 *     clear the hold.
 *   * No waitlist link carries `?source=` (nothing ever read it).
 *   * P19 B2 (founder 2026-12-15, the home waitlist hidden): only the two business tools still send
 *     people to a waitlist form, so 'market' and the 'learn-*' labels are retired; the market band
 *     opens the App and holds no label.
 *
 * @vitest-environment happy-dom
 */
import { readFileSync } from 'node:fs';
import { stripComments } from '@diboas/test-support';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/react';

const consent = vi.hoisted(() => ({ given: false }));
vi.mock('@/components/CookieConsent/consentUtils', () => ({
  hasAnalyticsConsent: () => consent.given,
}));
vi.mock('@/components/Providers', () => ({ useLocale: () => ({ locale: 'en' }) }));
vi.mock('@/lib/analytics', () => ({ analyticsService: { track: vi.fn() } }));
vi.mock('@diboas/i18n/client', () => ({
  useTranslation: () => ({ formatMessage: ({ id }: { id: string }) => id }),
}));

import {
  clearCtaSource,
  getConsentedCtaLabel,
  getNoteForSignup,
  setCtaSource,
} from '../utmAttribution';
import { CTA_SOURCES, TOOL_CTA_SLUGS, type CtaSource } from '../ctaSources';
import { LESSONS } from '@/lib/learn/registry';
import { MarketCtaBand } from '@/components/Market/MarketCtaBand/MarketCtaBand';
import { ResultMoment } from '@/components/Sections/ResultMoment';

const HOLD = Symbol.for('diboas.attributionHold');
const heldLabel = () => getNoteForSignup().ctaLabel;

/** Every storage write the page makes. */
const writes: string[] = [];
beforeEach(() => {
  delete (globalThis as Record<symbol, unknown>)[HOLD];
  consent.given = false;
  writes.length = 0;
  for (const store of [Storage.prototype]) {
    vi.spyOn(store, 'setItem').mockImplementation(function (this: Storage, key: string) {
      writes.push(key);
    });
  }
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('ATTR-1: the signup-source label', () => {
  it('should hold any known label in memory, with or without consent, and store nothing', () => {
    setCtaSource('tool-idle-cash');
    expect(heldLabel()).toBe('tool-idle-cash');
    consent.given = true;
    setCtaSource('tool-card-fees');
    expect(heldLabel()).toBe('tool-card-fees');
    expect(writes).toEqual([]);
    expect(document.cookie).toBe('');
  });

  it('should never hold an unknown or free-text label', () => {
    setCtaSource('ana@example.com' as CtaSource);
    expect(heldLabel()).toBeNull();
    setCtaSource('tool-idle-cash');
    setCtaSource('nope' as CtaSource);
    expect(heldLabel()).toBe('tool-idle-cash');
  });

  it('should give the analytics reader the label only under consent, and keep it on withdrawal', () => {
    setCtaSource('tool-card-fees');
    expect(getConsentedCtaLabel()).toBeNull();
    consent.given = true;
    expect(getConsentedCtaLabel()).toBe('tool-card-fees');
    consent.given = false;
    expect(getConsentedCtaLabel()).toBeNull();
    expect(heldLabel()).toBe('tool-card-fees');
  });

  it('should forget the label when cleared (after a successful signup)', () => {
    setCtaSource('tool-idle-cash');
    clearCtaSource();
    expect(heldLabel()).toBeNull();
    clearCtaSource();
    expect(heldLabel()).toBeNull();
  });

  it('should list exactly the two business-tool labels, each short enough to be stored as a tag', () => {
    expect([...CTA_SOURCES]).toEqual(['tool-idle-cash', 'tool-card-fees']);
    for (const slug of TOOL_CTA_SLUGS) expect(CTA_SOURCES.has(`tool-${slug}`)).toBe(true);
    for (const label of CTA_SOURCES) expect(`cta_source:${label}`.length).toBeLessThanOrEqual(50);
  });

  it('should hold no retired label (the market band and the Learn talks open the App)', () => {
    for (const label of ['market', ...Object.keys(LESSONS).map((id) => `learn-${id}`)]) {
      expect(CTA_SOURCES.has(label as CtaSource), label).toBe(false);
      setCtaSource(label as CtaSource);
      expect(heldLabel(), label).toBeNull();
    }
  });

  it('should list no label that no button writes', () => {
    const SRC = join(__dirname, '../../..');
    for (const slug of TOOL_CTA_SLUGS) {
      const files = (
        {
          'idle-cash': 'components/Sections/IdleCashCalculator/IdleCashCalculator.tsx',
          'card-fees': 'components/Sections/CardFeesCalculator/CardFeesCalculator.tsx',
        } as const
      )[slug];
      const source = stripComments(readFileSync(join(SRC, files), 'utf8'), files);
      expect(source, slug).toContain(`toolSlug: '${slug}'`);
    }
  });

  it('should open the App from the market band and hold no label', () => {
    const { container } = render(
      <MarketCtaBand
        locale="en"
        cadence="c"
        headline="h"
        body="b"
        shareLabel="s"
        shareCopied="sc"
        shareUrl="https://example.test"
        shareText="t"
        shareTitle="tt"
      />
    );
    const a = [...container.querySelectorAll('a')].find(
      (el) => el.textContent === 'common.navigation.openApp'
    )!;
    expect(a.getAttribute('href')).toBe('https://app.diboas.com');
    fireEvent.click(a);
    expect(heldLabel()).toBeNull();
    expect(writes).toEqual([]);
  });

  // 5.186 (C2-S G1): both share events say the share came from the market band. W-C renamed the
  // source from the retired `adelaide_daily`; nothing pinned it, so a rename could regress unseen.
  // Three paths: the native sheet, the clipboard fallback, and a native sheet that fails with a
  // non-Abort error and falls back to copy. `navigator` is restored by descriptor, not by value.
  it.each([
    ['the native share sheet', 'native', ['native', 'native']],
    ['the clipboard fallback', 'copy', ['copy', 'copy']],
    ['a failed native sheet falling back to copy', 'native-fails', ['native', 'copy']],
  ] as const)(
    'should send share_initiated then share_completed with source "adelaide_market" through %s',
    async (_path, mode, platforms) => {
      const { analyticsService } = await import('@/lib/analytics');
      const track = vi.mocked(analyticsService.track);
      track.mockClear();
      const saved = {
        share: Object.getOwnPropertyDescriptor(navigator, 'share'),
        clipboard: Object.getOwnPropertyDescriptor(navigator, 'clipboard'),
      };
      const clipboard = { writeText: vi.fn().mockResolvedValue(undefined) };
      const share =
        mode === 'native'
          ? vi.fn().mockResolvedValue(undefined)
          : mode === 'native-fails'
            ? vi.fn().mockRejectedValue(new Error('sheet unavailable'))
            : undefined;
      Object.defineProperty(navigator, 'share', { value: share, configurable: true });
      Object.defineProperty(navigator, 'clipboard', { value: clipboard, configurable: true });
      try {
        const { container } = render(
          <MarketCtaBand
            locale="en"
            cadence="c"
            headline="h"
            body="b"
            shareLabel="Share"
            shareCopied="Copied"
            shareUrl="https://example.test"
            shareText="t"
            shareTitle="tt"
          />
        );
        const button = [...container.querySelectorAll('button')].find((el) =>
          el.textContent?.includes('Share')
        )!;
        fireEvent.click(button);
        await vi.waitFor(() => expect(track).toHaveBeenCalledTimes(2));
        const events = track.mock.calls.map(
          ([e]) => e as { name: string; parameters: Record<string, unknown> }
        );
        expect(events.map((e) => e.name)).toEqual(['share_initiated', 'share_completed']);
        expect(events.map((e) => e.parameters.platform)).toEqual(platforms);
        for (const e of events) expect(e.parameters.source).toBe('adelaide_market');
      } finally {
        for (const key of ['share', 'clipboard'] as const) {
          const d = saved[key];
          if (d) Object.defineProperty(navigator, key, d);
          else delete (navigator as unknown as Record<string, unknown>)[key];
        }
      }
    }
  );

  it('should leave navigator as it found it after the share cases', () => {
    expect(Object.getOwnPropertyDescriptor(navigator, 'share')).toBeUndefined();
  });

  it('should hold the tool label when a result CTA is clicked', () => {
    const { container } = render(
      <ResultMoment
        eyebrow="e"
        headlineValue={1}
        headlineFormatter={String}
        headlineCaption="c"
        cta={{ headline: 'h', label: 'Join', href: '/business#waitlist', toolSlug: 'card-fees' }}
      />
    );
    fireEvent.click([...container.querySelectorAll('a')].find((a) => a.textContent === 'Join')!);
    expect(heldLabel()).toBe('tool-card-fees');
    expect(writes).toEqual([]);
  });
});
