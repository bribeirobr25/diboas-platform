'use client';

import { useTranslation } from '@diboas/i18n/client';
import { LocaleLink } from '@/components/UI/LocaleLink';
import { LucideIcon, ArrowLeft } from '@/components/UI/LucideIcon';
import { ROUTES } from '@/config/routes';
import styles from './LessonThreeBeat.module.css';

/** The way back to Learn, at the top and at the end of every talk. */
export function AllTalksLink({ onClick }: { onClick: () => void }) {
  const intl = useTranslation();
  return (
    <LocaleLink href={ROUTES.LEARN} className={styles.allTalks} onClick={onClick} prefetch={false}>
      <LucideIcon icon={ArrowLeft} size="xs" />
      {intl.formatMessage({ id: 'learn.redesign.reading.back' })}
    </LocaleLink>
  );
}
