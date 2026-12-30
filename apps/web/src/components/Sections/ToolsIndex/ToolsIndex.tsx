/**
 * ToolsIndex — purpose-grouped landing for /tools (per Q9 Option B).
 *
 * Renders 4 sections (grow / protect / target / business) keyed by user
 * intent rather than tier. Sections with no shipped tools yet are simply
 * not rendered. v1 ships Tier-1 cards; 6D adds protect/target tools, 6E
 * adds business tools.
 *
 * Docs #427 (2026-12-24): three views under the hero, as links. Overview: the free workbook, then every group.
 * Calculators: the audience filter and the groups. Free resources: the workbook alone. The calculators do not change.
 */

import { LocaleLink } from '@/components/UI/LocaleLink';
import { CinematicHeroFactory } from '@/components/Sections/CinematicHero';
import {
  Palmtree,
  ShieldCheck,
  PiggyBank,
  LineChart,
  AlertTriangle,
  Globe,
  Target,
  CreditCard,
  Wallet,
  History,
  Briefcase,
  ArrowLeftRight,
} from '@/components/UI/LucideIcon';
import {
  TOOL_DESCRIPTORS,
  TOOL_SECTION_ORDER,
  visibleTools,
  type ToolKey,
  type ToolSectionKey,
} from '@/lib/tools';
import { ToolsResources, type ToolsResourcesCopy } from './ToolsResources';
import styles from './ToolsIndex.module.css';

/** `?view=` values; no value is the Overview. */
export const TOOLS_VIEWS = ['calculators', 'resources'] as const;
export type ToolsView = (typeof TOOLS_VIEWS)[number] | 'overview';

interface ToolsIndexProps {
  locale: string;
  /** Set of tool keys that should appear in the landing (allows progressive rollout). */
  shippedTools: ReadonlyArray<ToolKey>;
  view: ToolsView;
  /** Optional `?for=business` filter; when 'business', only the business section renders. */
  audienceFilter?: 'business' | null;
  /** Pre-resolved i18n strings — server component receives flat key/value map. */
  copy: {
    heroKicker: string;
    heroHeadline: string;
    heroSubtitle: string;
    sections: Record<ToolSectionKey, { title: string; question: string; count: string }>;
    /** Per-tool card copy keyed by ToolKey. */
    cards: Partial<Record<ToolKey, { title: string; tagline: string }>>;
    /** Filter chip labels (Phase 6E.tools-page-integration). */
    filterChip: { all: string; business: string; ariaLabel: string };
    views: Record<ToolsView, string> & { name: string };
    /** The real number of calculators, already in words ("11 calculators"). */
    totalCount: string;
    resources: ToolsResourcesCopy;
  };
}

const ICON_MAP = {
  compound: LineChart,
  retirement: Palmtree,
  emergency: ShieldCheck,
  goal: PiggyBank,
  inflation: AlertTriangle,
  timeToTarget: Target,
  currencyDepreciation: Globe,
  cardFees: CreditCard,
  idleCash: Wallet,
  assetHistory: History,
  briefcase: Briefcase,
  paymentPaths: ArrowLeftRight,
} as const;

const VIEW_LINKS: ReadonlyArray<{ view: ToolsView; href: string }> = [
  { view: 'overview', href: '/tools' },
  { view: 'calculators', href: '/tools?view=calculators' },
  { view: 'resources', href: '/tools?view=resources' },
];

