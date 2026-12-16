/**
 * The waitlist signup-source labels: ONE list, read by the client (which labels it may store)
 * and by the signup route (which `cta_source:` tags it keeps). Server-safe: no browser APIs.
 *
 * A label says which button sent a person to the waitlist form. It is stored on the
 * signup as the tag `cta_source:<label>` (readable by SQL only). The server keeps only labels
 * on this list and drops any other `cta_source:` tag without refusing the signup (market
 * clean-up W-C, plan §10.2: a refused label kept until success would lock a tab out of
 * signing up on every retry).
 */
/**
 * The tools whose result card sends people to the waitlist (the business page's form).
 *
 * P19 B2 (founder 2026-12-15, the home waitlist hidden): the Learn talks, `/market`, asset-history
 * and currency-depreciation now open the Practice app instead. A label is held in page memory
 * and cannot cross to the App's origin, so their labels ('learn-*', 'market', 'tool-asset-history',
 * 'tool-currency-depreciation') are retired; the server drops them like any unknown label.
 */
export const TOOL_CTA_SLUGS = ['idle-cash', 'card-fees'] as const;
export type ToolCtaSlug = (typeof TOOL_CTA_SLUGS)[number];

export type CtaSource = `tool-${ToolCtaSlug}`;

export const CTA_SOURCES: ReadonlySet<CtaSource> = new Set<CtaSource>(
  TOOL_CTA_SLUGS.map((slug) => `tool-${slug}` as const)
);

/** The tag prefix lives with the waitlist's other note prefixes (one home, W-D1). */
export { CTA_SOURCE_TAG_PREFIX } from '@/lib/waitingList/constants';

export function isKnownCtaSource(value: string): value is CtaSource {
  return CTA_SOURCES.has(value as CtaSource);
}
