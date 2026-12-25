'use client';
/** One full story: what happened, why it matters, what it does not tell us, its sources and its picture's credit. */
import { useEffect, useRef, useState } from 'react';
import { ToolPanel } from '@/components/Sections/ToolPanel';
import { LocaleLink } from '@/components/UI/LocaleLink';
import { ArrowRight, ArrowUpRight, Check, Link, LucideIcon } from '@/components/UI/LucideIcon';
import { ROUTES } from '@/config/routes';
import { managedByNext, newEntryKey, readState } from '@/lib/btc-history/history';
import { fragmentFor } from '@/lib/btc-history/navigation';
import { currentStoryButton } from '../BtcHistory/dom';
import { TimelineDialog } from './TimelineDialog';
import { TimelinePicture } from './TimelinePicture';
import type { TimelineArticle } from '@/lib/timelines/types';
import type { TimelineStory, TimelineText } from './useTimelineText';
import styles from './StoryTimeline.module.css';

/** The article's address, and its title as its card on Learn has it. */
const ARTICLES: Record<TimelineArticle, { href: string; title: string }> = {
  'monetary-reforms': {
    href: ROUTES.LEARN_MONETARY_REFORMS,
    title: 'learn.stories.monetary-reforms.title',
  },
};

/** Where the reader followed a link out of a story: its history entry's mark and the line. Back returns there. */
let left: { id: string; mark: string; top: number } | null = null;
/** An entry this page pushed has a key; one reached by a link has none until the reader leaves it. */
const MARK = 'leftAt';
const markOf = (): string | undefined =>
  readState(history.state)?.key ??
  (history.state as Record<string, string | undefined> | null)?.[MARK];
/** With Next's own fields, or Back would load the page anew. A browser may refuse: then the story opens at its top. */
function markEntry(): string | undefined {
  const known = markOf();
  if (known || !managedByNext(history.state)) return known;
  const mark = newEntryKey();
  try {
    history.replaceState({ ...history.state, [MARK]: mark }, '');
    return mark;
  } catch {
    return undefined;
  }
}

interface TimelineStoryDialogProps {
  story: TimelineStory;
  previous: TimelineStory | undefined;
  next: TimelineStory | undefined;
  related: TimelineStory[];
  text: TimelineText;
  onClose: () => void;
  onSelect: (id: string) => void;
}

