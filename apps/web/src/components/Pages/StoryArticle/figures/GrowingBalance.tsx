import styles from '../StoryArticle.module.css';

/** 100 units at 5% for two years. A plain table: no colour or chart that could look like a promise. */
export function GrowingBalance({ t }: { t: (key: string) => string }) {
  return (
    <table className={styles.table}>
      <caption className={styles.figureTitle}>{t('title')}</caption>
      <thead>
        <tr>
          {['when', 'balance', 'interest'].map((column) => (
            <th key={column} scope="col">
              {t(`columns.${column}`)}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {[0, 1, 2].map((i) => (
          <tr key={i}>
            <th scope="row">{t(`rows.${i}.when`)}</th>
            <td>{t(`rows.${i}.balance`)}</td>
            <td>
              {t(`rows.${i}.interest`)}
              {i === 2 ? <span className={styles.extra}>{t('extra')}</span> : null}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
