/**
 * The free material on the Money Tools index (docs #427, #460, #480, #458 to #462): the first workbook as the featured
 * card, the second and third in plain cards, then the "Challenges with Adelaide" as one group of compact items, so seven resources do
 * not push the calculators far down on a phone and the series name is said once. Each link keeps the one visible label;
 * its accessible name adds the resource's title, so no two links share a name.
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
  /** The challenges: the series name as the group's heading, one compact item each. */
  group?: { title: string; items: ToolsResourceCardCopy[] };
}

/** `compact`: on the Overview the challenges show as titles only, so the calculators stay near the top on a phone. */
export function ToolsResources({
  copy,
  compact = false,
}: {
  copy: ToolsResourcesCopy;
  compact?: boolean;
}) {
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
      {copy.group && copy.group.items.length > 0 ? (
        <section aria-labelledby="free-resources-challenges" className={styles.group}>
          <h3 id="free-resources-challenges" className={styles.groupTitle}>
            {copy.group.title}
          </h3>
          <ul className={compact ? styles.groupLinks : styles.groupList}>
            {copy.group.items.map((item) => (
              <li key={item.href} className={compact ? undefined : styles.item}>
                {compact ? null : (
                  // The title beside it is printed on the cover: an empty description avoids saying it twice.
                  <Image
                    src={item.cover}
                    alt=""
                    width={720}
                    height={1020}
                    sizes="64px"
                    className={styles.itemCover}
                  />
                )}
                <div className={styles.itemText}>
                  {/* The title is the link: its own name, unique, and no label that would be false for a challenge. */}
                  <h4 className={styles.itemName}>
                    <LocaleLink href={item.href} className={styles.itemLink} prefetch={false}>
                      {item.name} <LucideIcon icon={ArrowRight} size="xs" />
                    </LocaleLink>
                  </h4>
                  {compact ? null : (
                    <>
                      <p className={styles.itemAbout}>{item.about}</p>
                      <p className={styles.badge}>{item.badge}</p>
                    </>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </section>
  );
}
