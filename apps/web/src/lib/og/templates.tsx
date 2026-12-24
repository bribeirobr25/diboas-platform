/**
 * OG Image Templates
 * Design System: Consistent brand imagery for social sharing
 */

import { diBoasColors } from '@/lib/colors';
import { OGMonogram } from '@/app/api/og/_brand/monogram';

export type OGPageType =
  | 'default'
  | 'b2c'
  | 'b2b'
  | 'strategies'
  | 'about'
  | 'protocols'
  | 'help'
  | 'security'
  // Phase 6F.2 — Money Tools OG keys (one per tool URL + landing).
  // v1 reuses the teal-themed default body with tool-specific copy; bespoke
  // per-tool art is a CMO iteration tracked in PHASE_6_PLAN §6F.2.
  | 'tools'
  // Tool #11 (2026-07-11) — Money Jobs, the /tools entry point.
  | 'tools-money-jobs'
  | 'tools-compound-interest'
  | 'tools-retirement'
  | 'tools-emergency-fund'
  | 'tools-goal-savings'
  | 'tools-inflation-impact'
  | 'tools-time-to-target'
  | 'tools-currency-depreciation'
  | 'tools-card-fees'
  | 'tools-idle-cash'
  // Phase E (2026-05-16) — Asset history retrospective tool.
  | 'tools-asset-history'
  // Iteration 4 §3.5 — Adelaide Market (/market). Static OG via Path B
  // (NF1 round-3 lock). v1 reuses the teal-themed default body with brand
  // + title; dynamic OG with regime score is iter-4.5 / post-launch.
  | 'market'
  // M3 (Market Macro, 2026-08-12) — the per-view OG family: Bitcoin at
  // /market/bitcoin and the Macro Backdrop at /market/backdrop. Registered
  // at M3a (typing the registry's seoConfigKey honestly); the pages activate
  // at M3c. Same Path-B static pattern as 'market'.
  | 'market-bitcoin'
  | 'market-backdrop'
  // Learn redesign Phase 1 (2026-07-15) — shared OG for /learn + all talk
  // pages. Bespoke per-talk art from the generated asset system is a later
  // CMO iteration; one honest shared template beats seven defaults.
  | 'learn'
  // btc-history (plan P18, D-A11): /learn/bitcoin-history, "Bitcoin: The Human Story".
  | 'learn-bitcoin-history'
  // /learn/gold-history (docs #392)
  | 'learn-gold-history'
  // Learn stories (docs #387)
  | 'learn-monetary-reforms'
  | 'learn-franklin-compound-interest'
  | 'learn-growth-is-not-a-straight-line'
  | 'learn-germany-hyperinflation-1923';

interface OGTemplateConfig {
  title: string;
  subtitle?: string;
  badge?: string;
  theme: 'teal' | 'coral' | 'dark';
}

