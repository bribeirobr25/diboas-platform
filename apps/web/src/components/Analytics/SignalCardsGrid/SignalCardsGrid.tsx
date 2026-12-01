import type { SignalGroup } from '@/lib/analytics-sdk/types';
import { SignalCard } from '../SignalCard';
import styles from './SignalCardsGrid.module.css';

interface SignalCardsGridProps {
  groups: SignalGroup[];
  /** The approved "Unavailable" word, passed to every row (see SignalCard). */
  unavailableLabel: string;
  className?: string;
}

export function SignalCardsGrid({ groups, unavailableLabel, className }: SignalCardsGridProps) {
  return (
    <div className={`${styles.table} ${className ?? ''}`}>
      {groups.map((g) => (
        <SignalCard key={g.id} data={g} unavailableLabel={unavailableLabel} />
      ))}
    </div>
  );
}
