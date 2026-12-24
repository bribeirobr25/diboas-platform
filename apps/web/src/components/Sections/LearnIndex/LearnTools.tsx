'use client';

import { useTranslation } from '@diboas/i18n/client';
import { LocaleLink } from '@/components/UI/LocaleLink';
import { LucideIcon, ArrowRight } from '@/components/UI/LucideIcon';
import { ROUTES } from '@/config/routes';
import styles from './LearnIndex.module.css';

const TOOLS = [
  { key: 'goal', href: '/tools/goal-savings' },
  { key: 'compound', href: '/tools/compound-interest' },
  { key: 'jobs', href: '/tools/money-jobs' },
] as const;

/** Three tools the conversations use, and the way to all of them. Links only: no figures here. */
export function LearnTools() {
  const intl = useTranslation();
  const t = (key: string) => intl.formatMessage({ id: `learn.redesign.tools.${key}` });

  return (
    <section id="tools" aria-labelledby="tools-title" className={styles.section}>
      <h2 id="tools-title" className={styles.sectionTitle}>
        {t('title')}
      </h2>
      <p className={styles.sectionIntro}>{t('intro')}</p>
      <ul className={styles.tools}>
        {TOOLS.map(({ key, href }) => (
          <li key={key} className={styles.toolItem}>
            <LocaleLink href={href} className={styles.toolCard} prefetch={false}>
              <h3 className={styles.toolTitle}>
                {t(`${key}.title`)} <LucideIcon icon={ArrowRight} size="xs" />
              </h3>
              <span className={styles.toolBody}>{t(`${key}.body`)}</span>
            </LocaleLink>
          </li>
        ))}
      </ul>
      <LocaleLink href={ROUTES.TOOLS} className={styles.allTools} prefetch={false}>
        {t('all')} <LucideIcon icon={ArrowRight} size="xs" />
      </LocaleLink>
    </section>
  );
}
