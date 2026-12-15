/**
 * `src`, `srcSet` and `sizes` for each displayed image in each context (btc-history decision D7). The painted widths
 * per viewport band are measured on the diBoaS production build by `scripts/btc-history/measure-image-sizes.mjs`
 * (`data/image-sizes.json`, D-A8); an unmeasured image falls back to its full-width file.
 */
import type { ImageContext, ImageVariant } from './types';

/** Viewport bands in the order the browser evaluates `sizes`; their edges are the page's CSS breakpoints. */
export const BANDS: readonly { media: string; samples: readonly (readonly [number, number])[] }[] =
  [
    {
      media: '(max-width: 350px)',
      samples: [
        [320, 640],
        [350, 900],
      ],
    },
    {
      media: '(max-width: 430px)',
      samples: [
        [351, 640],
        [430, 900],
      ],
    },
    {
      media: '(max-width: 600px)',
      samples: [
        [431, 640],
        [600, 1100],
      ],
    },
    {
      media: '(max-width: 760px)',
      samples: [
        [601, 640],
        [760, 1100],
      ],
    },
    {
      media: '(max-width: 1000px)',
      samples: [
        [761, 640],
        [1000, 1100],
        [1000, 640],
      ],
    },
    {
      media: '(max-width: 1100px) and (max-height: 800px)',
      samples: [
        [1001, 600],
        [1100, 800],
      ],
    },
    {
      media: '(max-width: 1100px)',
      samples: [
        [1001, 801],
        [1100, 1200],
      ],
    },
    {
      media: '(max-width: 1500px) and (max-height: 800px)',
      samples: [
        [1101, 600],
        [1500, 800],
      ],
    },
    {
      media: '(max-width: 1500px)',
      samples: [
        [1101, 801],
        [1500, 1200],
      ],
    },
    {
      media: '(max-width: 1600px) and (max-height: 800px)',
      samples: [
        [1501, 600],
        [1600, 800],
      ],
    },
    {
      media: '(max-width: 1600px)',
      samples: [
        [1501, 801],
        [1600, 1200],
      ],
    },
    {
      media: '(max-height: 800px)',
      samples: [
        [1601, 600],
        [2560, 800],
      ],
    },
    {
      media: '',
      samples: [
        [1601, 801],
        [2560, 1440],
      ],
    },
  ];
export const CONTEXTS: readonly ImageContext[] = ['carousel', 'dialog', 'archive'];

/** Whether a band's media condition (only max-width and max-height are used) matches a viewport. */
export function matches(media: string, [w, h]: readonly [number, number]): boolean {
  for (const [, dim, v] of media.matchAll(/\(max-(width|height):\s*(\d+)px\)/g))
    if ((dim === 'width' ? w : h) > Number(v)) return false;
  return true;
}

/**
 * A `sizes` attribute from one width per band. A band is left out only when every sample viewport of every band still
 * resolves, first match wins as in the browser, to its own band's width; merging never changes a result.
 */
export function sizesFrom(widths: readonly number[]): string {
  if (widths.length !== BANDS.length) throw new Error('One width per band expected');
  const px = widths.map((w) => Math.max(1, Math.ceil(w)));
  const resolve = (keep: number[], vp: readonly [number, number]) =>
    px[keep.find((i) => matches(BANDS[i].media, vp)) as number];
  const ok = (keep: number[]) =>
    BANDS.every((b, i) => b.samples.every((vp) => resolve(keep, vp) === px[i]));
  let keep = BANDS.map((_, i) => i);
  for (let i = 0; i < BANDS.length - 1; i++) {
    const without = keep.filter((k) => k !== i);
    if (ok(without)) keep = without;
  }
  return keep
    .map((i) => (BANDS[i].media ? `${BANDS[i].media} ${px[i]}px` : `${px[i]}px`))
    .join(', ');
}

export const variantPath = (src: string, width: number) =>
  `${src.replace(/\.[a-z0-9]+$/i, '')}-${width}.webp`;

export interface ImageAttributes {
  src: string;
  srcSet?: string;
  sizes?: string;
}

export type MeasuredSizes = Record<string, Partial<Record<ImageContext, number[]>>>;

/** src, srcSet and sizes for one image in one context. */
export function imageAttributes(
  src: string,
  context: ImageContext,
  variants: Record<string, ImageVariant>,
  measured: MeasuredSizes
): ImageAttributes {
  const v = variants[src];
  if (!v) throw new Error(`No image variants for ${src}`);
  const m = measured[src]?.[context];
  // Not yet measured: the full-width file without srcset lays out exactly like the original, which is also the state
  // the measurement needs. imageManifest.test.ts requires every displayed image to be measured.
  if (!m) return { src: variantPath(src, v.width) };
  const mid = v.widths.find((w) => w >= 720) ?? v.widths[v.widths.length - 1];
  // No `sizes` above the source width: an image sized by its intrinsic width would otherwise be drawn upscaled.
  return {
    src: variantPath(src, mid),
    srcSet: v.widths.map((w) => `${variantPath(src, w)} ${w}w`).join(', '),
    sizes: sizesFrom(m.map((w) => Math.min(w, v.width))),
  };
}
