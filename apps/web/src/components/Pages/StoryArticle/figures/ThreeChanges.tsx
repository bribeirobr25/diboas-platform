import styles from '../StoryArticle.module.css';

interface ThreeCardsProps {
  id: 'three-changes' | 'three-cases';
  t: (key: string) => string;
}

/** Three equal cards, in the order of the story. No arrows: the cases are examples, not steps or a ranking. */
function ThreeCards({ id, t }: ThreeCardsProps) {
  const title = `${id}-title`;
  return (
    <figure aria-labelledby={title} className={styles.figure}>
      <p id={title} className={styles.figureTitle}>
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

type FigureProps = Pick<ThreeCardsProps, 't'>;
export const ThreeChanges = ({ t }: FigureProps) => <ThreeCards id="three-changes" t={t} />;
export const ThreeCases = ({ t }: FigureProps) => <ThreeCards id="three-cases" t={t} />;
