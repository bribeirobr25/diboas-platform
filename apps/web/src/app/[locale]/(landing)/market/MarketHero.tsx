/**
 * The top of the three /market pages (docs #368, PR L): the page's own name, its line and the date
 * of the edition. One component, so the three pages cannot drift apart. The particle canvas and the
 * grain are decoration behind real, server-rendered text.
 */
import { MarketHeroCanvas } from '@/components/Market';
import { Container } from '@/components/UI/Container';
import { editionDate, splitPageName } from '@/lib/market/presentationState';
import styles from './page.module.css';

interface MarketHeroProps {
  title: string;
  line: string;
  /** The run's timestamp; no date is shown without a valid one. */
  updatedAt?: string;
  locale: string;
  /** The overview says the date before its opening line; a view says it after its subtitle. */
  dateFirst?: boolean;
}

export function MarketHero({ title, line, updatedAt, locale, dateFirst = false }: MarketHeroProps) {
  const name = splitPageName(title);
  const date = editionDate(updatedAt, locale);
  const dateLine = date ? (
    <p className={styles.heroDate}>
      <time dateTime={updatedAt?.slice(0, 10)}>{date}</time>
    </p>
  ) : null;
  return (
    <section className={styles.hero} id="market-top">
      <MarketHeroCanvas />
      <div className={styles.grain} aria-hidden="true" />
      <Container size="md">
        <div className={styles.heroInner}>
          <h1 className={styles.heroTitle} id="hero-market-title">
            {name.start} <em className={styles.heroTitleAccent}>{name.accent}</em>
          </h1>
          {dateFirst ? dateLine : null}
          <p className={styles.standfirst}>{line}</p>
          {dateFirst ? null : dateLine}
        </div>
      </Container>
    </section>
  );
}
