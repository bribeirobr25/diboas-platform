import { cn } from '@diboas/ui';
import { PictureWithFallback } from '@/components/UI/PictureWithFallback';
import type { StoryPhotoData } from '@/lib/stories/types';
import styles from './StoryArticle.module.css';

interface StoryPhotoProps {
  photo: StoryPhotoData;
  t: (key: string) => string;
  ui: (key: string) => string;
}

/** An archive picture with its caption and credit. The credit is the holder's own wording, so it is not translated. */
export function StoryPhoto({ photo, t, ui }: StoryPhotoProps) {
  const label = `photo-${photo.id}`;
  const opening = photo.place === 'opening';
  return (
    <figure
      aria-labelledby={label}
      className={cn(styles.photo, opening ? styles.photoOpening : styles.photoWide)}
    >
      <PictureWithFallback
        className={styles.picture}
        missingClassName={styles.pictureMissing}
        missingTestId="story-picture-missing"
        src={photo.file}
        alt={t(`photos.${photo.id}.alt`)}
        width={photo.width}
        height={photo.height}
        sizes={opening ? '(min-width: 1100px) 250px, 280px' : '(min-width: 800px) 760px, 100vw'}
        eager={typeof photo.place === 'string'}
        fetchPriority={photo.place === 'lead' ? 'high' : undefined}
        unoptimized={photo.licence ? true : undefined}
      />
      <figcaption className={styles.credit}>
        <span id={label}>{t(`photos.${photo.id}.caption`)}</span>
        <a
          href={photo.source}
          target="_blank"
          rel="noopener noreferrer"
          lang={photo.language}
          hrefLang="en"
        >
          {photo.credit}
        </a>
        {photo.licence ? (
          <>
            <a href={photo.licence} target="_blank" rel="noopener noreferrer license" hrefLang="en">
              {ui('licence')}
            </a>
            <span>{t(`photos.${photo.id}.changes`)}</span>
          </>
        ) : null}
      </figcaption>
    </figure>
  );
}
