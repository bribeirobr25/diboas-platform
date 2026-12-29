'use client';
import { useEffect, useRef, type ReactNode } from 'react';
import styles from './Disclosure.module.css';

/** The element an address points at; a malformed escape such as `#%` or `#100%` is read as it stands. */
function addressTarget(hash: string): HTMLElement | null {
  const raw = hash.slice(1);
  if (!raw) return null;
  let id = raw;
  try {
    id = decodeURIComponent(raw);
  } catch {
    // A truncated or hand-typed address must never break the page (robustness R-9).
  }
  return document.getElementById(id);
}

/**
 * A part of the page behind its own heading, closed at first. The browser's own `<details>`, so it opens without
 * scripts; all of it is printed. A link to something inside opens it: Chrome does that by itself, others need help.
 */
export function Disclosure({
  title,
  id,
  children,
}: {
  title: string;
  id: string;
  children: ReactNode;
}) {
  const box = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const openForAddress = () => {
      const target = addressTarget(location.hash);
      if (!target || !box.current || box.current.open || !box.current.contains(target)) return;
      box.current.open = true;
      target.scrollIntoView();
      target.focus({ preventScroll: true });
    };
    openForAddress();
    window.addEventListener('hashchange', openForAddress);
    return () => window.removeEventListener('hashchange', openForAddress);
  }, []);
  return (
    <details ref={box} className={styles.box}>
      <summary className={styles.summary}>
        <h2 id={id}>{title}</h2>
      </summary>
      <div className={styles.body}>{children}</div>
    </details>
  );
}
