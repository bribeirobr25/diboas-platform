/** The free material on the Money Tools index: a short list with, today, one workbook (docs #427). */
import Image from 'next/image';
import { LocaleLink } from '@/components/UI/LocaleLink';
import { LucideIcon, ArrowRight } from '@/components/UI/LucideIcon';
import { WORKBOOK } from '@/lib/tools-resources/registry';
import styles from './ToolsResources.module.css';

export interface ToolsResourcesCopy {
  title: string;
  intro: string;
  cover: string;
  coverAlt: string;
  kind: string;
  name: string;
  about: string;
  badge: string;
  open: string;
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
        <li className={styles.card}>
          <Image
            src={copy.cover}
            alt={copy.coverAlt}
            width={720}
            height={1020}
            sizes="(min-width: 768px) 160px, 96px"
            className={styles.cover}
          />
          <div className={styles.text}>
            <p className={styles.kind}>{copy.kind}</p>
            <h3 className={styles.name}>{copy.name}</h3>
            <p className={styles.badge}>{copy.badge}</p>
          </div>
          <div className={styles.more}>
            <p className={styles.about}>{copy.about}</p>
            <LocaleLink href={WORKBOOK.path} className={styles.open} prefetch={false}>
              {copy.open} <LucideIcon icon={ArrowRight} size="xs" />
            </LocaleLink>
          </div>
        </li>
      </ul>
    </section>
  );
}
