/** The stories shown on the Learn page, in order. Their card texts are `learn.stories.<id>.*`. */
import { ROUTES } from '@/config/routes';
import type { StoryId } from './registry';

export const STORY_CARDS = [
  { id: 'monetary-reforms', href: ROUTES.LEARN_MONETARY_REFORMS },
  { id: 'franklin-compound-interest', href: ROUTES.LEARN_FRANKLIN },
  { id: 'growth-is-not-a-straight-line', href: ROUTES.LEARN_GROWTH },
] as const satisfies readonly { id: StoryId; href: string }[];
