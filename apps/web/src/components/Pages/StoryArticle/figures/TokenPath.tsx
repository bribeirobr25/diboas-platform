import styles from '../StoryArticle.module.css';

/** Four steps from the company to money that can be spent. Only words and numbers: a drawing of coins would be a promise. */
export function TokenPath({ t }: { t: (key: string) => string }) {
  return (
    <figure aria-labelledby="token-path-title" className={styles.figure}>
      <p id="token-path-title" className={styles.figureTitle}>
        {t('title')}
      </p>
      {/* role="list": Safari drops the list from a list without markers. */}
      <ol role="list" className={styles.steps}>
        {[0, 1, 2, 3].map((i) => (
          <li key={i} className={styles.step}>
            <span className={styles.stepNumber}>{i + 1}</span>
            <span>{t(`steps.${i}`)}</span>
          </li>
        ))}
      </ol>
      <figcaption className={styles.note}>{t('caption')}</figcaption>
    </figure>
  );
}
