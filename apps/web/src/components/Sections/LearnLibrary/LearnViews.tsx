'use client';
import { useTranslation } from '@diboas/i18n/client';
import { LocaleLink } from '@/components/UI/LocaleLink';
import { ROUTES } from '@/config/routes';
import styles from './LearnLibrary.module.css';

export type LearnView = 'overview' | 'conversations' | 'stories';

const VIEWS = [
  { id: 'overview', href: ROUTES.LEARN, text: 'nav.overview' },
  { id: 'conversations', href: ROUTES.LEARN_CONVERSATIONS, text: 'title.conversations' },
  { id: 'stories', href: ROUTES.LEARN_STORIES, text: 'title.stories' },
  { id: 'tools', href: ROUTES.TOOLS_CALCULATORS, text: 'title.tools' },
] as const;

/** The row that joins the start page, its two areas and the tools page. */
export function LearnViews({ view }: { view: LearnView }) {
  const intl = useTranslation();
  const t = (key: string) => intl.formatMessage({ id: `learn-library.${key}` });
  return (
    <nav className={styles.views} aria-label={t('nav.label')}>
      {VIEWS.map(({ id, href, text }) => (
        <LocaleLink
          key={id}
          href={href}
          prefetch={false}
          aria-current={id === view ? 'page' : undefined}
        >
          {t(text)}
        </LocaleLink>
      ))}
    </nav>
  );
}
