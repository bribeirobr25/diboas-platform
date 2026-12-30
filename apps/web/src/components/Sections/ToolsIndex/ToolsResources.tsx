/**
 * The free material on the Money Tools index (docs #427, #460): the first workbook as the featured card, then the
 * others in a plain card. Each link keeps the one visible label; its accessible name adds the resource's title, so two
 * links never share a name.
 */
import Image from 'next/image';
import { LocaleLink } from '@/components/UI/LocaleLink';
import { LucideIcon, ArrowRight } from '@/components/UI/LucideIcon';
import styles from './ToolsResources.module.css';

export interface ToolsResourceCardCopy {
  href: string;
  cover: string;
  coverAlt: string;
  kind: string;
  name: string;
  about: string;
  badge: string;
  open: string;
}

export interface ToolsResourcesCopy {
  title: string;
  intro: string;
  cards: ToolsResourceCardCopy[];
}

export function ToolsResources({ copy }: { copy: ToolsResourcesCopy }) {
  return (
    <section
      aria-labelledby="free-resources"
      className={styles.section}
      data-section-id="tool_resources"
    >
      <h2 id="free-resources" className={styles.title}>
        {copy.title}
      </h2>
      <p className={styles.intro}>{copy.intro}</p>
      <ul className={styles.list}>
        {copy.cards.map((card, index) => (
          <li
            key={card.href}
            className={index === 0 ? styles.card : `${styles.card} ${styles.cardPlain}`}
          >
            <Image
              src={card.cover}
              alt={card.coverAlt}
              width={720}
              height={1020}
              sizes="(min-width: 768px) 160px, 96px"
              className={styles.cover}
            />
            <div className={styles.text}>
              <p className={styles.kind}>{card.kind}</p>
              <h3 className={styles.name}>{card.name}</h3>
              <p className={styles.badge}>{card.badge}</p>
            </div>
            <div className={styles.more}>
              <p className={styles.about}>{card.about}</p>
              <LocaleLink
                href={card.href}
                className={styles.open}
                prefetch={false}
                aria-label={`${card.open}: ${card.name}`}
              >
                {card.open} <LucideIcon icon={ArrowRight} size="xs" />
              </LocaleLink>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
