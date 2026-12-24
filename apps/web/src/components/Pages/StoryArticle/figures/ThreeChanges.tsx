import styles from '../StoryArticle.module.css';

/** Three equal cards, in the order of the story. No arrows: the cases are examples, not steps or a ranking. */
export function ThreeChanges({ t }: { t: (key: string) => string }) {
  return (
    <figure aria-labelledby="three-changes-title" className={styles.figure}>
      <p id="three-changes-title" className={styles.figureTitle}>
        {t('title')}
      </p>
      {/* role="list": Safari drops the list from a list without markers. */}
      <ol role="list" className={styles.cards}>
        {[0, 1, 2].map((i) => (
          <li key={i} className={styles.card}>
            <span className={styles.cardWhen}>{t(`items.${i}.when`)}</span>
            <span className={styles.cardWhere}>{t(`items.${i}.where`)}</span>
            <span className={styles.cardWhat}>{t(`items.${i}.what`)}</span>
          </li>
        ))}
      </ol>
      <figcaption className={styles.note}>{t('caption')}</figcaption>
    </figure>
  );
}
