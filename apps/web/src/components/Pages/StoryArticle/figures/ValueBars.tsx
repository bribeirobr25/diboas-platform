import { cn } from '@diboas/ui';
import styles from '../StoryArticle.module.css';

/** Both diagrams share one scale from zero, so their bars can be compared honestly. */
export const VALUE_BARS = {
  'changing-value': [100, 80, 96],
  'fixed-interest': [100, 105, 110.25],
} as const;
const TOP = 120;

interface ValueBarsProps {
  id: keyof typeof VALUE_BARS;
  t: (key: string) => string;
}

/** Three values as bars. The words are a list; the bars only repeat them. Neutral colours: neither is a winner. */
function ValueBars({ id, t }: ValueBarsProps) {
  const title = `${id}-title`;
  return (
    <figure aria-labelledby={title} className={styles.figure}>
      <p id={title} className={styles.figureTitle}>
        {t('title')}
      </p>
      <p className={styles.baseline}>
        <span aria-hidden="true" className={styles.baselineSample} />
        {t('baselineLabel')}
      </p>
      {/* role="list": Safari drops the list from a list without markers. */}
      <ol role="list" className={styles.bars}>
        {VALUE_BARS[id].map((value, i) => (
          <li key={value} className={styles.bar}>
            <span className={styles.barWhen}>{t(`items.${i}.when`)}</span>{' '}
            <strong className={styles.barValue}>{t(`items.${i}.value`)}</strong>{' '}
            <span className={styles.barChange}>{i === 0 ? null : t(`items.${i}.change`)}</span>
            <svg
              aria-hidden="true"
              className={styles.barDrawing}
              viewBox={`0 0 100 ${TOP}`}
              preserveAspectRatio="none"
            >
              <rect
                x="20"
                y={TOP - value}
                width="60"
                height={value}
                className={i === 0 ? styles.barStart : styles.barLater}
              />
              <line
                x1="0"
                x2="100"
                y1={TOP - VALUE_BARS[id][0]}
                y2={TOP - VALUE_BARS[id][0]}
                className={styles.barLine}
              />
              {value > VALUE_BARS[id][0] ? (
                <line
                  x1="20"
                  x2="80"
                  y1={TOP - VALUE_BARS[id][0]}
                  y2={TOP - VALUE_BARS[id][0]}
                  className={cn(styles.barLine, styles.barLineOver)}
                />
              ) : null}
            </svg>
          </li>
        ))}
      </ol>
      {id === 'changing-value' ? <p className={styles.note}>{t('extra')}</p> : null}
      <figcaption className={styles.note}>{t('caption')}</figcaption>
    </figure>
  );
}

type FigureProps = Pick<ValueBarsProps, 't'>;
export const ChangingValue = ({ t }: FigureProps) => <ValueBars id="changing-value" t={t} />;
export const FixedInterest = ({ t }: FigureProps) => <ValueBars id="fixed-interest" t={t} />;