// Exported for the M3 copy gate (money-jobs kill-list test) — not a public API.
export const PAGE_CONFIGS: Record<OGPageType, OGTemplateConfig> = {
  default: {
    title: 'diBoaS',
    subtitle: 'Open access and fair opportunities for everyone',
    theme: 'teal',
  },
  b2c: {
    title: 'diBoaS',
    subtitle: 'Your Money. Your Future. One Platform.',
    badge: 'Personal Finance',
    theme: 'teal',
  },
  b2b: {
    title: 'diBoaS for Business',
    subtitle: 'Stop Overpaying. Start Earning.',
    badge: 'Business',
    theme: 'coral',
  },
  strategies: {
    title: 'Strategies',
    subtitle: '10 Strategies. Different Goals. Different Risk Levels.',
    badge: 'Strategies',
    theme: 'teal',
  },
  about: {
    title: 'diBoaS',
    subtitle: 'One grandmother. One problem. One platform.',
    theme: 'teal',
  },
  protocols: {
    title: 'diBoaS',
    subtitle: 'Where Your Money Works. Full Transparency.',
    theme: 'teal',
  },
  help: {
    title: 'diBoaS',
    subtitle: 'Clear Answers. No Jargon.',
    theme: 'teal',
  },
  security: {
    title: 'diBoaS',
    subtitle: 'Your Wallet. Your Keys. Your Money.',
    theme: 'dark',
  },
  // Phase 6F.2 — Money Tools (Tier 1)
  tools: {
    title: 'Money Tools',
    subtitle: 'Free calculators by diBoaS — see what your money could do.',
    badge: 'Tools',
    theme: 'teal',
  },
  // Tool #11 — Money Jobs. Subtitle is on the M3 kill-list vitest (C5):
  // no earn/yield/return verbs, no product promise — split language only.
  'tools-money-jobs': {
    title: 'Money Jobs Calculator',
    subtitle: 'Every amount needs a job. See yours in under a minute.',
    badge: 'Tools',
    theme: 'teal',
  },
  'tools-compound-interest': {
    title: 'Compound Interest Calculator',
    subtitle: 'Same money. Different job. See 12 years at three different rates.',
    badge: 'Tools',
    theme: 'teal',
  },
  'tools-retirement': {
    title: 'Retirement Calculator',
    subtitle: 'Plan a future where work is optional.',
    badge: 'Tools',
    theme: 'teal',
  },
  'tools-emergency-fund': {
    title: 'Emergency Fund Calculator',
    subtitle: 'See how fast you can build 6 months of expenses.',
    badge: 'Tools',
    theme: 'teal',
  },
  'tools-goal-savings': {
    title: 'Goal-Based Savings Calculator',
    subtitle: 'Plan toward any number. Compare bank vs diBoaS.',
    badge: 'Tools',
    theme: 'teal',
  },
  // Phase 6D — Money Tools (Tier 2)
  'tools-inflation-impact': {
    title: 'Inflation Impact Calculator',
    subtitle: 'See what cash quietly costs you.',
    badge: 'Tools',
    theme: 'teal',
  },
  'tools-time-to-target': {
    title: 'Time-to-Target Calculator',
    subtitle: 'When will you reach your goal? Across four yields.',
    badge: 'Tools',
    theme: 'teal',
  },
  'tools-currency-depreciation': {
    title: 'Currency Depreciation Calculator',
    subtitle: 'See what your local currency really earns over time.',
    badge: 'Tools',
    theme: 'teal',
  },
  // Phase 6E — Money Tools (Tier 3 B2B) — coral theme to differentiate from B2C tools
  'tools-card-fees': {
    title: 'Card Fee Savings Calculator',
    subtitle: 'See what card processors are quietly taking from your business.',
    badge: 'Business Tools',
    theme: 'coral',
  },
  'tools-idle-cash': {
    title: 'Idle Cash Yield Calculator',
    subtitle: 'What your business cash could earn while it sits.',
    badge: 'Business Tools',
    theme: 'coral',
  },
  // Phase E (2026-05-16) — Asset History retrospective tool.
  'tools-asset-history': {
    title: 'Asset History Calculator',
    subtitle: 'BTC, stocks, gold — how they actually performed.',
    badge: 'Tools',
    theme: 'teal',
  },
  // Iteration 4 §3.5 — Adelaide Market (/market). Path B static template
  // (NF1 round-3 lock). v1 reuses the teal-themed body with brand + title;
  // dynamic OG with regime score is iter-4.5 / post-launch.
  market: {
    title: 'Adelaide Market',
    // M1 identity (caught late, fixed at M3a): the markets framing — this
    // subtitle renders on the shared OG card.
    subtitle: 'Calm macro intelligence for the financial markets.',
    badge: 'Market',
    theme: 'teal',
  },
  // M3 per-view OG cards (Path B static, same rationale as 'market').
  'market-bitcoin': {
    title: 'Adelaide Market — Bitcoin',
    subtitle: 'The Bitcoin macro environment, read calmly.',
    badge: 'Market',
    theme: 'teal',
  },
  'market-backdrop': {
    title: 'Adelaide Market — Macro Backdrop',
    subtitle: 'Dollar, rates, liquidity — the conditions behind the markets.',
    badge: 'Market',
    theme: 'teal',
  },
  // Learn redesign Phase 2 (RV-2, 2026-07-15): the Real Talk rename. Shared
  // OG for /learn + all talk pages; bespoke per-talk art is a later CMO
  // iteration.
  learn: {
    title: 'Real Talk',
    subtitle: 'Honest talks about money, made plain.',
    badge: 'Real Talk',
    theme: 'teal',
  },
  'learn-bitcoin-history': {
    title: 'Bitcoin: The Human Story',
    subtitle: 'An independent interactive story. No price predictions. No taking sides.',
    badge: 'Learn',
    theme: 'teal',
  },
  'learn-gold-history': {
    title: 'Gold: the story of a metal people value',
    subtitle: '22 short stories, with sources. No price predictions.',
    badge: 'Learn',
    theme: 'teal',
  },
  'learn-monetary-reforms': {
    title: 'When countries change their money',
    subtitle: 'Brazil, Argentina and Zimbabwe: three true stories',
    badge: 'Learn',
    theme: 'teal',
  },
  'learn-franklin-compound-interest': {
    title: 'A gift designed to outlive its giver',
    subtitle: "Benjamin Franklin's two-hundred-year plan",
    badge: 'Learn',
    theme: 'teal',
  },
  'learn-growth-is-not-a-straight-line': {
    title: 'Growth is not a straight line',
    subtitle: 'Down 20%, up 20%. Back to the start?',
    badge: 'Learn',
    theme: 'teal',
  },
  'learn-germany-hyperinflation-1923': {
    title: "When tomorrow's groceries cost more",
    subtitle: 'Germany, 1914–1923',
    badge: 'Learn',
    theme: 'teal',
  },
};

