import styles from '../StoryArticle.module.css';

/** Two prices as words. No bars, arrow or factor: one is approximate and the other only a lower bound. */
export function BreadPrice({ t }: { t: (key: string) => string }) {
  return (
    <figure aria-labelledby="bread-price-title" className={styles.figure}>
      <p id="bread-price-title" className={styles.figureTitle}>
        {t('title')}
      </p>
      <ul role="list" className={styles.pair}>
        {[0, 1].map((i) => (
          <li key={i} className={styles.card}>
            <span className={styles.cardWhen}>{t(`items.${i}.when`)}</span>{' '}
            <strong className={styles.cardWhere}>{t(`items.${i}.value`)}</strong>
          </li>
        ))}
      </ul>
      <figcaption className={styles.note}>{t('caption')}</figcaption>
    </figure>
  );
}
