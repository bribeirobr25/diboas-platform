import { cn } from '@diboas/ui';
import { PictureWithFallback } from '@/components/UI/PictureWithFallback';
import type { StoryPhotoData } from '@/lib/stories/types';
import { CreditLine } from '../StoryTimeline/CreditLine';
import styles from './StoryArticle.module.css';

interface StoryPhotoProps {
  photo: StoryPhotoData;
  /** The story's own texts. */
  t: (key: string) => string;
  /** Whole keys: the line under a picture uses the timelines' words (`story-timeline.ui.*`), as Bitcoin History does. */
  shared: (key: string) => string;
}

/**
 * A picture with its caption and the line Bitcoin History writes under it (plan L25): credit · licence · Original
 * source, or "AI generated". The credit is the holder's own wording, so it is not translated.
 */
export function StoryPhoto({ photo, t, shared }: StoryPhotoProps) {
  const label = `photo-${photo.id}`;
  const opening = photo.place === 'opening';
  const archive = photo.kind === 'photo' ? photo : undefined;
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
        unoptimized={archive?.unchanged}
      />
      <figcaption className={styles.credit}>
        <span id={label}>{t(`photos.${photo.id}.caption`)}</span>
        {archive ? (
          <CreditLine
            credit={archive.credit}
            creditLanguage={archive.language}
            licence={archive.licenceName}
            licenceUrl={archive.licence}
            source={archive.source}
            t={shared}
          />
        ) : (
          <CreditLine ai t={shared} />
        )}
        {archive?.unchanged ? <span>{t(`photos.${photo.id}.changes`)}</span> : null}
      </figcaption>
    </figure>
  );
}