export function ToolsIndex({ shippedTools, view, audienceFilter, copy }: ToolsIndexProps) {
  // The same list the page's structured data names (docs #491 SD-02).
  const shownTools = visibleTools(shippedTools, view, audienceFilter ?? null);
  const visibleSections = TOOL_SECTION_ORDER.filter((section) =>
    shownTools.some((key) => TOOL_DESCRIPTORS[key].section === section)
  );

  const hasBusinessTools = shippedTools.some((key) => TOOL_DESCRIPTORS[key].section === 'business');

  return (
    // <article>: the landing layout already gives the page its one <main>.
    <article className={styles.page}>
      <CinematicHeroFactory
        scene="particles"
        theme="lighter"
        align="center"
        sectionId="hero-tools"
        eyebrow={copy.heroKicker}
        headline={copy.heroHeadline}
        subheadline={copy.heroSubtitle}
        priority
      />

      {/* The hero is full-bleed; the rest of the page stays in a centred,
          width-capped column (the hero owns its own internal container). */}
      <div className={styles.body}>
        <nav className={styles.views} aria-label={copy.views.name}>
          {VIEW_LINKS.map((link) => (
            <LocaleLink
              key={link.view}
              href={link.href}
              className={styles.view}
              prefetch={false}
              scroll={false}
              aria-current={link.view === view ? 'page' : undefined}
            >
              {copy.views[link.view]}
            </LocaleLink>
          ))}
        </nav>

        {view !== 'calculators' ? (
          <ToolsResources copy={copy.resources} compact={view === 'overview'} />
        ) : null}

        {view === 'calculators' ? (
          // `#calculators`: where the calculator pages' row leads when a side has no neighbour (docs #456, LUX-11): the
          // start of the calculators, filter and count included, below the header.
          <div id="calculators" className={styles.calculatorsStart}>
            {view === 'calculators' && hasBusinessTools ? (
              <nav className={styles.filterChips} aria-label={copy.filterChip.ariaLabel}>
                <LocaleLink
                  href="/tools?view=calculators"
                  className={audienceFilter === null ? styles.filterChipActive : styles.filterChip}
                  prefetch={false}
                  scroll={false}
                  aria-current={audienceFilter === null ? 'page' : undefined}
                >
                  {copy.filterChip.all}
                </LocaleLink>
                <LocaleLink
                  href="/tools?for=business"
                  className={
                    audienceFilter === 'business' ? styles.filterChipActive : styles.filterChip
                  }
                  prefetch={false}
                  scroll={false}
                  aria-current={audienceFilter === 'business' ? 'page' : undefined}
                >
                  {copy.filterChip.business}
                </LocaleLink>
              </nav>
            ) : null}

            {view === 'calculators' && audienceFilter === null ? (
              <p className={styles.totalCount}>{copy.totalCount}</p>
            ) : null}
          </div>
        ) : null}

        {/* A16/O-2: `data-section-id` makes the tool-card area observable by the
            global ScrollDepthTracker (landing layout), which emits
            `section_viewed` — uniform with every other section impression. */}
        {view !== 'resources' ? (
          <div className={styles.sections} data-section-id="tool_cards">
            {visibleSections.map((section) => {
              const sectionTools = shownTools.filter(
                (key) => TOOL_DESCRIPTORS[key].section === section
              );
              if (sectionTools.length === 0) return null;
              return (
                <section key={section} className={styles.section} data-section={section}>
                  {/* UX-15: real count beside the title; per-section tint rides the
                      data-section attribute in the module CSS (category-level only —
                      cards within a section stay identical, per the veto-row rules). */}
                  <div className={styles.sectionHeader}>
                    <h2 className={styles.sectionTitle}>{copy.sections[section].title}</h2>
                    <span className={styles.sectionCount}>{copy.sections[section].count}</span>
                  </div>
                  <p className={styles.sectionQuestion}>{copy.sections[section].question}</p>
                  <div className={styles.cardGrid}>
                    {sectionTools.map((toolKey) => {
                      const card = copy.cards[toolKey];
                      if (!card) return null;
                      const descriptor = TOOL_DESCRIPTORS[toolKey];
                      const Icon = ICON_MAP[descriptor.icon];
                      return (
                        <LocaleLink
                          key={toolKey}
                          href={`/tools/${descriptor.slug}`}
                          className={styles.card}
                          prefetch={false}
                        >
                          <span className={styles.cardIcon}>
                            <Icon size={28} strokeWidth={2} />
                          </span>
                          <span className={styles.cardTitle}>{card.title}</span>
                          <span className={styles.cardTagline}>{card.tagline}</span>
                        </LocaleLink>
                      );
                    })}
                  </div>
                </section>
              );
            })}
          </div>
        ) : null}
      </div>
    </article>
  );
}
