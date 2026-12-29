'use client';
/**
 * The line under a story's picture, written as Bitcoin History writes it (founder 2026-12-29, plan L25): author, then
 * the licence (a link where it has a page, plain text otherwise, so an open licence can be told from a rights
 * statement), then the original source. An AI illustration says only that it is AI generated.
 */
import { ArrowUpRight, LucideIcon } from '@/components/UI/LucideIcon';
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
  if (image.kind === 'drawing')
    return <span className={className}>{t('story-timeline.ui.illustration')}</span>;
  if (image.kind === 'illustration')
    return <span className={className}>{t('story-timeline.ui.aiGenerated')}</span>;
  const link = (href: string, text: string) => (
    <a href={href} target="_blank" rel="noopener noreferrer">
      {text}
      <LucideIcon icon={ArrowUpRight} size="xs" />
    </a>
  );
  const licence = image.licenseUrl
    ? link(image.licenseUrl, image.license)
    : image.license.replace(/\.$/, '');
  return (
    <span className={className}>
      {image.credit} · {licence} · {link(image.source, t('story-timeline.ui.originalSource'))}
    </span>
  );
}
