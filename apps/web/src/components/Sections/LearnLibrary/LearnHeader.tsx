'use client';
import { LearnViews, type LearnView } from './LearnViews';
import styles from './LearnLibrary.module.css';

/** Title, introduction and the row of areas, the same on all three pages. */
export function LearnHeader({
  view,
  title,
  intro,
}: {
  view: LearnView;
  title: string;
  intro: string;
}) {
  return (
    <>
      <header className={styles.header}>
        <h1>{title}</h1>
        <p>{intro}</p>
      </header>
      <LearnViews view={view} />
    </>
  );
}
