/**
 * No 'use client' here: the Learn stories render this line on the server and hand it their translator, a function,
 * which a client component cannot receive (plan L25 PR 4c, caught on the production build; storyArticle.test.tsx).
 */
import { ArrowUpRight, LucideIcon } from '@/components/UI/LucideIcon';
import { LICENCE_LABELS } from '@/lib/timelines/licences';

type Translate = (key: string) => string;

/**
 * The line itself, shared by the timelines and the Learn stories: an AI picture's "AI generated", or credit · licence ·
 * Original source. `t` takes whole keys (`story-timeline.ui.*`).
 */
type CreditLineProps = { t: Translate; className?: string } & (
  | { ai: true }
  | {
      ai?: false;
      credit: string;
      creditLanguage?: string;
      licence: string;
      licenceUrl?: string;
      source: string;
    }
);

export function CreditLine(props: CreditLineProps) {
  const { t, className } = props;
  // An AI picture says so by its kind, never because a field is missing (audit of plan L25).
  if (props.ai) return <span className={className}>{t('story-timeline.ui.aiGenerated')}</span>;
  const { credit, creditLanguage, licence, licenceUrl, source } = props;
  const arrow = <LucideIcon icon={ArrowUpRight} size="xs" />;
  // A rights statement in the reader's language, as Bitcoin History writes it; a licence's own name as it is.
  const label = LICENCE_LABELS[licence];
  const words = label ? t(`story-timeline.ui.${label}`) : licence.replace(/\.$/, '');
  return (
    <span className={className}>
      <span lang={creditLanguage}>{credit}</span> ·{' '}
      {licenceUrl ? (
        <a href={licenceUrl} target="_blank" rel="noopener noreferrer license">
          {words}
          {arrow}
        </a>
      ) : (
        words
      )}{' '}
      ·{' '}
      <a href={source} target="_blank" rel="noopener noreferrer">
        {t('story-timeline.ui.originalSource')}
        {arrow}
      </a>
    </span>
  );
}
