'use client';
import { useTranslation } from '@diboas/i18n/client';
import { LocaleLink } from '@/components/UI/LocaleLink';
import {
  ArrowRight,
  BookOpen,
  Calculator,
  LucideIcon,
  MessageCircle,
} from '@/components/UI/LucideIcon';
import { ROUTES } from '@/config/routes';
import type { LibraryEntry } from '@/lib/learn/find';
import styles from './LearnLibrary.module.css';

const FIRST = 3;
/** The tools the talks use; the other two areas begin with their first entries. */
const FIRST_TOOLS = ['goal-savings', 'compound-interest', 'money-jobs'];

/** The ids are public addresses (`/learn#stories`): links from other sites use them. */
const AREAS = [
  { id: 'conversations', kind: 'talk', icon: MessageCircle, href: ROUTES.LEARN_CONVERSATIONS },
  { id: 'stories', kind: 'story', icon: BookOpen, href: ROUTES.LEARN_STORIES },
  { id: 'tools', kind: 'tool', icon: Calculator, href: ROUTES.TOOLS_CALCULATORS },
] as const;

/** Three doors: what is behind each, how much, three entries and the way to all. */
export function LearnAreas({ entries }: { entries: readonly LibraryEntry[] }) {
  const intl = useTranslation();
  return (
    <div className={styles.areas}>
      {AREAS.map(({ id, kind, icon, href }) => {
        const t = (key: string) => intl.formatMessage({ id: `learn-library.${key}` });
        const all = entries.filter((entry) => entry.kind === kind);
        const first =
          kind === 'tool'
            ? FIRST_TOOLS.flatMap((tool) => all.find((entry) => entry.id === tool) ?? [])
            : all.slice(0, FIRST);
        return (
          <section
            key={id}
            id={id}
            className={`${styles.area} ${styles[id]}`}
            aria-labelledby={`${id}-title`}
          >
            <div className={styles.areaHead}>
              <LucideIcon icon={icon} size="lg" />
              <h2 id={`${id}-title`}>{t(`title.${id}`)}</h2>
              <span className={styles.count}>
                {intl.formatMessage({ id: `learn-library.count.${id}` }, { count: all.length })}
              </span>
            </div>
            <p className={styles.areaIntro}>{t(`intro.${id}`)}</p>
            <ul className={styles.first}>
              {first.map((entry) => (
                <li key={entry.id}>
                  <LocaleLink href={entry.href} prefetch={false}>
                    <h3>{entry.title}</h3>
                    <span>{entry.body}</span>
                  </LocaleLink>
                </li>
              ))}
            </ul>
            <LocaleLink href={href} className={styles.all} prefetch={false}>
              {t(`all.${id}`)} <LucideIcon icon={ArrowRight} size="xs" />
            </LocaleLink>
          </section>
        );
      })}
    </div>
  );
}
