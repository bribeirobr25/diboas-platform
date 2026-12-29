'use client';
/**
 * The line under a story's picture, written as Bitcoin History writes it (founder 2026-12-29, plan L25): author, then
 * the licence (a link where it has a page, plain text otherwise, so an open licence can be told from a rights
 * statement; a rights statement in the reader's language, `lib/timelines/licences.ts`), then the original source. An AI illustration says only that it is AI generated.
 */
import type { TimelineImage } from '@/lib/timelines/types';
import { CreditLine } from './CreditLine';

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
  if (image.kind === 'illustration') return <CreditLine ai t={t} className={className} />;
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
