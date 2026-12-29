'use client';
import { useEffect, useRef, type ReactNode } from 'react';
import styles from './Disclosure.module.css';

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
      const target = document.getElementById(decodeURIComponent(location.hash.slice(1)));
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
