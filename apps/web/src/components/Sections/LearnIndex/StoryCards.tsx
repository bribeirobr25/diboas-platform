'use client';

import { useTranslation } from '@diboas/i18n/client';
import { STORY_CARDS } from '@/lib/stories/cards';
import { StoryCard } from './StoryCard';

/**
 * The Learn stories' cards. Title and text are each story's own title and search description, copied into `learn` so
 * /learn does not load the stories; storyRegistration.test.ts keeps the copies equal.
 */
export function StoryCards() {
  const intl = useTranslation();
  return STORY_CARDS.map(({ id, href }) => {
    const t = (key: string) => intl.formatMessage({ id: `learn.stories.${id}.${key}` });
    return (
      <StoryCard
        key={id}
        href={href}
        kicker={t('kicker')}
        title={t('title')}
        body={t('body')}
        cta={t('cta')}
      />
    );
  });
}
