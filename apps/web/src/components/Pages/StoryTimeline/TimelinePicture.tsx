'use client';
import { PictureWithFallback } from '@/components/UI/PictureWithFallback';
import type { TimelineStory } from './useTimelineText';
import styles from './StoryTimeline.module.css';

interface TimelinePictureProps {
  story: TimelineStory;
  sizes: string;
  /** The archive's small pictures sit beside the title they repeat, so they are not announced. */
  decorative?: boolean;
  eager?: boolean;
}

/** A story's picture, always whole. */
export function TimelinePicture({
  story,
  sizes,
  decorative = false,
  eager = false,
}: TimelinePictureProps) {
  const { image, imageAlt } = story;
  return (
    <PictureWithFallback
      className={styles.picture}
      missingClassName={styles.pictureMissing}
      missingTestId="timeline-picture-missing"
      src={image.file}
      alt={decorative ? '' : imageAlt}
      width={image.width}
      height={image.height}
      sizes={sizes}
      unoptimized={image.kind === 'drawing'}
      // Never drawn larger than its own pixels (plan L25): `contain` alone would stretch a small source.
      style={
        image.kind === 'drawing' ? undefined : { maxWidth: image.width, maxHeight: image.height }
      }
      eager={eager}
    />
  );
}
