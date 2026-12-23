import type { ReactNode } from 'react';
import type { SignalGroup } from '@/lib/analytics-sdk/types';
import { SignalCard } from '../SignalCard';
import styles from './SignalCardsGrid.module.css';

interface SignalCardsGridProps {
  groups: SignalGroup[];
  /** The approved "Unavailable" word, passed to every row (see SignalCard). */
  unavailableLabel: string;
  /** Passed to every row (see SignalCard). */
  signalContent?: Record<string, ReactNode>;
  openSignals?: readonly string[];
  className?: string;
}

export function SignalCardsGrid({
  groups,
  unavailableLabel,
  signalContent,
  openSignals,
  className,
}: SignalCardsGridProps) {
  return (
    <div className={`${styles.table} ${className ?? ''}`}>
      {groups.map((g) => (
        <SignalCard
          key={g.id}
          data={g}
          unavailableLabel={unavailableLabel}
          signalContent={signalContent}
          openSignals={openSignals}
        />
      ))}
    </div>
  );
}
