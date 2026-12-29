/** The stories shown on the Learn page, in order. Their card texts are `learn.stories.<id>.*`. */
import { ROUTES } from '@/config/routes';
import type { StoryId } from './registry';

export const STORY_CARDS = [
  { id: 'monetary-reforms', href: ROUTES.LEARN_MONETARY_REFORMS },
  { id: 'franklin-compound-interest', href: ROUTES.LEARN_FRANKLIN },
  { id: 'growth-is-not-a-straight-line', href: ROUTES.LEARN_GROWTH },
  { id: 'hyperinflation-history', href: ROUTES.LEARN_HYPERINFLATION_HISTORY },
  { id: 'germany-hyperinflation-1923', href: ROUTES.LEARN_GERMANY_1923 },
  { id: 'dollar-role-scenarios', href: ROUTES.LEARN_DOLLAR_ROLE },
  { id: 'stablecoins', href: ROUTES.LEARN_STABLECOINS },
  { id: 'phone-banking', href: ROUTES.LEARN_PHONE_BANKING },
] as const satisfies readonly { id: StoryId; href: string }[];
