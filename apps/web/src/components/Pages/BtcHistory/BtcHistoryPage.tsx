'use client';
/**
 * "Bitcoin: The Human Story" (btc-history, ported by plan P18). The page root carries the scoped styles
 * (BtcHistory.module.css) and btc-history's own root classes; motion pauses for readers who prefer reduced motion and
 * on request.
 */
import { useEffect, useState, useSyncExternalStore } from 'react';
import { Timeline } from './Timeline';
import { useBtcText } from './useBtcText';
import styles from './BtcHistory.module.css';

const REDUCE = '(prefers-reduced-motion: reduce)';
const subscribeMotion = (onChange: () => void) => {
  try {
    const query = window.matchMedia(REDUCE);
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  } catch {
    return () => {};
  }
};
const reducedMotionNow = () => {
  try {
    return window.matchMedia(REDUCE).matches;
  } catch {
    return false;
  }
};
const SERVER_MOTION = () => false;

export function BtcHistoryPage() {
  const text = useBtcText();
  const reduced = useSyncExternalStore(subscribeMotion, reducedMotionNow, SERVER_MOTION);
  // The reader's own choice wins over the system setting once made.
  const [choice, setChoice] = useState<boolean | null>(null);
  const paused = choice ?? reduced;
  // Transitions stay off until the fragment has been applied after hydration, so a shared link does not animate in.
  const [booting, setBooting] = useState(true);
  useEffect(() => {
    let second = 0;
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(() => setBooting(false));
    });
    return () => {
      cancelAnimationFrame(first);
      cancelAnimationFrame(second);
    };
  }, []);
  return (
    <div className={`${styles.root} site timeline-only${paused || booting ? ' paused' : ''}`}>
      <h1 className="sr-only">{text.t('page.title')}</h1>
      <Timeline text={text} paused={paused} onToggleMotion={() => setChoice(!paused)} />
    </div>
  );
}
