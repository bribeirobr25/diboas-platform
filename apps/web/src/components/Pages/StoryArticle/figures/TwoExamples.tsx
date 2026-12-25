import { cn } from '@diboas/ui';
import styles from '../StoryArticle.module.css';

interface TwoExamplesProps {
  id: 'exchange-example' | 'token-example' | 'two-promises' | 'two-services' | 'two-speeds';
  rows?: number;
  /** Its cells hold sentences, which may wrap; an amount never does. */
  words?: boolean;
  t: (key: string) => string;
}

/**
 * Two cases side by side; storyContent.test.ts calculates every invented amount again in each language. A plain table: no
 * colour and no arrow says that one of the two cases is better or comes later. Each case has a line of its own above its
 * two amounts, so that words and amounts stay whole on a narrow phone with large text.
 */
function TwoExamples({ id, rows = 3, words, t }: TwoExamplesProps) {
  const title = `${id}-title`;
  return (
    <figure aria-labelledby={title} className={styles.figure}>
      <table className={cn(styles.table, styles.tableGroups, words && styles.tableWords)}>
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
        {Array.from({ length: rows }, (_, i) => (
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
export const TwoPromises = ({ t }: FigureProps) => (
  <TwoExamples id="two-promises" rows={2} words t={t} />
);
export const TwoServices = ({ t }: FigureProps) => <TwoExamples id="two-services" words t={t} />;
export const TwoSpeeds = ({ t }: FigureProps) => <TwoExamples id="two-speeds" words t={t} />;
