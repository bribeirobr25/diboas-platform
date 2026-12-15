/**
 * btc-history images in diBoaS (port of btc-history tests/visual-check.mjs + image-check.mjs; plan P18 D-A8,
 * BTC-INVARIANTS-1): one distinct local image per story, every resized file present, measured `sizes` current, and
 * attribution complete where the licence requires it. Image text lives in the btc-history-images catalogue.
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import contentShape from '../data/contentShape.json';
import imageSizes from '../data/image-sizes.json';
import { events, imageFor, imagesData } from '../data';
import {
  BANDS,
  CONTEXTS,
  imageAttributes,
  matches,
  sizesFrom,
  variantPath,
  type MeasuredSizes,
} from '../images';
import { sizesFingerprint } from '../../../../scripts/btc-history/fingerprint.mjs';
import {
  stripWebpMetadata,
  webpMetadata,
  webpSize,
} from '../../../../scripts/btc-history/webp.mjs';

const PUBLIC = path.resolve(__dirname, '../../../../public');
const CATALOGUE = path.resolve(
  __dirname,
  '../../../../../../packages/i18n/translations/en/btc-history-images.json'
);
const text = (
  JSON.parse(readFileSync(CATALOGUE, 'utf8')) as { images: Record<string, Record<string, string>> }
).images;
const shown = [...new Set(events.map((e) => imageFor(e.art).src))].sort();
const measured = (imageSizes as { sizes: MeasuredSizes }).sizes;
const LICENCES = [
  /^CC BY(-SA)? [234]\.0$/,
  /^CC0( 1\.0)?$/,
  /^GPL$/,
  /^Public domain( in the United States)?$/,
  /^Source retains rights; no open license asserted\.$/,
  /^Original publisher rights; no open licence asserted$/,
];

describe('btc-history images', () => {
  it('should give every story its own image, each a distinct picture', () => {
    const hashes = new Set<string>();
    for (const e of events) {
      const image = imageFor(e.art);
      expect(image.id, e.id).toBe(e.id);
      const v = imagesData.variants[image.src];
      const file = path.join(PUBLIC, variantPath(image.src, v.width));
      hashes.add(createHash('sha256').update(readFileSync(file)).digest('hex'));
    }
    expect(hashes.size).toBe(events.length);
  });

  it('should ship every resized file and nothing else', () => {
    const expected = new Set(
      Object.entries(imagesData.variants).flatMap(([src, v]) =>
        v.widths.map((w) => variantPath(src, w))
      )
    );
    for (const f of expected) expect(existsSync(path.join(PUBLIC, f)), f).toBe(true);
    const walk = (dir: string): string[] =>
      readdirSync(dir).flatMap((n) => {
        const p = path.join(dir, n);
        return statSync(p).isDirectory() ? walk(p) : [p];
      });
    const onDisk = walk(path.join(PUBLIC, 'assets/btc-history')).map((p) => p.slice(PUBLIC.length));
    expect(onDisk.filter((f) => !expected.has(f))).toEqual([]);
    expect(onDisk.length).toBe(contentShape.webp);
  });

  it('should publish no photo metadata and label every file with its real width', () => {
    // The agencies' EXIF/XMP (names, contacts, serial numbers) never ships; sync.mjs strips it (webp.mjs).
    const carrying: string[] = [];
    const mislabelled: string[] = [];
    for (const [src, v] of Object.entries(imagesData.variants))
      for (const w of v.widths) {
        const file = variantPath(src, w);
        const bytes = readFileSync(path.join(PUBLIC, file));
        if (webpMetadata(bytes).length) carrying.push(file);
        const size = webpSize(bytes);
        if (size.width !== w || Math.abs(size.height - (w * v.height) / v.width) > 1)
          mislabelled.push(`${file} is ${size.width}×${size.height}`);
      }
    expect(carrying).toEqual([]);
    expect(mislabelled).toEqual([]);
  });

  it('should strip EXIF and XMP from a WebP and leave the image chunks alone (detector self-test)', () => {
    const chunk = (type: string, data: Buffer) => {
      const head = Buffer.alloc(8);
      head.write(type, 0, 'latin1');
      head.writeUInt32LE(data.length, 4);
      return Buffer.concat([head, data, Buffer.alloc(data.length % 2)]);
    };
    const vp8x = Buffer.alloc(10);
    vp8x[0] = 0x08 | 0x04; // EXIF + XMP flags
    vp8x.writeUIntLE(119, 4, 3); // 120 wide
    vp8x.writeUIntLE(79, 7, 3); // 80 high
    const body = Buffer.concat([
      Buffer.from('WEBP', 'latin1'),
      chunk('VP8X', vp8x),
      chunk('VP8L', Buffer.from([0x2f, 0, 0, 0, 0])),
      chunk('EXIF', Buffer.from('Photographer: someone')),
      chunk('XMP ', Buffer.from('<x:xmpmeta>desk@example.test</x:xmpmeta>')),
    ]);
    const head = Buffer.alloc(8);
    head.write('RIFF', 0, 'latin1');
    head.writeUInt32LE(body.length, 4);
    const withMetadata = Buffer.concat([head, body]);
    expect(webpMetadata(withMetadata)).toEqual(['EXIF', 'XMP ']);
    const clean = stripWebpMetadata(withMetadata);
    expect(webpMetadata(clean)).toEqual([]);
    expect(clean.includes(Buffer.from('desk@'))).toBe(false);
    expect(clean[20] & 0x0c).toBe(0);
    expect(webpSize(clean)).toEqual({ width: 120, height: 80 });
    expect(() => webpSize(Buffer.from('RIFF\x04\0\0\0WEBX'))).toThrow();
  });

  it('should keep the width ladder ending at the source width, never enlarged', () => {
    for (const [src, v] of Object.entries(imagesData.variants)) {
      expect(v.widths.at(-1), src).toBe(v.width);
      expect(
        v.widths.every((w, i) => i === 0 || w > v.widths[i - 1]),
        src
      ).toBe(true);
    }
  });

  it('should have measured sizes for exactly the displayed images, against the current page', () => {
    expect(Object.keys(measured).sort()).toEqual(shown);
    expect(
      imageSizes.fingerprint,
      'Re-measure: node apps/web/scripts/btc-history/measure-image-sizes.mjs'
    ).toBe(sizesFingerprint());
  });

  it('should resolve every band of every context to the measured width, capped at the source width', () => {
    const evaluate = (sizes: string, vp: readonly [number, number]) => {
      for (const part of sizes.split(', ')) {
        const m = part.match(/^(.*?)\s*(\d+)px$/) as RegExpMatchArray;
        if (matches(m[1], vp)) return Number(m[2]);
      }
      throw new Error(`no match in ${sizes}`);
    };
    for (const src of shown)
      for (const context of CONTEXTS) {
        const widths = measured[src][context] as number[];
        expect(widths, `${src} ${context}`).toHaveLength(BANDS.length);
        const v = imagesData.variants[src];
        const { sizes, srcSet } = imageAttributes(src, context, imagesData.variants, measured);
        BANDS.forEach((b, i) =>
          b.samples.forEach((vp) =>
            expect(evaluate(sizes as string, vp), `${src} ${context} at ${vp}`).toBe(
              Math.max(1, Math.min(widths[i], v.width))
            )
          )
        );
        expect(srcSet?.split(', ')).toHaveLength(v.widths.length);
        if (context !== 'archive')
          expect(
            widths.every((w) => w > 0),
            `${src} hidden in the ${context}`
          ).toBe(true);
      }
    expect(sizesFrom(BANDS.map(() => 100))).toBe('100px');
    expect(BANDS.at(-1)?.media).toBe('');
  });

  it('should complete the description and attribution of every image', () => {
    for (const e of events) {
      const image = imageFor(e.art);
      const t = text[String(e.art)] ?? {};
      if (image.registry === 'complete') {
        // btc-history exports a credit only when it is a usable name (creditAuthor); without one the credit line still
        // links the original source, and the CC BY / GPL rule below requires the name where the licence does.
        expect(t.alt && t.caption && t.note, `${e.id}: alt, caption and note`).toBeTruthy();
        if (!t.credit && image.type !== 'generated')
          expect(image.page, `${e.id}: no credit and no source page`).toBeTruthy();
        expect(!!image.page, `${e.id}: a source page exactly when the image is not generated`).toBe(
          image.type !== 'generated'
        );
      }
      if (t.license)
        expect(
          LICENCES.some((l) => l.test(t.license)),
          `Unknown licence "${t.license}": ${e.id}`
        ).toBe(true);
      const page = 'page' in image ? image.page : undefined;
      const licenseUrl = 'licenseUrl' in image ? image.licenseUrl : undefined;
      if (/wiki[mp]edia\.org|flickr\.com/.test([page, t.credit].join(' ')))
        expect(t.license, `Commons/Flickr image without a licence: ${e.id}`).toBeTruthy();
      if (/^(CC BY|GPL)/.test(t.license ?? '')) {
        expect(
          t.credit && !/\n|https?:/.test(t.credit) && t.credit.length <= 90,
          `${e.id}: credit`
        ).toBeTruthy();
        expect(licenseUrl && page, `${e.id}: licence link and source page`).toBeTruthy();
      }
      for (const url of [page, licenseUrl])
        if (url) expect(url.startsWith('https://'), e.id).toBe(true);
    }
  });
});
