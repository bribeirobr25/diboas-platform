'use client';
/* eslint-disable @next/next/no-img-element -- btc-history ships its own reviewed WebP set with measured srcset/sizes; a page-only exception approved in DR-2026-11-25-btc-history-port-founder-decisions (decision 7) and plan P18 D-A8. */
import type { SyntheticEvent } from 'react';
import { imagesData, imageFor } from '@/lib/btc-history/data';
import { imageAttributes, type MeasuredSizes } from '@/lib/btc-history/images';
import type { ImageContext } from '@/lib/btc-history/types';
import imageSizes from '@/lib/btc-history/data/image-sizes.json';
import type { ImageText } from './useBtcText';

const DOCUMENT_ZOOM = new Set(['document', 'portrait', 'atm', 'notice', 'order']);
const measured = (imageSizes as { sizes: MeasuredSizes }).sizes;

/** Marks a decoded image (`data-ready`) so journeys can wait for it. */
async function markReady(ev: SyntheticEvent<HTMLImageElement>) {
  const img = ev.currentTarget;
  try {
    await img.decode();
  } catch {
    // a failed decode still shows the browser's own rendering
  }
  img.dataset.ready = 'true';
}

interface TimelineImageProps {
  art: number;
  context: ImageContext;
  text: ImageText;
  /** The current carousel image: loaded first (the page's largest paint). */
  priority?: boolean;
}

/** Every record has one reviewed raster image; the context sets how it loads (archive thumbnails load lazily). */
export function TimelineImage({ art, context, text, priority = false }: TimelineImageProps) {
  const image = imageFor(art);
  const attrs = imageAttributes(image.src, context, imagesData.variants, measured);
  const loading: 'lazy' | undefined = context === 'archive' ? 'lazy' : undefined;
  const common = {
    ...attrs,
    loading,
    decoding: 'async' as const,
    draggable: false,
    onLoad: markReady,
    ...(priority ? { fetchPriority: 'high' as const } : {}),
  };
  if (image.registry === 'complete')
    return (
      <figure
        className={`complete-art complete-${image.type} image-${image.id} ${image.fit === 'cover' ? 'complete-crop' : ''}`}
      >
        <img
          {...common}
          width={image.width}
          height={image.height}
          alt={text.alt ?? ''}
          style={{ objectPosition: image.position || 'center', objectFit: image.fit || 'contain' }}
        />
        <figcaption>{text.caption}</figcaption>
      </figure>
    );
  if (image.registry === 'documentary') {
    const img = <img {...common} alt={`${text.caption}. ${text.note}`} />;
    return (
      <figure className={`documentary-art documentary-${image.kind}`}>
        {DOCUMENT_ZOOM.has(image.kind) ? <div className="documentary-zoom">{img}</div> : img}
        <figcaption>{text.caption}</figcaption>
      </figure>
    );
  }
  return (
    <div className={`pilot-art${image.scene ? ' pilot-scene' : ''}`}>
      <img {...common} alt={text.alt ?? ''} />
    </div>
  );
}
