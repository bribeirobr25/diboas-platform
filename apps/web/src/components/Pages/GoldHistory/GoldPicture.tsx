'use client';
/** A story's picture, always whole. If the file cannot be loaded, a frame with its description stays in its place. */
import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import type { GoldStory } from './useGoldText';
import styles from './GoldHistory.module.css';

interface GoldPictureProps {
  story: GoldStory;
  sizes: string;
  /** The archive's small pictures sit beside the title they repeat, so they are not announced. */
  decorative?: boolean;
  eager?: boolean;
}

export function GoldPicture({ story, sizes, decorative = false, eager = false }: GoldPictureProps) {
  const { image, imageAlt } = story;
  const ref = useRef<HTMLImageElement>(null);
  const [failed, setFailed] = useState<string | null>(null);
  // A picture that failed before hydration fired its error event before React listened.
  useEffect(() => {
    const el = ref.current;
    if (el?.complete && el.naturalWidth === 0 && el.currentSrc) setFailed(image.file);
  }, [image.file]);

  if (failed === image.file)
    return (
      <div className={styles.pictureMissing} data-testid="gold-picture-missing">
        {decorative ? null : <p>{imageAlt}</p>}
      </div>
    );
  return (
    <Image
      ref={ref}
      key={image.file}
      className={styles.picture}
      src={image.file}
      alt={decorative ? '' : imageAlt}
      width={image.width}
      height={image.height}
      sizes={sizes}
      // The drawings are small vector files: served as they are.
      unoptimized={image.kind === 'drawing'}
      loading={eager ? 'eager' : 'lazy'}
      onError={() => setFailed(image.file)}
    />
  );
}
