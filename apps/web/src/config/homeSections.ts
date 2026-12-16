/**
 * Which optional sections the home page (both layouts: the EU spine and pt-BR) renders.
 *
 * P19 B2 (founder 2026-12-15, DR-2026-12-16-site-header-home-footer-founder-decisions): the fees
 * section (with the comparison chart inside it) and the waitlist section are hidden. A section
 * switched off is not rendered at all: no section id, no anchor (`#fees`, `#comparison`,
 * `#waitlist`). The components stay, because the switch can be turned back on and the business
 * page still renders its own waitlist. Guarded by `config/__tests__/homeSections.test.ts` (both
 * layouts read the switch; no link in `apps/web/src` points at the home waitlist while it is off)
 * and `tests/e2e/homeSections.spec.ts` (the built page, four locales).
 */
export const HOME_SECTIONS = {
  fees: false,
  waitlist: false,
} as const satisfies Readonly<Record<'fees' | 'waitlist', boolean>>;
