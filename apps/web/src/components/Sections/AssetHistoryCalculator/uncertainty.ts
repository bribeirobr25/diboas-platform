import type { AnchorConfidence } from '@/lib/market-data/types';

/** The note under an uncertain result. One single amount has no range, so its note must not speak of one. */
export function uncertaintyKey(confidence: AnchorConfidence, hasRange: boolean) {
  if (confidence === 'LOW') return hasRange ? 'output.uncertaintyLow' : 'output.uncertaintyLowOnce';
  if (confidence === 'MEDIUM')
    return hasRange ? 'output.uncertaintyMedium' : 'output.uncertaintyMediumOnce';
  return null;
}
