/**
 * The result of a calculator inside a talk or story (docs #415): cards that all look the same, so that no example wins,
 * and what they assume in plain sight.
 */
import type { ReactNode } from 'react';
import styles from './ToolExample.module.css';

export interface ExampleCard {
  id: string;
  label: string;
  value: string;
  note?: string;
}

interface ToolExampleProps {
  /** Above the cards. */
  lead: ReactNode;
  cards: readonly ExampleCard[];
  /** Below them: what the example assumes. */
  notes: readonly string[];
}

export function ToolExample({ lead, cards, notes }: ToolExampleProps) {
  return (
    <div className={styles.example}>
      {lead}
      {/* Only the figures are announced on a change, not every explanation below them. */}
      <div className={styles.cards} role="status">
        {cards.map((card) => (
          <div key={card.id} className={styles.card}>
            <p className={styles.label}>{card.label}</p>
            <p className={styles.value}>{card.value}</p>
            {card.note ? <p className={styles.note}>{card.note}</p> : null}
          </div>
        ))}
      </div>
      {notes.map((note) => (
        <p key={note} className={styles.note}>
          {note}
        </p>
      ))}
    </div>
  );
}

export function ExampleLead({ children }: { children: ReactNode }) {
  return <p className={styles.label}>{children}</p>;
}

export function ExampleNote({ children }: { children: ReactNode }) {
  return <p className={styles.note}>{children}</p>;
}