// Warm editorial brand palette (2026-07-13, F-BRAND / G-3). OG images render
// server-side and can't read CSS vars, so the canonical editorial tokens
// (--editorial-paper / --editorial-ink / --editorial-ink-soft in design-tokens.css)
// are inlined here as hex. Replaces the banned dark-SaaS gradient (anti-slop Part 1).
const OG_WARM = {
  paper: '#f4f0e8', // --editorial-paper (warm cream page)
  paperDeep: '#ebe5d8', // --editorial-paper-deep
  ink: '#14110f', // --editorial-ink (near-black title)
  inkSoft: '#3a332d', // --editorial-ink-soft (muted subtitle)
  inkMuted: '#6b6459', // derived warm mid-grey (footer branding)
  background: 'linear-gradient(135deg, #f4f0e8 0%, #ebe5d8 100%)',
} as const;

// Per-theme ACCENT only — the background is warm cream for every theme now; the
// theme just picks the badge/accent hue (teal for B2C/most pages, coral for B2B).
const THEME_COLORS = {
  teal: { accent: diBoasColors.primary[600] }, // #0d9488
  coral: { accent: diBoasColors.secondary.coral[600] }, // #dc2626
  dark: { accent: diBoasColors.primary[600] }, // security page — warm now, teal accent
};

/**
 * Generate OG image JSX template for a page
 */
export function getOGTemplate(pageType: OGPageType): React.ReactElement {
  const config = PAGE_CONFIGS[pageType] || PAGE_CONFIGS.default;
  const theme = THEME_COLORS[config.theme];

  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'center',
        alignItems: 'center',
        background: OG_WARM.background,
        fontFamily: 'system-ui, -apple-system, sans-serif',
        padding: '60px',
      }}
    >
      {/* Brand monogram (real palm-"B" mark, not initials-in-a-circle) */}
      <div style={{ display: 'flex', marginBottom: '40px' }}>
        <OGMonogram size={120} />
      </div>

      {/* Badge */}
      {config.badge && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: `${theme.accent}1f`,
            border: `1px solid ${theme.accent}59`,
            borderRadius: '999px',
            padding: '8px 24px',
            marginBottom: '24px',
          }}
        >
          <span
            style={{
              color: theme.accent,
              fontSize: '18px',
              fontWeight: '600',
              textTransform: 'uppercase',
              letterSpacing: '0.1em',
            }}
          >
            {config.badge}
          </span>
        </div>
      )}

      {/* Title */}
      <h1
        style={{
          fontSize: pageType === 'default' ? '80px' : '56px',
          fontWeight: 'bold',
          color: OG_WARM.ink,
          margin: 0,
          textAlign: 'center',
          lineHeight: 1.1,
        }}
      >
        {config.title}
      </h1>

      {/* Subtitle */}
      {config.subtitle && (
        <p
          style={{
            fontSize: '28px',
            color: OG_WARM.inkSoft,
            marginTop: '24px',
            textAlign: 'center',
            maxWidth: '800px',
          }}
        >
          {config.subtitle}
        </p>
      )}

      {/* Bottom branding */}
      <div
        style={{
          position: 'absolute',
          bottom: '40px',
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
        }}
      >
        <span
          style={{
            fontSize: '20px',
            color: OG_WARM.inkMuted,
          }}
        >
          diboas.com
        </span>
      </div>
    </div>
  );
}

/**
 * Check if a page type is valid
 */
export function isValidPageType(page: string): page is OGPageType {
  return [
    'default',
    'b2c',
    'b2b',
    'strategies',
    'about',
    'protocols',
    'help',
    'security',
    'tools',
    'tools-money-jobs',
    'tools-compound-interest',
    'tools-retirement',
    'tools-emergency-fund',
    'tools-goal-savings',
    'tools-inflation-impact',
    'tools-time-to-target',
    'tools-currency-depreciation',
    'tools-card-fees',
    'tools-idle-cash',
    // Phase E (2026-05-16) — Asset history retrospective tool.
    'tools-asset-history',
    // Iteration 4 §3.5 — Adelaide Market. NF1 round-3 Path B (static OG).
    'market',
    // M3 (Market Macro, 2026-08-12) — the per-view OG family. Same miss-class
    // as the 'learn' note below: the drift guard caught this validator on the
    // first run after the union+configs were added. Kept in the same commit.
    'market-bitcoin',
    'market-backdrop',
    // Learn redesign Phase 2 (2026-07-15): Phase 1 added the 'learn' type +
    // config but missed this validator, so /api/og/learn silently rendered
    // the default template. The PAGE_CONFIGS<->validator drift guard test now
    // fails loudly on this class of miss.
    'learn',
    'learn-bitcoin-history',
    'learn-gold-history',
    'learn-monetary-reforms',
    'learn-franklin-compound-interest',
    'learn-growth-is-not-a-straight-line',
    'learn-germany-hyperinflation-1923',
  ].includes(page);
}
