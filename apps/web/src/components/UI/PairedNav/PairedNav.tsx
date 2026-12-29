import { LocaleLink } from '@/components/UI/LocaleLink';
import { ArrowLeft, ArrowRight, LucideIcon } from '@/components/UI/LucideIcon';
import styles from './PairedNav.module.css';

export interface PairedNavLink {
  href: string;
  /** Short, so that both fit in one row on the smallest phone. */
  label: string;
  /** Where it leads, for whoever hears the link without the page around it. */
  title?: string;
  onClick?: () => void;
}

/** One row at the end of a talk or a story: back on the left, on on the right (docs #456, LUX-04 and LUX-09). */
export function PairedNav({
  label,
  left,
  right,
}: {
  label: string;
  left: PairedNavLink;
  /** Left out when it would repeat the left link (an extra talk with no live partner, docs #465). */
  right?: PairedNavLink;
}) {
  const link = ({ href, label: text, title, onClick }: PairedNavLink, side: 'left' | 'right') => (
    <LocaleLink
      href={href}
      className={styles[side]}
      onClick={onClick}
      prefetch={false}
      // The visible label first, then where it leads (WCAG 2.5.3). A hidden span would be read with a stray space.
      aria-label={title ? `${text}: ${title}` : undefined}
    >
      {side === 'left' ? <LucideIcon icon={ArrowLeft} size="xs" /> : null}
      <span className={styles.label}>{text}</span>
      {side === 'right' ? <LucideIcon icon={ArrowRight} size="xs" /> : null}
    </LocaleLink>
  );
  return (
    <nav className={styles.nav} aria-label={label}>
      {link(left, 'left')}
      {right ? link(right, 'right') : null}
    </nav>
  );
}
