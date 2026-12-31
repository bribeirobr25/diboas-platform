/**
 * ToolPage — generic page shell for /tools/* routes.
 *
 * Server component. Composes:
 *   - localized hero (kicker + headline + subtitle)
 *   - the per-tool calculator (passed as children, client component)
 *   - optional vignette block (per §6C.3 — retirement etc.)
 *   - lesson cross-link
 *   - one row to the previous and next calculator (docs #456, LUX-11)
 *
 * Each tool's page.tsx (~30 LoC target) provides only the calculator child
 * + the pre-resolved page-namespace messages; this wrapper resolves all
 * surrounding copy via TOOL_DESCRIPTORS[toolKey].i18nNamespace.
 *
 * The page clears the fixed header itself (the strip that did it is gone, LUX-10).
 */

import type { SupportedLocale } from '@diboas/i18n/server';
import { LocaleLink } from '@/components/UI/LocaleLink';
import { PairedNav, type PairedNavLink } from '@/components/UI/PairedNav';
import { loadPageNamespaces } from '@/lib/i18n/pageNamespaceLoader';
import { TOOL_DESCRIPTORS, toolNeighbours, type ToolKey } from '@/lib/tools';
import styles from './ToolPage.module.css';

/** The first and last calculators link here on the side without a neighbour: the list itself, not the hero above it. */
const CALCULATORS_LIST = '/tools?view=calculators#calculators';

interface ToolPageProps {
  toolKey: ToolKey;
  locale: SupportedLocale;
  /** Pre-resolved page-namespace messages (server-side loaded). */
  pageMessages: Record<string, string>;
  children: React.ReactNode;
  /**
   * The shared tools disclaimer speaks of projections, APY and US-dollar scenarios. A calculator with none of those
   * (Payment Paths, plan L29 §4) shows only its own disclaimer instead.
   */
  sharedDisclaimer?: boolean;
}

export async function ToolPage({
  toolKey,
  locale,
  pageMessages,
  children,
  sharedDisclaimer = true,
}: ToolPageProps) {
  const namespace = TOOL_DESCRIPTORS[toolKey].i18nNamespace;
  const get = (k: string, fallback = ''): string => pageMessages[k] ?? fallback;

  // The neighbours' names are read here, on the server: they are not added to the page's own messages, which go to the
  // browser.
  const { previous, next } = toolNeighbours(toolKey);
  const neighbours = [previous, next].filter((k): k is ToolKey => k !== undefined);
  const names = await loadPageNamespaces(
    locale,
    neighbours.map((k) => TOOL_DESCRIPTORS[k].i18nNamespace)
  );
  const toNeighbour = (key: ToolKey | undefined, label: string): PairedNavLink =>
    key
      ? {
          href: `/tools/${TOOL_DESCRIPTORS[key].slug}`,
          label,
          title: names[`${TOOL_DESCRIPTORS[key].i18nNamespace}.landing.cardTitle`],
        }
      : { href: CALCULATORS_LIST, label: get('tools-shared.nav.all') };

  const lessonHref = get(`${namespace}.lessonLink.href`, '/learn/compound-interest');
  const vignetteSubtitle = get(`${namespace}.vignette.subtitle`);

  return (
    // A1 (2026-05-23): use <article> not <main>. The parent (landing) layout
    // already provides <main id="main-content">, and HTML5 only permits one
    // <main> per document. Was producing a WCAG 1.3.1 structural violation
    // on every /tools/* route.
    <article className={styles.page} data-tool={toolKey}>
      <header className={styles.hero}>
        <p className={styles.kicker}>{get(`${namespace}.hero.kicker`)}</p>
        <h1 className={styles.headline}>{get(`${namespace}.hero.headline`)}</h1>
        <p className={styles.subtitle}>{get(`${namespace}.hero.subtitle`)}</p>
      </header>

      <section className={styles.calculatorSection}>{children}</section>

      {vignetteSubtitle && (
        <aside className={styles.vignette} aria-label="Tool framing">
          <p className={styles.vignetteSubtitle}>{vignetteSubtitle}</p>
        </aside>
      )}

      {sharedDisclaimer ? (
        <p className={styles.disclaimer}>{get('tools-shared.disclaimer')}</p>
      ) : null}
      {/* Per-tool disclaimer (C5/C30/etc. dispositions). Renders only when the
          tool's namespace defines a `disclaimer` key. Per
          TOOLS_41_DEFECTS_FIX_PLAN.md §6, 2026-05-26. */}
      {get(`${namespace}.disclaimer`) && (
        <p className={styles.disclaimer}>{get(`${namespace}.disclaimer`)}</p>
      )}
      {/* EU IFR 2015/751 interchange-cap disclosure (Card Fees, es/de only).
          Crosswalk §3.5/§5.2 — renders only where the locale defines the key,
          so en/pt-BR (no EU IFR obligation) render nothing. */}
      {get(`${namespace}.disclaimers.euIfrCap`) && (
        <p className={styles.disclaimer}>{get(`${namespace}.disclaimers.euIfrCap`)}</p>
      )}

      <aside className={styles.lessonCallout} aria-label={get(`${namespace}.lessonLink.label`)}>
        <span className={styles.lessonCalloutLabel}>{get(`${namespace}.lessonLink.label`)}</span>
        <LocaleLink href={lessonHref} className={styles.lessonCalloutLink}>
          {get(`${namespace}.lessonLink.linkText`)}
        </LocaleLink>
      </aside>

      <PairedNav
        label={get('tools-shared.nav.label')}
        left={toNeighbour(previous, get('tools-shared.nav.previous'))}
        right={toNeighbour(next, get('tools-shared.nav.next'))}
      />
    </article>
  );
}
