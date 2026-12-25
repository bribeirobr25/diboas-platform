import { cn } from '@diboas/ui';
import styles from '../StoryArticle.module.css';

/** The two invented exchange rates. storyContent.test.ts calculates the products again in each language. */
export const EXCHANGE_EXAMPLE = { trip: 1000, instalment: 100, rates: [30, 34] } as const;

/** A plain table: no colour and no arrow says that one of the two cases is better or comes later. */
export function ExchangeExample({ t }: { t: (key: string) => string }) {
  return (
    <figure aria-labelledby="exchange-example-title" className={styles.figure}>
      <table className={cn(styles.table, styles.tableWide)}>
        <caption id="exchange-example-title" className={styles.figureTitle}>
          {t('title')}
        </caption>
        <thead>
          <tr>
            {['what', 'a', 'b'].map((column) => (
              <th key={column} scope="col">
                {t(`columns.${column}`)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {[0, 1, 2].map((i) => (
            <tr key={i}>
              <th scope="row">{t(`rows.${i}.what`)}</th>
              <td>{t(`rows.${i}.a`)}</td>
              <td>{t(`rows.${i}.b`)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <figcaption className={styles.note}>{t('caption')}</figcaption>
    </figure>
  );
}
