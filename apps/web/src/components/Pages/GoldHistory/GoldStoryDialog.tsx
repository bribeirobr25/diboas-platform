'use client';
/** One full story: what happened, why it matters, what it does not tell us, its sources and its picture's credit. */
import { useEffect, useRef, useState } from 'react';
import { LocaleLink } from '@/components/UI/LocaleLink';
import { ArrowRight, ArrowUpRight, Check, Link, LucideIcon } from '@/components/UI/LucideIcon';
import { ROUTES } from '@/config/routes';
import { goldReviewedAt } from '@/lib/gold-history/data';
import { readState } from '@/lib/btc-history/history';
import { fragmentFor } from '@/lib/btc-history/navigation';
import { currentStoryButton } from '../BtcHistory/dom';
import { GoldDialog } from './GoldDialog';
import { GoldPicture } from './GoldPicture';
import type { GoldArticle } from '@/lib/gold-history/types';
import type { GoldStory, GoldText } from './useGoldText';
import styles from './GoldHistory.module.css';

/** The article's address, and its title as its card on Learn has it. */
const ARTICLES: Record<GoldArticle, { href: string; title: string }> = {
  'monetary-reforms': {
    href: ROUTES.LEARN_MONETARY_REFORMS,
    title: 'learn.stories.monetary-reforms.title',
  },
};

/** Where the reader followed a link out of a story: its history entry's key and the line. Back returns there. */
let left: { id: string; key: string | undefined; top: number } | null = null;
const entryKey = () => readState(history.state)?.key;

interface GoldStoryDialogProps {
  story: GoldStory;
  previous: GoldStory | undefined;
  next: GoldStory | undefined;
  related: GoldStory[];
  text: GoldText;
  onClose: () => void;
  onSelect: (id: string) => void;
}

