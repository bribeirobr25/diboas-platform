/** The stories shown on the Learn page, in order. Their card texts are `learn.stories.<id>.*`. */
import { ROUTES } from '@/config/routes';

export const STORY_CARDS = [
  { id: 'monetary-reforms', href: ROUTES.LEARN_MONETARY_REFORMS },
] as const;
