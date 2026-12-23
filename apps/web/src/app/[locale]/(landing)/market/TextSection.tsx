/**
 * One step of the conversation on the /market pages (docs #368, PR L): a second-level heading and
 * its paragraphs. Without text there is no section, so an older edition never shows an empty heading.
 */
import type { ReactNode } from 'react';
import styles from './page.module.css';

interface TextSectionProps {
  /** Which step this is: the page-order guard and the screenshots find it by this name. */
  step: 'happened' | 'reading' | 'why' | 'watching' | 'life';
  title: string;
  paragraphs?: ReadonlyArray<string | null | undefined>;
  children?: ReactNode;
}

export function TextSection({ step, title, paragraphs = [], children }: TextSectionProps) {
  const text = paragraphs.filter(Boolean);
  if (text.length === 0 && !children) return null;
  const id = `market-${step}`;
  return (
    <section className={styles.textSec} data-market-step={step} aria-labelledby={id}>
      <h2 className={styles.h2} id={id}>
        {title}
      </h2>
      <div className={styles.textBody}>
        {text.map((p) => (
          <p key={p}>{p}</p>
        ))}
        {children}
      </div>
    </section>
  );
}
