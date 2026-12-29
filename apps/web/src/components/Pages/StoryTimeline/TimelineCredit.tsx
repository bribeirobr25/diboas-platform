'use client';
/**
 * The line under a story's picture, written as Bitcoin History writes it (founder 2026-12-29, plan L25): author, then
 * the licence (a link where it has a page, plain text otherwise, so an open licence can be told from a rights
 * statement; a rights statement in the reader's language, `lib/timelines/licences.ts`), then the original source. An AI illustration says only that it is AI generated.
 */
import { ArrowUpRight, LucideIcon } from '@/components/UI/LucideIcon';
import { LICENCE_LABELS } from '@/lib/timelines/licences';
import type { TimelineImage } from '@/lib/timelines/types';

type Translate = (key: string) => string;

/**
 * The line itself, shared by the timelines and the Learn stories: an AI picture's "AI generated", or credit · licence ·
 * Original source. `t` takes whole keys (`story-timeline.ui.*`).
 */
export function CreditLine({
  credit,
  creditLanguage,
  licence,
  licenceUrl,
  source,
  t,
  className,
}: {
  /** Leave out for an AI picture. */
  credit?: string;
  creditLanguage?: string;
  licence?: string;
  licenceUrl?: string;
  source?: string;
  t: Translate;
  className?: string;
}) {
  if (credit === undefined || licence === undefined || source === undefined)
    return <span className={className}>{t('story-timeline.ui.aiGenerated')}</span>;
  const arrow = <LucideIcon icon={ArrowUpRight} size="xs" />;
  // A rights statement in the reader's language, as Bitcoin History writes it; a licence's own name as it is.
  const label = LICENCE_LABELS[licence];
  const words = label ? t(`story-timeline.ui.${label}`) : licence.replace(/\.$/, '');
  return (
    <span className={className}>
      <span lang={creditLanguage}>{credit}</span> ·{' '}
      {licenceUrl ? (
        <a href={licenceUrl} target="_blank" rel="noopener noreferrer license">
          {words}
          {arrow}
        </a>
      ) : (
        words
      )}{' '}
      ·{' '}
      <a href={source} target="_blank" rel="noopener noreferrer">
        {t('story-timeline.ui.originalSource')}
        {arrow}
      </a>
    </span>
  );
}

export function TimelineCredit({
  image,
  t,
  className,
}: {
  image: TimelineImage;
  t: Translate;
  /** Its own line under the caption, as Bitcoin History sets it. */
  className?: string;
}) {
  if (image.kind === 'illustration') return <CreditLine t={t} className={className} />;
  return (
    <CreditLine
      credit={image.credit}
      licence={image.license}
      licenceUrl={image.licenseUrl}
      source={image.source}
      t={t}
      className={className}
    />
  );
}
