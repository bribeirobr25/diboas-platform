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
  if (image.kind === 'illustration')
    return <span className={className}>{t('story-timeline.ui.aiGenerated')}</span>;
  const link = (href: string, text: string) => (
    <a href={href} target="_blank" rel="noopener noreferrer">
      {text}
      <LucideIcon icon={ArrowUpRight} size="xs" />
    </a>
  );
  // A rights statement in the reader's language, as Bitcoin History writes it; a licence's own name as it is.
  const label = LICENCE_LABELS[image.license];
  const words = label ? t(`story-timeline.ui.${label}`) : image.license.replace(/\.$/, '');
  const licence = image.licenseUrl ? link(image.licenseUrl, words) : words;
  return (
    <span className={className}>
      {image.credit} · {licence} · {link(image.source, t('story-timeline.ui.originalSource'))}
    </span>
  );
}
