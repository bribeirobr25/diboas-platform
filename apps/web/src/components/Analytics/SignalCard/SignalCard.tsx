'use client';

import { MARKET_EVENTS } from '@/lib/market/constants';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { SignalGroup } from '@/lib/analytics-sdk/types';
import { isSignalGroupUnavailable } from '@/lib/market/presentationState';
import styles from './SignalCard.module.css';

interface SignalCardProps {
  data: SignalGroup;
  /** The approved "Unavailable" word in the page locale (catalogue
   *  `dashboard.freshness.UNAVAILABLE`), shown on a group with nothing evaluated. */
  unavailableLabel: string;
  /** Finished content shown under a signal's sentence, by signal id (the ETF bars). */
  signalContent?: Record<string, ReactNode>;
  className?: string;
}

/** Editorial signal row (02-editorial-motion), view-voice wave (2026-08-14,
 *  founder feedback): a native `<details>`. Closed, it shows the points, the group's name, the
 *  copper bar and the group's one-line summary (docs #368: visible, not behind the fold); open, it
 *  adds each measure. Native disclosure: server-renderable, keyboard and screen-reader semantics for
 *  free, no JS required to toggle. The bar's scroll-in animation respects prefers-reduced-motion.
 *
 *  Unavailable group (2026-10-19): when nothing in the group was evaluated the
 *  row keeps its "0/2" but shows the "Unavailable" word where the bar was, in a
 *  neutral colour, so it never reads as a weak score. The summary
 *  line, worded per cause by the generator (pause, warm-up, missing week), says why. */
export function SignalCard({ data, unavailableLabel, signalContent, className }: SignalCardProps) {
  const unavailable = isSignalGroupUnavailable(data);
  // Bars belong in sight: the row that carries them starts open (docs #368).
  const startsOpen = Boolean(data.signals?.some((sig) => signalContent?.[sig.id]));
  const pct = data.max_points > 0 ? Math.round((data.points_awarded / data.max_points) * 100) : 0;
  const [width, setWidth] = useState(pct);
  const ref = useRef<HTMLSpanElement>(null);
  const ran = useRef(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const reduce =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    // An unavailable row has no bar to animate. R-9 (5.631): without
    // IntersectionObserver the constructor throws and the section's error
    // boundary would replace the whole block; the final width is already
    // rendered, so skip the animation exactly as reduced motion does.
    if (reduce || unavailable || typeof IntersectionObserver === 'undefined') return;
    let outerRaf = 0;
    let innerRaf = 0;
    const io = new IntersectionObserver(
      (entries) => {
        if (!entries[0]?.isIntersecting || ran.current) return;
        ran.current = true;
        io.disconnect();
        setWidth(0);
        outerRaf = requestAnimationFrame(() => {
          innerRaf = requestAnimationFrame(() => setWidth(pct));
        });
      },
      { threshold: 0.3 }
    );
    io.observe(el);
    // RC: cancel both queued frames on unmount so the deferred setWidth never
    // fires on an unmounted row.
    return () => {
      io.disconnect();
      if (outerRaf) cancelAnimationFrame(outerRaf);
      if (innerRaf) cancelAnimationFrame(innerRaf);
    };
  }, [pct, unavailable]);

  return (
    <details
      className={`${styles.row} ${className ?? ''}`}
      data-status={unavailable ? 'UNAVAILABLE' : data.status}
      data-market-event={MARKET_EVENTS.SIGNAL_GROUP_OPENED}
      data-market-value={data.id}
      open={startsOpen || undefined}
      data-market-starts-open={startsOpen || undefined}
    >
      {/* Spec note: <summary> permits phrasing content and headings: every other
          child is a <span> (display set in CSS), never a <div>. */}
      <summary className={styles.rowSummary}>
        <span ref={ref} className={styles.rowHead}>
          {/* Unavailable: "0/2" stays in the accessible name (WCAG 2.5.3, the
              name contains the visible label) and is never alone in it: the
              Unavailable word and the summary line follow it. */}
          <span className={styles.value}>
            {data.points_awarded}
            <span className={styles.valueMax}>/{data.max_points}</span>
          </span>
          <span className={styles.body}>
            <h3 className={styles.name}>{data.title}</h3>
            {unavailable ? (
              <span className={styles.unavailable}>{unavailableLabel}</span>
            ) : (
              <span className={styles.bar}>
                <span className={styles.barFill} style={{ width: `${width}%` }} />
              </span>
            )}
            <span className={styles.desc}>{data.summary}</span>
          </span>
          <span className={styles.chevron} aria-hidden="true" />
        </span>
      </summary>
      <div className={styles.detailBody}>
        {data.signals && data.signals.length > 0 ? (
          <ul className={styles.signalList}>
            {data.signals.map((sig) => (
              <li key={sig.id} className={styles.signalItem} data-state={sig.state}>
                <span className={styles.signalTitle}>{sig.title}</span>
                <p className={styles.signalSummary}>{sig.summary}</p>
                {signalContent?.[sig.id] ?? null}
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </details>
  );
}
