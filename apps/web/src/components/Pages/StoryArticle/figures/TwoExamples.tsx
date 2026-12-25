import { cn } from '@diboas/ui';
import styles from '../StoryArticle.module.css';

interface TwoExamplesProps {
  id: 'exchange-example' | 'token-example';
  t: (key: string) => string;
}

/**
 * Two invented cases, three rows; storyContent.test.ts calculates every amount again in each language. A plain table: no
 * colour and no arrow says that one of the two cases is better or comes later. Each case has a line of its own above its
 * two amounts, so that words and amounts stay whole on a narrow phone with large text.
 */
function TwoExamples({ id, t }: TwoExamplesProps) {
  const title = `${id}-title`;
  return (
    <figure aria-labelledby={title} className={styles.figure}>
      <table className={cn(styles.table, styles.tableGroups)}>
        <caption>
          <span id={title} className={styles.figureTitle}>
            {t('title')}
          </span>{' '}
          <span className={styles.note}>{t('columns.what')}</span>
        </caption>
        <thead>
          <tr>
            <th scope="col">{t('columns.a')}</th>
            <th scope="col">{t('columns.b')}</th>
          </tr>
        </thead>
        {[0, 1, 2].map((i) => (
          <tbody key={i}>
            <tr>
              <th scope="rowgroup" colSpan={2}>
                {t(`rows.${i}.what`)}
              </th>
            </tr>
            <tr>
              <td>{t(`rows.${i}.a`)}</td>
              <td>{t(`rows.${i}.b`)}</td>
            </tr>
          </tbody>
        ))}
      </table>
      <figcaption className={styles.note}>{t('caption')}</figcaption>
    </figure>
  );
}

type FigureProps = Pick<TwoExamplesProps, 't'>;
export const ExchangeExample = ({ t }: FigureProps) => <TwoExamples id="exchange-example" t={t} />;
export const TokenExample = ({ t }: FigureProps) => <TwoExamples id="token-example" t={t} />;