export function GoldStoryDialog({
  story,
  previous,
  next,
  related,
  text,
  onClose,
  onSelect,
}: GoldStoryDialogProps) {
  const { t } = text;
  const scroll = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const shown = useRef(story.id);
  // Which story's link was copied, so moving to another story starts clean.
  const [copy, setCopy] = useState<{ id: string; ok: boolean } | null>(null);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  // Back from a page the story led to: on the same line again. Only on the entry it was left from.
  useEffect(() => {
    if (left && left.id === shown.current && left.key === entryKey() && scroll.current)
      scroll.current.scrollTop = left.top;
  }, []);

  // Another story in the open dialog: start at its top, with focus on its title.
  useEffect(() => {
    if (shown.current === story.id) return;
    shown.current = story.id;
    if (scroll.current) scroll.current.scrollTop = 0;
    heading.current?.focus({ preventScroll: true });
  }, [story.id]);

  const keepPlace = () => {
    left = { id: story.id, key: entryKey(), top: scroll.current?.scrollTop ?? 0 };
  };

  async function copyLink() {
    const { id } = story;
    let ok = true;
    try {
      await navigator.clipboard.writeText(
        `${location.origin}${location.pathname}${fragmentFor(id, 'story')}`
      );
    } catch {
      ok = false;
    }
    if (mounted.current) setCopy({ id, ok });
  }
  const copied = copy?.id === story.id ? copy.ok : null;
  const { image } = story;
  const article = story.article ? ARTICLES[story.article] : null;

  return (
    <GoldDialog
      titleId="gold-story-title"
      closeLabel={t('gold-history.ui.close')}
      bar={story.dateLabel}
      scrollRef={scroll}
      wide
      returnFocusTo={currentStoryButton}
      onClose={onClose}
    >
      <article className={styles.story}>
        <header className={styles.main}>
          <p className={styles.meta}>
            {story.place} · {story.status}
          </p>
          <h2 id="gold-story-title" ref={heading} tabIndex={-1} className={styles.storyTitle}>
            {story.title}
          </h2>
          <p className={styles.storyLead}>{story.lead}</p>
        </header>
        <figure className={styles.figure}>
          <div className={`${styles.frame} ${image.kind === 'drawing' ? styles.frameDrawing : ''}`}>
            <GoldPicture story={story} sizes="(min-width: 1000px) 520px, 100vw" />
          </div>
          <figcaption>
            {image.kind === 'original' ? (
              <>
                <span>{story.caption}</span>{' '}
                <span>
                  {t('gold-history.ui.credit', { credit: image.credit, license: image.license })}
                </span>{' '}
                <a href={image.source} target="_blank" rel="noopener noreferrer">
                  {t('gold-history.ui.viewOriginal')}
                  <LucideIcon icon={ArrowUpRight} size="xs" />
                </a>
              </>
            ) : (
              t('gold-history.ui.illustration')
            )}
          </figcaption>
        </figure>
        <div className={styles.main}>
          <h3>{t('gold-history.ui.whatHappened')}</h3>
          <p>{story.whatHappened}</p>
          {story.terms.length > 0 ? (
            <aside className={styles.terms} aria-label={t('gold-history.ui.termsTitle')}>
              <p className={styles.termsTitle}>{t('gold-history.ui.termsTitle')}</p>
              {story.terms.map((term) => (
                <p key={term}>{t(`gold-history.glossary.${term}`)}</p>
              ))}
            </aside>
          ) : null}
          <h3>{t('gold-history.ui.whyItMatters')}</h3>
          <p>{story.whyItMatters}</p>
          <h3>{t('gold-history.ui.limits')}</h3>
          <p>{story.limits}</p>

          <h3>{t('gold-history.ui.sources')}</h3>
          <ul className={styles.links}>
            {story.sources.map((s) => (
              <li key={s.url}>
                <a href={s.url} target="_blank" rel="noopener noreferrer">
                  {s.name}
                  <LucideIcon icon={ArrowUpRight} size="xs" />
                </a>
              </li>
            ))}
          </ul>

          {related.length > 0 || article || story.tool ? (
            <>
              <h3>{t('gold-history.ui.related')}</h3>
              <ul className={styles.links}>
                {related.map((r) => (
                  <li key={r.id}>
                    <button type="button" onClick={() => onSelect(r.id)}>
                      {r.yearLabel}: {r.title}
                    </button>
                  </li>
                ))}
                {article ? (
                  <li>
                    <LocaleLink href={article.href} prefetch={false} onClick={keepPlace}>
                      {t(article.title)}
                    </LocaleLink>
                  </li>
                ) : null}
                {story.tool === 'currency' ? (
                  <li>
                    <LocaleLink
                      href={`${ROUTES.TOOLS}/currency-depreciation`}
                      prefetch={false}
                      onClick={keepPlace}
                    >
                      {t('gold-history.ui.currency')}
                    </LocaleLink>
                  </li>
                ) : null}
                {story.tool === 'inflation' ? (
                  <li>
                    <LocaleLink
                      href={`${ROUTES.TOOLS}/inflation-impact`}
                      prefetch={false}
                      onClick={keepPlace}
                    >
                      {t('gold-history.ui.inflation')}
                    </LocaleLink>
                  </li>
                ) : null}
              </ul>
            </>
          ) : null}

          <p className={styles.sideNote}>
            {story.topicName} · {story.periodName}
            <br />
            {t('gold-history.ui.reviewed', { date: text.formatDate(goldReviewedAt) })}
          </p>
          <button type="button" className={styles.quietButton} onClick={copyLink}>
            <LucideIcon icon={copied ? Check : Link} size="sm" />
            {copied ? t('gold-history.ui.copied') : t('gold-history.ui.copy')}
          </button>
          <p role="status" className={copied === false ? styles.copyError : 'sr-only'}>
            {copied === null
              ? ''
              : copied
                ? t('gold-history.ui.copied')
                : t('gold-history.ui.copyError')}
          </p>

          <div className={styles.storyNav}>
            {previous ? (
              <button type="button" onClick={() => onSelect(previous.id)}>
                <small>{t('gold-history.ui.previous')}</small>
                <span>{previous.title}</span>
              </button>
            ) : null}
            {next ? (
              <button
                type="button"
                className={styles.storyNavNext}
                onClick={() => onSelect(next.id)}
              >
                <small>
                  {t('gold-history.ui.next')} <LucideIcon icon={ArrowRight} size="xs" />
                </small>
                <span>{next.title}</span>
              </button>
            ) : (
              <p>{t('gold-history.ui.end')}</p>
            )}
          </div>
        </div>
      </article>
    </GoldDialog>
  );
}
