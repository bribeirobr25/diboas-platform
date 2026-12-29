'use client';
import { LocaleLink } from '@/components/UI/LocaleLink';
import { ArrowRight, LucideIcon } from '@/components/UI/LucideIcon';
import type { LibraryEntry } from '@/lib/learn/find';
import styles from './LearnLibrary.module.css';

interface LearnCardProps {
  entry: LibraryEntry;
  cta?: string;
  heading: 'h2' | 'h3';
}

/** One talk, story or tool. `prefetch={false}` as every card that leads to a long page (W7). */
export function LearnCard({ entry, cta, heading: Heading }: LearnCardProps) {
  return (
    <LocaleLink href={entry.href} className={styles.card} prefetch={false}>
      <span className={styles.kicker}>{entry.label}</span>
      <Heading className={styles.cardTitle}>{entry.title}</Heading>
      <span className={styles.cardBody}>{entry.body}</span>
      {cta ? (
        <span className={styles.cta}>
          {cta} <LucideIcon icon={ArrowRight} size="xs" />
        </span>
      ) : null}
    </LocaleLink>
  );
}
