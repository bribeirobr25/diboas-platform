import { Fragment } from 'react';
import { LocaleLink } from '@/components/UI/LocaleLink';
import { ArrowLeft, LucideIcon } from '@/components/UI/LucideIcon';
import { PairedNav } from '@/components/UI/PairedNav';
import { ROUTES } from '@/config/routes';
import { citedPlaces, needText, storyParagraphs } from '@/lib/stories/citations';
import { STORIES } from '@/lib/stories/registry';
import type { Story, StoryBlock, StoryFigureId, StoryPhotoData } from '@/lib/stories/types';
import { StoryPhoto } from './StoryPhoto';
import { StorySources } from './StorySources';
import { StoryText } from './StoryText';
import { GrowingBalance } from './figures/GrowingBalance';
import { ThreeCases, ThreeChanges } from './figures/ThreeChanges';
import { BreadPrice } from './figures/BreadPrice';
import { CurrencyJobs } from './figures/CurrencyJobs';
import {
  ExchangeExample,
  TokenExample,
  TwoPromises,
  TwoServices,
  TwoSpeeds,
} from './figures/TwoExamples';
import { TokenPath } from './figures/TokenPath';
import { ChangingValue, FixedInterest } from './figures/ValueBars';
import styles from './StoryArticle.module.css';

interface StoryArticleProps {
  story: Story;
  /** The flattened `stories` and `learn` catalogues of the page's language. */
  messages: Record<string, string>;
  locale: string;
  /** The calculator of this story, ready to open; it stands where a block asks for it. */
  toolPanel?: React.ReactNode;
}

const FIGURES: Record<StoryFigureId, (props: { t: (key: string) => string }) => React.JSX.Element> =
  {
    'three-changes': ThreeChanges,
    'growing-balance': GrowingBalance,
    'changing-value': ChangingValue,
    'fixed-interest': FixedInterest,
    'bread-price': BreadPrice,
    'currency-jobs': CurrencyJobs,
    'exchange-example': ExchangeExample,
    'token-path': TokenPath,
    'token-example': TokenExample,
    'two-promises': TwoPromises,
    'two-services': TwoServices,
    'two-speeds': TwoSpeeds,
    'three-cases': ThreeCases,
  };

/** "2001–02" stays on one line (word joiners around the dash). */
const keepYears = (text: string) => text.replace(/(\d)–(\d)/g, '$1\u2060–\u2060$2');

function BackToLearn({ label }: { label: string }) {
  return (
    <LocaleLink href={ROUTES.LEARN} className={styles.back} prefetch={false}>
      <LucideIcon icon={ArrowLeft} size="xs" />
      {label}
    </LocaleLink>
  );
}

/** One Learn story: title, blocks in the registry's order, sources. A server component without state. */
export function StoryArticle({ story, messages, locale, toolPanel }: StoryArticleProps) {
  const t = (key: string) => needText(messages, `${story.messages}.${key}`);
  const ui = (key: string) => needText(messages, `stories.ui.${key}`);
  const backToLearn = needText(messages, 'learn.redesign.reading.backToLearn');
  const paragraphs = storyParagraphs(story, messages);
  const text = (value: string, place: string) => (
    <StoryText text={value} place={place} story={story} sourceName={ui('sourceName')} />
  );

  const renderFigure = (id: StoryFigureId) => {
    const Figure = FIGURES[id];
    return <Figure key={id} t={(key) => t(`figures.${id}.${key}`)} />;
  };

  const photosAt = (fits: (place: StoryPhotoData['place']) => boolean) =>
    (story.photos ?? [])
      .filter((photo) => fits(photo.place))
      .map((photo) => (
        <StoryPhoto key={photo.id} photo={photo} t={t} shared={(key) => needText(messages, key)} />
      ));
  const opening = photosAt((place) => place === 'opening');

  const renderBlock = (block: StoryBlock) => {
    switch (block.kind) {
      case 'section': {
        const body = paragraphs
          .filter((p) => p.section === block.id)
          .map((p, i) => (
            <Fragment key={p.place}>
              {block.heads?.includes(i) ? (
                <h3 className={styles.subheading}>{t(`sections.${block.id}.heads.${i}`)}</h3>
              ) : null}
              <p className={styles.body}>{text(p.text, p.place)}</p>
              {block.figure?.after === i ? renderFigure(block.figure.id) : null}
              {photosAt(
                (place) =>
                  typeof place === 'object' && place.section === block.id && place.after === i
              )}
            </Fragment>
          ));
        return (
          <section key={block.id} aria-labelledby={`${block.id}-title`} className={styles.section}>
            <h2 id={`${block.id}-title`} className={styles.heading}>
              {keepYears(t(`sections.${block.id}.title`))}
            </h2>
            {block.folded ? (
              <details className={styles.details}>
                <summary className={styles.summary}>{t(`sections.${block.id}.summary`)}</summary>
                <div className={styles.folded}>{body}</div>
              </details>
            ) : (
              body
            )}
            {block.note ? <p className={styles.note}>{t(`sections.${block.id}.note`)}</p> : null}
          </section>
        );
      }
      case 'figure':
        return renderFigure(block.id);
      case 'nextStep':
        return (
          <section key="next-step" aria-labelledby="next-step-title" className={styles.nextStep}>
            <h2 id="next-step-title" className={styles.smallHeading}>
              {t('nextStep.title')}
            </h2>
            <p className={styles.note}>{text(t('nextStep.body'), 'next-step')}</p>
            {block.tool ? toolPanel : null}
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

  const order = Object.values(STORIES) as readonly Story[];
  const at = order.findIndex((other) => other.id === story.id);
  const [before, after] = [order[at - 1], order[at + 1]];
  const all = { href: ROUTES.LEARN_STORIES, label: ui('allStories') };
  const beside = (other: Story, label: string) => ({
    href: other.path,
    label,
    title: needText(messages, `${other.messages}.title`),
  });

  const [first, ...rest] = story.blocks;
  const header = (
    <header className={styles.header}>
      <BackToLearn label={backToLearn} />
      <p className={styles.meta}>
        <span className={styles.category}>{t('category')}</span>
        <span>{t('format')}</span>
        {story.period ? <span>{keepYears(t('period'))}</span> : null}
      </p>
      <h1 className={styles.title}>{t('title')}</h1>
      <p className={styles.subtitle}>{t('subtitle')}</p>
    </header>
  );

  return (
    <article className={styles.article}>
      {opening.length > 0 ? (
        <div className={styles.opening}>
          {header}
          {renderBlock(first)}
          {opening}
        </div>
      ) : (
        <>
          {header}
          {photosAt((place) => place === 'lead')}
          {renderBlock(first)}
        </>
      )}
      {rest.map(renderBlock)}
      <StorySources
        story={story}
        places={citedPlaces(story, messages)}
        t={t}
        ui={ui}
        locale={locale}
      />
      <PairedNav
        label={ui('storyNav')}
        left={before ? beside(before, ui('previousStory')) : all}
        right={after ? beside(after, ui('nextStory')) : all}
      />
    </article>
  );
}