export function TimelineStoryDialog({
  story,
  previous,
  next,
  related,
  text,
  onClose,
  onSelect,
}: TimelineStoryDialogProps) {
  const { t, timeline } = text;
  const { namespace } = timeline;
  const scroll = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const tool = useRef<HTMLDivElement>(null);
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
    if (left && left.id === shown.current && left.mark === markOf() && scroll.current)
      scroll.current.scrollTop = left.top;
  }, []);

  // Another story in the open dialog: start at its top, with focus on its title.
  useEffect(() => {
    if (shown.current === story.id) return;
    shown.current = story.id;
    if (scroll.current) scroll.current.scrollTop = 0;
    heading.current?.focus({ preventScroll: true });
  }, [story.id]);

  const keepPlace = (top = scroll.current?.scrollTop ?? 0) => {
    const mark = markEntry();
    left = mark ? { id: story.id, mark, top } : null;
  };
  // The calculator is closed again on the way back, and the story shorter: back to its button, not to its end.
  const keepPlaceOfTool = () => {
    const body = scroll.current;
    const place = tool.current;
    if (!body || !place) return;
    const down = place.getBoundingClientRect().top - body.getBoundingClientRect().top;
    keepPlace(body.scrollTop + down - body.clientHeight / 3);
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
    <TimelineDialog
      timeline={timeline}
      titleId="timeline-story-title"
      closeLabel={t('story-timeline.ui.close')}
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
          <h2 id="timeline-story-title" ref={heading} tabIndex={-1} className={styles.storyTitle}>
            {story.title}
          </h2>
          <p className={styles.storyLead}>{story.lead}</p>
        </header>
        <figure className={styles.figure}>
          <div className={`${styles.frame} ${image.kind === 'drawing' ? styles.frameDrawing : ''}`}>
            <TimelinePicture story={story} sizes="(min-width: 1000px) 520px, 100vw" />
          </div>
          <figcaption>
            {image.kind === 'original' ? (
              <>
                <span>{story.caption}</span>{' '}
                <span>
                  {t('story-timeline.ui.credit', { credit: image.credit, license: image.license })}
                </span>{' '}
                <a href={image.source} target="_blank" rel="noopener noreferrer">
                  {t('story-timeline.ui.viewOriginal')}
                  <LucideIcon icon={ArrowUpRight} size="xs" />
                </a>
              </>
            ) : (
              t('story-timeline.ui.illustration')
            )}
          </figcaption>
        </figure>
        <div className={styles.main}>
          <h3>{t('story-timeline.ui.whatHappened')}</h3>
          <p>{story.whatHappened}</p>
          {story.terms.length > 0 ? (
            <aside className={styles.terms} aria-label={t('story-timeline.ui.termsTitle')}>
              <p className={styles.termsTitle}>{t('story-timeline.ui.termsTitle')}</p>
              {story.terms.map((term) => (
                <p key={term}>{t(`${namespace}.glossary.${term}`)}</p>
              ))}
            </aside>
          ) : null}
          <h3>{t('story-timeline.ui.whyItMatters')}</h3>
          <p>{story.whyItMatters}</p>
          <h3>{t('story-timeline.ui.limits')}</h3>
          <p>{story.limits}</p>

          {story.tool === 'currency' ? (
            // Belongs to its story: another story closes it.
            <div key={story.id} ref={tool}>
              <ToolPanel
                tool="currency-depreciation"
                storyYear={story.year}
                onLeave={keepPlaceOfTool}
              />
            </div>
          ) : null}

          <h3>{t('story-timeline.ui.sources')}</h3>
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

          {related.length > 0 || article || story.tool === 'inflation' ? (
            <>
              <h3>{t('story-timeline.ui.related')}</h3>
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
                    <LocaleLink href={article.href} prefetch={false} onClick={() => keepPlace()}>
                      {t(article.title)}
                    </LocaleLink>
                  </li>
                ) : null}
                {story.tool === 'inflation' ? (
                  <li>
                    <LocaleLink
                      href={`${ROUTES.TOOLS}/inflation-impact`}
                      prefetch={false}
                      onClick={() => keepPlace()}
                    >
                      {t('story-timeline.ui.inflation')}
                    </LocaleLink>
                  </li>
                ) : null}
              </ul>
            </>
          ) : null}

          <p className={styles.sideNote}>
            {story.topicName} · {story.periodName}
            <br />
            {t('story-timeline.ui.reviewed', { date: text.formatDate(timeline.reviewedAt) })}
          </p>
          <button type="button" className={styles.quietButton} onClick={copyLink}>
            <LucideIcon icon={copied ? Check : Link} size="sm" />
            {copied ? t('story-timeline.ui.copied') : t('story-timeline.ui.copy')}
          </button>
          <p role="status" className={copied === false ? styles.copyError : 'sr-only'}>
            {copied === null
              ? ''
              : copied
                ? t('story-timeline.ui.copied')
                : t('story-timeline.ui.copyError')}
          </p>

          <div className={styles.storyNav}>
            {previous ? (
              <button type="button" onClick={() => onSelect(previous.id)}>
                <small>{t('story-timeline.ui.previous')}</small>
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
                  {t('story-timeline.ui.next')} <LucideIcon icon={ArrowRight} size="xs" />
                </small>
                <span>{next.title}</span>
              </button>
            ) : (
              <p>{t(`${namespace}.page.end`)}</p>
            )}
          </div>
        </div>
      </article>
    </TimelineDialog>
  );
}
