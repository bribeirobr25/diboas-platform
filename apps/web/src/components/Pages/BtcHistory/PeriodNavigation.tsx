'use client';
/** Period buttons in the toolbar: anchors into the one chronological sequence. */
import { PERIODS, periodForIndex } from '@/lib/btc-history/periods';
import type { BtcText, StoryView } from './useBtcText';

interface PeriodNavigationProps {
  stories: readonly StoryView[];
  index: number;
  text: BtcText;
  onJump: (to: number) => void;
}

export function PeriodNavigation({ stories, index, text, onJump }: PeriodNavigationProps) {
  const active = periodForIndex(stories, index);
  return (
    <nav className="period-navigation" aria-label={text.t('toolbar.periods')}>
      {PERIODS.map((p) => (
        <button
          key={p.id}
          aria-current={active.id === p.id ? 'true' : undefined}
          onClick={() => onJump(stories.findIndex((s) => s.id === p.eventId))}
        >
          {p.label ?? text.t('toolbar.future')}
        </button>
      ))}
    </nav>
  );
}
