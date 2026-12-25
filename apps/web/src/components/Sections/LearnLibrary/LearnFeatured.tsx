'use client';
import { useState } from 'react';
import { useTranslation } from '@diboas/i18n/client';
import { LocaleLink } from '@/components/UI/LocaleLink';
import { ArrowLeft, ArrowRight, BookOpen, LucideIcon } from '@/components/UI/LucideIcon';
import { PictureWithFallback } from '@/components/UI/PictureWithFallback';
import type { LibraryEntry } from '@/lib/learn/find';
import type { FeaturedStory } from '@/lib/learn/libraryTexts';
import styles from './LearnFeatured.module.css';

interface LearnFeaturedProps {
  entries: readonly LibraryEntry[];
  featured: readonly FeaturedStory[];
}

/**
 * The chosen stories, one at a time and only by hand: nothing moves by itself. All texts lie on one place of a grid, and
 * so do the credits: the box is as tall as the longest and nothing jumps. Only the story shown can be seen, read aloud
 * or reached.
 */
export function LearnFeatured({ entries, featured }: LearnFeaturedProps) {
  const intl = useTranslation();
  const [at, setAt] = useState(0);
  const t = (key: string, values?: Record<string, string | number>) =>
    intl.formatMessage({ id: `learn-library.featured.${key}` }, values);
  const slides = featured.flatMap((story) => {
    const entry = entries.find((e) => e.kind === 'story' && e.id === story.id);
    return entry ? [{ ...story, entry }] : [];
  });
  if (slides.length === 0) return null;
  const total = slides.length;
  const current = slides[at];
  const { picture } = current;

  return (
    <section className={styles.featured} aria-labelledby="featured-title">
      <div className={styles.bar}>
        <h2 id="featured-title">{t('title')}</h2>
        {total > 1 ? (
          <div className={styles.steps}>
            <button
              type="button"
              aria-label={t('previous')}
              onClick={() => setAt((at + total - 1) % total)}
            >
              <LucideIcon icon={ArrowLeft} size="md" />
            </button>
            <p>{t('position', { current: at + 1, total })}</p>
            <button type="button" aria-label={t('next')} onClick={() => setAt((at + 1) % total)}>
              <LucideIcon icon={ArrowRight} size="md" />
            </button>
          </div>
        ) : null}
      </div>
      <p className="sr-only" aria-live="polite">
        {t('status', { current: at + 1, total, title: current.entry.title })}
      </p>
      <div className={styles.slide}>
        <div className={styles.texts}>
          {slides.map(({ id, entry, timeline }, i) => (
            <div key={id} className={i === at ? styles.text : styles.textHidden}>
              <p className={styles.kicker}>{entry.label}</p>
              <h3>{entry.title}</h3>
              <p>{entry.body}</p>
              <LocaleLink href={entry.href} className={styles.read} prefetch={false}>
                {t(timeline ? 'explore' : 'read')} <LucideIcon icon={ArrowRight} size="sm" />
              </LocaleLink>
            </div>
          ))}
        </div>
        <div className={styles.picture}>
          {picture ? (
            <figure aria-describedby={`credit-${current.id}`}>
              <PictureWithFallback
                className={styles.image}
                missingClassName={styles.missing}
                missingTestId="featured-picture-missing"
                src={picture.file}
                alt={picture.alt}
                width={picture.width}
                height={picture.height}
                sizes="(min-width: 768px) 420px, 90vw"
                eager
                unoptimized={picture.licence || picture.label ? true : undefined}
              />
            </figure>
          ) : (
            <span className={styles.mark} aria-hidden="true">
              <BookOpen />
            </span>
          )}
          <div className={styles.credits}>
            {slides.map(({ id, picture: own }) =>
              own ? (
                <p
                  key={id}
                  id={`credit-${id}`}
                  className={id === current.id ? undefined : styles.creditHidden}
                >
                  {own.credit ? (
                    <span lang={own.language}>{t('credit', { credit: own.credit })}</span>
                  ) : (
                    own.label
                  )}
                  {own.licence ? (
                    <>
                      {' · '}
                      <a
                        href={own.licence}
                        target="_blank"
                        rel="noopener noreferrer license"
                        hrefLang="en"
                      >
                        {own.licenceName}
                      </a>
                      {' · '}
                      {own.changes}
                    </>
                  ) : null}
                </p>
              ) : null
            )}
          </div>
        </div>
      </div>
      {total > 1 ? (
        <ol className={styles.names}>
          {slides.map(({ id, entry }, i) => (
            <li key={id}>
              <button
                type="button"
                aria-current={i === at ? 'true' : undefined}
                onClick={() => setAt(i)}
              >
                {entry.title}
              </button>
            </li>
          ))}
        </ol>
      ) : null}
    </section>
  );
}
