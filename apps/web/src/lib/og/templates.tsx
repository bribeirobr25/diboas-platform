/** The share pictures of the pages: one table and one drawing. */

import { diBoasColors } from '@/lib/colors';
import { OGMonogram } from '@/app/api/og/_brand/monogram';

type Theme = 'teal' | 'coral';

/**
 * One picture per page: where its title is written (catalogue and key) and its accent. The words are the page's own share
 * title, in the reader's language, so they cannot drift from it (register 5.1169; `pageTitle.ts` reads them).
 */
const PICTURES = {
  default: { theme: 'teal' },
  b2c: { title: ['landing-b2c', 'seo.ogTitle'], theme: 'teal' },
  b2b: { title: ['landing-b2b', 'seo.ogTitle'], theme: 'coral' },
  about: { title: ['about', 'seo.ogTitle'], theme: 'teal' },
  protocols: { title: ['protocols', 'seo.ogTitle'], theme: 'teal' },
  help: { title: ['landing-help', 'seo.title'], theme: 'teal' },
  security: { title: ['security', 'seo.ogTitle'], theme: 'teal' },
  'legal-terms': { title: ['legal/terms', 'seo.title'], theme: 'teal' },
  'legal-privacy': { title: ['legal/privacy', 'seo.title'], theme: 'teal' },
  'legal-cookies': { title: ['legal/cookies', 'seo.title'], theme: 'teal' },
  tools: { title: ['tools-shared', 'landing.seo.title'], theme: 'teal' },
  'tools-money-jobs': { title: ['tools-money-jobs', 'seo.title'], theme: 'teal' },
  // Its question, not the SEO title: a tool picture keeps only the words before a colon ("Free calculator").
  'tools-payment-paths': { title: ['tools-payment-paths', 'landing.cardTitle'], theme: 'teal' },
  'tools-compound-interest': { title: ['tools-compound-interest', 'seo.title'], theme: 'teal' },
  'tools-retirement': { title: ['tools-retirement', 'seo.title'], theme: 'teal' },
  'tools-emergency-fund': { title: ['tools-emergency-fund', 'seo.title'], theme: 'teal' },
  'tools-goal-savings': { title: ['tools-goal-savings', 'seo.title'], theme: 'teal' },
  'tools-inflation-impact': { title: ['tools-inflation-impact', 'seo.title'], theme: 'teal' },
  'tools-time-to-target': { title: ['tools-time-to-target', 'seo.title'], theme: 'teal' },
  'tools-currency-depreciation': {
    title: ['tools-currency-depreciation', 'seo.title'],
    theme: 'teal',
  },
  'tools-asset-history': { title: ['tools-asset-history', 'seo.title'], theme: 'teal' },
  // The two business tools carry the business accent.
  'tools-card-fees': { title: ['tools-card-fees', 'seo.title'], theme: 'coral' },
  'tools-idle-cash': { title: ['tools-idle-cash', 'seo.title'], theme: 'coral' },
  market: { title: ['market', 'seo.ogTitle'], theme: 'teal' },
  'market-bitcoin': { title: ['market-bitcoin', 'seo.ogTitle'], theme: 'teal' },
  'market-backdrop': { title: ['market-backdrop', 'seo.ogTitle'], theme: 'teal' },
  // The name of the section, as the menu says it.
  learn: { title: ['common', 'navigation.landing.learn'], theme: 'teal' },
  'learn-conversations': { title: ['learn-library', 'title.conversations'], theme: 'teal' },
  'learn-stories': { title: ['learn-library', 'title.stories'], theme: 'teal' },
  'learn-compound-interest': { title: ['learn-compound-interest', 'lesson.h1'], theme: 'teal' },
  'learn-money-objective': { title: ['learn-money-objective', 'lesson.h1'], theme: 'teal' },
  'learn-pay-yourself-first': { title: ['learn-pay-yourself-first', 'lesson.h1'], theme: 'teal' },
  'learn-ten-percent': { title: ['learn-ten-percent', 'lesson.h1'], theme: 'teal' },
  'learn-seventy-percent': { title: ['learn-seventy-percent', 'lesson.h1'], theme: 'teal' },
  'learn-clearing-debt': { title: ['learn-clearing-debt', 'lesson.h1'], theme: 'teal' },
  'learn-putting-it-together': { title: ['learn-putting-it-together', 'lesson.h1'], theme: 'teal' },
  'learn-where-saving-can-come-from': {
    title: ['learn-where-saving-can-come-from', 'lesson.h1'],
    theme: 'teal',
  },
  'learn-saving-at-your-pace': { title: ['learn-saving-at-your-pace', 'lesson.h1'], theme: 'teal' },
  'learn-received-money': { title: ['learn-received-money', 'lesson.h1'], theme: 'teal' },
  'learn-money-paths': { title: ['learn-money-paths', 'lesson.h1'], theme: 'teal' },
  // The timelines and stories: the title of the page itself (Bitcoin's comes with its sync).
  'learn-bitcoin-history': { title: ['btc-history-ui', 'page.title'], theme: 'teal' },
  'learn-gold-history': { title: ['gold-history', 'page.title'], theme: 'teal' },
  'learn-payment-history': { title: ['payment-history', 'page.title'], theme: 'teal' },
  'learn-financial-crises': { title: ['financial-crises', 'page.title'], theme: 'teal' },
  'learn-monetary-reforms': { title: ['stories', 'monetary-reforms.title'], theme: 'teal' },
  'learn-franklin-compound-interest': {
    title: ['stories', 'franklin-compound-interest.title'],
    theme: 'teal',
  },
  'learn-growth-is-not-a-straight-line': {
    title: ['stories', 'growth-is-not-a-straight-line.title'],
    theme: 'teal',
  },
  'learn-germany-hyperinflation-1923': {
    title: ['stories', 'germany-hyperinflation-1923.title'],
    theme: 'teal',
  },
  'learn-dollar-role-scenarios': {
    title: ['stories', 'dollar-role-scenarios.title'],
    theme: 'teal',
  },
  'learn-stablecoins': { title: ['stories', 'stablecoins.title'], theme: 'teal' },
  'learn-phone-banking': { title: ['stories', 'phone-banking.title'], theme: 'teal' },
  'learn-hyperinflation-history': {
    title: ['stories', 'hyperinflation-history.title'],
    theme: 'teal',
  },
} as const satisfies Record<string, { title?: readonly [string, string]; theme: Theme }>;

