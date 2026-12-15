'use client';
/** The story dialog ("evidence room"): the full story, its sources, its image credit and a link to the next one. */
import { useEffect, useRef, useState } from 'react';
import { ArrowRight, ArrowUpRight, Check, Link, X } from '@/components/UI/LucideIcon';
import { imageFor, sourceById } from '@/lib/btc-history/data';
import { fragmentFor } from '@/lib/btc-history/navigation';
import { ImageCredit } from './ImageCredit';
import { ISSUANCE_STORIES, IssuanceExplorer } from './IssuanceExplorer';
import { TimelineImage } from './TimelineImage';
import { onBackdrop } from './dom';
import { useModalDialog } from './useModalDialog';
import type { BtcText, StoryView } from './useBtcText';

interface StoryDialogProps {
  story: StoryView;
  next: StoryView | undefined;
  reviewed: string;
  text: BtcText;
  onClose: () => void;
  onSelect: (story: StoryView) => void;
}

/** Source names are cited in English in every language (lang="en": English hyphenation and voice). */
function SourceList({ ids }: { ids: string[] }) {
  return (
    <div className="source-links">
      {ids.map((id) => {
        const s = sourceById(id);
        return (
          <a key={id} href={s.url} target="_blank" rel="noopener noreferrer" lang="en">
            {s.name}
            <ArrowUpRight size={13} />
          </a>
        );
      })}
    </div>
  );
}

export function StoryDialog({
  story: e,
  next,
  reviewed,
  text,
  onClose,
  onSelect,
}: StoryDialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  useModalDialog(ref);
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const { t, yearLabel } = text;

  async function copy() {
    try {
      await navigator.clipboard.writeText(
        `${location.origin}${location.pathname}${fragmentFor(e.id, 'story')}`
      );
      if (!mounted.current) return;
      setCopied(true);
      setCopyError(false);
    } catch {
      if (mounted.current) setCopyError(true);
    }
  }

  return (
    <dialog
      ref={ref}
      className={`evidence-room room-${e.theme} mode-read`}
      aria-labelledby="evidence-room-title"
      onCancel={(ev) => {
        ev.preventDefault();
        onClose();
      }}
      onClose={() => {
        if (ref.current?.isConnected) onClose();
      }}
      onClick={(ev) => {
        if (onBackdrop(ev)) onClose();
      }}
    >
      <header className="room-bar">
        <span>{t('dialog.bar', { year: yearLabel(e.year) })}</span>
        <button autoFocus aria-label={t('dialog.close')} onClick={onClose}>
          <X size={21} />
        </button>
      </header>
      <div className="room-layout">
        <aside className="room-object">
          <div className="room-art cinema-room-art">
            <TimelineImage art={e.art} context="dialog" text={text.image(e.art)} />
          </div>
          <p>{text.imageLabel(imageFor(e.art), 'dialog.aiIllustration')}</p>
          <span className="event-topic">{e.topic}</span>
          <p>
            {t('dialog.reviewed', { date: reviewed })}
            <br />
            {t('dialog.precision')}
          </p>
        </aside>
        <article className="room-text">
          <span className="event-date">
            {e.date} · {text.status(e)}
          </span>
          <h2 id="evidence-room-title">{e.title}</h2>
          {e.assumption ? <p className="developing-note">{e.assumption}</p> : null}
          {e.developing ? <p className="developing-note">{t('dialog.developing')}</p> : null}
          <p className="room-intro">{e.summary}</p>
          {e.sections.map(([heading, body]) => (
            <section key={heading}>
              <h3>{heading}</h3>
              <p>{body}</p>
            </section>
          ))}
          {ISSUANCE_STORIES.has(e.id) ? <IssuanceExplorer text={text} /> : null}
          <h3>{t('dialog.followEvidence')}</h3>
          <SourceList ids={e.sources} />
          <p className="room-note">{t('dialog.sourcesNote')}</p>
          <ImageCredit art={e.art} text={text} />
          <button className="text-button" onClick={copy}>
            {copied ? <Check size={16} /> : <Link size={16} />}{' '}
            {copied ? t('dialog.linkCopied') : t('dialog.copyLink')}
          </button>
          <span className="sr-only" role="status">
            {copied ? t('dialog.linkCopied') : ''}
          </span>
          {copyError ? <p role="status">{t('dialog.copyError')}</p> : null}
          {next ? (
            <div className="related-stories">
              <span>{t('dialog.next')}</span>
              <button onClick={() => onSelect(next)}>
                <span className="sr-only">{t('dialog.nextName')}</span>
                <small>{yearLabel(next.year)}</small> {next.title}
                <ArrowRight size={16} />
              </button>
            </div>
          ) : null}
        </article>
      </div>
    </dialog>
  );
}
