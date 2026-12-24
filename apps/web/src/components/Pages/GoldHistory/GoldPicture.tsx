'use client';
import { PictureWithFallback } from '@/components/UI/PictureWithFallback';
import type { GoldStory } from './useGoldText';
import styles from './GoldHistory.module.css';

interface GoldPictureProps {
  story: GoldStory;
  sizes: string;
  /** The archive's small pictures sit beside the title they repeat, so they are not announced. */
  decorative?: boolean;
  eager?: boolean;
}

/** A story's picture, always whole. */
export function GoldPicture({ story, sizes, decorative = false, eager = false }: GoldPictureProps) {
  const { image, imageAlt } = story;
  return (
    <PictureWithFallback
      className={styles.picture}
      missingClassName={styles.pictureMissing}
      missingTestId="gold-picture-missing"
      src={image.file}
      alt={decorative ? '' : imageAlt}
      width={image.width}
      height={image.height}
      sizes={sizes}
      unoptimized={image.kind === 'drawing'}
      eager={eager}
    />
  );
}
