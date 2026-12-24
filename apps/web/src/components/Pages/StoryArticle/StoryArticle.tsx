import { LocaleLink } from '@/components/UI/LocaleLink';
import { ArrowLeft, LucideIcon } from '@/components/UI/LucideIcon';
import { ROUTES } from '@/config/routes';
import { citedPlaces, needText, storyParagraphs } from '@/lib/stories/citations';
import type { Story, StoryBlock, StoryFigureId } from '@/lib/stories/types';
import { StorySources } from './StorySources';
import { StoryText } from './StoryText';
import { ThreeChanges } from './figures/ThreeChanges';
import styles from './StoryArticle.module.css';

interface StoryArticleProps {
  story: Story;
  /** The flattened `stories` catalogue of the page's language. */
  messages: Record<string, string>;
  locale: string;
}

const FIGURES: Record<StoryFigureId, (props: { t: (key: string) => string }) => React.JSX.Element> =
  {
    'three-changes': ThreeChanges,
  };

/** "2001–02" stays on one line (word joiners around the dash). */
const keepYears = (title: string) => title.replace(/(\d)–(\d)/g, '$1\u2060–\u2060$2');

function BackToLearn({ label }: { label: string }) {
  return (
    <LocaleLink href={ROUTES.LEARN} className={styles.back} prefetch={false}>
      <LucideIcon icon={ArrowLeft} size="xs" />
      {label}
    </LocaleLink>
  );
}

/** One Learn story: title, blocks in the registry's order, sources. A server component without state. */
export function StoryArticle({ story, messages, locale }: StoryArticleProps) {
  const t = (key: string) => needText(messages, `${story.messages}.${key}`);
  const ui = (key: string) => needText(messages, `stories.ui.${key}`);
  const paragraphs = storyParagraphs(story, messages);
  const text = (value: string, place: string) => (
    <StoryText text={value} place={place} story={story} sourceName={ui('sourceName')} />
  );

  const renderBlock = (block: StoryBlock) => {
    switch (block.kind) {
      case 'section':
        return (
          <section key={block.id} aria-labelledby={`${block.id}-title`} className={styles.section}>
            <h2 id={`${block.id}-title`} className={styles.heading}>
              {keepYears(t(`sections.${block.id}.title`))}
            </h2>
            {paragraphs
              .filter((p) => p.section === block.id)
              .map((p) => (
                <p key={p.place} className={styles.body}>
                  {text(p.text, p.place)}
                </p>
              ))}
          </section>
        );
      case 'figure': {
        const Figure = FIGURES[block.id];
        return <Figure key={block.id} t={(key) => t(`figures.${block.id}.${key}`)} />;
      }
      case 'nextStep':
        return (
          <section key="next-step" aria-labelledby="next-step-title" className={styles.nextStep}>
            <h2 id="next-step-title" className={styles.smallHeading}>
              {t('nextStep.title')}
            </h2>
            <p className={styles.note}>{text(t('nextStep.body'), 'next-step')}</p>
          </section>
        );
      case 'details':
        return (
          <details key="details" className={styles.details}>
            <summary className={styles.summary}>{t('details.title')}</summary>
            <p className={styles.note}>{text(t('details.body'), 'details')}</p>
          </details>
        );
    }
  };

  return (
    <article className={styles.article}>
      <header className={styles.header}>
        <BackToLearn label={ui('back')} />
        <p className={styles.meta}>
          <span className={styles.category}>{t('category')}</span>
          <span>{t('format')}</span>
        </p>
        <h1 className={styles.title}>{t('title')}</h1>
        <p className={styles.subtitle}>{t('subtitle')}</p>
      </header>
      {story.blocks.map(renderBlock)}
      <StorySources
        story={story}
        places={citedPlaces(story, messages)}
        t={t}
        ui={ui}
        locale={locale}
      />
      <BackToLearn label={ui('back')} />
    </article>
  );
}
