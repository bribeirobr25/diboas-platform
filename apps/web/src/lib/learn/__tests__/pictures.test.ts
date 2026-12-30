/**
 * Gate LEARN-PICS-1 (register 5.1180): the live site does not make AVIF files smaller (the host passes them through), so
 * a phone loads them at full size. Every picture that a talk, a story, a timeline or the start page names is therefore stored as WebP or
 * JPEG, told by its bytes and not by its name. A local build does shrink AVIF, so only this test sees a new one.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { crisesTimeline } from '@/lib/financial-crises/data';
import { goldTimeline } from '@/lib/gold-history/data';
import { paymentTimeline } from '@/lib/payment-history/data';
import { STORIES } from '@/lib/stories/registry';
import type { StoryPhotoData } from '@/lib/stories/types';
import { webpChunks, webpMetadata, webpSize } from '../../../../scripts/btc-history/webp.mjs';
import { AI_MARKER_XMP } from '@/lib/timelines/aiMarker';
import { LESSONS } from '../registry';
import { LEARN_START_PHOTO } from '../startPhoto';

const WEB = path.resolve(__dirname, '../../../..');
const onDisk = (file: string) => path.join(WEB, 'public', file);

/** AVIF on purpose, with the reason. */
const AVIF_ALLOWED: Readonly<Record<string, string>> = {
  '/assets/gold-history/bretton-woods-final-act.avif':
    '19 KB as it is; made smaller from a WebP it would be larger',
};

/** The files that were AVIF until 2026-12-26 and are still served. A new picture has no old address; one that leaves takes its redirect with it (the necklace, plan L25). */
const MOVED = [
  ...['california-miner', 'nixon-speech-page-10', 'lydia-stater', 'gupta-coin'].map(
    (name) => `gold-history/${name}`
  ),
  'stories/franklin-print',
  ...[1, 2, 3, 4, 5, 6, 7].map((n) => `learn/talk-0${n}-hero`),
];

const format = (bytes: Buffer) => {
  if (bytes.toString('latin1', 0, 4) === 'RIFF' && bytes.toString('latin1', 8, 12) === 'WEBP')
    return 'webp';
  if (bytes.toString('latin1', 4, 8) === 'ftyp') return 'avif';
  if (bytes.readUInt16BE(0) === 0xffd8) return 'jpg';
  return bytes.toString('utf8').includes('<svg') ? 'svg' : 'unknown';
};

/** The extra talks' pictures are 16:9 crops of 1536-wide originals, never enlarged (docs #465 and #482, plans L26, L30). */
const TALK_SIZE: Partial<Record<string, readonly [number, number]>> = {
  'where-saving-can-come-from': [1536, 864],
  'saving-at-your-pace': [1536, 864],
  'received-money': [1536, 864],
  'money-paths': [1536, 864],
};
const talks = Object.values(LESSONS).map((lesson) => ({
  file: lesson.illustration ?? '',
  width: TALK_SIZE[lesson.id]?.[0] ?? 1600,
  height: TALK_SIZE[lesson.id]?.[1] ?? 900,
}));
const photos = Object.values(STORIES).flatMap(
  (story) => (story as { photos?: readonly StoryPhotoData[] }).photos ?? []
);
const timelines = [goldTimeline, paymentTimeline, crisesTimeline].flatMap((t) =>
  t.events.map((e) => e.image)
);
/** An AI illustration keeps exactly one XMP, its machine-readable AI mark (plan L25). */
const aiFiles = new Set(
  [...timelines, ...photos].filter((i) => i.kind === 'illustration').map((i) => i.file)
);
const pictures = [...talks, LEARN_START_PHOTO, ...photos, ...timelines];

describe('pictures of the start page, talks, stories and timelines (LEARN-PICS-1)', () => {
  it('should store no picture as AVIF when the live site would send it at full size', () => {
    expect(talks).toHaveLength(11);
    expect(photos.length).toBeGreaterThan(0);
    expect(timelines.length).toBeGreaterThan(20);
    const avif = pictures
      .map((p) => p.file)
      .filter((file) => format(readFileSync(onDisk(file))) === 'avif');
    expect(avif).toEqual(Object.keys(AVIF_ALLOWED));
  });

  it('should be what its name says, and hold no personal metadata, when the file is read', () => {
    for (const { file, width, height } of pictures) {
      const bytes = readFileSync(onDisk(file));
      expect(format(bytes), file).toBe(path.extname(file).slice(1));
      if (format(bytes) !== 'webp') continue;
      expect(webpSize(bytes), file).toEqual({ width, height });
      if (aiFiles.has(file)) {
        expect(webpMetadata(bytes), file).toEqual(['XMP ']);
        const xmp = webpChunks(bytes).find((c: { type: string }) => c.type === 'XMP ');
        expect(xmp?.data.toString('utf8'), file).toBe(AI_MARKER_XMP);
      } else expect(webpMetadata(bytes), file).toEqual([]);
    }
  });

  it('should keep no picture in the Learn folder that no talk and not the start page names', () => {
    expect(readdirSync(onDisk('/assets/learn')).sort()).toEqual(
      [...talks, LEARN_START_PHOTO].map((t) => path.basename(t.file)).sort()
    );
  });

  it('should lead every old address to a file that exists when an old link is opened', async () => {
    const config = createRequire(import.meta.url)(path.join(WEB, 'next.config.js')) as {
      redirects: () => Promise<{ source: string; destination: string; permanent: boolean }[]>;
    };
    const rules = (await config.redirects()).filter((r) => r.source.startsWith('/assets/'));
    for (const name of MOVED) {
      const file = `/assets/${name}.webp`;
      expect(existsSync(onDisk(file)), file).toBe(true);
      const old = file.replace(/\.webp$/, '.avif');
      const hits = rules.flatMap((rule) => {
        const m = new RegExp(`^${rule.source.replace(':name', '')}$`).exec(old);
        return m
          ? [{ to: rule.destination.replace(':name', m[1]!), permanent: rule.permanent }]
          : [];
      });
      expect(hits, old).toEqual([{ to: file, permanent: true }]);
      expect(existsSync(onDisk(old)), old).toBe(false);
    }
  });
});