export type OGPageType = keyof typeof PICTURES;

/** The same table with one shape for every row. */
export const PAGE_PICTURES: Record<
  OGPageType,
  { title?: readonly [namespace: string, key: string]; theme: Theme }
> = PICTURES;

export function isValidPageType(page: string): page is OGPageType {
  return Object.hasOwn(PAGE_PICTURES, page);
}

// Warm editorial brand palette (2026-07-13, F-BRAND / G-3). OG images render
// server-side and can't read CSS vars, so the canonical editorial tokens
// (--editorial-paper / --editorial-ink in design-tokens.css)
// are inlined here as hex. Replaces the banned dark-SaaS gradient (anti-slop Part 1).
const OG_WARM = {
  paper: '#f4f0e8', // --editorial-paper (warm cream page)
  paperDeep: '#ebe5d8', // --editorial-paper-deep
  ink: '#14110f', // --editorial-ink (near-black title)
  inkMuted: '#6b6459', // derived warm mid-grey (footer branding)
  background: 'linear-gradient(135deg, #f4f0e8 0%, #ebe5d8 100%)',
} as const;

// Per-theme ACCENT only — the background is warm cream for every theme now; the
// theme just picks the accent hue (teal for B2C/most pages, coral for B2B).
const THEME_COLORS = {
  teal: { accent: diBoasColors.primary[600] }, // #0d9488
  coral: { accent: diBoasColors.secondary.coral[600] }, // #dc2626
};

/** The picture: the mark, the title and the address. */
export function getOGTemplate(pageType: OGPageType, title: string): React.ReactElement {
  const { accent } = THEME_COLORS[PAGE_PICTURES[pageType].theme];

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

      {/* Title */}
      <h1
        style={{
          // Above 38 letters the large size takes three lines and reaches the address below.
          fontSize: title.length > 38 ? '60px' : '80px',
          fontWeight: 'bold',
          color: OG_WARM.ink,
          margin: 0,
          textAlign: 'center',
          lineHeight: 1.1,
          // A new line after a sentence or a colon; else no single word alone on the last line. Balancing a title
          // of one word pushes it to the right, out of the picture when it is long.
          whiteSpace: 'pre-wrap',
          ...(/\s/.test(title) ? { textWrap: 'balance' } : {}),
        }}
      >
        {title.replace(/([.:?!]) /g, '$1\n')}
      </h1>

      <div style={{ width: '96px', height: '6px', background: accent, marginTop: '36px' }} />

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
            // Still readable when a chat shows the picture 300 pixels wide.
            fontSize: '32px',
            color: OG_WARM.inkMuted,
          }}
        >
          diboas.com
        </span>
      </div>
    </div>
  );
}
