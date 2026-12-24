'use client';

import { LocaleLink } from '@/components/UI/LocaleLink';
import { LucideIcon, ArrowRight } from '@/components/UI/LucideIcon';
import styles from './LearnIndex.module.css';

interface StoryCardProps {
  href: string;
  kicker: string;
  title: string;
  body: string;
  cta: string;
}

/**
 * One card of "Stories through time". Its title is an h3 under that section's h2.
 * `prefetch={false}` as the live talk cards (W7: a destination, not a hop).
 */
export function StoryCard({ href, kicker, title, body, cta }: StoryCardProps) {
  return (
    <LocaleLink href={href} className={styles.moreCard} prefetch={false}>
      <span className={styles.moreKicker}>{kicker}</span>
      <h3 className={styles.moreTitle}>{title}</h3>
      <span className={styles.moreBody}>{body}</span>
      <span className={styles.moreCta}>
        {cta} <LucideIcon icon={ArrowRight} size="xs" />
      </span>
    </LocaleLink>
  );
}
