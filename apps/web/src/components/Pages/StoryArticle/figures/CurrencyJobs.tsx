import { ArrowLeftRight, FileText, Landmark, LucideIcon, Tag } from '@/components/UI/LucideIcon';
import styles from '../StoryArticle.module.css';

/** In the order of the texts: prices, payments, borrowing, official reserves. */
const ICONS = [Tag, ArrowLeftRight, FileText, Landmark];

/** Four equal cards. No arrows and no sizes: the jobs are neither steps nor a ranking. The icons only repeat the words. */
export function CurrencyJobs({ t }: { t: (key: string) => string }) {
  return (
    <figure aria-labelledby="currency-jobs-title" className={styles.figure}>
      <p id="currency-jobs-title" className={styles.figureTitle}>
        {t('title')}
      </p>
      {/* role="list": Safari drops the list from a list without markers. */}
      <ul role="list" className={styles.jobs}>
        {ICONS.map((icon, i) => (
          <li key={i} className={styles.job}>
            <LucideIcon icon={icon} size="lg" />
            {t(`items.${i}`)}
          </li>
        ))}
      </ul>
      <figcaption className={styles.note}>{t('caption')}</figcaption>
    </figure>
  );
}
