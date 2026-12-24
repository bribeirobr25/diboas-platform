import { PictureWithFallback } from '@/components/UI/PictureWithFallback';
import type { StoryPhotoData } from '@/lib/stories/types';
import styles from './StoryArticle.module.css';

interface StoryPhotoProps {
  photo: StoryPhotoData;
  t: (key: string) => string;
}

/** An archive picture with its caption and credit. The credit is the holder's own wording, so it is not translated. */
export function StoryPhoto({ photo, t }: StoryPhotoProps) {
  const label = `photo-${photo.id}`;
  return (
    <figure aria-labelledby={label} className={styles.photo}>
      <PictureWithFallback
        className={styles.picture}
        missingClassName={styles.pictureMissing}
        missingTestId="story-picture-missing"
        src={photo.file}
        alt={t(`photos.${photo.id}.alt`)}
        width={photo.width}
        height={photo.height}
        sizes="(min-width: 1100px) 250px, 280px"
        eager
      />
      <figcaption className={styles.credit}>
        <span id={label}>{t(`photos.${photo.id}.caption`)}</span>
        <a href={photo.source} target="_blank" rel="noopener noreferrer" lang="en" hrefLang="en">
          {photo.credit}
        </a>
      </figcaption>
    </figure>
  );
}
