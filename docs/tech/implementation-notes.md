# Implementation Notes — Do-Not-Regress Decisions Register

**Purpose:** This is the full, archival record of the implementation decisions, performance optimizations, and per-feature "do-not-regress" notes that were previously inlined in `CLAUDE.md` under _React Performance Guidelines → Already in place_. They were moved here on **2026-06-02** to keep `CLAUDE.md` focused on the operating rules an agent needs every session.

`CLAUDE.md` retains a curated **core** of the genuinely cross-cutting prohibitions and footguns (terminology ban, currency-hedge model prohibition, Turbopack `--webpack` warning, `dynamic({ssr:false})` footgun, inflation/depreciation unit convention, LucideIcon barrel rule, SSR pre-warm wrap, compliance disclaimer). **This document is the complete register** — when working in any of the areas below, read the relevant entry here first. Each entry cites its own source-of-truth file/doc; those remain authoritative for the underlying values.

> **Relationship to other docs:** financial/currency-hedge math model → `docs/tech/financial-calculations.md` (authoritative). Monitoring stack invariants → `docs/tech/MONITORING_OPS.md`. Coding principles → `docs/tech/coding-standards.md`. This file is the implementation-decision changelog, not a re-statement of those models.

---

## Frontend / Next.js / Performance (already in place — do not regress)

- **`postcss` devDep must EXACTLY match the version pinned inside `next` (2026-08-04):** `next` ships an exact internal `postcss` dependency (8.5.23 at next 16.3.4, still 8.5.23 at 16.3.8 — verified 2026-10-06 in the lockfile's `next@16.3.8(…)` block; still 8.5.23 at 16.4.3, re-verified 2026-10-27, at 16.4.5, re-verified 2026-11-10, and at 16.5.3, re-verified 2026-12-22 (`npm view next@16.5.3 dependencies.postcss`; `lockfileInvariants.test.ts` now fails when the two differ), one `webpack@5.108.4(…)(postcss@8.5.23)` instance graph-wide; check `pnpm-lock.yaml`'s `next@…` block on every next bump). Bumping our `apps/web` devDep past it forks pnpm's peer-keyed graph into TWO `webpack@5.x_…_postcss@…` instances, and Storybook's preview build dies with `The 'compilation' argument must be an instance of Compilation` (hooks registry from one webpack instance, compilation object from the other). Keep the devDep pinned exact to next's version; when bumping `next`, move `postcss` in the same commit. Also: **dependency-bump batteries must include `pnpm --filter web build-storybook`** — it is part of the CI quality job and is the only leg that catches this class. **Adding a workspace package with tsup/vitest devDeps triggers the same fork (measured 2026-11-03, `@diboas/format`, register `5.734`):** a re-resolving `pnpm install` rewrites ~280 lockfile lines and splits webpack into `(esbuild)` and `(esbuild)(postcss)` instances. Commit only the importer entries the new package needs (its own block plus each consumer's `link:`), verify with `pnpm install --frozen-lockfile`, and run the Storybook build.

- **Bundle optimization:** `experimental.optimizePackageImports` for 14 packages in `next.config.js` (Turbopack-aware tree-shaking).
- **Bundler:** `next build` uses Turbopack by default in Next.js 16 (do not pass `--webpack` — silently drops middleware, see B1 audit fix). The webpack `splitChunks` config + `WebpackPerformancePlugin` were removed in F1 audit (2026-05-08) — they were dead code under Turbopack. Restore from git history if you ever flip back to webpack mode.
- **Prefetch hygiene (W7 audit/2026-05-08):** Secondary `<LocaleLink>` / `<Link>` to other top-level routes use `prefetch={false}` to avoid the "preloaded but not used" browser warning. The pattern is: high-intent CTAs (the business waitlist, brand-logo home; the "App" button is an external link) prefetch by default; secondary nav (Market / BTC History / Learn / Money Tools / About, P19) and exploratory cards (LessonRoadmap active card → lesson page) opt out. Trade: marginally slower navigation on those clicks; gain: clean console + ~2.5KB less wasted bandwidth per page.
- **Color contrast (W2 audit/2026-05-08):** All clickable brand-colored text uses `--text-brand-accessible` (teal-700, 4.85:1 on white) NOT `--color-teal-600`. Success-tinted text uses `--text-success-accessible` (emerald-700, 5.53:1) NOT `--color-emerald-600`. Muted-on-light text uses `--color-slate-600` (7.55:1) NOT `--color-slate-400` (2.56:1, fails AA). Muted-on-dark uses `--color-text-on-dark-muted` at 0.95 alpha (was 0.85). Verified across 263 axe runs (static + `:hover` + `:focus-visible` + `:disabled` + mobile + demo flow), 0 violations.
- **Analytics deferral:** GA4 `afterInteractive`, PostHog consent-gated lazy init, web-vitals dynamic `import()` with sample rate. (See also `CLAUDE.md` § Monitoring for the live invariants.)
- **Carousel CTA navigation + fire-and-forget handlers (PERF-1/2026-06-07):** In `AppFeaturesCarouselFactory.tsx` the CTA is owned by the variant's native `<Link>` (internal) / `<a target="_blank" rel="noopener noreferrer">` (external) — the factory's `onCTAClick` handler **only records analytics; it must NOT call `window.location.href` / `window.open`** (that double-navigated: a hard reload over the `<Link>`'s SPA push, or a second tab over `<a target="_blank">`). All four factory handlers (`onNavigate`/`onSlideChange`/`onCTAClick`/`onPlayPause`) are fire-and-forget — `void analyticsService.trackEvent(...).catch(() => {})`, never `async`/`await` — so carousel interaction never blocks on the analytics round-trip. Note: the live B2C/B2B "How It Works" carousels (`B2C_HOW_IT_WORKS_CONFIG`, `B2B_HOW_IT_WORKS_CONFIG`) intentionally define cards **without** `ctaText`/`ctaHref`, so no CTA renders there — the CTA path is exercised only by the `default` config (Storybook). Also (RC-5): `useCarousel`'s unmount effect clears the transition `timerRef` (`timerRef.current?.clear()`) — `goToSlide` reassigns it per navigation and the `CleanupManager` doesn't own it, so without the clear an in-flight transition timer could `setIsTransitioning` after unmount.
- **Production compiler:** `removeConsole` keeps `console.error` and `console.warn` (`{ exclude: ['error', 'warn'] }`; stripping every call left production with no server log at all, `5.876`, guarded by `productionKeepsErrorLogs.test.ts`); `reactRemoveProperties` enabled. Server errors a route catches reach Sentry through the Logger's error sink (`5.888`, `serverErrorSink.ts`).
- **SSR-safe localStorage:** All reads wrapped in try-catch inside `useEffect` (never in `useState` initializer for SSR components).
- **Lint:** 0 warnings, 0 errors. `react/no-array-index-key` and `react-hooks/*` strict-Compiler warnings have targeted `eslint-disable-next-line` directives where the code is correct (factory variants, hydration patterns, event-handler `Date.now()`, seeded `useMemo` randomness). The directive must be on the line immediately before the offending expression — for multi-line JSX, that's the `key={…}` attribute line, not the opening tag.
- **OG cards = warm editorial palette + real monogram, never "dB" circle / dark gradient (2026-07-13, F-BRAND / G-3):** both OG code paths (`lib/og/templates.tsx`, `api/og/share/ogTemplates.tsx`; the third, `api/og/dream/route.tsx`, had no caller and was deleted 2026-11-05, register `5.783`) render the shared `OGMonogram` from `api/og/_brand/monogram.tsx` (the official palm-"B" mark, 96px base64 data-URI, edge-inlined — no runtime fetch) on a warm cream background (`--editorial-paper`/`--editorial-ink` tokens inlined as hex; `OG_COLORS.warmBackground`/`ink`/`inkSoft`/`inkMuted`). Never reintroduce the banned gradient-circle-with-initials ("dB") or the dark SaaS gradient (anti-slop Part 1). **Tool-result honesty tone-map is load-bearing:** `negative → OG_COLORS.error` (red), `neutral → OG_COLORS.ink` (plain — was `white` on the old dark bg; adapted to ink so it stays visible on cream), `positive → OG_COLORS.success` (green). The `ToolResultTemplate` per-tool `toolName`/`headlineByTool` overrides and the `isValidToolResultValue` clamp (`value > 0 && ≤ 1e9`, in `ogUtils.ts`) are upstream guards — untouched. Share route params: `tool` (must be in `SHAREABLE_TOOL_KEYS`) + positive `value` + `tone`; an invalid tool/value falls back to `DefaultTemplate` by design.
- **A page's share picture prints the page's own share title, in its language (2026-12-24, register `5.1169`):** `/api/og/<page>?locale=de`. `lib/og/templates.tsx` holds one table (page → catalogue, key, accent) and no words; `lib/og/pageTitle.ts` reads the title and cuts what a picture does not need (what follows a "|": the brand, or a tagline on About and Protocols; the explanation behind a calculator's name); `/learn` prints the section's name, the market views keep "Adelaide Market". Pages take all picture tags, with the alternative text, from `shareImages(page, locale)` (`lib/og/shareImages.ts`), never from a written address. `textWrap: 'balance'` only on titles with a space: a single word is pushed to the right, out of the picture when it is long. The route runs on Node, not on the edge: catalogues do not belong in an edge bundle. An address without a language keeps working, in English. A new page needs a row in the table, its line in `templates.test.ts` and in `sitemap.ts`. Guard: `SHARE-PIC-1`.
- **Favicon = monogram, never the wordmark (2026-07-13, F-BRAND):** the browser-tab icon set (`public/favicon.ico` + `public/icons/favicon-16x16.png` + `-32x32.png`, wired in `layout.tsx#metadata.icons`) is derived from the palm-"B" monogram (`logo-icon.png`), NOT the "diBoaS" wordmark — a wordmark favicon is illegible at 16-32px (why the old `favicon.avif` failed). The `/favicon.ico → /favicon.avif` redirect in `next.config.js` was removed so the real static `.ico` serves. **COMPLETED 2026-07-16 (sharp from the pnpm store — `node_modules/.pnpm/sharp@0.34.5`):** transparent nav wordmarks `logo-wordmark-{onlight,ondark}.{avif,webp}` (background-keyed via flat-bg max-channel-distance alpha, trimmed, h=88, ~10–16 KB) rendered by the `BrandWordmark` component (`components/UI/BrandWordmark/`) with the nav state classes toggling variant **visibility** (pure-CSS transparent→solid transition preserved; `semantic-components.css` §brand-wordmark); optimized PWA icon set `public/icons/{apple-touch-icon,icon-192,icon-512,icon-maskable-512}.png` (palette-quantized, 1.7–6.6 KB) + `manifest.json` repointed; JSON-LD/SEO logo → `logo-icon-monogram.avif` (256px, 1.6 KB) in `layout.tsx`, `metadata-factory.ts`, `structuredData.ts` (+ test); `SEO.DEFAULT_OG` → the dynamic `/api/og/default` route (a REAL 1200×630 — the old wordmark file never matched the declared size); `LOGOS.WORDMARK` key removed (dead). The four ~900 KB official source PNGs moved OUT of the served tree to `apps/web/brand-source/` (git-kept for re-export); legacy `favicon.avif` / `logo-icon.avif` / `logo-wordmark.avif` deleted after zero-ref verification. **Naming rule stands:** `-onlight`/`-ondark` = FOR light/dark surfaces. (Plan record deleted — delete-after-execution.)

- **`pnpm.overrides` `"@opentelemetry/semantic-conventions": "1.40.0"` is a leftover release-age pin (documented 2026-12-02, plan P16-2, register `5.1083`).** It was added on 2026-07-11 (`e87323b9`) to keep a then less-than-3-day-old Sentry transitive out, with the note "remove at the next dep refresh (they age past the gate 2026-07-14)". It never was. It is listed in no security note, and it rewrites every consumer's recorded range to 1.40.0. Remove it in a dependency batch of its own, after `pnpm why @opentelemetry/semantic-conventions` shows every consumer's declared range and the production set is compared. The runtime-singleton guard (`apps/web/src/lib/__tests__/lockfileInvariants.test.ts`) then checks it still resolves once.
- **Two root overrides hold a tool below the range it declares (2026-11-12, fifteenth audit D-4):** `pnpm.overrides` `"esbuild": "^0.25.0"` gives `tsup@9.0.0` esbuild 0.25.12 although it declares `^0.28.2` (tsup 8.5.1 wanted `^0.27`, also outside); `"js-yaml": "^4.3.3"` gives `@lhci/utils@0.16.0` js-yaml 4.3.3 although it declares `^5.5.0`. Both measured safe: the eight packages' JavaScript built by tsup 9 is byte-identical with esbuild 0.25.12 and with tsup 8.5.1 (only `.d.ts` re-exports differ), and lhci reads YAML only for a `.yml` config, while ours is `.lighthouserc.json`. Before moving either override, re-check those two consumers; before adding an override, check every consumer's declared range (`pnpm why <pkg>`), and record here any it breaks.
- **Security floors in `pnpm.overrides` (2026-12-22, plan P23, register `5.1053`).** Rules: a target takes a caret (`^14.0.9`), because an exact one becomes the next old pin that holds a vulnerable version (`glob`, `minimatch` and `brace-expansion` did); every advisory range lifted goes into `KNOWN_VULNERABLE` in `lockfileInvariants.test.ts` (gate `VULN-FLOOR-1`). `vite` is exact at 8.1.7 on purpose: from 8.2.1 it asks for a newer `postcss` than the one `next` pins and brings a second instance. **Three floors go beyond the range a consumer declares**, because no fixed version exists inside it: `glob` ^14.0.9 for `@sentry/bundler-plugins@10.78.0` (`^13.0.6`; it calls only `glob(patterns, { absolute, nodir, ignore })`) and `rimraf@3.0.2` (`^7.1.3`); `minimatch` ^11.0.18 for `@typescript-eslint/typescript-estree@8.72.x` (`^10.2.2`); `css-what` ^8.1.0 for `css-select@4.3.0` (`^6.0.1`; same results on 26 selectors). Re-check those consumers before moving a floor. `glob` 14 and `minimatch` 11 carry their own dependencies inside one bundled file, so a floor on `minimatch` or `brace-expansion` does not reach the copy inside `glob`: for an advisory on either, raise `glob` too. The `minimatch` 3, `brace-expansion` 2, `tmp` and `serialize-javascript` floors match nothing today and stay as guards.

## i18n / Tools architecture (already in place — do not regress)

- **Cadence 7-value union (Phase 6A.2/2026-05-11):** `Cadence` is `oneTime | daily | weekly | monthly | quarterly | semiAnnual | yearly`. `convertCadenceToMonthly` is the only allowed cadence-to-monthly conversion; `oneTime` returns 0 (no recurring stream — caller branches via `isOneTime`). Never reintroduce a 3-value (daily/weekly/monthly) assumption. The `<select>` UI presents all 7; `case 'monthly':` switches are forbidden — exhaustive type-narrowing via the union is the only pattern.
- **Lazy-loaded calculator pattern (Phase 6C.0/2026-05-11; updated Next-16 2026-05-17):** `CompoundInterestCalculator` is a `'use client'` component imported directly from each tool route (`/tools/compound-interest`, `/tools/retirement`, `/tools/goal-savings`) (the talks and stories load it at the first click instead, `ToolPanel`, docs #415). Next.js code-splits client components automatically via the App Router; no `next/dynamic` wrapper needed. **Do NOT use `dynamic(import, { ssr: false })` in Server Components** — Next.js 16 forbids `ssr: false` in RSC. The component exports both a named function and a default (legacy from the earlier dynamic-import pattern; knip flags it as a duplicate; that flag is expected and harmless).
- **`tools-shared` namespace (Phase 6C/2026-05-11):** Calculator labels common across tools (results panel, scenario captions, format strings) live in `packages/i18n/translations/{locale}/tools-shared.json` (not per-tool). New tool pages MUST load `tools-shared` plus their own `tools-<key>` namespace via `loadPageNamespaces`. Adding tool-specific copy goes in the per-tool file; cross-tool copy goes in `tools-shared`.
- **Canonical URL strategy for tools (Phase 6F/2026-05-12):** `/tools/<slug>` is the canonical surface for every calculator. Lighthouse SEO requires absolute URLs in `canonical` / `hreflang` (caught in 6F audit). `PAGE_SEO_CONFIG` in `apps/web/src/lib/seo/constants.ts` is the single source — never hand-roll metadata. Tool pages use `toolMetadata('<key>')` from `@/lib/tools` which composes title/description/canonical/OG/hreflang per locale.
- **B2B URL pattern (Phase 6E/2026-05-12):** B2B-flavored tools live under the same `/tools/<slug>` path (not `/business/tools/<slug>`). `ToolDescriptor.forBusiness: true` drives the "Für Unternehmen" filter chip on the `/tools` landing (the former `B2BToolsCallout` pill on `/business` was an unrendered orphan, deleted 2026-07-07 with the MSG-07 prune). Links go to `/tools/<slug>` — there is no separate B2B tools route. `processorFeeRate` and other B2B defaults are locale-aware via `Record<SupportedLocale, T>` (en 2.9% / pt-BR 3.0% / es,de 0.8% effective post-IFR — Decision Q3; the earlier 1.75% figure recorded here was superseded and the copy aligned per MSG-02, 2026-07-07).
- **Palm-tree retirement icon via LucideIcon barrel (Phase 6A.1/2026-05-11):** `Palmtree` is re-exported from `@/components/UI/LucideIcon`. Goal/tool cards for retirement use `Palmtree`, NOT `Target` (Target is reserved for `time-to-target` calculator). Never `import { Palmtree } from 'lucide-react'` directly — the barrel re-export is the single project-allowed surface (CLAUDE.md § Build rules).

- **Money Jobs — two named engines, never a mode flag (tool #11/2026-07-11, R1):** `calculateMoneyJobsPersonal` and `calculateMoneyJobsBusiness` are separate engines in `apps/web/src/lib/money-jobs/calculator.ts`. The personal split itself is `splitPersonalMonth` in `personalSplit.ts`, with the model's constants and **no market data**: `MoneyJobsContextual`, the form inside a talk (docs #415), uses only that. It must never import `MoneyJobsCalculator` or `MoneyJobsGate`: nothing that stands behind the sign-up form is calculated or shown there. Both forms share `MoneyJobsFields` and `MoneyJobsSplit`. The business engine models an operating floor + runway, not a household split — do NOT merge them behind a `mode` parameter. `MONEY_JOBS_MODEL` constants are verbatim from `docs/tools/MONEY_JOBS_CONSTANTS_ATTESTATION.md` §6 (essentialsShare 0.62/0.61/0.56/0.47 Basis-A — the oft-quoted BR 72% is share-of-consumption, a unit error; never "correct" it back). The M4 reconcile invariant (floor + cushionContribution + workingMax === income outside dignity) is enforced in unit tests AND at stress-harness generation time (`tools-stress-test.mjs` throws).
- **Money Jobs gate persists the waitlist email (decision 5/2026-07-11):** `MoneyJobsGate` writes the normalized email to `POSITION_STORAGE_KEYS.email` on signup success, and on mount a persisted email unlocks it silently (`onUnlocked(null)`, no re-ask): deliberate cross-surface behavior, not a bug. The key was first written so Dream Mode's gate could read it; Dream Mode was deleted in plan P13 PR-2 (2026-11-20), and this gate is the key's one reader and writer now (the position display's keys left with it).
- **Money Jobs free surface is complete by design (row-15/2026-07-11):** the gate is NOT an artificial cliff — the promised result (the split + cost line + three jobs + band) renders fully pre-gate; the plan (timeline, projections, runway, bank comparison, next steps) is added depth (anti-slop Part 3 row 15 reasoning, CLO-light pass Part 2 Q2). Do not move split elements behind the gate "to improve conversion" — that flips row 15 to FAIL and blocks merge.
- **The Money Jobs form lists only what the plan then shows (docs #452):** the address is given in return for it. `MoneyJobsCalculator` hands `MoneyJobsGate` its lines (`brings`) for each case; `moneyJobsPromise.test.tsx` compares them with the unlocked plan. A new part of a plan needs its line, and the other way round.
- **Money Jobs never suggests more for the emergency fund than is missing (founder 2026-12-26, docs #452):** the shares (35%, 25%, 0) and the target of six months stand; `splitPersonalMonth` cuts the amount at the gap (`emergencyFundMissing`, rounded target less rounded savings, and a suggestion in whole units: no page shows cents, and what it shows must add up, `5.1190`) and leaves the rest for other goals, so the tool page, the talks and Practice change together. When the suggestion closes the gap, the plan says one month (`calculateMoneyJobsPersonalPlan`), however prices rise. `calculator.test.ts` holds every boundary by hand.
- **A panel names the exchange-rate change its results hold (founder 2026-12-26, docs #452):** `calculateCompoundProjectionHedged` returns the `depreciation` it used, and the note reads it from the result it stands under, never from a second lookup. No figure without one: not in dollars, not in the lesson.
- **Money Jobs runway mode is compliance-positive (decision 9/2026-07-11):** when a business is burning and runway < 12 months (strict `<` — exactly 12 is comfortable, boundary is founder-ratified), the UI leads with protection and SUPPRESSES the invest-the-excess framing (no band, no share, idle-cash comparison held in the plan). This is a deliberate suitability posture — never "fix" runway mode to show yield content.
- **Money Jobs `isAccessibleForFree: true` is correct (2026-07-11):** the SoftwareApplication JSON-LD keeps `isAccessibleForFree: true` even though the plan layer is email-gated — the calculator's core function is fully free with no login; the gate unlocks supplementary depth and is a lead capture, not a paywall (schema.org's flag concerns paywalled content). Don't flip it to false, and don't remove the gate's "free" framing.
- **Waitlist sources are one list (2026-11-18, P11 `5.979`; supersedes the 2026-07-11 "source pair"):** `WAITLIST_SOURCES` in `lib/waitingList/store/types.ts` is the only list; the `WaitlistSource` type and the route validator's set (`lib/api/validators.ts`) derive from it, so a source is added in one place. Adding one also needs its audience in `counterManager.ts` (a `Record` over the list: it will not compile without it). Each form names its own source (`landing_b2c`, `landing_b2b`, `tool_money_jobs`); a client builds its body with `satisfies WaitlistSignupBody` (the modal, `openModal(source)` and `buildModalSignupBody` were deleted with Dream Mode in P13 PR-2, 2026-11-20). Import the list from `store/types`, never through the `store` barrel (mocked in tests). Guarded by WAITLIST-SOURCE-1.
- **react-intl empty-string messages render the key ID (2026-07-11):** an empty string as a message value makes `formatMessage` fall back to the ID (caught live: the money-jobs `headline.personalPrefix: ""` rendered `tools-money-jobs.headline.personalPrefix` on the page). Never ship `""` as a translation value — restructure the markup instead of using empty-slot keys.
- **FAQ single source of truth = `faq.json` + `config/faqRegistry.ts` (2026-07-13 SSOT):** every FAQ surface (`/help`, `/`, `/business`, `/protocols`; `/strategies` until its removal on 2026-12-29, plan P34) sources its content from the canonical `faq.json` store via `getFAQForSurface(surface)`; `FAQ_TOPICS` (the /help taxonomy) also lives in the registry. The old per-namespace FAQ blocks (`strategies.json#faq.items`, `protocols.json#faq.q1..q8`, and the orphan `marketing.faq.*` default) were **deleted** — only the section headers (`strategies.faq.header`, `protocols.faq.h2`) survive in those namespaces. **Any page rendering FAQ must load the `faq` namespace** (`loadPageNamespaces(locale, [..., 'faq'])`) or the accordion renders raw keys (caught live on `/strategies`; strategies + protocols pages now include it). The `safeStrategy.{answerA,answerB}` A/B (wallet-architecture) pair and `NEXT_PUBLIC_WALLET_ARCHITECTURE` were removed with `/strategies` (P34); every surface reads `faq.items.<id>.answer`, and `faqRegistry.test.ts` now also fails on a `faq.json` item that no topic or surface names. Strategies FAQ copy was reconciled to the canonical (backtest-free, pre-launch-honest) answers — do not restore the "we tested every strategy across nearly 4 years" framing. `faqRegistry.test.ts` is the drift anchor (every registry id exists in all 4 locales and every `faq.json` item is named; per-surface counts/order; kill-list on the retired stores).
- **`/help` FAQPage JSON-LD reads FLATTENED keys (E10 fix, 2026-07-13):** `loadPageNamespaces` returns a flattened `Record<string,string>` (keys like `faq.items.isBank.question`), NOT nested namespace objects. The `/help` `mainEntity` builder reads `pageMessages[\`faq.items.${id}.question\`]`for every`FAQ_TOPICS`id (43 total) via`buildFAQStructuredData`. The pre-fix code read `pageMessages['landing-help'].topics._.questions._`— a path that never existed AND was accessed as a nested object — so`mainEntity`always shipped`[]`. Never revert to nested-object access on `loadPageNamespaces` output.
- **card-fees hero figures are DERIVED from `CARD_FEES_DEFAULTS`, not free copy (founder-approved 2026-07-15):** the en hero "On a $75 sale, $2.18 never reaches you." = `avgTransactionAmount.en (75) × processorFeeRate.en (0.029)` → Intl-rounds to $2.18 (the float lands at 2.1750…03, rounding UP — verified against the live widget); pt-BR "Numa venda de R$250, R$7,50…" = `250 × 0.03`. **If `CARD_FEES_DEFAULTS` (lib/tools/constants.ts) changes for en/pt-BR, these two hero strings MUST be recomputed in the same PR.** es/de heroes intentionally do NOT carry the moment (post-IFR 0.4–1.0% reality per Decision Q3/D-MSG-6 — a 2.9% example would be false there and €0.48 is undramatic).
- **DB migrations MUST be tracked against production (incident 2026-07-17):** prod schema drifted because migrations were applied by hand without `schema_migrations` tracking, so a migration was silently missing (incident record deleted; this entry is the surviving summary). The tracking table now exists in prod (backfilled 2026-07-17). Rule: any change adding a migration (since 2026-10-30 a PR to the private `diboas-docs`, `ops/db-migrations/<app>/`, register `5.709`) ships only with the migration applied to prod (runner or console **+ tracking row**); run `pnpm --filter web db:status` against prod as part of any schema-touching deploy — it is now truthful.
- **DE register convention (founder ruling 2026-07-15): du everywhere EXCEPT `legal/{privacy,terms,cookies}.json` — those stay formal Sie deliberately** (legal-German conventions). Do not "fix" the legal Sie to du, and do not let Sie leak back into any other surface (the 2026-07-14/15 sweep converted the MiCA disclaimer on B2C/About, `/market` chrome, `tools-shared`, and `apps/web/data/market/shared/product-disclaimer.json` to du). Note (historical, C2-S G1): `product-disclaimer.json` was written to match a separate analytics product's methodology text; no such product is planned (DR-2026-11-11 item 13), and its comment was rewritten, and its Spanish moved to tú, under `5.178` (C2-S G6a, 2026-12-01). The old note said its German source on diboas-analytics.com should be synced to du to match (flagged at flip time).

- **Learn/Real Talk registry conventions (Phases 1–3, 2026-07-15/16, PRs #423–#426):** (a) **until-exhausted i18n arrays** — `readMessageArray` reads `intl.messages` until the first gap, so the JSON is the single source of truth for paragraph/option counts; never reintroduce count constants (the retired B-0 bug class). (b) **[lesson] 404 mechanism** = `dynamicParams=false` + `generateStaticParams` allowlist; in production the page's own `notFound()` answers a real 404 since 2026-12-24 (`NO-SCRIPT-1`; it was a soft 404 while a `loading.tsx` stood above the pages) — do not remove the allowlist when touching force-dynamic. (c) **Announced talks must NOT have `PAGE_SEO_CONFIG` entries** (they would leak into the sitemap; enforced by `registryInvariants.test.ts`). (d) **`learn.arc.*` strings are the approved talk titles/taglines verbatim** (since 2026-12-24 the texts of the Learn redesign, docs #393, not the talk scripts; since 2026-10-31 the percent sign sits right after the number — founder P8, see the percentage entry below; do not restore the space from the talk scripts); series order derives from the registry prev/next spine, never hardcoded. (e) **Quiz correctness lives registry-side** (`blocks.quiz.correctIndexes`, one source for all locales); i18n carries only display strings and translators must never reorder options (drift-guarded). (f) **Every talk needs a row in `PAGE_PICTURES` (`lib/og/templates.tsx`)** — without one its share picture is silently the plain one, at HTTP 200 (guarded by `lib/og/__tests__/templates.test.ts`).
- **CSP `frame-src https://www.youtube-nocookie.com` exists ONLY for the learn video facade (D-1, 2026-07-16):** widening it is a security review, not a copy change; `lib/security/__tests__/cspFrameSrc.test.ts` locks exactly one origin. The facade is click-to-load (no iframe before the click — locked by a VideoFacade unit test); watch-time completion is deliberately untracked (no IFrame API).

- **Learn talk template: ALL body-text arrays render via `renderInlineEmphasis` (Phase 4 F-1, 2026-07-16):** beat1.body, beat2.intro/outro, beat3.intro/wrap and vignettesIntro all route through the escape-first helper (`**bold**` + `*italic*`). Never add a plain-`{p}` paragraph array to the template — the approved copy carries emphasis markers and a plain render ships literal asterisks (caught live twice: V-4, F-1).
- **A calculator opens in place, below the sentence that speaks of it (docs #415, 2026-12-25; gate `TOOL-PANEL-1`):** `ToolPanel` is one button and one region; until the scripts run, and without them, the button is a link to the tool page with the same words and size. (a) **What may open** is the list in `lib/tools/panels.ts` (which tool page it belongs to, and the only texts it may read) and the loaders in `ToolPanel/panelTools.tsx`. The page asks `loadPanelMessages` for those texts and passes `toClientSnapshot`, never the full market snapshot (it made Talk 1 weigh 448 KB). (b) **The code comes at the first opening:** import a panel's calculator, or anything from its barrel, into a talk or story and it is in every page's first load. (c) **A panel is `presentation="contextual"`** (Money Jobs has its own form, `MoneyJobsContextual`): neutral names, its assumptions written out, the figures of the tool page. The compound calculators take them from `compoundToolSettings` and draw three equally wide lines (`UI/CompoundChart/chartLines.ts`; only the bank's dots are wider, so that they show under a line on the same values). Talk 1 keeps its own lesson form, which leaves exchange rates out and says that the complete tool includes them. (d) **Nothing leaves the page:** no address, storage, sharing, email or calculator event; a talk counts the first opening once (`inline: true`), a story counts nothing. (e) **"Close" at the end** brings the reader back to the button at its old height, and swallows the second click of a double click. **Back from the complete tool** finds the calculator closed and the page shorter, so the browser's own memory of the place ends too low: `ToolPanel` marks the history entry (`lib/navigation/entryMark.ts`) and puts its button a third down the window, once. A story window keeps its place itself. (f) **Talks** keep `toolTagline` + `afterTool` after the tool moment. (g) **Currency Depreciation and Asset History** share fields and calculation with their tool pages (`CurrencyFields.tsx`, `AssetHistoryTool.tsx`) and draw their results with `Sections/ToolExample`: equal cards, no chart, no winner. The currency panel and its tool page measure all three examples alike, as their value in US dollars at today's exchange rate (`compareInDollars`, `5.1185`), and both say so. The yearly change is one assumed figure per currency, never called an average of the chosen years. (h) **In a story window** the panel belongs to its story (`key`), the window has `overflow-anchor: none` so that opening moves nothing, and `notCalculated` says which year the calculator does not calculate (`'cases'` for a story that tells several). (i) **Inflation Impact** is the component Practice packs too (`presentation="contextual"`): Practice starts with 5 years, a panel hands it the tool page's 10 (`initialYears`), and the sentence about the chosen country comes from the panel, not from the component, whose texts Practice packs. (j) **A timeline page works out its calculators itself** from its stories (`lib/timelines/tools.ts`); no page names them.
- **A number field is text while it is typed (`5.820`, docs #415):** `useTypedNumber` (`apps/web/src/lib/tools`, because Practice's packer refuses `src/hooks`; not in the barrel, which server code reads) keeps what the reader typed, hides the results while it is no number, and explains or restores when the field is left. Never `type="number"`; below the lowest number the field waits, past the highest it shows the highest. A currency sign and spaces between thousands may be typed along where the field is `useControlledAmount` (Compound Interest and its family, Money Jobs); `useTypedAmount`, which Practice packs too, asks for a plain amount (register `5.820`). The message waits until a press has ended: it moves what stands below, and the button under the finger would miss its click.
- **The talk page sets its own rhythm, example and ending (docs #413, 2026-12-24; gate `TALK-1`):** (a) **Spacing** belongs to `LessonThreeBeat.module.css` (`.lesson .part`, two classes so it holds in any stylesheet order), not to `SectionContainer`, whose padding every other page uses; the folded quiz has no margin of its own, so the gap above the first closed part is the parts' own 24px. (b) **The worked example** is a paragraph the registry names (`blocks.example`), framed in place: never a second copy of its text. (c) **`seo.title` is written for search; `lesson.h1` is the talk's name** on the page, its card, its picture and a shared link (`lessonMetadata.ts`, `lib/og/templates.tsx`). (d) **The lines of every compound chart** (talks, stories and the three tool pages) take colour and pattern from `chartLines.ts` in the shared chart (`5.1175`): four patterns, each colour at least 3:1 on white; no draw-on movement, which would animate the same property. (e) **The ending (docs #456 LUX-04, founder 2026-12-29):** quiz, share and sources are native `<details>` (`UI/Disclosure`), closed, printed whole; a link to something inside opens them. Then one row (`UI/PairedNav`): the talk before and after, or all talks where there is none. No end button, no tools link, no Practice promotion: the App button stays in the site header. (f) **`LESSON_COMPLETED`** watches that row; it fires earlier than before 2026-12-29 (`lib/learn/constants.ts`). (g) **The talk picture** is wide and low under a full-width title, 7:2 (5:2 on a phone), so that the first question stays in view at 1440 × 900.
- **Learn flip pair is invariant-enforced:** a live talk MUST have its `PAGE_SEO_CONFIG['learn/<slug>']` entry and vice versa (`registryInvariants.test.ts`); flipping status without the SEO entry (or the reverse) fails tests loudly. All 7 talks live since 2026-07-16, and the two extra talks of docs #465 since their release (unnumbered, `kind: 'extra'`, off the spine; see the Learn talks entry) (founder superseded the weekly drip).
- **i18n package must be rebuilt after `packages/i18n/src` changes** (`pnpm --filter @diboas/i18n build`) or `namespaces.test.ts` fails against the stale dist — the test imports the BUILT config.
- **Percentages are written "7%" — the sign right after the number, no space, in every locale, both apps (founder 2026-10-31, `DR-2026-10-31-practice-projection-live-rates-and-percent-format` P8; register `5.729`; gate `PCT-1`).** _Why:_ `Intl.NumberFormat(locale, { style: 'percent' })` — and react-intl's `formatNumber`/`<FormattedNumber>` with `style: 'percent'` — insert a no-break space before `%` in de and es (`7 %`), and eight call sites shipped that way. _Rule:_ format every percentage through `formatPercent` from `@diboas/format` (in the Practice app, through `useFormatters().percent`); never `style: 'percent'` anywhere else; in copy, write `{x}%` or `N%`, never `N %` and never a digit followed by the word (`7 percent`, `7 Prozent`, `7 por ciento`, `7 por cento`). Spelled-out prose with no digit stays prose ("Ten percent isn't possible…", "zwanzig Prozent"). This supersedes the 2026-07-14 ES "7 %" typography (`domains/learn/REAL_TALK.md:123`). _Guard:_ `PCT-1` (`docs/tech/engineering-gates.md`). Do NOT "fix" a de/es percentage back to the locale's CLDR spacing.

- **Chart rendering rules (visual pass 2026-11-11, PR #897; gates `CHART-DRAW-1`, `CHART-AXIS-1`, `CHART-PHONE-1`, `MKT-AXIS-1`):** (1) `DivergenceChart` lines keep `vector-effect: non-scaling-stroke` + `pathLength={1}`, so the browser applies the dash in SCREEN space: the dash must stay `--dc-dash` = max(1, content width ÷ 640) × 1.02 from a ResizeObserver content box (fallback `4`), with the transition only on `.isDrawn .line`. Since C2-S G8 (`5.907`) the observer, the in-view ref and `.isDrawn` sit on the chart's WRAPPER, which both drawings inherit from; the same observer sets `--dc-unscale` (640 ÷ width) for the narrow markers. A plain `stroke-dasharray: 1` drew the line ~20% short on every desktop. Removing the observer or the `vector-effect` brings the bug back. (2) `CompoundChart` value ticks come from `compoundYTicks` (a 1-2-5 step; the axis top is the first tick at or above the maximum). Never return to maxValue/4 ticks with compact labels: they printed wrong and repeated values ("$2K | $2K"). (3) SVG charts render at viewBox scale, so text in viewBox units shrinks on phones. `CompoundChart` and the history chart keep their `@media (max-width: 640px)` blocks (~9-11px at 375px). `DivergenceChart` decides by its OWN width (C2-S G8, container `dc`): below 400 px a narrow drawing (no text; circle/square/triangle end markers) with an HTML legend and captions; from 400 px the wide drawing, whose labels step to 16 units under 640 px and 18 under 520 px (names moved down to keep their gap), and whose end figures all take one size step by the longest (10/12/13 characters). The wrapper needs a definite width (a size container never takes its width from its content). CompoundChart's in-plot value labels need their card-colour halo (`paint-order: stroke`), because a one-time amount's curves start high. (4) The /market history chart is date-scaled: snapshots sorted, month labels formatted on the server in UTC (`historicalMonthLabels`, with a year once the window spans 12 months), and ticks from `lib/market/historyAxis.ts`. Never format them in the browser, and never go back to an index axis (5.176). (5) A "Join the waitlist" link always targets `#waitlist` (`CTA-WAITLIST-1`).

## Financial-calc & currency-hedge (already in place — do not regress)

> Authoritative model: `docs/tech/financial-calculations.md`. The entries below are the implementation-wiring decisions.

- **Currency-hedge effective-rate model (Phase 7/2026-05-13):** for non-USD locales, the canonical formula is `effectiveLocalAPY = (1 + usdYield) × (1 + localDepreciation) − 1`. Consumed via `calculateWithCurrencyHedge` (FV-shape) or `calculateMonthlyWithCurrencyHedge` (annuity) from `@/lib/market-data`. The deprecated explicit-FX-out-then-FX-back model (`projectedExchangeRate()`, `futureValueWithCurrencyHedge()`) was removed; the old model produced ~7% higher results at 5yr / ~32% higher at 30yr horizons. NEVER reintroduce phrases like "convert at spot rate, grow in USD, convert back at year-N rate" in code, copy, or tests. Source-of-truth: `apps/web/src/lib/market-data/formulas/currencyHedge.ts` header + `docs/tech/financial-calculations.md` §"Currency Hedge Model".
- **Compound Interest engine split lesson vs tools (Phase 7 Q7a/2026-05-13):** `calculateCompoundProjection` (lib/compound-interest/calculator.ts) is the lesson engine — non-hedged, pure math demo, consumed by `/learn/compound-interest`. `calculateCompoundProjectionHedged` (calculatorHedged.ts) is the tools engine — hedge for non-USD locales, consumed by `/tools/compound-interest`, `/tools/retirement`, `/tools/goal-savings`. Both wrap canonical formulas. NEVER consolidate the two with a `hedge: boolean` flag — two distinct named functions per Q7a R1 discipline. The component layer uses `engine='lesson' | 'tool'` prop on `CompoundInterestCalculator` / `CalculatorDefault` / `CalculatorOutputs` to pick. Default `'lesson'` keeps lesson pristine; tool pages pass `engine="tool"`.
- **Two hedge-precedent patterns (Phase 7 L2/2026-05-13; precedent B repointed 2026-07-07 after MSG-07 prune):** for new currency-hedge wiring, the two verified-in-prod precedents are: **(A) FV-shaped tools** copy `apps/web/src/components/Sections/ComparisonTable/ComparisonTable.tsx:36-58` — uses `calculateWithCurrencyHedge`. **(B) Months-shaped tools** copy `apps/web/src/lib/emergency-fund/calculator.ts` (~line 120) — uses manual `(1+diboasUsdApy)*(1+depreciation)-1` (with `applyEffectiveRateClamp`) then `monthsToInflationAdjustedTarget`. (The former precedent-B file `GoalExampleCards/useGoalCardData.ts` was deleted 2026-07-07 with the orphaned GoalExampleCards component.) Do NOT create wrapper helpers in `lib/tools/` over these canonical functions (Phase 7 CC2 prohibition).
- **"Digital dollar" terminology + jargon ban (Phase 7 Q2a/Q4/2026-05-13):** body copy uses "digital dollar" / "dólar digital" / "Digital-Dollar" / "dólar digital" — never `USDC`, `stablecoin`, `DeFi`, `tokenized`, `yield farming`, `liquidity pool`, `blockchain` outside regulatory disclaimer keys (`*.disclosure*`, `*.regulatoryFootnote*`, `*.tilaDisclosure*`, `*.usDisclosure*`). PR review grep gate documented in the pre-Phase-7 tools-polish plan §5.3. APY may stay in TILA Reg DD compliance disclosure text but NOT body copy.
- **Scenario labels carry a currency marker, not a product (`5.812`, founder 2026-11-11; supersedes the Phase 7 §5.2 `digitalDollarSuffix` pattern):** the " em dólar digital" suffix and its key are deleted; in its place `tools-shared.scenarios.usdSuffix` (" · rate in USD" / " · taxa em USD" / " · tipo en USD" / " · Zins in USD": it qualifies the RATE, not the amount) marks each scenario rate on the hedged surfaces (compound interest, retirement and goal savings through `CalculatorOutputs` with `engine="tool"` and a non-USD locale; emergency fund and time to target on `hedged`; the Money Jobs projection table on the locale, because the plan's own `hedged` is false when the fund is already funded while the table still comes from the hedged engine, a live defect found 2026-11-12). Where a hedged DIFFERENCE is stated (the Money Jobs business idle comparison, the idle-cash result), `tools-shared.scenarios.hedgeNote` says the rates are in US dollars and the difference includes the currency's usual move. Reason (W-B review): for a non-USD reader the figure grows at the dollar rate PLUS the currency's usual fall, so a bare "Conservador (7%)" beside a line growing ~13.6% a year in reais understated what it showed; the disclaimer at the page bottom was the only explanation. Never put a stablecoin word back on a label: `GENIUS-COMBO-1` checks label + tooltip as a group (earn OR rate words) and keeps tool catalogues' stablecoin mentions to a named list.
- **B2B card numbers: script RETIRED (Phase 7 M1+M2+NF1/2026-05-13; retired 2026-07-07, MSG-07):** `scripts/derive-b2b-card-numbers.mjs` _(⚠ NOT REACHABLE — see `5.458`)_ was deleted — its target keys (`diboasResult`/`bankResult`) no longer exist because the shipped Two-Worlds cards are qualitative (Bar 2026-06-30, no numbers). The underlying rule STANDS: if numeric B2B result figures ever return to `landing-b2b.json`, derive them from canonical rates via a script (restore from git history: `git show 24f8489:scripts/derive-b2b-card-numbers.mjs`) — NEVER hand-roll them. Phase 7 caught a `$11,556 = $10,800 × 1.07` stale-7%-era drift this way (M1 finding).
- **Dynamic lesson vignettes via canonical engine (Phase 7 L3a/2026-05-13; rate set by Option A, founder 2026-07-14):** Beat 2 vignettes in `learn-compound-interest.json` carry a `yearlyAmount` numeric field. `CalculatorVignettes.tsx` reads it and computes 12-year FV via `calculateMonthlyContributions(yearlyAmount/12, SCENARIO_RATES.conservative/100, 0, 144)` at render time. NEVER hardcode a `twelveYear` string in translations — when scenario rates change, the vignettes auto-refresh. The lesson uses the CONSERVATIVE 7% scenario (Option A, founder 2026-07-14: one cautious rate for the whole Talk 1 read-narrative, matching the copy, which names an "illustrative constant 7%"; the calculator below still shows 7/10/14). Do NOT "fix" it back to `SCENARIO_RATES.historical`. It stays unhedged per Q7a/R2 — non-USD locales see the same pedagogical math, NOT effective-rate APY.
- **Inflation/depreciation rate unit convention:** `FALLBACK_MARKET_DATA.inflationRates.*` and `exchangeRates.*.annualDepreciation` are stored as **decimals** (0.045 = 4.5%, 0.03 = 3%). `bankRates.*.savings` and `scenarioRates.*` are stored as **percent** (4 = 4%, 0.32 = 0.32%). When passing to formulas, divide percent-shaped values by 100 first; pass decimal-shaped values directly. Phase-7 caught a pre-existing `inflation/100` double-conversion bug in `EmergencyFundCalculator` this way — the existing precedent is `apps/web/src/lib/inflation-impact/calculator.ts` (~line 73; `selectInflationRate` returns a decimal, no `/100`). (Former precedent file `useGoalCardData.ts` deleted 2026-07-07, MSG-07.)
- **Shared tool disclaimer carries currency-hedge sentence (Phase 7 Q5b/2026-05-13):** `tools-shared.disclaimer` (4 locales) includes the "diBoaS scenarios are calculated in US dollars; for non-US currencies, the local-currency total combines the scenario's dollar result with how your local currency typically moves against the US dollar over time, or, in the "Since 2010" mode of the Goal-Based Savings Calculator, with average exchange rates for each period since 2010 (mostly five-year periods; the latest ends May 2026)" sentence (W-D2 `5.934` added the "Since 2010" clause, guarded by DISCLAIMER-BASIS-1, which reads the FX buckets' last end date and fails when MP-9 moves it; reworded 2026-11-11, `5.871`/DR 3d: the earlier "returns are shown in digital dollar" paired a return with the stablecoin word; the founder's merge approves it as owner of Legal). Renders on every `ToolPage`. MiCA Art. 13 / CVM 3 / FTC compliance — do not strip this without legal review.
- **FX anchors are units of local currency per 1 USD (`5.848`, market program MP-1a).** `constants.ts` `exchangeRates.rates.*.historicalRateStart`/`End`, like `rateToUsd` and `monthlyFx.json` `closeLocalPerUsd`. The euro pair was stored as USD per EUR (1.4272 → 1.1706) while the calculator divides by both the same way, so the live "Since 2010" result showed the euro gaining about 22% where it lost about 18%. Never store an anchor the other way round; FX-ANCHOR-1 fails it. The dated euro correction note under the retrospective result (decision B-13) ran its four weeks and was deleted with its constant, helper and copy key (`5.848`). The forward rates are not affected: they stay the founder-signed FX-16 D1 constants. **The card's yearly rate is computed from its own two anchors** (`5.854`, 2026-11-10; EUR 1.22%, BRL 6.19%); the stored `historicalCagr` fields were removed. The BRL forward fallback `annualDepreciation` 0.0621 is a separate quantity and unchanged; PA1 was re-signed at the card's computed 6.19% (DR-2026-11-10 answer 7) and now checks the product's retrospective calculator. ⚑ Open for plan MP-9: the euro rates are monthly averages measured between the anchor DATES (195 months between the averages would give 1.23%), and the card shows the rate's growth beside the currency's loss in dollar value (BRL 6.19%/yr vs −62.6%; the value-loss rate is 5.83%/yr): one basis per card is MP-9's. The card's sentence says "weakened", so a currency whose anchors show it strengthening needs other wording ×4 before it gets anchors (guarded in `calculator.test.ts`). The retrospective card's rate notes and loss card are written in the reader's number convention (`formatRetrospectiveNumber`, `formatRetrospectiveChange(value, locale)`, the percent through `@diboas/format` per PCT-1): the `5.820` carve-out. The two dollar values follow the reader too ("US$ 1.441", "1.441 $") since docs #452; the older rule C32 (always en-US) is gone: "$1,441" reads as one and a half in three of the languages.

## Asset History & data provenance (already in place — do not regress)

- **The first offered start year names the month the asset's series starts in, from the data** (`5.856`, market program MP-1c): `assetHistoryFirstPartialMonth()` gives the first month when it is not January (DAX June 2010, MSCI World February 2012), shown through `inputs.startYearFromLabel` ×4. Never hard-code a month into a year label again (the old "2010 (from July)" was wrong for DAX and silent for MSCI World).

> Authoritative model: `docs/tech/financial-calculations.md` §"Path-Dependent FX Hedge". The entries below are the asset-history-specific wiring + data-source provenance.

- **Asset History monthly-precision FX path (Audit follow-up/2026-05-23):** for `/tools/asset-history` ONLY, cross-currency math uses monthly-precision FX from `monthlySeries.fx[CURRENCY]` via `buildFxLookup` in `lib/asset-history/calculator.ts`. Each month's contribution converts to asset-native currency at that month's `closeLocalPerUsd`; terminal converts back at end-month's rate. Forward-fill (largest `ym ≤ requested`) handles end-of-window gaps (historically the ECB FX file lagged the prices; since plan `5.760` increment 2 the store-published prices and FX end on the same month, but BTC is still appended separately and can end a month after the FX until increment 3). This is DIFFERENT from `calculateMonthlyPathDependentHedge` (used by Goal Savings retrospective via `calculatorPathDependent.ts`) which walks 5-year `FxBucket` averages from `historicalAnchors.fxBuckets`. Both are path-dependent retrospective models; monthly-precision is required for asset-history because DCA buys real units at real prices and any FX smoothing biases the unit count. The `displayCurrency` arg on `calculateAssetHistoryDcaReplay`/`calculateAssetHistoryLumpSum` (`'USD' | 'BRL' | 'EUR'`, default USD) gates the FX path: same-currency cases skip the conversion entirely. NEVER reintroduce the prohibited forward-projection explicit-FX phrasing here either — this is retrospective using known historical rates, not projected forward rates. Source: `docs/tech/financial-calculations.md` §"Path-Dependent FX Hedge" → "When to use which".
- **Asset native currency map (Audit follow-up/2026-05-23):** `ASSET_NATIVE_CURRENCY` in `lib/asset-history/calculator.ts` defines each asset's pricing currency: USD for BTC/SP500/QQQ/MSCI_WORLD/GOLD/TLT; BRL for IBOVESPA; EUR for DAX. The UI's `displayCurrency` is derived from `localeKey` (en→USD, pt-BR→BRL, es/de→EUR) and passed to the calculator. Cross-rate composition handles all 9 combinations (3 display × 3 native) via USD as the pivot currency.
- **A8 MarketDataContextProvider SSR pre-warm (Audit follow-up/2026-05-23):** every calculator-bearing page server-side awaits `marketDataService.get()` and wraps children in `<MarketDataContextProvider initialSnapshot={…}>`; the tools layout sends `toClientSnapshot(snapshot)`, without the monthly series (C2-S G4, finding 13: they put ~300 KB into every tools page; TOOLS-PAYLOAD-1). The provider calls `marketDataService.primeCache(…)` synchronously on every render — before child components call `getSync()` — so calculators get live data on first paint. Until C2-S G4 a `metadata.source` label check skipped the browser prime whenever both sides said "fallback" (always, today), so the browser rendered the bare constants. `primeCache` is idempotent per snapshot object, keeps series already loaded, stores a stale snapshot as stale for 60 s and never extends a cache's lifetime; `get()` loads only the series when a primed snapshot lacks them (MDS-READ-1). Eliminates the hydration-time depreciation flip (forward tools on `/`) AND the silently-stale-fallback issue (tool pages that never call `useMarketData`). Wired in `/tools/layout.tsx`, `/page.tsx`, `/business/page.tsx`, `/learn/compound-interest/page.tsx`. NEVER skip the wrap when adding a new calculator-bearing route. **Naming note:** intentionally `MarketDataContextProvider` (not `MarketDataProvider`) to avoid collision with the existing `IMarketDataProvider` interface (the SDK-adapter abstraction in `lib/market-data/types.ts`).
- **BTC pre-2014-09 backfill via CoinMetrics (Audit follow-up/2026-05-23):** `monthlyPrices.json` BTC series is spliced — CoinMetrics community-tier `PriceUSD` daily 2010-07 → 2014-08 (aggregated to monthly OHLC) + Yahoo Finance BTC-USD 2014-09 onwards. Splice point validated at 2014-08-31 → 2014-09-01 (2.6% day-to-day drop, within normal BTC volatility). BTC 2010 DCA $100/mo now produces ~$534M LOW-confidence result, INSIDE the research-anchored $500M–$1.5B legacy range — independent validation. Fetcher: `apps/web/scripts/data-fetchers/fetch-btc-coinmetrics.mjs`.
- **MSCI World 2010-2011 gap intentional (Audit follow-up/2026-05-23):** URTH ETF (the MSCI World tracker) launched January 2012; pre-2012 MSCI World data is gated behind MSCI Inc's licensed feed. Substituting a proxy (e.g., ACWI) would introduce ~1-2pp annualized methodology drift for 19 months. Decision: keep the 2012-01 data floor; calculator throws `AssetHistoryDataError` for `MSCI_WORLD` `startYear ∈ {2010, 2011}`; UI catches and renders no result panel.
- **TLT historical loss is real, not a calc bug (Audit follow-up/2026-05-23):** TLT 2016 DCA $100/mo produces -1.5%/yr annualized (terminal $10,632 from $12,500 contributed). This is historically accurate — long-duration (~17yr) Treasuries lost ~50% peak-to-trough during the 2022-2023 Fed rate-hike cycle (10y yield went from 0.5% to 5%). Coupons recovered some price loss but not all. NEVER assume a result that looks "wrong" is a bug — verify against the underlying price/FX path data first.
- **Gain/loss badge + asset-description tooltip (Audit follow-up/2026-05-23):** Asset History renders `(+N%)` green / `(−N%)` red gain badge next to terminal value, plus a `<sup>?</sup>` tooltip on the asset selector explaining the asset's character and risk dynamics (e.g., TLT's rate sensitivity). Per-asset descriptions live in `tools-asset-history.json` `inputs.assetDescriptions.{ASSET}` × 4 locales. `gainBadgeTooltip` lives in `tools-asset-history.inputs` (not `tools-shared` yet — if/when other tools add gain/loss badges, MOVE to `tools-shared.labels.gainBadgeTooltip` for DRY).
- **USD-equivalent badge on forward tools (Audit follow-up/2026-05-23):** non-USD-locale users on Compound Interest / Retirement / Goal Savings / Emergency Fund / Time-to-Target / Idle Cash see "≈ $X USD today" next to their amount input. Rendered by `UsdEquivalentBadge` from `@/components/UI` — pure presentation, no math change. The forward-tool math continues to use the effective-rate hedge model (`(1+usdYield)(1+depreciation)−1`) per the existing Phase 7 prohibition. Inflation Impact / Currency Depreciation / Card Fees intentionally do NOT receive the badge (those tools have no implicit USD step).
- **Typed amounts are read in the page's language (`5.820`, 2026-12-25):** `<input type="number">` reads "2.700" as 2.7 in every locale. An amount field is a text field with `inputMode="decimal"`, read by `parseAmountInput(text, locale)` (`apps/web/src/lib/tools/amountInput.ts`); `null` means unclear: never a result, and the message only once the field is left ("2.70" on the way to "2.700" is no mistake). Numbers in result lines go through `formatNumber(value, locale)` / `formatPercent`, never `toFixed`. Done for Emergency Fund, Inflation Impact, asset history and currency depreciation through `useTypedAmount` / `useTypedCount` (`apps/web/src/lib/tools/useTypedFields.ts`, on `useTypedNumber`), for Money Jobs, compound interest, goal savings and retirement through `useControlledAmount`; for card fees, idle cash and time to target through the same hook plus `useControlledPercent` / `useControlledCount` (`apps/web/src/lib/tools/useControlledFields.ts`) and the shared `ToolNumberField` / `ToolResults` (`components/Sections/ToolNumberField`; gate TOOL-NUMBERS-1). Their `presentation="contextual"` is the same calculator with neutral words and two equal cards, for lessons and the Practice app; the website page keeps `standard`. The contextual inflation note names the month of the rates (`INFLATION_RATES_MONTH`): change it together with the rates. **A text these calculators read must be packed for Practice in the same pull request** (`TEXTS` in `packages/practice-tools/build.mjs`).
- **Test-vector schema v2 (Audit follow-up/2026-05-23):** `TEST_VECTORS.json` schema bumped from `tools-test-vectors-v1` → `v2`. Only difference: `assetHistory` `mode-comparison` scenario carries explicit `lumpSumAmount` + `dcaAmount` (replaces single `amount` field). Auditor implementations MUST key into each leg via the explicit fields. All other 139 scenarios byte-identical to v1. (Schema later bumped to `v3` + 140 vectors during FX-16 adoption — see `docs/audit/AUDIT_HISTORY.md`.)

---

- **Monthly market-data rows are TRUE month closes as of 2026-07-11 — do not "restore" the old May-2026 values:** the 2026-05-23 refresh had shipped partial mid-May candles as May closes (SP500 742.72, QQQ 714.51, IBOVESPA 177650, BRL 5.0134 …). They were corrected on the `data-hygiene` branch to the real closes (754.5361 / 737.4995 / 173788 / 5.0563 …, Alpha Vantage cross-verified) and June 2026 was appended. A diff that "reverts" these numbers is reintroducing the partial-candle bug, not fixing drift. Guard class: F-M2 gate in `compute-regime.mjs`; incident record deleted; this entry is the surviving record.

## Website decisions — copy, locale, tools and gates (already in place — do not regress)

_The investor vertical and its room were removed on 2026-10-30 (founder, register `5.708`); their entries left this file with them._

- **B2B ramp rows render NO cap (D-005; wired 2026-07-07, messaging fix plan MSG-01).** `landing-b2b.fees.rows.{add,cashOut}.diboas` templates carry no `{max}` slot ("no cap" / "sem limite" / "sin límite" / "ohne Obergrenze"); `buildAllFeeValues` provides only `{rate,min}` for those rows. Never reintroduce a `maxFee` override (the deleted `B2B_DEPOSIT_MAX_FEE = 2500` was the superseded pre-D-005 cap; a bare override removal would silently fall back to the **B2C $250** cap — template and code change travel together). The landing is protected by being fully service-driven (no cap literal exists to drift).
- **⚠️ CORRECTED 2026-08-31 (PENDING_ALL 5.104) — THERE ARE NO FEE CAPS. The entry that stood here recorded the per-market `$25 / €25 / R$25` sell/exit caps (D-MSG-6, 2026-07-07) as current; **FE-1 (2026-08-03, FEES.md v3.5) removed ALL caps** and Monetization re-confirmed it 2026-08-29 (`Q-MON-5`: the capped B2B example "must be retired/rebuilt"). Because this register is what CLAUDE.md tells you to read _before touching fee surfaces_, the stale entry meant the caps could be re-added FROM the register — that was the whole of 5.104. **Current truth: Add money 0.48% · Strategy exit / sell 0.39% · Cash out 0.48%, with a per-position minimum of $0.25 / €0.25 / R$0.25 and NO maximum.** A $10,000 sell costs **$39**, not $25. Per-market _minimums_ remain per-currency; `formatCurrency(…, locale)` still renders the `{min}` slot. Do NOT reintroduce a `{max}`/cap slot, a "capped at" literal, or a capped worked example in any locale. Live copy still carrying the cap is tracked as 5.103. **Verified at source 2026-08-31:** `docs/full-view/FEES.md` v3.5 rows ("no cap", caps "removed by FE-1a") (and, until its removal on 2026-10-30, the investor figures registry) — all three already read **"no cap" / "sem limite"** (status `active`). The superseded entry claimed `feesCanonical` _pinned_ the caps; it never did. Live copy still saying "capped at $25" therefore contradicts the canon, the figures registry and this register at once (5.103).**
- **EU card-fees copy is post-IFR (D-MSG-4/5, 2026-07-07).** es/de `tools-card-fees` hero + help state the honest effective range **0,4–1,0%** (EU IFR; engine default `processorFeeRate` es/de = **0.008**). Never copy the US "2.5–3%" framing into the EU locales; the hook is fee _visibility_, not fee size. en (2.9%) and pt-BR (3.0%) keep their genuine market rates.
- **German marketing register is informal "du" (D-MSG-1, 2026-07-07).** All de marketing/product copy (common.json UI chrome, share, cookie consent, the tools, including the tools-shared disclaimer) uses du/dein (lowercase). Formal "Sie" survives ONLY in the legal pages (`legal/*`); the crypto/MiCA disclosure keys use du too. (The Demo and Dream flows and `preDream.legalNotice` were removed by P13; corrected in W-D2.) Beware 3rd-person false positives: "sie/Sie/Ihr(e)" meaning she/her (Adelaide), they/their (banks, protocols, the numbers, the simulation) must NOT be du-ified.
- **Spanish locale targets peninsular Spain (D-MSG-2, 2026-07-07).** cartera (not billetera), móvil (not celular), cartera de inversión (not portafolio), añadir (not agregar/ingresar in labels), importe (not monto), claves (not llaves), monitorización. LATAM vocabulary is a defect; sweep grep: `billetera|celular|portafolio|computadora|\bplata\b`.
- **~~Strategy-card content is dormant-by-design~~ — SUPERSEDED 2026-12-29 (plan P34, register `5.1136`).** The founder retired the ten named strategies from the website; `strategies.json` (cards included), the page, its components and `landing-strategies.ts` were deleted, and `/strategies` redirects home. RETIRED-SURFACES-1 (`retiredStrategies.test.ts`) keeps them out.
- **Currency-depreciation vintage labels derive from the anchor window (Data Vintage P-4/P-6; 2026-07-07, MSG-08).** `output.retrospectiveNowLabel` (`{asOfMonth}`) and `retrospectiveLossNote` (`{years}`) are fed from `CurrencyDepreciationRetrospectiveResult.anchorStart/anchorEnd` (the locked `historicalAnchorStart/End` constants). Never hand-type an end month or a year-span into these i18n strings — they rot when the series appends. Series-START year literals ("since 2010") are locked anchors (marked do-not-refresh) and stay literal. Protocols TVL vintage is single-dated (February 2026 across all three mentions — down-dated conservatively per P-4); when TVLs are actually re-verified, update ALL THREE strings (`tvlFreshness`, `tvl.source`, `footer→lastUpdated` equivalent) together.
- **`/market` editorial pt-BR/es/de is `claude-reviewed` (D-MSG-10, 2026-07-07).** `_translation_status` flags in `regime.json`/`signals.json` were upgraded from `machine-draft` after a full review pass. **[Superseded rider corrected 2026-08-13:** the professional-translator gate was COLLAPSED by the founder 2026-07-15 (native 4-locale approval ruled sufficient) and `MARKET_INDEXABLE=true` has been LIVE since 2026-07-17 (5.38 CLOSED; robots index,follow + hreflang + sitemap verified in prod) — the earlier sentence here claiming the translator pass "remains the gate" was stale. What survives = the discipline: new editorial edits keep the per-locale objects in sync, in-register, and re-run `pnpm validate:market-data` (jargon gate).**]
- **Conservative (7%) is the emphasized default scenario — a founder ruling, not a bug (P2-c, 2026-07-10).** `HIGHLIGHTED_DEFAULT = 'conservative'` in all three compound engines (`calculator.ts`, `calculatorHedged.ts`, `calculatorPathDependent.ts`) and TimeToTarget's card highlight. In the chart and legend of a tool page it is the thicker line (`chartLine(scenario, emphasized)`); talks and stories emphasize none. Historical (10%) stays visible but unhighlighted — under-promise with the canonical user-yield figure. Do NOT "fix" the highlight back to historical. The F-6 family is CLOSED (founder rulings 2026-07-11): `INFLATION_IMPACT_SCENARIO_USD_PERCENT = SCENARIO_RATES.conservative` (7 — do not "fix" back to historical; the stress-harness mirror uses 0.07 and the vectors are regenerated). The lesson Beat-2 vignettes are NOT a historical context: they use Conservative-7% since Option A (founder 2026-07-14; see the vignette entry above). Historical (10%) stays visible in the calculators' 7/10/14 set. **Emergency-fund extended to Conservative-7% (A2, founder ruling 2026-07-13):** `EMERGENCY_FUND_SCENARIO_USD_PERCENT = SCENARIO_RATES.conservative` (was `.historical`), and the result card reads the `scenarios.conservative`/`conservativeTooltip` labels. The golden-path diBoaS timeline moves from ~57 to ~61 months (lower assumed yield = more months, strictly more honest). Do NOT revert emergency-fund to historical.
- **Dream Mode result honesty — retired with Dream Mode (P13 PR-2, 2026-11-20).** The data-viz honesty cluster (canon UX-60/61/63: projections at 0 decimals, an "assumed" rate framing, the outcome shown as a range across scenario paths) lived in `components/PreDream/screens/ResultsScreen.tsx`, deleted with Dream Mode. The canon rules stand for any future projection surface; the `/tools` calculators are the reference implementation. The `/market` outage banner once paired with it (`market/page.tsx`, full/partial fallback via `fallbackMessages.*`, `role="status"`) is unchanged.
- **The weekly `/market` workflow gates by GATE CLASS — bot-written output blocks BEFORE the PR, human-owned fields block ON the PR (2026-08-31, PENDING_ALL 5.151).** `generate.mjs` never writes the research-memo voice (`regime.summary.<locale>.{short,detailed,mixed_signals,key_*}` — its own docstring says "PRESERVED (editorial-owned, never touched here)"). On 2026-08-24 the memo-figure gate (5.128) was added into the **bot pre-flight** bundle; on 2026-08-31 — the first weekly cycle with it — a drifted figure failed the step, the job died at line 75, and **`Open refresh PR` never ran**. No PR meant the founder-ratified **AUTO-HOLD** policy had nothing to hold (it assumes a PR exists and simply waits) and the miss was invisible except a failure email. The rule now: a gate over output the bot WRITES (drift `--check`, jargon, market + analytics-sdk tests, prettier) blocks pre-PR, because the bot can always satisfy it by regenerating; a gate over a field a HUMAN owns is **reported** pre-PR (`continue-on-error`, `id: memo`) and enforced by the PR's own CI battery, where a human can actually fix it on the branch. **The honesty guarantee is unchanged — a stale memo still cannot MERGE** (`memoFigureReconciliation` runs in full CI via `MARKET_REFRESH_PR_TOKEN`). When the memo is stale the PR opens with the title "MEMO REWRITE REQUIRED", the `memo-rewrite-required` label and the orphaned figures quoted in the body. **The memo step must EXIT NON-ZERO when stale** (it renders as failed-but-continued): if it exits 0 the step looks green while the memo is drifted, and `continue-on-error` becomes dead configuration that can never fire — caught in this change's own self-audit. It also collects orphans across ALL locales (`sort -u`), never `head -1`, which would show one locale and hide the rest. **Do NOT "simplify" this back into one vitest invocation** — that re-creates the deadlock (bot pre-flight asserting an invariant only a human can satisfy). Sabotage-proven 2026-08-31: injecting a figure the engine does not publish leaves the pre-flight green (317 pass) and fails the memo gate naming the exact orphan. Paired change: the cron moved to `17 6 * * 1` and `market-refresh-watchdog.yml` alarms if no run started in 24h. **The 2026-08-31 run was NOT dropped — it fired 7h19m late (13:19 UTC) and failed at the same memo gate** (the "dropped" wording here and in `infrastructure.md` was corrected 2026-09-06). That correction matters twice: it is the accurate failure record, and it is why the watchdog sits at `0 22 * * 1` rather than mid-morning — **a check placed inside the delay envelope produces false alarms, which train people to ignore the alarm.** _(Since 2026-12 (plan `5.1122`) the watchdog runs Tuesday 22:00 and checks that a run was created since Tuesday 00:00 UTC, no longer that the newest run is at most 24 h old; see § Market data store, "The weekly refresh runs on Tuesday at 02:07 UTC".)_ Do NOT move it earlier to "catch it sooner".
- **`/market` data_status panel is AUTO-GENERATED — never hand-edit (B3, 2026-08-11).** `regime.json#data_status` + `data-status.json` are both written by `generate.mjs` from ONE derivation (`apps/web/scripts/market-refresh/lib/data-status.mjs`: per-cadence-class status rules — weekly-friday F-M3 14-day laggard window, BTC doc-02 §5.1 expected-confirmed-month, M2 print-overdue, the weekly ETF record — plus derived `overall_confidence` HIGH/MODERATE/LOW and ops-facing EN message templates). The F-M6 mirror holds by construction; `generate.mjs --check` + the golden test (`dataStatusDerivation.test.ts`, derive-from-committed-computed == committed panel) make a hand edit un-mergeable. A cycle-specific message nuance goes into the module's templates (or an editorial-override for rendered copy), NOT into the JSONs.
- **Market pipeline FRED series are single-source BY ACCEPTED DECISION (data-chain parity audit, founder-ordered 2026-08-13).** BTC monthly closes get dual-source verification (Yahoo vs CoinGecko ≤0.5% divergence, `assertBtcCloseVerified`); the FRED series (DTWEXBGS, DGS10, NASDAQCOM, M2SL) deliberately do NOT — FRED is the official/primary publisher and no independent second publisher of these exact series exists. The compensating corruption net is the quality gate's per-series bounds: outlier limits (DTWEXBGS 8%/day, NASDAQCOM 16%, DGS10 0.6pp absolute, M2SL 10%/month since 2026-10-21, `5.626`) + recency windows (DTWEXBGS 14d, DGS10/NASDAQCOM 7d, M2SL 92d) + schema/monotonicity checks, all fail-closed (no files written on breach). Do NOT "complete" the symmetry by adding a scraped second source for FRED data (worse provenance than the primary), and do NOT remove the bounds because the source is official. New market views state their per-source dual-source policy explicitly per the program doc §4 go-live checklist row 7 (PENDING_ALL 5.95).
- **The weekly `/market` refresh must survive a legitimate data state, never assume one (Phase B, 2026-09-29, PENDING_ALL 5.462–5.469, 5.476).** Five of twelve scheduled runs failed since 2026-07-13, and the common cause was a BLOCKING test asserting a data STATE (the live panel is HIGH, the ETF ledger has no gap, the ETF row reads FRESH) instead of a RULE. Standing rules: (1) **tests in `market-data/__tests__` / `analytics-sdk/__tests__` run in the weekly workflow's blocking step, so a test reading committed data may assert only identities or consistency** (build-instant no-op, "no usable week ⇒ UNAVAILABLE, four weeks ⇒ scored", "row agrees with its signal") — rule tests own a frozen fixture (`PANEL_2026_09_07`). (2) **Run `pnpm market:simulate-next-week` for any pipeline change; all scenarios must pass (A normal/monthly not rolled · B skip week · C ETF leg failed; since added: D month-rolls, E incomplete ETF collection, F two unmerged weeks; `--help` lists today's, A to S)** — A and B failed before this pass and are the executable form of rule 1. (3) _(SUPERSEDED 2026-10-28 by C1a / `5.632`: an open refresh PR is now carried, not refused; see the C1a entry below. The original rule, kept as written:)_ **The weekly workflow refuses to run while a refresh PR is open** (first step, before checkout): `create-pull-request` force-rebuilds the branch from main, and an unmerged week's ETF collection is not known to be reconstructible (the route gives no observation date) — do NOT remove or move the guard, and do NOT "fix" a blocked run by closing the open PR unmerged. Remedy is always: rewrite its memo if required, merge it, re-dispatch. (4) _(until MP-12, 2026-12-22; the weekly run now copies a summary instead, see `ETF-STEP-1`)_ **The ETF leg stays fail-open for the score but LOUD** (`status=failed` → `::warning::` + PR-body block); never restore `\|\| true`. (5) **The 14-day staleness backstop blocks only market changes** (founder-ruled; `lib/staleness.mjs` is the single rule; CI enforces via a `HEAD^1..HEAD` path diff, fail-closed). Do NOT move enforcement back into `pnpm test`: this repo's vitest reporter hides a passing test's console output, so the non-market WARNING would become invisible, and a failing one would freeze every lane again. (6) _(the warm-up slots went with MP-12; never replacing the engine's values still holds)_ **`archiveSignals` merges its warm-up slots UNDER the engine's values, never replacing them** — replacing once dropped the record's `variant` and would have published another reason's sentence (5.476); `archiveShape.test.ts` tests that seam. (7) **The PR body's memo findings come from `lib/memo-orphans.mjs`**, not a regex in YAML (the old one showed 1 of 39). Gates: `FLOW-GUARD-1`, `STALE-1`, `MEMO-3`, `SIM-1` in `engineering-gates.md`. **(8) 2026-10-06 (5.478): the same rule applies OUTSIDE the two directories.** Any test that reads the monthly series the pipeline writes (`marketDataService` without mocking it, or `monthly*.json`) gates the refresh PR's CI and must assert rules or values DERIVED from the same committed series — never a band on a moving number or a bounded month count (`asset-history`'s BTC band and DAX `<= 130` were both landmines). Declare it in `releaseGateBoundary.test.ts#PIPELINE_DATA_READERS`, keep it OUT of the bot's blocking step (a failure there kills the run), and make sure `simulate-next-week` scenario D runs its directory.
- **Market view-voice standard — plain language leads, disclosures are native `<details>` (M3.5, founder-ruled 2026-08-14).** The binding cross-view composition every market view follows: (1) **the plain grandmother line leads** — umbrella cards render `summary.plain`'s first sentence (scored) / the macro group sentence (state) as the PRIMARY text with band/condition words demoted to a small meta row; do NOT re-promote the jargon grammar to the lead position. (2) **Card meta colors ride the warm editorial ramp** (teal-deep→teal→ink-soft→defensive→hostile via `data-band`), never the stoplight success/warning/error tokens (Q3-advisory grammar — same rule as the chart/gauge). (3) **All progressive disclosure is native `<details>/<summary>`** (analyst memo, signal-group rows, backdrop condition rows): server-rendered, no JS toggles, no ARIA re-implementations — and **`<summary>` children must be `<span>`s with CSS display** (phrasing-content spec; a `<div>` inside summary is non-conforming, caught by the 2026-08-14 audit). (4) **Only DEPTH collapses, never honesty surfaces** — disclaimers, the data-status panel, and outage banners stay permanently visible; the memo/per-signal detail are the only collapsible layers. (5) Signal-row mobile grid is `auto 1fr auto` — three children, three columns (2-col wrapped the chevron and clipped titles at 375px). (6) Memo openings are cadence-aware FROM DATA (`anchorKind`) — never hardcode week/month wording.
- **The /market data layer is the seven `fetch*` functions in `mock-client.server.ts`, and nothing is planned to replace it (2026-08-13; corrected C2-S G1, 2026-11-28).** `apps/web/src/lib/analytics-sdk/mock-client.server.ts`: seven view-parameterized fetchers (the seventh, `fetchEtfWeekFlows`, since 2026-12-23) + the `fetchInitialAnalyticsData` composite + the `VIEW_DATA_LOADERS` static-import map read the committed `apps/web/data/market` files through the per-view loaders. Exactly TWO runtime consumers (`MarketViewShell`, `UmbrellaView`); every `lib/analytics-sdk` import inside `components/Analytics/*` is `import type`. No diBoaS Analytics product, SDK or serving layer is planned (the founder: none "for now", `DR-2026-11-11-market-cleanup-decisions` item 13), so the "swap seam" and its contract deltas (doc-07 envelope, doc-09 `get*` names) no longer apply; the names `mock-client` and `analytics-sdk` are historical. `RegimeDataProvider` never existed.
- **`HistoricalRegimeChart` point fills use the warm editorial ramp, not the stoplight tokens (B5 / F-2, 2026-07-13).** `POINT_FILL_BY_REGIME` maps VERY_FAVORABLE→`--editorial-teal-deep`, CONSTRUCTIVE→`--editorial-teal`, NEUTRAL_MIXED→`--editorial-ink-soft`, DEFENSIVE→`--editorial-defensive`, HOSTILE→`--editorial-hostile` (teal-deep → teal → ink-soft → deep-copper → rust — the same copper↔teal family as the RegimeScore gauge + RegimeLabel pills). Do NOT revert to the semantic `--text-success/warning/error-accessible` green/amber/red tokens — that grammar reads as buy/sell (Q3-advisory) and clashes with the warm `/market` palette. Token-only (no hex). The chart went LIVE with the 2026-08-04 cycle and the recolour was render-verified in production 2026-08-11 (Docker MCP, EN desktop — teal family / ink-soft / copper all correct, no stoplight grammar). **[Corrected 2026-08-24:** this entry previously recorded "`synthetic_seed: false`, 52 real snapshots" — that count was FALSE; 44 of those 52 were pre-engine seed, and PENDING_ALL 5.27's closure rested on the same false premise (superseded by 5.127). What the chart may publish is governed by the provenance entry below.**]**
- **`/market/backdrop`'s lead reports CHANGE or persistence, never a level, and carries no score (2026-08-24; PENDING_ALL 5.140 + 5.141).** The state view's lead is `signals.json` → `groups[macro_environment].state_view.lead`, generated from `templates/state-beats.json`: a points-free opening plus one BEAT per condition in the fixed order dollar, rates, liquidity. A beat selects on whether the signal's state DIFFERS FROM THE PREVIOUS RUN DAY in `run-archive.jsonl` — **never on the level**. A level-based lead says "the dollar has slipped below its trend" every week it happens to be below: on 2026-08-24 that would have been three weeks stale (MAC-01 crossed 2026-08-04 and had held for four runs). **With no prior run a beat resolves to HOLD, never MOVED** — claiming an unevidenced move is the failure that matters. Guarded by `stateLead.test.ts` (sabotage-verified on the fail-safe direction). **Do NOT reintroduce durations** ("for six weeks"): the archive starts 2026-07-11, so any duration is a floor, not a measurement; "still" and "keeps" carry persistence without asserting a length. **Do NOT put the points parenthetical on this view** — MM-2 gives state views no score, which is why the openings live in `state-beats.json` and `group-summaries.json` (rendered on the scored Bitcoin view via `SignalCardsGrid`) is left untouched. **MAC-02 copy stays change-relative** ("money has not got cheaper") because the signal measures the 10 year against its own 20 week trend, not the absolute cost of money. The depth sentences use the `*Precise` slots (2 decimals): the shared `scaleDigits` rule rounds >=100 to whole numbers, which is right for a BTC price but renders the dollar index as "119 against a 120 trend, 1% below" when the real distance is 0.69%.
- **Market pipeline writes are ATOMIC, and the run archive tolerates a torn tail (2026-09-13; PENDING_ALL 5.302, gate PIPE-2).** Every whole-file write in `apps/web/scripts/market-refresh/` goes through `lib/atomic.mjs` (temp + `fsync` + `rename`) — `run.mjs`, `generate.mjs`, `providers/inrepo.mjs`, and `market-data/publish.mjs` (which replaced `tools-monthlies.mjs` in plan `5.760` increment 2). Do not reintroduce a bare `fs.writeFileSync` on a path: it truncates first and streams after, so a crash leaves a TRUNCATED `computed.json` that is not valid JSON and kills the NEXT weekly run, a week later. Three details are load-bearing and wrong in the naive version: the temp must sit in the **target's own directory** (cross-filesystem `rename` is not atomic — `EXDEV` — and `os.tmpdir()` is usually another mount); `fsync` precedes the rename; and the temp cleanup lives in its own `try/catch` so it cannot mask the caller's error. `lib/jsonl.mjs#readJsonlTolerant` is the single rule for reading an append-only ledger — `run-archive.jsonl` uses it: a torn tail read without it threw a bare `SyntaxError` out of the middle of a weekly run.

- **The run archive stays APPEND-ONLY; duplicate run DAYS are collapsed on READ (2026-09-13; 5.302).** Making the ledger "idempotent" by rewriting same-day lines was considered and REJECTED: a correction re-run is a real event, and a provenance authority you edit is not one. The single collapse rule is `lib/archive.mjs#readArchiveRows` + `#runDayIndex` (later line wins for a day), which replaced three separate copies of the same parse loop in `priorRunSignals`, `realSnapshotCount` and the historical append. Add a reader here, not another copy.

- **A pipeline script must not run because someone imported it (2026-09-12; 5.313, gate PIPE-1).** All four writing entry points gate `main()` behind `lib/invocation.mjs#isDirectInvocation(import.meta.url)`. An `import()` of `run.mjs` once fetched live data and minted a phantom run day in `run-archive.jsonl` — the 5.137 defect class through a different door. Two footguns are recorded in that file because both were hit: `` `file://${argv[1]}` `` breaks on percent-encoded paths, and `pathToFileURL(undefined)` **throws** under `node -e`, so a guard that crashes instead of returning `false` is worse than none.

- **MM-2 "a state view carries no score" has ONE definition: `lib/market/viewRegistry.ts#MM2_SCORE_FRAGMENT` (2026-09-14; 5.174/5.318).** It was previously three regexes across two test files and nothing in shipped code, and the umbrella's fallback published `summary` — which ends with the points parenthetical by design — onto the backdrop card. `stateCardLine` now REFUSES a score-carrying fallback; a state card without a plain line still renders its conditions, so refusing is cheap. Do not re-inline the pattern, and do not "restore" the unconditional fallback.

- **`delayed_after` is shipped per source so freshness can be re-evaluated at READ time without a second copy of the cadence policy (2026-09-12; 5.173, gate PIPE-5).** The doc-02 rules stay in `apps/web/scripts/market-refresh/lib/data-status.mjs`; `src/lib/analytics-sdk/freshness.ts` does arithmetic against the shipped instant and nothing else, and is DOWNGRADE-ONLY (time never makes a stale source fresh). The two `overall_confidence` rules must stay exactly equivalent — they diverged once on a `null` `stale_after`, where the pipeline's `run > new Date(null)` compares against the epoch and reads "already stale". **`STALE` is reachable** and must stay so: it had an icon and a four-locale label and no producer, so a source past its threshold dropped the headline to LOW while its own row still said "Delayed" and nothing named the cause. The hero badge reads `dataStatus.overall_confidence`, never the frozen `summary.confidence_level` (5.131 in reverse).

- **ETF-01 is scored from the store's weekly summary (plan MP-12, 2026-12-22; gates ETF-WEEKLY-1, ETF-DAILY-1, SUSP-1..3).** The private store decides the week (`etf-daily/`), its summary holds aggregates only, and `publish-etf-weekly.mjs` copies the named fields into `etf01-weekly.json`, the one file `run.mjs`, `compute-regime.mjs` and the simulator read. Do not regress: (1) never copy a field that is not on the allow-list: this repository is public; (2) only the week that is due counts (`expectedReference`: from Tuesday 00:00 UTC, the Friday before), so an old record can never be scored again; (3) no reading has no date and 0 points, and its reason sets the wording and the confidence (`NO_READING`); (4) never say that a second source confirmed the figures unless the summary says so; (5) a correction (`run.mjs --correct-etf`, then `generate.mjs`) keeps `computed_at`, touches ETF-01 alone and appends an archive line; the last line of a day is the day's result; (6) `ETF01_SUSPENSION.active = true` is the rollback: it wins over any data, the scale is not renormalised, confidence is capped at MODERATE; (7) a declared variant missing a locale throws; (8) a pause and its end are told as changes in our data, never in the market, and each pause is dated to itself (`lib/coverage.mjs`, never inferred in the page); (9) UNAVAILABLE never borrows the restrictive word. (10) the daily bars (part B): `generate.mjs` writes ETF-01's `week_flows` into `signals.json` only when the public file is the one behind the published reading (same Friday, same total), and stops otherwise; the record stays on the server (`fetchEtfWeekFlows` checks it, `localizeSignal` drops it), and the browser gets finished rows; amounts are always millions with one decimal, the main provider's own precision, so its days add up (the backup's can differ by rounding); one colour, because no direction is good or bad news. (11) `coverage.unread_weeks` names the chart's runs without a reading and says the score may have moved only where the measure was worth points beside the gap. (12) The source note at the foot differs on the Bitcoin view alone (`market-bitcoin.dashboard.dataSource`): it is the one view that names an outside source.
- **A signal group with nothing evaluated is UNAVAILABLE, not WEAK (2026-10-19; gate GROUP-UNAVAIL-1).** `lib/group-summaries.mjs#groupStatus` and `#groupSummary` decide from ONE predicate, `isGroupUnavailable` (every signal in the group UNAVAILABLE), so the status chip and the sentence cannot disagree again; from 2026-07-11 to this fix an unavailable ETF-01 shipped `status: WEAK` beside "unavailable, not weak". Do not regress: (1) an evaluated 0 stays WEAK; partial unavailability keeps the scored band; (2) the row (`SignalCard`) keeps the 0/2, shows the approved `dashboard.freshness.UNAVAILABLE` word instead of the bar, in the neutral ink, and its accessible name is the visible label ("0/2", the title) followed by the Unavailable word and the group sentence, which the generator words per cause, so a missing week is never called a suspension and the 0/2 is never heard alone (WCAG 2.5.3 Label in Name); the open body's copy of that sentence is hidden from assistive tech on that row only, so it is read once; (3) `isSignalGroupUnavailable` also reads the signals, so a payload generated before the status existed cannot render as weak; (4) `UNAVAILABLE` is part of the SDK contract (`SIGNAL_GROUP_STATUSES` in `analytics-sdk/types.ts`) — a provider swap must emit it. No weight, threshold, band or scale changed.
- **The two share-count ledgers are history (2026-12-23, plan MP-12 part B).** `etf-shares-weekly.jsonl` and `etf-snapshot-attempts.jsonl` hold what the retired collection recorded; nothing scores from them or writes them (the weekly append check still compares them with `HEAD`), and `retiredEtfLedgers.test.ts` pins both byte for byte. Never score from them, complete them or delete them: ETF-01 comes from the store's weekly summary alone.
- **Every pipeline JSONL append goes through `appendJsonlLine` (2026-10-20; gate LEDGER-APPEND-1).** The tolerant reader already skipped a torn last line, but a row appended right after it fused with it and was skipped too: a NEW valid row was silently lost (#735 K01/N01). `lib/jsonl.mjs#appendJsonlLine` starts a fresh line when the file does not end in one, in the same write, never edits existing bytes, creates a missing file, and THROWS on any other failure, so a run cannot report a write that did not happen. Used by `run.mjs` (`publishRun.appendFile`), `compute-regime.mjs --archive` and the next-week simulator (which also reads the archive with `readJsonlTolerant`). Do not regress: no raw `appendFileSync` in a pipeline script (a test fails on it; no exemption). A failed `run.mjs` reports the files it had already written (`failureHeadline`), never "nothing written" after a BTC append or `computed.json`. It does not repair a damaged row and makes no fsync/power-loss or concurrent-writer claim.
- **A Money Tools series failure is that series' failure; there is a second attempt the next day (Wednesday since plan MP-3b, Tuesday before) (2026-10-21; gates TOOLS-FAILOPEN-1, RETRY-TUESDAY-1; C1c + C1d).** Never let one tools series (a Yahoo error, a bad bar) stop the weekly run: it is reported in the PR and the run continues. Never make BTC's monthly candle fail-open (the score is never computed over a gap). The Tuesday schedule refreshes only when this week has no successful run and no refresh PR is open; never let it run over an open refresh PR (the 5.464 guard stays first in the refresh job). _(SUPERSEDED 2026-10-28 by C1a / `5.632`: the Tuesday attempt now runs when Monday failed even with a refresh PR open, and carries it; the 5.464 guard step is replaced by the carry step.)_
- **An open refresh PR is carried, never overwritten and never a reason to skip a week (C1a, 2026-10-28; `5.632`; gates CARRY-PR-1, ETF-STEP-1, FLOW-GUARD-1, RETRY-TUESDAY-1).** `carry-open-pr.mjs prepare` runs right after checkout (full history) and decides fresh | carry | refuse; on carry it lays only the data files the PR changed onto `main` (`git restore --source=<PR head> -- <those files>`). Do not: carry a branch with any non-data change (diff with `--no-renames`); carry a data file `main` also changed since the merge base (the PR's copy would revert it); decide the ledger refusal from the PR title (it reads the ledgers with `checkLedgerAppend`, so it clears once fixed); count PRs from forks; run from a ref other than `main`; make the carry, refusal or re-check step non-blocking; publish without the `verify` step immediately before `create-pull-request`; word any remedy as "close the PR" (that loses its week). A carried PR is titled and labelled MEMO REWRITE REQUIRED; the Tuesday attempt skips a week whose run already refused to carry. Tests: `lib/market/__tests__/carryOpenPr.test.ts` (git fixture; never a workflow dispatch, founder ruling B), the YAML wiring in `workflowGuards.test.ts`, the PR-body sections executed in `etfWorkflowMessages.test.ts`, simulator scenario F (the data state of two unmerged weeks). NOT CHECKED until a real weekly run (Tuesday since plan MP-3b) with an open PR: `create-pull-request`'s own update of that branch.
- **A failed append is reported by how much reached the file, and the weekly PR checks the ledgers (2026-10-20; gates PARTIAL-APPEND-1, LEDGER-PR-CHECK-1).** `appendFileSync` can write part of a row and then throw. `appendJsonlLine` re-throws with `partialAppend` ({ path, bytesAdded }; `null` when the size cannot be read, never assumed 0) and never truncates: undoing our own bytes would still be editing an append-only file. The archive append comes after `computed.json` is already listed, so the report names both. A later step could still publish what a failed append left, so `check-ledgers.mjs` runs before it and the PR title says `LEDGER CHECK FAILED`. Do not make that step blocking: a failed step would stop the week's other data from reaching review. Do not make the check repair anything; the owner decides. Never turn a failed read of a committed ledger into an empty baseline (2026-10-21): only a file absent from the HEAD inventory is new; anything else that cannot be read is UNVERIFIED, reported as such, never as damage or as a valid append. A temporary file whose own cleanup failed is a stated limit, asserted as such in `partialWriteEntryPoint.test.ts` (d').

- **The daily-source ETF-01 route (`apps/web/scripts/market-refresh/etf-daily/`, E1 2026-10-20; gates ETF-DAILY-1, ETF-REQ-1) decides the published ETF-01 since plan MP-12 (2026-12-22), in the store's collection.** This repository's weekly run reads only its aggregate summary (`ETF-WEEKLY-1`). Do not regress: one provider per whole four-week window (never mix by day or week); the `> 0` positive-week rule and ≥3-of-4 live in ONE place (`ETF01_RULE`, `isPositiveWeek` in `lib/etf-rule.mjs`), shared with the weekly reader; no override for a provider disagreement that changes the result; rounding sensitivity is reported, never used to change a score; insufficient or unreadable history is UNAVAILABLE + LOW with no invented or renewed dates; R is a calendar Friday, never an observation time; a window outside the calendar's coverage is UNAVAILABLE (`calendar-not-covering`, PR held), never a throw that stops the whole weekly run; a missing provider directory entry never removes a fund. A fund that changes its ticker keeps its first one as its permanent id (`fundId`, `fundNames` in `universe.mjs`): add the new name to `alsoKnownAs` with its evidence and a new version, never a second fund and never a rewritten ledger row. If a provider lists one of the names with a placeholder zero beside the other's figure, that fund-day is contradictory and the week can lose its reading: look there first. Nothing received is dropped (2026-10-21): an invalid or contradictory value for an identifiable fund-day is an `invalid` observation in the ledger, the decision reads the ledger TEXT (not pre-filtered rows), and an older stable value is never reused after a newer invalid one. A provider response is complete only with its body; evidence-storage failures are their own error, never a retried request. The detailed per-fund ledger, raw responses and keys belong only in the private repository: no test or fixture may contain real provider values. The calendar's "coverage remaining" check belongs only in the collection workflow, never in a required test (a date-dependent test is a landmine).
- **Market views, round-3 rebuild (2026-10-21; gates RENDER-GUARD-1, SRC-LABEL-1, PAYLOAD-MKT-1, DATE-UTC-MKT-1, COND-MAP-1, METADATA-FALLBACK-1; register `5.631`, `5.390`).** Presentation-only; no weight, threshold, band, label, copy or emphasis change. Do not regress: (1) a client component is mounted with the fields its props declare, never with a whole loaded JSON object: those objects carry internal `_comment` / `_translation_status` notes that would ship in every page payload (`RegimeScore` takes `{score, max_score, regime_code}`, `HistoricalRegimeChart` takes `{snapshots}`); (2) `RegimeScore` and `SignalCard` skip the animation when IntersectionObserver is absent (R-9), keeping the final value they already render; (3) the Backdrop never uses a group `summary` that carries a score fragment (`MM2_SCORE_FRAGMENT`) as its lead, and renders no empty lead; (4) every date the market views format passes `timeZone: 'UTC'`; (5) `BACKDROP_CONDITIONS` is the one condition map; (6) the metadata fallbacks equal the approved `en` copy.
- **Market pipeline, round-3 rebuild (2026-10-21; gates INVOKE-2, FRIDAY-1, M2-CONTRACT-1, M2-GATE-1, TOOLS-CLOSE-1, TPL-COVER-1, RUN-CLOCK-1, FRESH-BOUNDARY-1; register `5.624`–`5.630`).** No weight, threshold, band, label or scale change; these rules change which data is accepted and can stop a run, never a score computed from valid data. Do not regress: (1) `isDirectInvocation` accepts the entry path as typed or resolved, so a symlinked checkout never exits 0 having done nothing; (2) **a Friday counts as a weekly close only once its UTC day is over** — the chosen conservative convention (K05), not proof of any provider's final close; the holiday fallback applies only to such Fridays; Monday and Tuesday runs are unaffected; (3) the engine refuses an M2 series that is not month starts in strictly ascending order with finite positive values, repeats a month, or skips a month within its last 13 (`assertMonthlyContract`, `M2_MONTHS_FOR_ROC`); the gate checks M2 with its own monthly check (`assertMonthlySeries`: 13 months minimum, not the daily 30; 10 % single-month bound, a corruption detector); (4) a Money Tools month whose stored close (the adjusted close for total-return series) is missing or invalid fails that series through the C1c path: reported in the PR, nothing written for it from that month on, `--check` exits 1; recovery on a later run is tested, not assumed (founder point 3, 2026-10-19); (5) the generator throws on a signal state with no template, and `signalTemplateCoverage.test.ts` derives the states from the engine source; a missing template is never filled by an invented sentence (new copy goes to the founder ×4); (6) `computed_at` is the run's single clock (`TODAY`), new runs only, archive lines never re-stamped; (7) a freshness `delayed_after` is the LAST fresh instant (read time is `now > delayed_after`); the monthly-close deadline is 1 ms before grace day 4 00:00 UTC, and `iso()` keeps milliseconds only when they are not zero.
- **Weekly wording, no client provider, tokenized badges (2026-10-21; gates WEEK-WORDING-1, NO-CLIENT-PROVIDER-1, ANALYTICS-TOKENS-1; owner decisions on the review-gate findings).** Never say "this week" / "a week earlier" against a previous run that is not 7±1 days back (`isWeekApart`): after a missed or extra run the ordinary openers are omitted and a changed condition reads "is now …". Never wrap the market views in a client component that takes the page data as a prop (every section renders on the server; the provider cost ~19-38 KB per page and nothing read it). Size text, spacing and radii in the Analytics badge/card modules with tokens.
- **Monthly series are contiguous; per-source pipeline messages are internal (2026-10-21; gates MONTH-CONTIG-1, FRESH-BADGE-1).** Never append a month that does not directly follow the last row (`assertNextMonth`): the tools leg backfills missing months from the same fetch, oldest first, and stops a series at a month the source lacks; BTC stays fail-closed on a gap (never compute the score over one). A month Yahoo has not closed is missing, never "nothing to do". The `message` of a `data-status.json` source is an ops note in English written at generation time; never render it to readers (the read-time overlay can change the status without changing the note).
- **/protocols TVL figures come from one pull and move only together (2026-10-21; gates TVL-DATA-1, FRESH-REF-1; founder decision on the TVL freshness proposal).** Refresh quarterly with `node apps/web/scripts/protocols-tvl/refresh.mjs` (owner: the founder; review the diff, open a PR), never by hand: the script writes the figures, the pull date and the copy ×4 together. **Never move `pulled_at` without new figures** (it would present an unverified figure as current), never restore an English constant over the localized `tvl.number`, and never re-add a wall-clock age assertion to a unit test (freshness is `apps/web/scripts/data-freshness/check.mjs`: blocks a change to the data, warns elsewhere, the scheduled `data-freshness.yml` is the owner's alert). If the six headline protocols total less than the stated floor, the refresh refuses: the wording needs a founder copy decision. A card DeFiLlama does not report says so; it never keeps an old number.
- **A LOW badge explains itself from the read-time causes (2026-10-21; gate LOW-REASON-1; owner-approved copy ×4).** The reason under the confidence badge is built only from `low_confidence_causes`, which `applyReadTimeFreshness` writes at the same `now` and by the same rule as `overall_confidence`, and only when it is LOW. Never derive the reason separately (a second rule would let the badge and its reason disagree), never use the ETF sentence for a row that is only out of date (it is for `causes.insufficient`, from the row's `confidence_effect`, since MP-12), and never render the pipeline's per-source `message`. New causes get their own approved sentence ×4.
- **Market lane compliance pass (2026-10-18; gates SRC-ROUTE-1, METH-WEIGHT-1, SIM-PARITY-1, SVC-FALLBACK-1, A11Y-MKT-1, SEO-MKT-1, COPY-FALLBACK-1).** These are maintenance, accessibility and data-integrity fixes; none changes a weight, threshold, band or the 14-point scale. Do not regress: (1) **one route for the weekly sources** — `lib/market-sources.mjs` owns the six fetches and windows, the fail-closed gate (with the named `RECENCY_SLA_DAYS`) and the evaluation; `run.mjs` and `data-fetchers/compute-regime.mjs` both call it, so the manual check can never score or `--archive` data the pipeline would refuse (it used to skip the gate, and now refuses the same data the pipeline refuses); (2) _(the separate snapshot step went with MP-12)_; (3) ETF-01 routes outside the engine use `ETF01_WEIGHT`, the scale's top is `MAX_SCORE` (from `BANDS`), the generator's `regime_label` comes from `BANDS[].label`, and the ETF variants are `ETF_VARIANT` — no hand-copied twin of any of them; (4) `SHARED_DIR` / `MONTHLY_PRICES_PATH` are defined once in `providers/inrepo.mjs`; (5) `simulate-next-week.mjs#WEEKLY_BLOCKING_VITEST_ARGS` is the workflow's blocking command, pinned to the YAML; (6) `marketDataService.get()` logs a provider failure and the stale snapshot keeps already-loaded `monthlySeries`/`historicalAnchors`; (7) only ACTIVE and INACTIVE get a market word (`conditionWordSuffix`), and the umbrella model uses that helper rather than its own rule; (8) the chart's data table shows translated band labels and localized dates, formatted ONCE on the server (`historicalDateLabels`) and passed to the client chart as text, with the ISO day in `<time dateTime>` — do not move the `Intl` call back into the client component, where the server and the browser each format and can disagree; the gauge's accessible name carries the final score; (9) each view's Article JSON-LD uses its own path; (10) inline `t(key, fallback)` fallbacks in the /market views equal the `en` copy. Deleted as dead (zero consumers): `calculateFee`/`applyPlatformFees`/`FeeResult` (they carried the removed $25 cap and a test asserting it), `formatReturn`/`formatCompactCurrency`/`formatTimeDifference`/`getLocaleConfig`, `useFallbackMessages`.
- **/market's motion is founder-approved editorial motion, not an analytics-spec breach (`5.191`, 2026-11-11; recorded C2-S G1).** The regime gauge (a pointer since #897) and the signal rows' reveal are the approved editorial motion. The analytics UX specs that forbade gauges, counting up and motion over 300 ms (doc-04 §4/§5, doc-09 §3.4, doc-11 §6) are deleted and bind nothing, because no analytics product is planned (`DR-2026-11-11-market-cleanup-decisions` item 13). Every animated piece honours `prefers-reduced-motion` (`page.module.css`, `SignalCard`, `HistoricalRegimeChart`, `RegimeScore.tsx`, the hero canvas through `useWebGLScene.ts`, `MarketCtaBand`).

- **The `/market` history chart publishes ONLY snapshots a real pipeline run produced — provenance, never volume (audit remediation 2026-08-24, founder-ruled; PENDING_ALL 5.127).** Every object in `apps/web/data/market/shared/historical.json#snapshots` must correspond 1:1 to a `run_at` day in `apps/web/data/market/shared/run-archive.jsonl` — **8 points as of 2026-08-24** (2026-07-11 → 2026-08-24), growing one per weekly run. The series is SHORT BY DESIGN; that is the honest shape of a framework that went live in July. The 44 pre-engine ILLUSTRATIVE SEED points that previously padded it to 52 were pruned under founder ruling: they were never engine output, and a hand-edit (commit `37b23b20`) had flipped `synthetic_seed` `true→false` while they were still present — publishing seed as measured history on the product's core honesty axis. `synthetic_seed: false` is now true by construction, because nothing in the file is synthetic. **Do NOT backfill, seed, or hand-append this file — only the pipeline appends here**, and never hand-edit `synthetic_seed` (the generator preserves `true` below the flip threshold precisely so the flag can't outrun the data). **Do NOT reintroduce a minimum-LENGTH assertion:** the old `>= 50`-snapshot test is exactly what made inventing history the only way to go green — a count floor re-authorizes the defect that was removed. The durable guard is `apps/web/src/lib/analytics-sdk/__tests__/fixtures.test.ts` → `'should publish only snapshots backed by a real archived run'`, which reconciles every published chart point against `run-archive.jsonl` (no unbacked dates, and snapshot count == distinct run days).
- **Card-fees "annual savings" is net of diBoaS's own 0.48% movement fee (A3 / F-CF-1, 2026-07-13).** `lib/card-fees/calculator.ts`: `annualSavingsWithDiboas = Math.max(0, annualFeePaid − monthlyVolume × 12 × DIBOAS_MOVEMENT_FEE_RATE)` where `DIBOAS_MOVEMENT_FEE_RATE = 0.0048` (FEES.md Add Money, B2B no cap; mirrors `FALLBACK_MARKET_DATA.platformFees.deposit.rate`). Single Add Money leg only (not round-trip). The `Math.max(0, …)` clamp is load-bearing (keeps net at an honest floor of 0 when the processor rate is below 0.48%). Do NOT set savings back to the gross `annualFeePaid`. EU IFR-cap disclosure wiring (`disclaimers.euIfrCap`) is untouched.
- **≤5-option choice sets render as `SegmentedControl`, not `Select` (UX-36; F7-F11 design review, 2026-07-10).** `apps/web/src/components/UI/SegmentedControl/` (aria-pressed toggle-button group, house style = currency-depreciation mode toggle; segments flex-grow and wrap in narrow grid columns). Applied to asset-history mode + returns-basis and inflation-impact country. The cadence `Select` (7 options) legitimately stays a dropdown — its in-code rationale is a conscious application of the same rule. Label pairing: visible `<span id>` + `ariaLabelledby` (segments are not form controls; `htmlFor` doesn't apply).
- **Dead-code gate is scoped and GREEN — barrels are consumed-or-absent (knip Option A, founder 2026-07-11).** 35 unreferenced files deleted (33 unconsumed barrels + `lib/observability/correlation.ts` + `lib/market/{index,constants}.ts`); `pnpm check:dead-code` fails on files/dependencies/binaries only (`check:dead-code:full` shows the advisory exports/types classes — Category-4 residual: 317/344/19, review tracked in PENDING_ALL). **Kept as dormant-by-design with a knip `ignore` entry, do NOT delete:** `lib/waitingList/domain/**` (documented DDD repository contract, Phase-2 scaffolding). (`lib/analytics-sdk/theme.ts` was kept for the analytics SDK's theme until C2-S G1 deleted it, 2026-11-28: no SDK is planned.) Never delete by a dead-code report alone; trace importers/invocations first.
- **UX governance enforcement files are tracked in `docs/tech/ux-governance/` (G-1 revisited and accepted via relocation, founder 2026-07-10).** The anti-slop checklist, principles canon, and usage protocol moved from untracked paths; `validate:ux-canon` (11th `validate:all` gate) guards their structure and runs for real in CI — its dead-link check judges references into private doc areas only where the private docs checkout is present (`5.696`). Private docs follow `docs/tech/documentation-lifecycle.md` (deleted only after a verified founder merge).

## BotID bot protection (`5.22`, founder-approved 2026-07-16 — do not regress)

- **Protected route = `POST /api/waitlist/signup`, nothing else** (`POST /api/investor-request` left with the investor vertical, 2026-10-30).
  `POST /api/email/unsubscribe` is NEVER protected: RFC 8058 one-click unsubscribe must accept
  mail-provider bots. `DELETE /api/waitlist/delete` (token-gated GDPR flow), `/api/consent`,
  `POST /api/waitlist/position` (admin API key) and the `/api/monitoring` Sentry tunnel stay unprotected by design.
  The `initBotId({ protect })` list in `instrumentation-client.ts` and the server checks must match.
- **The middleware matcher excludes the BotID proxy prefix** (`/149e9513-…`). Those paths are not
  under `/api/*`, so without the exclusion the locale middleware redirects them and every protected
  request fails. This is the #1 regression risk.
- **`withBotId()` is composed INSIDE `withSentryConfig`** in `next.config.js`, so it merges with the
  existing redirects/headers rather than replacing them.
- **Stage 1 is LOG-ONLY and fail-open.** Routes call `classifyRequest()` in
  `lib/security/verifyHuman.ts` (the P3 wrapper; the vendor is never called directly), AFTER the
  free Upstash rate limit, and never reject on its result. Enforcement (403 on `isBot`, Stage 2) and
  Deep Analysis (Stage 3) are not built; their status is register `5.22`; rollback = remove the checks.
- **The check never holds a signup back (`5.1182`, gate HUMAN-CHECK-1).** BotID waits for its script
  inside `window.fetch`; when the script does not load, every try after the first waits for ever.
  `initBotId` therefore runs only inside `installHumanCheck` (`lib/security/humanCheckFetch.ts`):
  BotID gets a stand-in without a body, and one line of ours sends the real request, with BotID's
  headers or, after 3 s or a failure, without them. The log says `challenge: 'missing'` for those;
  never count them as bots. **Before Stage 2 or Stage 3:** decide what happens to people whose script
  did not load, and test the stand-in against Deep Analysis' second script (`p.js`), also when other
  code puts an older `fetch` back during the wait. After an unanswered try the next one waits only
  0.5 s. The module never throws: it runs before the page starts, so an error there (an extension that
  locks `fetch`) would leave every button dead.
- **CSP:** the proxy makes the challenge same-origin, so `'self'` covers it; any CSP change for it
  needs a browser-console check.
- **E2E:** BotID blocks automation on protected routes in production-like environments; tests
  against those routes need a documented bypass, never a disabled check.

---

## Consent, attribution and withdrawal (market clean-up W-D1, 2026-11-25 — do not regress)

Registers `5.923`, `5.924`, `5.1010`; gates ATTR-1/2/3, UTM-SHAPE-1, UTM-READER-1, CONSENT-TEXT-1, CONSENT-EVIDENCE-1, CONSENT-RESTORE-1, WITHDRAW-1, COOKIE-STORAGE-1, BTN-CONTRAST-1.

- **The signup note is the box's.** Campaign values (first touch, shaped) and the last button's label live in ONE memory hold (`lib/analytics/utmAttribution.ts`, on `globalThis` under `Symbol.for('diboas.attributionHold')`), written only in effects and handlers. **Nothing is stored on the device for attribution, under any consent.** A signup sends them only when its note box is ticked, with `attributionConsent: { text, version }`; the route (`applyNoteConsent`) keeps them only under the current version of that box text and appends one server-built `consent:` tag. Analytics consent governs only what the analytics tools receive; withdrawal never clears the hold.
- **Campaign values have one shape and one reader.** `lib/analytics/utmShape.ts` reads names by the rule PostHog masks by (never decoded, split on `&` then `?`, first occurrence wins) and keeps a value only if it matches `^[a-z0-9][a-z0-9._-]{0,36}$`; the server tests as received and never rewrites. `scrubUrl` drops campaign values by default (every error and log path); only the analytics sites ask for `{ campaign: 'shaped' }`.
- **A restored consent keeps its version.** A choice read back from the readable cookie or `/api/consent` is never re-stamped; an older decline stands, an older accept is asked again (`isStoredChoiceValid`). `COOKIE_CONFIG`'s name, version and key are fixed in code, and GA4's bootstrap reads them.
- **PostHog internals the clean-up depends on:** the persisted keys `$client_session_props` (stored as `{ sessionId, props: { r, u } }`) and `$initial_person_info`; `posthogInitOptions.test.ts` reads both names from the INSTALLED `posthog-js/lib/src/constants`, so a rename in a bump fails a test. With `save_campaign_params` and `save_referrer` both off the library never writes `$initial_person_info`; `mask_personal_data_properties: true` must stay, or the custom masking list is ignored.
- **`gdpr_accepted`'s meaning changed at the W-D1 production deploy:** before it, a ticked emails box; from it, "joined with the join notice shown" (the notice's version under CONSENT-TEXT-1). The deploy date is recorded in the W-D1 PR and in register `5.923`.
- **Performance traces need a consent that names them (P15 B1c, gate TRACE-CONSENT-1).** Server and Edge set `tracesSampler: () => 0`, never a zero rate: a sampler outranks an incoming `sentry-trace` flag and `SENTRY_TRACES_SAMPLE_RATE`. The browser uses `traceConsentSampler` and the transport wrapper `withTraceConsent` (`lib/monitoring/sentryTraceConsent.ts`): a span starts only with an analytics accept at or above `COOKIE_CONFIG.tracesConsentMinVersion`, compared part by part as numbers, and at send time every `transaction`, `span`, `profile` and `profile_chunk` item is dropped while that consent is missing (INP leaves as a standalone `span` item that no `before*` hook can drop). The minimum ships `null` (no version names performance measurement yet), so no browser trace leaves; it is set in the same change as the banner and privacy-policy wording, which `traceConsentWording.test.ts` requires. Never put `tracesSampleRate` back beside the sampler, and never let the sampler follow the parent's decision: the server renders an unsampled `sentry-trace`.
- **No session replay on either site (register 5.902, the founder's option b, plan P20, 2026-12-17).** The website's Sentry replay integration is removed; `apps/sandbox` never had one. Do not add `replayIntegration`, a `replays*` rate, `lazyLoadIntegration` or a `@sentry/replay*` import: re-adding replay needs a founder ruling (privacy and Legal weight). Guard: `apps/web/src/lib/monitoring/__tests__/sentryNoReplay.test.ts` (WITHDRAW-1's Sentry half: the real SDK after each consent change, and a source walk). The CSP's `worker-src 'self' blob:` stays for PostHog's recorder, not for Sentry.
- **Work after the answer goes through `runAfterResponse` (register 5.1045, plan P22, gate AFTER-RESPONSE-1).** Vercel may freeze a function as soon as its answer has left, so an email or a record started without `after()` can stop halfway and finish only when another request wakes that server, or never. In `apps/web`, `src/lib/api/runAfterResponse.ts` is the only caller of `after()`: it starts the work at once (promise form), keeps the server alive until it ends, and logs an error if it fails, if it still runs after 15 s (a request has 30 s in all), or if the platform could not be asked to wait. Emails use `sendEmailAsync`, audit rows `recordAuditEvent`; both return at once. Never write `void work()` or `work().catch(...)` in server code. The Logger's Sentry sink uses `keepAlive`, which never logs, so it cannot loop. Tests that must see this run inside `src/test/requestScope.ts`; outside a request the helper only runs the work, which proves nothing.
- **Sentry's labels come from the build (register 5.1043, 5.1137, plan P21, gate SENTRY-LABELS-1).** Never pass `release` to `Sentry.init`: the SDK injects the commit, and an option of ours overrides it, even `undefined`. Never label by `NODE_ENV`: a laptop's production build says `production` too. Use `SENTRY_ENVIRONMENT_LABEL`, fixed by `next.config.js`; `VERCEL_ENV` stays in `turbo.json#env`, or a cached build carries another build's label. Server and Edge do not start in a `local` build; the browser does, on purpose. `docs/tech/MONITORING_OPS.md` § B.
- **One-off migrations to delete 90 days after the W-D1 deploy** (register row opened at merge): `useUtmCapture`'s `removeItem` calls for `diboas-utm-params` and `diboas-cta-source`, and the stored-session clearing in `posthogLegacySessionCleanup.ts` (the `$initial_person_info` unregister stays).

## "Apply now" and "Apply post-launch" guidance

These forward-looking React performance rules remain in `CLAUDE.md` § React Performance Guidelines (they are prospective rules for new code, not historical do-not-regress notes, so they stay surfaced). See that section for the "Apply now (all new code)" and "Apply post-launch (product features)" lists.

## Cinematic hero: software-GL static-frame guard (PSI 2026-07-17 — do not regress)

`useWebGLScene` + `threeLoader.SceneController.softwareRenderer`: when the WebGL context reports a CPU rasterizer (SwiftShader/llvmpipe via `WEBGL_debug_renderer_info`), the hero renders exactly ONE static frame and never starts the rAF loop — same path as `prefers-reduced-motion`. Why: software-GL frames run ~100–200 ms each ON THE MAIN THREAD, which produced TBT 16.5 s on /learn and 22.7 s on /strategies in PageSpeed (headless Chromium has no GPU) and equally punishes real GPU-less devices (the F23 llvmpipe visitor). Removing this guard silently reverts the pages with a WebGL hero (/learn had one until docs #393, 2026-12-24) to a 38 performance score. The gradient/poster fallback keeps the visual. Related same-batch locks: hero poster `quality={70}` requires `70` in `next.config.js images.qualities`; `fetchPriority="high"` rides the priority poster; the `vitals.vercel-analytics.com` preconnect is deliberately gone (no Vercel Analytics in the stack); calculator `.range` inputs are 28 px tall with the 6 px track drawn by track pseudo-elements (WCAG 2.5.8 touch target) — don't "simplify" the height back onto the input.

## Domain map + the sandbox's public posture (2026-08-22 — do not regress)

- **`app.diboas.com` is the ONE product host.** `diboas.com` is marketing (including `/business`);
  `sandbox.diboas.com`, `apps.diboas.com` and `business.diboas.com` are **retired** — the last one
  does not resolve at all. Sandbox is a **MODE**, not a separate product (one account, two ledgers,
  a switch), so a `sandbox.` host would encode "separate product" into the URL _and_ force a
  cookie/localStorage migration at real-money launch — stranding every session and every practice
  ledger at the exact moment the product asks for real-money trust. **B2B is an account CONTEXT on
  the same host**, never a second domain: it runs the same money engine, fees and custody and
  differs only in shell. Three orthogonal axes — Mode (Sandbox ⇄ Real) · Context (Personal ⇄
  Business) · Role. Founder-ruled; full reasoning in PENDING_ALL `5.119`.
- **Sub-app URL fallbacks must be LOCAL ROUTES, not sub-domains.** `BUSINESS_URL` and `LEARN_URL`
  in `apps/web/src/config/env.ts` fall back to `/business` and `/learn`, matching `.env.example`.
  They previously fell back to `https://business.diboas.com` / `https://learn.diboas.com`, **neither
  of which resolves**, so any environment missing the env vars pointed the primary nav CTA and a
  footer link at a dead host. Do not "restore" the sub-domain forms.
- **Practice's address is `PRACTICE_APP_URL`, never `APP_URL` (plan P13, 2026-11-19; `5.120`).**
  `NEXT_PUBLIC_APP_URL` / `APP_URL` mean _this site's own origin_ (the CSRF origins, share,
  unsubscribe, referral and delete-confirm links, the emails' site links). Every link that opens
  Practice reads `PRACTICE_APP_URL` (`config/practiceApp.ts`, a fixed literal with no imports, so
  `middleware.ts` can read it without loading `config/env.ts`'s production checks); the email
  package pins the same literal as `BRAND.practiceUrl`. Before P13, `config/hero.ts` and
  `config/footer.ts` read the site origin as the app's address, and only the waitlist modal's
  click interceptor (removed with the demo) hid it. Do not point a Practice link at `APP_URL`, and
  do not make the Practice address configurable: gate `RETIRED-SURFACES-1` guard 4
  (`config/__tests__/practiceAppUrl.test.ts`) pins both.
- **`SANDBOX_PUBLIC_ACCESS` is an EXPLICIT opt-in, strict `=== 'true'`.** It opens the sandbox
  without the shared-password gate. It must never be inferred from a missing password: the gate's
  fail-closed rule stands, because a misconfiguration that silently opened the app is precisely the
  accident that rule exists to prevent. `TRUE`, `1`, `' true'` all keep it shut — table-tested in
  `apps/sandbox/src/lib/auth/__tests__/authProvider.test.ts`. The check lives in
  `SimulatedAuthProvider.verifySession` so the "who may enter" seam stays single. Opening the app
  does **not** relax the CN/RU/KP geofence, `noindex`, or the R-4 play-money label.
- **A session is granted only to a request the provider already admits (P1, register `5.480`,
  2026-10-16).** `/welcome`, `/consent` and `/claim` sit OUTSIDE the gated `(app)` group, and
  `establishSession` used to grant a session to any caller — so in gated mode onboarding skipped
  the gate. `IAuthProvider.establishSession(method, currentSession)` now refuses unless public
  access is on or `currentSession` is a verified gate grant, and `startOnboarding` runs the same
  admission check BEFORE setting any cookie, sending an unadmitted visitor to `/gate`. ⚑ **Do not
  turn "no grant" into "redirect to the gate"**: in public mode with no password configured
  there is nothing to grant and the visitor is still admitted — that is the live public app.
  Walked on a local production build in both modes. **Since 2026-11-07 (founder B15, `5.522`)**
  `/consent` and `/claim` are behind the gate in gated mode too (`/welcome` stays public): their
  pages and the consent action run `requireAdmission` (`lib/auth/admission.ts`, the one
  admission check, shared with the `(app)` layout and `startOnboarding`), and the gate returns
  the visitor to an allow-listed page (`?next=consent|claim`, never a path from the request).
- **The public market routes are CDN-cached; failures are not.** `/api/market` and
  `/api/market/history` send `public, max-age=0, s-maxage=300, stale-while-revalidate=3600` from the
  shared constant in `apps/sandbox/src/lib/marketCacheHeaders.ts`. They proxy a metered free-tier
  feed and the provider cache is **in-process**, so on serverless every cold instance starts empty —
  the CDN is the quota protection. `max-age=0` keeps browsers from pinning a stale rate into an open
  tab. **Error responses stay `no-store`:** a cached 503 would turn a momentary provider blip into a
  multi-minute outage for everyone behind that edge. Guarded by `marketCacheHeaders.test.ts`, which
  reads both route files — do not re-inline the header in either.
- **Merging to `main` releases the Practice app — release-gated work merges DARK.** The sandbox's
  Vercel project (root `apps/sandbox`) deploys from `main`, so "integration" and "public release"
  are not separable by branch. Anything release-gated merges behind a capability in
  `apps/sandbox/src/lib/capabilities.ts` whose production policy keeps it OFF, proven by a test
  that the capability is off when unset, and is enabled by configuration only after its release
  blockers clear. This is the existing registry, not a new mechanism. Increments are units of
  review; milestones are units of release — only a milestone merges.
- **Practice V20 is what `app.diboas.com` serves (`5.1165`, since 2026-12-23).** The accepted HTML version is two committed files in
  `apps/sandbox/public/practice-v20/`: the page and one program file named by the hash of its bytes. The middleware shows the page at
  `/{locale}`, **after** the geofence; earlier addresses lead there with an uncached 307. The React screens stay in the code:
  `PRACTICE_V20=off` in Vercel plus a redeploy brings them back. Rules that must hold:
  - **Never put code in an HTML attribute.** The security policy blocks it. A control carries `data-click`, `data-change` or
    `data-input`, and the closed list at the end of the program file runs it. A new action needs its name in that list; a listener for
    another event (`toggle`) is set in the program itself.
  - **Never edit the program without renaming it to its new hash** and updating the page. Browsers keep the file for a year.
  - **The long cache is set in the middleware, only on a delivered file.** In `next.config` it would also mark a refused country's 451.
  - **A figure's label follows its method.** A result without interest, coupons or dividends, and every stablecoin, is a "price change",
    never a "return" (`priceOnly21`).
  - **The list is one order by the exact figure, never a ranking.** No figure comes last in both directions (`sort22`), and the list says so.
  - **Without a comparable result, the specific reason stays in the open**, never inside a closed part.
  - V20 saves only in the browser (`db191:*` and its own database). It does not read or remove the earlier app's data.
    Guard: `apps/sandbox/src/__tests__/practiceV20.test.ts` and `apps/sandbox/e2e/practice-v20.spec.ts`.
  - **Colours in V20 are literals, by recorded exception** (founder 2026-12-29, plan P35 D3, `DR-2026-12-29-webapp-p35-p36-founder-answers`).
    V20 is a static page outside `TOK-1`'s scope (`src/**`). The P35 accents live in one block, `<style id="palette35">`: the catalogue
    groups keyed by group id (`g35-<id>`, never by position; an unknown id gets the neutral chip) and the three Home paths (`p35-1/2/3`).
    `toneN` stays the goals' and is never restyled. Colour identifies a group and never carries meaning alone: label and icon do.
    Guard: `practiceV20.test.ts` (P35 checks 1 to 6) and `practice-v20.spec.ts` (P35 browser checks).
- **A calculator of the website opens inside a Practice form (`5.1165`, 2026-12-25; the second one, rising prices, for an own goal; the third, Money Jobs, for a new 10% rule).** It is the website's own component, never a copy:
  `packages/practice-tools` packs it into `dist/tools.js`, and every sandbox build and dev start copies that file to
  `public/practice-v20/tools.js` (not committed; a missing file stops the build).
  - **Keep `web` in the package's `devDependencies`, and the website's source and texts in its `turbo.json` inputs.** The hosting skips a
    build when nothing an app uses has changed; without the name, a rate corrected on the website never reaches Practice. The package's
    `turbo.json` builds only what the packing needs, never the website; every root task with `^build` is overridden there. Where a filter would pull `web` in (`sandbox^...` with pnpm,
    `dev:sandbox`), it is excluded by name.
  - **`apps/sandbox/turbo.json` names the copied file as an output**, or a reused build comes back without it.
  - **`/practice-v20/tools.js` has no hash in its name**, so it is served with `must-revalidate`, never `immutable`. An open tab may load a
    newer file than its page: `diboasTools.open(host, id, locale, onLater, country)` keeps its meaning, and `country` stays optional.
  - The packing stops on code for logging, statistics, events, page metadata or `next`, and on the monthly market series.
  - **A merge to the website is a release of Practice.** A text or a component moved on the website must be packed in the same pull
    request (`TEXTS` in `build.mjs`); a missing text empties the open calculator. The test leaves every field, so that messages count too.
  - **Money Jobs has `isShort` there, off everywhere else.** Without its bar (19 to 34% of an income beside "10% is a suggestion" reads as
    advice) and without an emergency fund card that would say 0. Its labels and the sentence on the emergency fund differ from the
    website (`OWN_TEXTS` in `build.mjs`): that part comes out of the amount left, not on top of it.
  - The calculator lives in a shadow root and writes nothing: no goal, no plan, no credits, no storage.
  - Opening and closing move the page, so for 0.35 s, and for the later clicks of a multiple click, a click does nothing (`hold23`).
    Without it, a double click on "Close calculator" pressed "Save fund".
  - Grid columns that hold a number field are `minmax(0, 1fr)`: plain `1fr` never gets narrower than the field's default width, and large
    text then pushes the page sideways.
  - Guard: `apps/sandbox/src/__tests__/practiceTools.test.ts`, `practiceV20.test.ts` and `apps/sandbox/e2e/practice-v20.spec.ts`.

## Canon intake 2026-09-07 — ruled targets (registered now; built only in the authorized implementation phase; do not regress once built)

Each entry names its **current code state** and its **ruled target** separately, so this register never claims something the code does not do (the 5.104 lesson). Authorities: the six current packages + the Strategy Canon ruling + the Product targeted decisions P-Q1..P-Q3 + Legal `LC-TD-02` (all local-only in `docs/full-view/canon/`; reconciliation = `output/CANON_REPOSITORY_RECONCILIATION_REPORT_2026-09-07_r3.md`).

- **Geofence = exactly `CN / RU / KP`, unchanged.** _Current code:_ `apps/sandbox/src/config/geofence.ts:18` `BLOCKED_COUNTRIES = new Set(['CN','RU','KP'])`, pinned by `geofence.test.ts`. _Ruled:_ this exact set stays (LC-RR-01-03 as interpreted by LC-TD-02 §2, 2026-09-07); the six-country ledger input (PENDING_ALL 5.157) is **non-operative** for this control — do not infer, reconstruct or add countries; do not rename symbols or restructure the geofence for the ruling. _Meaning:_ an interim, IP-based, Practice-only risk control. Never label or comment it as residence verification, nationality determination, sanctions/watchlist screening, investor-type determination or Real eligibility; any Real capability resolves `feature × asset × provider × jurisdiction × user eligibility` separately at the backend and/or provider. _Gate:_ GF-1 (PLANNED) — an exact-set test citing LC-RR-01-03 + LC-TD-02.
- **Fees in Practice vs Real (F-12).** _Current code:_ `packages/banking/src/ledger/engine.ts` deducts `networkFees` and `exitFees` as conservation-formula terms in the one (Practice) scope. _Ruled target:_ FC-15 (every fee itemized before confirmation, all fees paid) governs **Real Money**; in **Practice** modeled fees are informational and visible where relevant but **not silently deducted** from the Goal allocation / Practice balance (Product handoff §18). The implementation phase makes `reconcile()` scope-aware **without** weakening replay integrity or existing ledger correctness; the conservation identity is re-proven per scope. **⚑ Presentation rule (`5.409`, ruled 2026-09-18): a Practice reference/modelled cost is rendered as INFORMATION, never as arithmetic.** No `U+2212` prefix on a cost row, no subtraction wording, and no subtotal construction implying the cost reduces the Practice amount. `previewExit` / `composeStop` return `net === gross` (`apps/sandbox/src/lib/ledger/journey.ts`), so the before-costs row and the comes-back row carry the SAME figure by construction — that equality is the EVIDENCE of non-deduction, not a defect to "fix" back. Guarded by `COST-1` (`ExitCeremony.test.tsx`), sabotage-proven, and verified against the built artefact. Real Money (FC-15, full deduction) is untouched.
- **Monthly plan = reminder / intention / proposal (F-13 = W-8).** _Current code:_ `RecurringSet` → `RecurringContributionApplied` auto-applies contributions (annuity replay). _Ruled target:_ no automatic deposit or application; any run needs per-run user approval; the producer retires, the event types stay in the union so existing ledgers replay totally.
- **`MoneyJobCandidate` is Product-atomic, technically composite (P-Q1).** _Ruled:_ `composition_type = SINGLE | BLENDED`, `technical_legs = 1..N` (leg = mechanism · protocol · network · asset · amount/weight · rate snapshot · market-data timestamp). Never type or model the Candidate so that it forces one protocol, network or mechanism; aggregate APY / risk / cost shown for a Candidate must describe the whole Candidate, with the aggregation methodology inspectable; `Consequence` evaluates the whole Candidate; `DecisionRecord` freezes the Candidate + composition + `methodology_version` at decision time and is never rewritten retroactively. The existing blended catalog in `packages/defi` is compatible; the FC-7 single-vs-blended tier split is no longer the Product boundary.
- **`SCENARIO_RATES` (7 / 10 / 14) is superseded as canonical Product truth (P-Q2 §2.9).** _Current code (PR 2):_ **deleted** from `packages/investing` with `projectionRange` / `projectionDisplay` / `yearsToTarget` / `paceStatus`; the goal projection reads OBSERVED base pool rates (`GET /api/market/rate-ranges` → `view/projection.ts` → `Projection.tsx`) and `ciN3ProjectionSeam.test.ts` fails on any static projection rate in the app. The web Money Tools keep their own `SCENARIO_RATES` (`apps/web`, out of this ruling's scope). _Ruled:_ may remain test/fixture data; static values must never become production Product truth or an implied recommendation; the two components are `RETAIN EXPERIMENTAL / QUARANTINED` — never reinserted into Goal creation; Pay Myself First stays contribution-only. Any future projection must be modeled/illustrative, assumption-qualified, methodology-accessible, horizon- and uncertainty-aware, non-forecast, non-recommendatory, and excluded from actual Goal balance/progress. _Since PR 2 (DR-2026-10-31):_ **`Projection.tsx`'s quarantine ENDS** — each condition is met, and guarded: modelled/illustrative (the tag; "Simulated:" lines) · assumption-qualified ("would … if … stays between") · methodology-accessible (the native `<details>` method, keyboard- and screen-reader reachable) · horizon-aware (months left in the goal's own calendar frame, `lib/goalMonths.ts`) and uncertainty-aware (a range, whole years) · non-forecast ("not a forecast") · non-recommendatory (the corpus-wide advice-vocabulary guard, `messages.test.ts`) · excluded from actual Goal balance/progress (CI-N3: its only money is a `ModelledAmount`). `ExpenseImpactCard.tsx` stays `RETAIN EXPERIMENTAL / QUARANTINED`; neither is reinserted into Goal creation.
- **Practice-depth capabilities keep the P-Q2 dispositions** (register: `docs/sandbox-app/R1_BUILD_INVENTORY_2026-08-21.md` _(⚠ NOT REACHABLE — see `5.458`)_ §6). Preserve; do not delete, re-home or redesign; Weekly cycle preserved under Growth authority; `/comprehension` stays doorless and is never a proof-of-reading gate; a Payment Handle is never exposed as Community identity.
- **Mode labels and colours (F-01 / F-05).** Label `PRACTICE • SIMULATED` (Practice = mode, Simulated = state qualifier) and `REAL MONEY`; Practice = violet/periwinkle family, Real = teal/aqua family per the Product handoff §34 (brand colour ≠ semantic colour; the approved visuals are **not** re-tinted into the masterbrand palette). Mode distinction never relies on colour alone — the label is the primary signal (R-4 stays under every screen); semantic tokens must pass accessibility validation. Public name **Practice**; "Sandbox" is internal only.
- **Sandbox token architecture (I-1d/I-1e, 2026-09-12 — do not regress).** _Current code:_ `apps/sandbox/src/styles/tokens.css` in three tiers — T0 `--palette-*` (every literal colour, once) → T1 `--sb-mode-{50…800}` (the active mode's ramp) → T2 `--sb-<family>-<role>` (what components use). Six themes = neutral / practice / real × light / dark. **TWO attributes, and the distinction is load-bearing:** `[data-palette]` on `<html>` is what re-points the ramp, and it is stamped only when the `modePalette` capability is on (`SANDBOX_MODE_PALETTE`, REQUIRES_CLEARANCE, default OFF); `data-mode` states the mode TRUTH on every in-app surface (I-1e's shell-family registry) and **paints nothing**. So the live app renders `neutral` because `data-palette` is absent, not because the mode is unknown. _Rules, enforced by `apps/sandbox/src/styles/__tests__/tokenArchitecture.test.ts`:_ component CSS references declared roles only — no palette values, ramp steps, literal colours or per-theme recolouring (image swaps and the Consent structural layout excepted); `financial.*` / `state.*` / `identity.*` never read the mode ramp, so a mode switch cannot recolour an outcome (Mode × Appearance §18); every foreground role sits in a contrast pair checked in all six themes (4.5:1 text, 3:1 graphics); the explicit-dark and system-dark copies stay identical; nothing declared is unused; comments name only tokens that exist; and **no mode block may select on `data-mode`**. The practice and real values are **provisional calibration**, not authority — enabling the palette re-tints every Practice screen teal → periwinkle, which is a Product/UIUX decision (register `5.282`). **Why the explicit guard:** for one commit in I-1e the ramp keyed off `data-mode` while the new shell stamped it everywhere, so the provisional palette went live and **720 tests passed over it** — each one asserting the ATTRIBUTE rather than the resolved colour. The guard now asserts the RESOLVED accent, which is the general rule for anything whose point is a rendered value. **⭐ Extended 2026-09-16 by the Error family (`5.365` · `5.377` · `5.378` · `5.379`) — two decisions that look like accidents and are not:** **(1) There is deliberately NO `--sb-state-error-icon`.** The ratified calibration gives the icon and the foreground _identical_ values in both appearances, so an Error icon consumes `--sb-state-error-foreground`; a fourth declared role would be a token with no consumer, which the dead-token rule correctly fails (`5.310`). Do not "complete the set". **(2) The gate renders the Error SURFACE in BOTH appearances, and the reason is the guard's shape, not taste.** `TEXT_PAIRS`/`GRAPHIC_PAIRS` are flat lists asserted across all six themes, so a combination rendered in only ONE appearance cannot be expressed — adding it fails the other. Measured: only `error-fg ↔ error-surface` (4.87–5.80) and `error-border ↔ error-surface` (3.51–3.66) hold in all six cells; `error-border ↔ inverse plate` (1.91–5.86) and `error-surface ↔ inverse plate` (1.46–14.14) swing across their floor by cell and are therefore **deliberately absent** from the matrices. Dark did not need the surface (bare foreground is 8.89:1 on the plate); it renders anyway so the asserted pair is uniform. **The boundary is the opposite case:** it sits on `--sb-canvas-base` where the foreground clears the floor directly (5.75 light / 8.89 dark), so it renders NO surface and NO border — and its `info` glyph was _removed_ rather than replaced, because the governed icon door ships no Error/failure glyph among its 57 keys. **Per-surface, the containing surface decides the treatment** — that is the whole lesson of `5.377`: contrast is a property of the local surface, never of the appearance.
- **Brand assets (F-02).** The logo / palm / glow inside the Product visuals is placeholder; implementation uses a Brand-controlled asset slot and migrates when Brand supplies the final wordmark / redrawn palm / token spec. Never a blocker for architecture.
- **Shell (F-04).** Five tabs — Home · Goals · Move · Learn · Community. An unavailable Learn or Community tab stays tappable and opens a truthful calm explainer / unavailable-state surface (W-9c) — never a dead or fake control, never a release date. Nothing of Community activates (content, profiles, interaction, data, Growth mechanisms).
- **Auth (F-06 / F-07).** Methods = Google · email · wallet (W-1; Apple deferred). Proof appropriate to the method: email → email verification; Google → provider-authenticated identity; wallet → proof of wallet control. W-14a (universal verified email) is **not** canonized. Wallet sign-in is authentication only: no funding, custody, KYC completion, Real readiness, execution readiness or Real activation is implied, and **no wallet is provisioned in Practice** (W-2 stands: provisioning belongs to the Real journey / Real-intent boundary). The EN-02 disclosure line ("connecting a wallet only signs you in; no funds move") ships with the screen.
- **Real Money entry (F-18 / P-Q3).** Real parity through pre-authorization is built behind a strict internal flag (`=== 'true'`, sabotage-tested like `SANDBOX_PUBLIC_ACCESS`), stops at "Continue to authorize", and is unreachable in production; **no public Practice ↔ Real switch exists or is invented** — future Product authority decides mode entry (guardrails: Practice permanent, Real opt-in and explicit, never a graduation, Practice state never silently becomes Real, Practice Credits never convert).
- **Persistent accounts (F-16).** May be built behind a server flag (`BUILD PERMISSION ≠ PUBLIC RELEASE PERMISSION`); public persistent release stays blocked pending the evidence in `docs/sandbox-app/legal-current/PRACTICE_LEGAL_RELEASE_CHECKLIST.md` _(⚠ NOT REACHABLE — see `5.458`)_.
- **Readiness controls (LC-TD-02 §4).** Four separate concepts — `LEGAL-TERMS` (required, unchecked) · `LEGAL-PRIVACY` (information, not consent) · `LEGAL-AGE` (required, unchecked, its own control) · `LEGAL-ANALYTICS` (optional, off) — with the exact approved four-locale strings in `docs/sandbox-app/legal-current/PRACTICE_UI_LEGAL_STRINGS.md` _(⚠ NOT REACHABLE — see `5.458`)_. Never bundle Terms with age or privacy; never require analytics to continue. _Current code:_ `components/Consent.tsx` bundles all three in one accept (PENDING_ALL 5.143 / r3 I-02) — an authorized-next-phase fix.
- **Instrumentation** follows `docs/tech/INSTRUMENTATION_CONTRACT.md` (documentation only until the runtime is authorized). _Current code:_ the app has no analytics.

## G8 time-machine replay: the anchoring and evidence contract (2026-09-15 — do not regress)

Added because the increment gate found this subsystem had **no** do-not-regress entry while batches D
and E changed its load-bearing behaviour. Every rule below describes code that exists today; none of
it creates Product authority. Register: `5.105` (open), `5.360`, `5.359`.

- **Within ONE advance every segment shares the advance's global `toDay` anchor.** _Current code:_
  `apps/sandbox/src/lib/advancePlanner.ts` passes `toDay` to `ratesForSpan` / `priceFactorsForSpan`
  for every boundary of the merged grid. _Why:_ letting a segment re-anchor to its own end overlaps
  windows and double-counts recent movement. `g8PriceReplay.test.ts` is a guard-rail test that PROVES
  per-segment re-anchoring diverges — do not "simplify" the anchor to `segEnd`.
- **ACROSS advances a `machine` replay consumes history sequentially.** _Current code:_ `TimeAdvanced`
  carries an optional `replayEpoch`, pinned on the FIRST machine advance and never rewritten
  (projection: first non-null wins, `packages/banking/src/ledger/projection/core.ts`); how far the
  next CALENDAR WINDOW starts is DERIVED as `simDay − realSettledDays`, never stored. _Why:_ a stored
  window cursor can disagree with the log. (Each POSITION's replay consumption is a separate fact,
  stored as `replayConsumedThroughSimDay` because a refusal makes days advanced ≠ days replayed. And
  **no position's walk starts before the advance's first day**, deposits included: the planner once
  started at `accruedThroughSimDay`, which only an accrual moves, so an unreplayed position re-fired
  its recurring deposits on every later advance. `5.360`: no catch-up, no retroactive replay. Lane
  audit 2026-10-21, B1; pinned by `recurringOncePerDay.test.ts`.) `real` advances pin nothing on purpose — real elapsed days genuinely
  correspond to the newest real days, so the historic newest-tail anchoring is correct for them, and
  `TimeAdvanced.source` is what discriminates the two modes. A uniform sequential context would make
  three real days replay days 91-93 of a historical window.
- **A leg with no history is UNAVAILABLE, never flat and never zero.** _Current code:_
  `apps/sandbox/src/lib/ledger/decide/advanceTime.ts` returns `null` for a leg whose price or APY series is
  absent, and the position is then omitted from `legsByPosition`. It previously substituted
  `points: [1]` (price) or `[0]` (APY), which silently held a leg's value — invented data wearing a
  `fixture` stamp, and worst exactly where it mattered, because a growth position whose price feed was
  missing could not FALL. Do not reintroduce a default series.
- **Replayability is ALL-OR-NOTHING per position.** Ruled by Strategy/M&E §7 (2026-09-15):
  `PARTIALLY-EVIDENCED POSITION = WHOLE-POSITION REPLAY UNAVAILABLE`; do not hold missing legs flat,
  and do not present evidenced minority legs as the whole-position result. `fullThrottle` is why: one
  15% lending leg plus 85% market, so replaying only the evidenced leg would report 15% of the
  position as the whole of it.
- **Deposits are NOT gated on replayability — the two questions are different.** _Current code:_
  `planAdvance` takes `catalogPositions` (the strategy resolved) beside `legsByPosition` (the history
  can be replayed). Phase 1's Working reservation gates on the CATALOG; the accrual gates on
  replayability; the recurring deposit fires on its own boundary inside neither gate. _Why:_ a monthly
  contribution is the user's own money moving on a calendar and depends on no market series. Gating
  both on one map made an honest replay refusal also swallow the deposit. The L1 rule still holds
  separately: a catalog-drift position reserves nothing, so it cannot starve a real position.
- **A refused accrual is safe for the conservation identity, by construction.** `reconcile()`
  (`packages/banking/src/ledger/engine.ts`) sums `earnings` from the EMITTED `AccrualApplied` events,
  and the projection applies those same events, so a refusal removes the term from both sides
  together. Do not re-derive earnings from positions independently of the event log.
- **Provenance never over-claims.** `apySource: 'defillama'` is reserved for a replay where EVERY leg
  was live; any fixture leg makes the whole emission `'fixture'`. `ratesUsed` is pinned only for a
  sole lending leg at 100% — no catalog strategy is shaped that way, so `legsReplayed` (per-leg
  multiples) is the live audit record.
- **An unusable calendar window is REFUSED and DISCLOSED — never replaced with another month.**
  _Current code:_ `advancePlanner.refusalFor` decides, and emits `ReplaySpanRefused` instead of an
  accrual; `accrual.windowCoverage` names the cause. Ruled by `5.105` §2/§3 and `5.360`:
  `MIXED-CALENDAR POSITION = WHOLE-POSITION REPLAY UNAVAILABLE`, a refused span is
  `CONSUMED AS A DISCLOSED EVIDENCE GAP`, and there is **no catch-up, no retroactive auto-replay and
  no backfill** when new provider data appears. _Why:_ `usableWindow` returning `undefined` used to
  fall through to `historicFactors`, which replayed a recent tail and presented it as the requested
  stretch. Do not restore that fallback for `machine`; it remains correct for `real`, where elapsed
  days genuinely are the newest days.
- **`windowCoverage` EXPLAINS a refusal; the windowed functions DECIDE one.** A test asserts
  `covered` ⟺ the real function returns non-null. Do not let the classifier become a second source
  of truth about the same fact — that is the `5.381`/`5.384` shape.
- **An evidence claim is an INPUT to the planner, never an inference.** `planAdvance` takes
  `calendarEvidence: 'none' | 'present'`; only `decide/advanceTime.ts` knows whether every date was filtered out
  of `oldestDate`. Inferring it from an absent `windowStartDate` refused six unit tests' spans,
  because a direct caller omitting the window is a harness choice, not an evidence statement.
- **The replay EPOCH is the oldest day the corpus can replay FROM, not the oldest date it mentions.**
  _Current code:_ `decide/advanceTime.ts#oldestDate` takes each APY series' first dated day and each PRICE
  series' **second**, then the LATEST of those. _Why:_ a price factor is `price[d] / price[d-1]`, so a
  price series cannot be replayed from its own first date; and §2 needs a window every economically
  material leg can cover, so the latest — never the earliest — is the only safe anchor. Anchoring to
  the oldest date made the first segment of every market replay uncoverable, which went unseen for as
  long as the fallback existed.
- **A fixture corpus has ONE calendar: `fixtureDateSeries` in `@diboas/defi`.** Any APY or price
  series describing the same stretch anchors there. _Why:_ several test corpora hand-built APY dates
  from a fixed `2026-01-01` while prices anchored to today, so one position's legs described
  different months. Measured once the refusal landed: of twelve monthly spans in one 360-day advance,
  **one refused as `window-outside-series` and four as `mixed-calendar`**. Do not re-introduce a
  hand-built date ladder beside `fixturePriceSeries`.
- **`5.105` is CLOSED by this increment; `5.360` is implemented.** What remains is only what the
  register says remains — read the row, not this line.

## Ledger dispositions: APPLIED vs REFUSED (2026-10-16 — do not regress)

Register: `5.485` (closed), `5.524` (founder), `5.525`, `5.526`, `5.529` (open, P8d). Gate: `LEDGER-1`.

- **The raw log is preserved; what it MEANS is a disposition.** _Current code:_
  `packages/banking/src/ledger/engine.ts` `project()` records one `EventDisposition` per event in
  `state.dispositions`, aligned with `state.events`. A refusal is recorded by calling
  `refuse(ctx, reason)` (`projection/context.ts`) in the branch that skips the event. _Why:_ the 31
  refusal branches used to be silent `break`s, so a cross-tab write the goal could not afford stayed in
  the log and every reader counted it (case 3: the ledger said 80 invested, the chart said 160). **A new
  skip branch must call `refuse()` AND get its own row in `SITES`** (`dispositions.test.ts`): the
  coverage check parses the projection sources and fails on a refusal site without a case. A sample
  of scenarios is not enough — an independent review removed nine `refuse()` calls against the first
  suite and all nine survived; with one case per site, all 32 removals fail.
- **A branch that forgets `refuse()` is caught without its own case.** A second audit removed each
  `refuse()` AND its `SITES` row together: 24 of 31 stayed green, because the coverage check only
  sees calls that exist. The mutation corpus in `dispositions.test.ts` is built independently of
  `SITES` — every event type × unknown/other ids, stale versions, and EVERY money field (`amount`,
  `grossAmount`, fees, `monthlyAmount`, `earnings`) set to zero, negative and oversized, once and
  repeated — with five oracles (the projection changed; `reconcile()` held; the amount was valid for
  its field; each goal's `invested` equals its own open positions' principal; no accrual span
  re-applied). Now 32 of 32 red. **Its pinned lists are today's known defects, exactly**, grouped by
  register (`5.525`, `5.526`, `5.529`): a new entry fails, and fixing one fails until it is
  unpinned. A third review caught the corpus mutating `amount` only (an exit's `grossAmount` minted
  money unnoticed) and `ReplaySpanRefused` misfiled as a pure marker — **a mutation corpus is only
  as wide as its field list; derive it from the event shapes, not from memory.**
- **A projected state owns a FROZEN SNAPSHOT of its log** (`Object.freeze(events.slice())`), and
  its dispositions are frozen; an in-place push throws instead of leaving the cached applied list
  stale. The sandbox appends to its live log in place; a state sharing that array
  would grow events without dispositions and silently re-project on every read.
- **Not every wrong event is refused yet.** Branches with no check at all still APPLY stale writes
  (`5.525`: a stale exit can leave `reconcile()` at −20.00; funding a dropped goal strands money) and
  no-op events (`5.526`). Adding those checks changes how existing logs replay — P8d, not P8a.
- **APPLIED is not "changed a balance".** `RuleApplied`, `TimeAdvanced`, a valid
  `ReplaySpanRefused` and every credit stay APPLIED. `RuleApplied` is the weekly-idempotency key
  (`weeklyCycle.ts` `appliedWeeks`); classifying it refused would re-propose a settled week.
- **Readers never walk `state.events`.** They use `appliedEvents` (and `refusedEvents` for
  diagnostics) from `@diboas/banking`, including `reconcile()` itself; `eventsWithDisposition` and a
  store's `getAll()` hand out the FULL log and are allowed only at their pinned places (the scanner
  flags any mention of the former, and any `getAll()` call — an unrelated one too: exempt it by name).
  `appliedEvents` is computed once per projected state and FROZEN — copy before sorting. A state's
  dispositions are matched to its log by IDENTITY: a projected state's dispositions describe exactly
  its snapshot, so a state spread over another log (`{ ...state, events }`) has them re-derived; a
  state built by hand has them DERIVED too — never assumed APPLIED — unless it declares them for
  every event (selector-test fixtures, `view/__tests__/home.test.ts` `base()`).
- **A refusal is logged, not shown.** `appendAll` logs each newly REFUSED event to the local
  console (`id`, `type`, `reason` — never the payload: a Goal's name is free text). That helps a
  developer reproducing a report; it is NOT production observability — no one sees a user's
  console, so R-14 stays with the error-sink decision (`reportError.ts`). History still omits it
  until DR-25.
- **`appendAll` projects before it persists, and takes an append back if projecting throws**
  (an event the code cannot handle): neither memory nor the store keeps an unprojectable log, and
  the caller's action fails instead (`lib/ledger/__tests__/core.test.ts`).
- **Screens ask the view layer, not the log.** Attribution over the applied log is
  `goalShowsCoinGeckoPrices(state, goalId)` / `ledgerShowsCoinGeckoPrices(state)`
  (`view/marketDataAttribution.ts`) — one place applies the rule, the test reaches it. Lifecycle events on an UNKNOWN goal or rule are refused as `stale-or-illegal-transition`
  (one helper refuses for three causes); DR-25 may want them split before wording keys off them.
- **A refused event is not shown as a success, and has no copy yet.** History omits it until DR-25
  rules the wording. Do not label it with improvised text.
- **A rule application whose money leg is refused stays settled** (marker APPLIED, leg REFUSED,
  credit left in Available). This is PINNED by `p8aCase3Agreement.test.ts`, not decided — the choice
  is `5.524`'s. Do not "fix" it either way without that ruling.

## Practice ledger: decisions and adapters (S1a, 2026-11-24 — do not regress)

Plan P12 (register `5.1008`), ADR-003. Gates: `LEDGER-CHAR-1`, `LEDGER-DECIDE-1`.

- **Where a ledger rule lives.** _Current code:_ each command's rule is a pure `decideX(intent, env, ctx)` in
  `apps/sandbox/src/lib/ledger/decide/` (preconditions and composition; computation rules stay in
  `packages/*`, and `decide/fees.ts` is the one provisional exception). The file under the command's old name
  (`lib/ledger/{journey,rules,credits,simEvents}.ts`) is an
  adapter: it splits the caller's arguments into intent and environment (plan P12 Appendix A), builds
  the decision with `browserContext`, and hands it to `applyDecision`, which appends and then runs
  every effect. _Why:_ the browser today and a server later
  (S2b) must apply one rule set. _Do not:_ read state, draw ids or read the clock in a decision except through
  `ctx`; import an adapter, the core, a store or anything impure from `decide/` (the lint allow-list refuses it).
- **The split is mechanical.** _Current code:_ `getLedgerState()` became `ctx.readState()`, `generateId()`
  `ctx.newId()`, `base(x)` `stamp(x, ctx)` (same order: id, state, clock), a side-store call an `Effect`, and
  every object literal kept its field order (it is the stored order). _Do not:_ restructure a body while moving
  it; behaviour changes belong to S1b, contract changes to S1c.
- **The behaviour lock.** _Current code:_ `apps/sandbox/src/lib/ledger/decide/__tests__/characterization/`
  records every command; what runs must equal the recording in canonical form (ids by draw order, instants
  by distinct value; every other field exactly). Goldens are written only by `pnpm --filter sandbox
char:update` (Node 24 unless `CHAR_ALLOW_NODE`), only for named cases (`CHAR_CASES=…`), and what a run may not
  do is refused before a byte is written. A case that EXISTS also needs `CHAR_REGISTER_ID=5.x`, which marks it
  in the manifest; a NEW case carries no marker. The run records into a staging copy, and copies it over only
  when every named case was really recorded. The script formats the files as they are committed; prove
  that the other cases did not change by comparing the parsed JSON (Git's default diff of a golden is
  misleading; `git diff --patience` is readable). A case whose hash is not the one in `frozen.json`, which no
  tooling writes, must be marked.
- **The CI comparison.** _Current code:_ `ledger-char-base` (plan P12a, `5.1029`) records the base and the PR's
  merge with the BASE's judge — the whole characterization folder, its scripts, the recording config and the
  test setup are restored from `main` into the PR's tree before the PR is recorded — and compares them case by
  case, so a new case or a judge change first takes effect for the PR after it. A case only the PR's recording
  has fails. A changed case passes only when the PR's own manifest (read from git as data; no PR code runs)
  names it by register id and its hash is the recording just made; the job prints each one (plan P12b B7). It
  runs on PR pushes and on every push to `main` (not on a description edit, whose skip would post a passing
  check). Guards: `charBaseJudge.test.ts` (the recording config, the comparison, the three rules in
  `apps/sandbox/scripts/characterization/regenerations.mjs`, the command line) and
  `apps/web/src/lib/__tests__/ledgerCharBaseWorkflow.test.ts` (the workflow, read as YAML). _Limit:_ it catches
  ACCIDENTAL behaviour change, not a PR written to defeat it — the PR's ledger code runs in the recorder's
  process and its install and build run on the runner before the restore — so review is the control for intent.
- **Changing behaviour on purpose (S1b, S1c).** A case that needs a "before" lands first, in a test-only PR on
  the unchanged code; the behaviour PR then re-records it by name. That PR may touch goldens, the manifest, and
  a case's `label` and `pinnedDefect`. Harness, recorder, mock and case-input edits are a PR of their own, with
  no behaviour change: the cases they move are re-recorded by name there, and the job lists them as "recording
  inputs changed" (the base's judge cannot reproduce them; the suite checks them). A `git revert` of a
  re-recording is followed by another under the revert's register id: a plain revert of a first one is refused,
  and of a later one is flagged as an older id. A PR that brings back what the manifest already names (main had
  drifted) needs no marker. The PR record names every case the job printed and explains each flag. ⚑ The random
  walk keeps only a hash per step, so a PR that re-records it cannot show an accidental change only the walk
  covers: add a direct case first, or say in the record why none is needed (`5.1066`). Re-recording a new case
  before its PR merges restores its golden and manifest entry from the base first, and removes its line in
  `frozen.json` (the new hash goes back in after recording; a new case gets such a line in the PR that adds it).
  Edit a case's `label` and `pinnedDefect` BEFORE recording; keep its id even when its name stops being true. The
  command: `CHAR_CASES=a,b CHAR_REGISTER_ID=5.x pnpm --filter sandbox char:update [file]`. On a merge conflict in
  a golden, take main's `goldens/` and re-record by name. A plain revert passes locally and fails only in CI. Reverting the judge itself
  (this mechanism) takes two steps: the workflow's command first, then the comparator. _Do not:_ edit a golden or
  `frozen.json` by hand (adding a new case's hash to `frozen.json` is the one hand edit); put a judge change in a
  PR that changes behaviour; start the recorder through `package.json` in CI.

## Sandbox browser harness (Q0, 2026-10-17 — do not regress)

Register: `5.527` (closed), `5.528` (open). Gate: `HARNESS-1`. Code: `apps/sandbox/e2e/harness.ts`.

- **Only tabs from the `freezable` fixture can be frozen.** _Why:_ Playwright enables Chrome focus
  emulation (`Emulation.setFocusEmulationEnabled`) on every page it opens; Chrome treats such a page
  as captured, never hides it, and never freezes a visible page. `Page.setWebLifecycleState
{state:'frozen'}` then returns `{}` and does nothing — measured 2026-10-17 in Chrome 155 and
  Chromium 153, headless and headed: a 50 ms timer kept ticking and no `freeze` event fired, while the
  same command on raw CDP froze the page (0 ticks, `freeze`/`resume` fired) and stopped working the
  moment focus emulation was switched on. The documented opt-out is
  `connectOverCDP(endpoint, { noDefaults: true })` (`@playwright/test` ≥ 1.61, hence the sandbox's
  `^1.61.1`), which applies to the browser's DEFAULT context only — so the fixture spawns Chrome
  itself on a throwaway profile and uses that context. **Never connect by channel name**
  (`connectOverCDP('chrome')`): it resolves to the user's real Chrome profile.
- **`setLifecycle` fails closed on the browser's own signal.** It installs a listener for the event
  the transition must fire (`freeze` / `resume`), then throws unless it fired; a reading over CDP still
  works on a frozen page. Visibility is no proof (a background tab is hidden without being frozen) and a
  timer probe depends on a timing window — both were tried and rejected. Do not weaken it to "the
  command returned".
- **Two kinds of tab.** `tabs(n)` gives Playwright pages: focus-emulated, so always visible and
  focused — they cannot model a background tab. The freezable browser's tabs share ONE window, as a
  user's do: only the front tab paints, so a test calls `bringToFront()` before acting in one
  (Playwright's actionability check waits for a frame a background tab never draws). That browser does
  not carry the project's viewport or user agent, nor Playwright's `--disable-features` list.
- **The server env is hermetic.** `next start` also loads `.env.local`, which on a developer machine
  can point at a real database or carry a provider key; `@next/env` never overwrites a key the process
  already has, empty included, so every key the app reads is pinned. The market kill switch takes
  SOURCE IDS — `MARKET_SOURCES_DISABLED=defillama,coingecko,arbitrum`; the value `true` disables nothing
  (an independent review caught exactly that). A new source id ships one release before the first stamp
  that carries it: a tab opened earlier refuses the whole market answer over one unknown id (`5.1135`).
  Every live source must be in this list, or the harness reads the network. A self-test asserts every `/api/market` stamp is `fixture`.
  One case (`RATE-AGE-1`, `5.814`) rewrites each APY stamp in the real answer into a live observation
  of a chosen age with `page.route`, so the age-aware rate line is read on a production build; it
  checks the rewritten answer still passes the app's own `marketResponseIssue`.
- **A build swap is a real deploy in CI.** The job builds twice (`--force`, so turbo does not hand
  back the first build) and the swap test fails in CI without `SANDBOX_E2E_SWAP_DIST`. The swap
  renames, never copies: the source must be on the same filesystem as `apps/sandbox`, must not be the
  served build, and a failed rename is rolled back; a leftover `.next.e2e-held` makes the next run
  refuse. **After a deploy, Next answers the open tab's first in-app navigation with a full document
  load** (deployment skew) — observed 0 or 1 loads per run; tests read through it, P8c must expect it.
- **The harness owns the server process** (Playwright's `webServer` cannot restart mid-run). Teardown
  always stops the server, is bounded (SIGTERM 10 s → SIGKILL), and warns on a slow step: a teardown
  that outlives the fixture timeout gets the worker killed, and a killed worker restores nothing — the
  next run then refuses (port taken / held build present) rather than test the wrong thing.

## Sandbox display truths (containment K2, 2026-10-18 — do not regress)

Register: `5.540`, `5.541`, `5.542`, `5.544`. Code: `apps/sandbox/src/view/home.ts`,
`components/ClaimCeremony.tsx`, `components/StrategyDetail.tsx`, `lib/monthReport.ts`.

- **A goal's percentage never reads 100 before the target is reached.** `selectGoalProgress.percentShown`
  is floored on the `Decimal` and capped at 99 until `targetReached`; the big figure and
  `aria-valuenow` both use it; the bar's fill keeps the exact `ratioPercent`. _Why:_ rounding made
  995.00 of 1,000.00 read "100%" with no milestone and no "Review and close".
- **`/claim` never promises the grant to a ledger that already has it.** The ceremony renders its
  promise only when the ledger is hydrated AND uninitialized, redirects an initialized ledger to Home,
  and the claim tap uses `router.replace` (with `push`, the tap and the guard raced and history kept a
  `/claim` entry only sometimes). `/claim` sits outside `(app)`, so it waits for hydration itself.
  _Limit:_ the ready flag also opens after a FAILED hydrate (`core.ts`), which leaves an uninitialized
  ledger and shows the ceremony as before; that false empty is the P8 unavailable-storage case, not
  this guard's.
- **Rate vs strategy availability follows one three-way rule everywhere** (picker, Simple, Detailed):
  a displayable rate shows the rate; an AVAILABLE strategy without a displayable rate (a market leg)
  states no rate; only an UNAVAILABLE strategy shows `common.optionUnavailable`.
- **"{count} weekly cycles settled" counts distinct WEEKS first settled inside the month**, the same
  distinct-week semantics as `appliedWeeks()` — never approvals, never the sum of `weekSet` lengths
  (a legacy log can repeat a week; the reducer treats `RuleApplied` as a marker and does not validate
  overlap), never a lifetime total. Display only. "Settled" keeps its meaning under the temporary
  Option A for `5.524`: the week's marker applied, not a claim that every funding leg succeeded.

## Sandbox lane audit — rules that must not regress (2026-10-18, corrected 2026-10-19)

Found by the whole-lane audit against the 12 principles (register `5.557`–`5.565`); each rule is
pinned by a test that was watched failing.

- **Middleware matcher — exclude static files at the ROOT only.** `apps/sandbox/src/middleware.ts`
  excludes `[^/]+\.(png|…)$`, never `.*\.(…)$`: the wider form let a page URL such as
  `/en/goals/x.png` skip the geofence, CSP and headers. Every public asset lives at the root; a
  nested asset folder needs its own explicit exclusion. Pinned by `middlewareMatcher.test.ts`,
  which compiles the matcher with Next's own `getMiddlewareMatchers` (an internal export — the
  test fails loudly if a Next upgrade moves it). Measured end to end: a refused country gets 451.
- **A decision is recorded when it is approved, not when the animation ends** (P06 §34.1).
  `GoalDetailScreen` commits entry/exit on approval; `Settlement` only
  orients. Never move a ledger command back into `onComplete`. Focus returns to the goal
  heading when the settlement ENDS (`endSettlement`), never on Confirm — the settlement sheet is
  a modal that takes focus itself, and the parent's effect runs after the child's. A second tap
  on Approve is stopped by three UI layers (Manifest gated on `!settling`, selection reset, the
  commit path's own refusal); domain idempotency for entry remains `5.483`.
- **No silent failure path — and client logs carry a BOUNDED reason.** Market routes log
  unexpected server errors (`Logger.error`, with stack; no request data reaches those catches).
  In the browser, the real-time settle, the time machine, the goal chart's history and the market
  hook log a reason from `lib/monitoring/failureReason.ts` (`http-503`, `timeout`,
  `malformed market response: apys[2].chain`, `unexpected:RangeError`) — never the error object,
  whose message is whatever text reached the catch. A request the screen no longer waits for is
  not logged. The rate limiter logs its fallback once per reason per window and NEVER the client
  identity. The sandbox has no external sink — attaching one is a Legal decision.
- **Parse at the market boundary — every nested field, structure only** (`5.353`, completed
  2026-10-19; the 2026-10-18 version checked only that `apys`/`gas` were lists, so `apys: [null]`
  reached `strategyRateDisplay` and threw). `lib/market/responseShape.ts` runs the domain's
  wire-format checks (`@diboas/defi` `marketShape.ts`): known protocol ids, chains, sources and
  origins; finite numbers; series points as real UTC calendar days (`Date.parse` alone turns
  `2026-02-30` into 2 March — days are round-tripped) in STRICTLY ascending order, the same
  `datesStrictlyAscending` the server's `buildHistoricalSeries` uses; stamp times as a day OR an
  ISO timestamp (reference stamps are day-only — a timestamp-only rule would reject every
  reference response); the requested currency; an FX rate and its stamp together or not at all.
  Unusable → the error state, never data; nothing is sorted, dropped or repaired. **Age and
  plausibility bounds are NOT checked here** — `freshness.ts` and `evidenceBounds.ts` own them, and
  a second copy would drift. Display-only `tvlUsd` may be absent (stored as `null` = unknown; the
  provider now serves `null`, never a missing key). An absent `priceHistories` stays accepted.
  Proven against the REAL routes' serialized output in live, fallback and reference modes
  (`routeSerialization.test.ts`, provider module caches reset per case).
- **Market data is bound to the currency it was fetched for.** `useMarket` exposes an answer
  only while its currency is the one asked for, and a failure only for the currency that failed —
  derived during render, so a switch hides the old answer at once. A same-currency answer is kept
  through a refresh on purpose: every value's age is judged from its own stamp before use.
- **A month counts a week once, in the month of its EARLIEST recorded settlement** (`5.544`, K2
  follow-up). `buildMonthReport` finds each week's earliest applied `recordedAt` over the whole
  log BEFORE counting, so the result cannot depend on log order (the device clock can step back).
  Display only: no event is sorted or rewritten, and Option A (`5.524`) is unchanged. One window
  rule, `inReportWindow`, serves every count in the file.
- **A bottom sheet renders into the app FRAME** (`5.566`). `BottomSheet` portals its overlay into
  `[data-sheet-root]` (AppShell's canvas, `position: relative; overflow: hidden`), so it covers
  header, content and tab bar; rendered inside the scrolling content it covered only that box, the
  tab bar stayed tappable behind a modal and the body scroll-lock locked the wrong element. The
  opener is captured ONCE on mount and refocused only on unmount; the trap re-runs if the frame
  appears after the first render (the move remounts the sheet's DOM). Outside the shell the sheet
  renders inline. Never render a modal overlay inside a scroll container.
- **Device-storage readers parse what they read and never destroy what they cannot read.**
  `simulatedEventStore` uses only well-formed records, keeps the rest on write (a newer build may
  have written them), and its first-record-wins check sees any entry naming the event.
- **Expected failure-path logs are asserted, not muted** (`src/test/expectedLogs.ts`): a file
  declares its expected messages; any other console output fails the test, named tests must log,
  and `strict: true` forbids a declared log anywhere else. The check runs in `onTestFinished`,
  after RTL's unmount cleanup.
- **Redirects interpolate only an allow-listed locale** (`isSandboxLocale`), as the server
  actions already did.
- **Hit areas: 44×44 via the tap token.** A control whose LOOK must not change gets a
  transparent `::after` sized `height: var(--sb-tap)` (Toggle, Home "View all", Comprehension
  "skip"); a block link gets `min-height: var(--sb-tap)`. Never `display: contents` on a link —
  it draws no box, so it has no focus ring and a shrunken target. Guarded by `tapTargets`,
  `Toggle`, `ProfileRowLink` tests.
- **A popover's container must not clip.** Settings cards carry no `overflow: hidden`; the
  LocaleSwitcher menu is absolutely positioned inside one (`settingsCardOverflow.test.ts`).
  The switcher is a DISCLOSURE (button + `aria-expanded`/`aria-controls`, plain buttons,
  `aria-current`), not a listbox.
- **Heading levels:** StrategyDetail renders only inside GoalDetail, so its title is an `h2`.
- **One list / one key:** `PROTOCOL_IDS` (`@diboas/defi`, exhaustive by a type check) feeds both
  market routes; `THEME_STORAGE_KEY` (`ThemeScript.tsx`) feeds both the pre-paint script and the
  provider — renaming it is a stored-choice migration, not a refactor.
- **Cross-package changes need a rebuild before the consumer's tests mean anything:** the
  sandbox resolves `@diboas/defi` from `dist/` (`5.413`). The first run after adding
  `PROTOCOL_IDS` failed with "not iterable" for exactly this reason.
- **Workspace test suites run ONE AT A TIME** (`"test": "turbo run test --concurrency=1"`,
  `5.578`). Each suite already uses every core, so five at once oversubscribed the machine and
  a rotating tail of tests that take 1–4 s under load crossed the 5 s budget (measured
  2026-10-20, 8-core Mac, uncached: 3/3 parallel runs red with 2–8 timeouts across ~10
  different tests; 3/3 serial runs green at about 10 % more wall time). Never answer such a
  timeout by raising budgets: find the waste first, as `5.578` did for `ciN1` (re-parsing every
  file once per class) and the market route tests (live network calls).
- **A refused visitor's state-changing request is a bare 451, never a rewrite** (`5.579`). For a
  geofenced country, any non-GET/HEAD or `Next-Action` request is answered in middleware with
  `451` + `no-store` and NO rewrite: a rewrite keeps the method, body and action header, and
  Next forwards an action the rewritten page does not own to the worker that does. A GET still
  renders the unavailable page. The matcher also runs on ANY path for every request Next may
  treat as a server action — a non-empty `next-action` header OR a form body (`multipart/form-data`,
  `application/x-www-form-urlencoded`), mirroring `server-action-request-meta.js` — because a
  `/x.png`-style path otherwise skips middleware and only the framework's "Failed to find
  Server Action" stood in the way (measured 2026-10-20). If Next adds another action
  encoding, add it here. Never route a refused mutation into a page. **Boundary (corrected 2026-10-21: LOCATION, not method):** middleware is skipped only at `/_next/static/*`, `/_next/image`, `/favicon.ico` and root single-segment paths with a static extension, except for the action requests the `has` entries pull back in. No route handler is mounted at those paths; all three are under `/api/`, which runs middleware for every method. GET is not side-effect-free here: `GET /api/market` schedules `ingestNetworkCosts` via `after()`, which can persist evidence. Mounting a route handler, or a metadata route with side effects, at a middleware-skipped path means extending the matcher first (scope measured 2026-10-20 and 2026-10-21). An EMPTY `next-action` header there skips middleware too; no `has` entry can select an empty value, and Next refuses it before lookup or forwarding (measured 2026-10-20).
- **History and current rate accept a pool by ONE rule** (`5.581`): `identityRefusal()` in the
  DeFiLlama adapter (network · declared identity · composition) gates both `getCurrentApys` and
  `getApyHistory`; a replay must never compound a chart the current rate would refuse. One
  history call keeps to ONE timeout budget (`5.582`). Plausibility bounds are exclusive at 0
  for prices and network cost, inclusive for APY (`5.583`).
- **Small device-storage stores read storage ∪ their memory fallback** (`5.580`), through the
  one `lib/deviceStorage.ts` probe: a record whose save failed must stay on record for the
  session. These stores are NOT money guards — the ledger's `resolvedEventInstances` is.
- **Practice's current rates have two live sources (2026-12-22, `5.1135`, plan P24 batch 2).** DeFiLlama
  first, then the Aave, Compound and Sky contracts on Arbitrum (`providers/arbitrumContracts.ts`), then the
  reference values; `providers/currentRates.ts` holds the order. All steps share ONE limit (8 s) and the
  first source gets five eighths of it, so a hanging DeFiLlama still leaves time for the contracts. The shared
  read itself is never cut short by a caller that stops waiting. What could not be read is not asked for
  again for a minute, rate by rate, except by the past-rates path. A server more than ten minutes behind is refused. Each source has its own switch; past rates are
  still read from one source. The contract rate keeps DeFiLlama's meaning (Aave and Compound simple, Sky compounded)
  and is the base rate, without rewards. Sky's rate is relayed to Arbitrum: after 14 days without an update
  the app does not use it, and the daily check (`RATE-SOURCE-1`) warns at 10 and fails at 14. The screen names every live
  source. **Never go back to a build older than the one that introduced the id `arbitrum`** (#1107): its
  open tabs refuse the whole market answer.
- **Practice keeps its own copy of past rates (2026-12-23, `5.1135`, plan P24 batch 3, release 1).** Once a day at
  23:15 UTC `/api/cron/rate-history` saves the rates of Sky, Aave and Compound in the table `rate_history`, from
  DeFiLlama's daily history and from the contracts, side by side (`lib/rateHistory/`). The contract rates are
  saved first and never wait for DeFiLlama. **Nothing in the app reads
  them yet.** The job never uses the app's six-hour cache nor the path that can answer with reference values: a
  value cached before midnight would become the finished day's. The rules are in the SQL: a row read after its day
  ended is final, an older reading never wins, and an aggregator value more than 48 hours late never joins a day the
  contract already has. A contract knows only the present: a day on which the whole run fails is lost once DeFiLlama
  has closed. `/api/market/rate-history` publishes the newest stored DATES, never a rate, so `RATE-SOURCE-1` can see a
  stopped job; it reads the database once an hour whoever asks (`unstable_cache`), because a query string passes
  the CDN and the free database has limited hours. Rights: `mayKeepRateHistory` (founder's decision, no legal clearance claimed); the evidence store
  stays shut. Apply migration `007` and set `CRON_SECRET` before deploying,
  then run the job once by hand. Gate `RATE-HISTORY-1`.
- **Unit tests never reach the network.** The market route tests fake the upstreams at
  `fetch` with `src/test/marketUpstream.ts` (DeFiLlama, CoinGecko and Arbitrum contract
  answers; an unknown URL answers 404 and fails the test), so the route, the factory and the adapters still run for real. Before
  `5.578` they sent 11 live requests per run.
- **Provider attribution follows the value, never the provider (Product/Brand + Legal rulings
  2026-09-22).** "Data provided by CoinGecko" renders, unlocalized and linked, once per coherent
  group directly below a rendered price, FX rate, local-currency amount derived from them, or a
  simulated outcome whose replay consumed a provider price series; it stays latent while the value
  is refused, and a surface is never branded merely because the provider is wired upstream. The rule
  text lives in `components/CoinGeckoAttribution.tsx:4-14` and `view/marketDataAttribution.ts:4-17`;
  tests `coinGeckoAttribution.test.tsx`, `coinGeckoReplayAttribution.test.tsx`.

## `/market` methodology + review-gate decisions (wave #614-#624, 2026-09-16)

- **`methodology.json` is v1.2.0 since 2026-12-22 (plan MP-12: ETF-01's data route is a provider's estimated net flows per full US trading week, twelve funds; rule, weights, bands and scale unchanged). The v1.1.0 bump has a specific meaning too — do not "tidy" it.** ETF-01's
  data route, universe, aggregation basis and window changed on 2026-07-11 (`6aadb3ca`): Polygon
  shares-outstanding × Yahoo price as NAV proxy, Friday-to-Friday, across **11** tickers, computed as
  `Σ (shares_t − shares_t−1) × price_t`. The 7±1 day week-span rule followed on 2026-09-14 (`5.301`).
  **MINOR, not MAJOR:** the 14-point scale, the eleven signals, the five bands and the four group
  ceilings are unchanged, so scores stay comparable across the boundary. **Not two retroactive
  bumps** — neither change was versioned at the time, and minting a `1.0.2` would invent a version
  history that never governed anything. Founder-ratified 2026-09-16.
- **Every run day in `run-archive.jsonl` predating that bump is PRE-VERSIONING and must never be
  retro-stamped** (`5.376`). We cannot know which method produced them, and stamping a version onto
  them would manufacture provenance. The forward stamp (`5.376` step 3) is still **blocked** on the
  diboas-analytics lane correcting doc 02 §9/§8.3.
- **The methodology document exists TWICE** — `data/market/shared/methodology.json` (published by the
  two view loaders) and `analytics-sdk/fixtures/methodology.json` (the Storybook and test fixture). **Bump
  both or neither.** `fixtures.test.ts` checks each file's shape in its own `describe`, so both pass
  while the two disagree; `METH-3` in `methodologyAttestation.test.ts` is what actually holds them
  together (`5.384`).
- **`methodologyAttestation.test.ts` deliberately does NOT assert which version is correct.** It
  asserts a semver `version` and a parseable `published_at` EXIST, and that the doc agrees with the
  engine on the numbers. Which version is right is a methodology decision (`5.132(a)`); a test
  pinning it would assert authority it does not have. **Do not "strengthen" it by hardcoding a
  version.**
- **The published methodology comment attributes what it cannot verify.** Its description of doc 02's
  _prior_ text is marked as coming from `5.132(a)` and explicitly not re-verified, because doc 02 is
  not readable from this repository. Keep that attribution if you edit the comment — an unattributed
  claim inside a provenance artefact is the failure the artefact exists to prevent.
- **Private docs are read from ONE docs root** (`scripts/lib/docs-root.mjs`, `5.653`): the review
  gate and `validate:ux-canon` resolve every
  private `docs/<area>/…` path (every area except `tech`, `integrations`, `testing`) through it, in
  this order: `DIBOAS_DOCS_DIR` (it must hold `audit/PENDING_ALL.md`; a missing folder, a file or a
  folder without the register is an error, never a fall-through, `5.697`; `none` means no private
  docs on purpose) → the legacy in-repo `docs/` while it holds `audit/PENDING_ALL.md` → the sibling
  `../diboas-docs` checkout → none. Both the legacy tree and the sibling holding a register is a
  conflict (`5.698`). **Every tool that reads the docs root stops on a bad root or a conflict, with one wording**
  (`docsRootProblem`). **With no private docs the resolver returns `dir: null` and maps every
  private path to a folder that never exists**, so every row and tool sees them as absent, whatever
  stray folders sit in `docs/` (`5.696`: rows that decided "absent" from a folder read a stray tree,
  and PROSE-1 passed over nothing); counts and citations then say they walked only the public docs,
  and the battery log goes to the git-ignored `.review-gate-runs/`. Paths stay LOGICAL everywhere
  (`docs/audit/PENDING_ALL.md` is what records cite) and are normalised before they are classified
  (`5.700`); only the physical read moves. **Nothing printed carries a machine path** (gate output is
  pasted into public PRs): folders go through `displayPath` (relative for the checkout or a sibling,
  else `…/<name>`, compared on real paths, since macOS reaches the temp folder through a symlink),
  and a thrown row's error text is scrubbed. The header names the root read and, only when it is the
  top of a git checkout of its own, "on main" or "NOT on main" @ commit (never the branch name; git
  would otherwise walk up to a parent repository or obey an inherited `GIT_DIR`), and warns when it
  is behind its last-fetched `origin/main`. Tests that run the gate in a throwaway repository create
  it under one empty parent (`apps/sandbox/src/test/fixtureParent.ts`), so no stray `diboas-docs` in
  the temp folder can leak in (`5.699`). `turbo.json` makes `scripts/**` an input of every `test`
  task, so a gate change is never answered by a cached pass (`5.713`).
- **The database migrations are read from the private docs too** (`migrationsDir` in
  `scripts/lib/docs-root.mjs`, `5.709`): ONE runner, `scripts/lib/migrate-runner.mjs`, behind two
  thin CLIs (`apps/web/scripts/db-migrate.mjs`, `apps/sandbox/src/lib/database/migrate.mjs`), plain
  `node` with `--env-file=.env.local` — never `tsx`, which this repository does not install (the
  website's old TypeScript runner could not start for that reason). It verifies `SHA256SUMS`, names the target database,
  refuses a tracking-name mismatch, a re-run of an older file and a multi-statement file, and applies only with
  `--yes`; `status` only reads. Website `001`–`014` were applied by hand, hold several statements and are never re-run.
  It resolves `ops/db-migrations/<app>/` in the docs root
  and STOP before any database call when it is missing or holds no `.sql` file — never "all
  applied" over nothing. No `.sql` file is tracked here (a hygiene test fails on one).
- **`review:indexes` (INDEX-PATHS, `5.706`) checks every path the three private index pages name**
  (`BRAIN.md`, the playbook registry, the decision-record index) — run by the private docs CI, not
  here, because those pages are private. A line that says its target is gone (`⚠ NOT REACHABLE`)
  is exempt; a proposed `DR-…` name passes only beside the file it renames.
- **`scripts/review-gate.mjs` resolves the register through the docs root FIRST, then
  `REVIEW_REGISTER_PATH`, then FAILS — never SKIPs** (`5.382`, founder-ruled). A checkout with no
  docs root in reach (a worktree elsewhere) must export one of the two env vars. The
  earlier SKIP made the id-collision guard inert in the one lane that writes from a worktree, and a
  SKIP reads as a pass in a green run. Safe to fail loudly because no public CI job runs the
  `register` row: the public CI runs only `review:authorities` and `review:doc1`, which read tracked
  files, and the private docs CI always has the register (2026-10-30). Do not restore the SKIP.
- **`scripts/review-gate.mjs` is a TWO-LANE file.** The market lane owns `checkRegister` and
  `checkExports`; `checkCounts` is the webapp lane's (`5.323` + their `5.387`, same function).
  Announce in `docs/cc-sync/market-sandbox.md` before editing it.
- **Evidence persistence: identity, idempotency and activation are three different
  things, and each has a rule that must not be "simplified"** (`5.426`, F-A, 2026-09-21).
  **Identity** is `kind:subject:unit` with all three segments mandatory — the unit is
  identity because a value in EUR is not the same persisted fact as the same measure in
  USD; conversion is provenance. `source` is deliberately NOT identity: canon §19 means a
  provider swap must not sever the history of one real-world fact. Build keys only through
  `evidenceKey()`; an ad-hoc template literal is the second derivation of one fact (X1).
  **Idempotency** is `sha256` over identity + base observation identity + _conversion
  observation identity_, and **never the value** — dropping the conversion half lets a
  re-fetched FX rate collide with its own base, and adding the value makes every correction
  a new record instead of a reportable contradiction. **Activation** is one guarded
  statement; do NOT remove `WHERE evidence_active.record_seq < EXCLUDED.record_seq`, and do
  NOT re-add a second pointer field — an earlier draft carried two, and the one driving the
  CAS could disagree with the row the other pointed at. ⚑ **The CAS orders INGESTION, not freshness**: a record observed earlier but
  ingested later becomes active, and that is correct for F — freshness is H's. Do not
  "fix" it here. **The LC-LIC-01 lane** (`evidence/eligibility.ts`) is an allow-list that
  fails safe: adding a source to `EVIDENCE_SOURCES` must never make it persistable.
  Migrations `005`/`006` are additive and one-statement; **rollback is stop-ingestion +
  delete the pointer row, never `DROP TABLE`** once real records exist. Guards: `EVID-1`..`EVID-6`.
- **Four-proof retirement verdicts — do not "clean up" these** (shared Practice/Real plan §H,
  2026-09-18; re-verified 2026-10-29). `deriveNetworkFee` + archetypes and `FixtureGasProvider`:
  **DO NOT DELETE** (0 production callers is not enough — 11 tests pin the refusals and the fixture
  provider is the documented fallback). `CURRENT_CATALOG_PROTOCOL_NETWORK`: **retire only after
  I-3** replaces it with per-leg network. `SANDBOX_MARKET_TTL_MS`: **rename/re-scope, never
  delete** (it bounds every cache). `ProvenanceState`: **preserve** (per-axis, `5.402`). Canon §9
  requires all four proofs (no caller · no canonical behaviour · no test/support value · safe
  replacement) before any deletion. Home: `docs/domains/practice-real/SHARED_PRACTICE_REAL.md` §2.
- **`checkCounts` classifies by DOCUMENT CONTEXT as well as by sentence, and the ORDER is load-bearing**
  (`5.419`, 2026-09-21). `isDatedRecord` treats a dated filename **in a recognised record location**
  (`RECORD_LOCATIONS`, today `docs/audit/` alone) as a RECORD of what
  was measured then, never a live claim — the repository's own convention, measured: `docs/audit` 86/91
  dated, `docs/tech` 0/30, ROOT 0/3, tracked markdown 0/34. **Do not promote it above the ambiguity and
  marker tests.** It sits LAST on purpose, so it can only intercept what would otherwise become a live
  claim and can never convert an existing FAIL into a pass; moving it up would silently swallow the
  marker-plus-"current" ambiguity FAIL. **Do not replace it with a `docs/audit/` directory rule** — that
  was rejected by measurement, because the gate's own spec requires a count planted in an UNDATED
  `docs/audit` fixture to keep failing. **Do not restore `claims.size <= 1`**: the verdict is `=== 1`,
  because `<= 1` passed on ZERO and an over-broad classifier would then report green. The rule excludes
  **0** occurrences of the pre-existing corpus; its first real interception is `5.419`'s own increment
  record, which states the workspace total in plain prose. The bucket is printed every run, at 0 when
  idle — that is deliberate visibility, not dead code — and cases A–E in
  `apps/sandbox/src/lib/__tests__/authGate.test.ts` are what prove the behaviour.
- **Anything added under `apps/web/src/lib/market-data/__tests__` or `analytics-sdk/__tests__`
  becomes a WEEKLY RELEASE GATE**, because `market-refresh-weekly.yml` step 11 runs those directories
  whole. Declare it in `releaseGateBoundary.test.ts` with a class and a reason, and never assert a
  value that changes weekly. Four of the last five weekly failures came from exactly that
  (`5.363`/`GATE-BOUND-1`).
- **Run `pnpm market:simulate-next-week` AFTER committing**, not before: its dirty-tree guard refuses
  an ambiguous rollback while `data/market/` is modified.
- **The simulator places next week on the run's own clock, and a killed run is undone only on
  `--recover`** (`5.1094`, 2026-12-04; the ETF part rewritten by plan MP-12, 2026-12-22). A scenario writes
  the store summary a run at that clock would find (`simulatedSummary`) and passes it through the real
  allow-list. Do not regress: (1) one week rule for the run and the simulator (`expectedReference`); (2) every
  `ETF_MODES` week is rehearsed by some scenario, and each checks what the reader sees; (3) a state a scenario
  cannot rehearse is a setup error (exit 3, NOT RUN), never a red scenario; (4) the arguments are checked before anything is
  touched (exit 2), and a start on market data that is not clean touches nothing (exit 6); (5) the
  lock, in this worktree's git folder (`git rev-parse --git-path simulate-next-week.lock`), is taken
  before any change and removed only when the tree is clean again; a run counts as in progress only
  while its pid is alive AND its command is the simulator (the lock outlives a reboot, and a pid is
  reused); a dead run's lock blocks the next start until `--recover` rewrites the listed files from
  HEAD, so an edit made after a crash is never overwritten unasked, and recovery removes only the files
  a run creates (`isRunCreated`), stopping on any other new file; (6) the SIGINT listener lives inside
  `main()` only and stays until the restore is done; only a child killed by SIGINT stops the loop so
  the `finally` restores at once (exit 130), while a child killed any other way, such as its output
  over the buffer, is a failed scenario (a long failing diff once read as an interruption); `main()`
  is synchronous, so a Ctrl-C while no child step runs, or a SIGINT to the parent alone, is never seen
  and the run goes on to its normal end; (7) a test that runs
  the simulator as a child gives it a `GIT_DIR` that names no repository, so a regression that lets it
  past the arguments stops at its first git call: without that, a broken argument check ran every
  scenario under the test's time limit and left the data changed. Guard:
  `src/lib/market/__tests__/simulateNextWeek.test.ts`; gate `SIM-PARITY-1`.
- **An evidence ORIGIN is looked up, never typed** (Block A, 2026-09-24). `originOf(SOURCE, subject)`
  reads an exhaustive `Record<EvidenceSourceId, Record<EvidenceSubject, …>>` where every entry states
  its BASIS. **Do not reintroduce an origin literal in an adapter** and do not add a default — a
  default would restore the silence the table exists to remove, and canon states
  `EXTERNAL SOURCE ≠ AUTOMATICALLY OBSERVED` in five documents. ⚑ **Origin is not semantics:** the
  DeFiLlama APY entries carry `pendingSemantics` because what the rate COMPOSES is a separate
  question; do not read a truthful origin as evidence that the semantics were settled. Guards:
  `EVID-8`.
- **An out-of-bounds value is REFUSED, never clamped** (Block A). The bounds API returns a reason or
  a boolean and **structurally cannot hand back a repaired number** — keep it that way. A clamped
  value is a fabricated value. The ceilings are CORRUPTION thresholds set far above any catalogue
  protocol on purpose: tightening one turns it into an unratified economic opinion about what a rate
  is allowed to be. `VALIDATION ≠ ECONOMIC TRUTH GUARANTEE`. Guards: `EVID-9`.
- **Health is not eligibility, and it never reaches Product** (Blocks A/F). `sourceHealth` exists so
  nothing can CLAIM a failing source is fine; `fallbackFor` is untouched by it, and that is asserted.
  Do not let a health reading gate collection, select a fallback or refuse a value — that would make
  a reporting path into a control path. Same relationship freshness has to eligibility
  (`5.110`: _freshness grants nothing_). The module is deliberately **not** exported from the
  package barrel. Guards: `EVID-10`, `PROV-4`.
- **`PROVIDER ID ≠ DOMAIN IDENTITY`** (Block B). `ProtocolReturnModel`'s market arm carries `asset`
  (a `MarketAssetId` diBoaS owns); each source's spelling lives in the per-source map in
  `domainIdentity.ts`. **Do not put a vendor slug back on a domain type** — replacing a provider must
  add a row, never edit a type. `POOL_MATCHERS` LOCATES candidates broadly; the declared identity is
  what ACCEPTS. `USDC.E` must not satisfy `USDC` (different pool, different rate), and an
  `UNDETERMINED` composition is refused, not shown with a caveat. Guards: `EVID-11`. **Acceptance is
  applied WHILE ranking, not after** (`matchPool(…, accept)` via `acceptedPool`; lane audit 2026-10-21,
  `5.593`): ranking first let a refused, larger pool hide an acceptable one. Malformed `/pools` rows are
  skipped, never thrown on: one bad row must not take every leg down for the cache's 6 hours.
- **A replay series is validated once, in the contract** (Block C). Both adapters build through
  `buildHistoricalSeries` and project outward. **Never add a fill/pad/interpolate path**: a gap makes
  the SERIES unavailable (`5.105`). **"No gap" means one point per CONSECUTIVE real calendar day**
  (`datesAreConsecutiveDays`, applied by the server builder AND the client boundary; lane audit
  2026-10-21, `5.592`). "Ascending" alone let a missing day through, and the replay, which walks by
  position, then read every later day's value early. The replay also checks that each index holds the
  date it stands for (`indexFromDate`), so a gapped series refuses the span even if it arrives some
  other way. A parser must not DROP a bad point to keep the series: dropping it makes a gap. `via` records how the series was obtained; `STORED_SNAPSHOT` and
  `HIGH_FIDELITY` are declared with no producer so the plan's later paths need no Product-facing
  change. `derivedAt` is the THIRD timestamp and is **not defaulted** — never back-fill it from a
  clock, and never let scheduler time become `observedAt`. Guards: `EVID-12`.
- **FX is its own evidence class, and no eligible current source supplies a RATE** (Block C).
  `fxObservedRate` returns controlled-unavailable by design. **Do not manufacture a rate by dividing
  two denominated prices** — that is a fabricated FX observation, prohibited by name in the ratified
  plan §14.1. Guards: `EVID-12`.
- **Retention is per class, and required coverage vs permitted rights is a CONJUNCTION** (Block D).
  `REPLAY_HISTORY` is COVERAGE (365 + boundary), not a TTL, and a COVERAGE class is **never** expired
  by the elapsed-clock path — ageing it out makes a reachable replay silently unreachable. **Do not
  turn `reconcileRetention` into a `min()`**: a shorter-than-required window that calls itself
  compliant is the failure it exists to prevent; the refused verdict carries no usable window.
  Persistence is a DECLARED right per source — widening one is a Legal/Founder data change, because a
  material expansion of retention is an explicit review trigger (`03 §8`). Guards: `EVID-13`.
- **The Practice policy DECLARES; the seams ENFORCE** (Block E). `PRACTICE_REFERENCE_POLICY` asserts
  the ≤6h ceiling by **identity** with the constant the cache uses, never by copying it. **Do not add
  enforcement to it** (a second path to keep in agreement) and **do not key it on mode** — a policy
  branching on Practice/Real is exactly the collapse the four truth axes forbid. Real's policy differs
  in its values, not its shape. Guards: `EVID-14`.
- **A degradation must be visible, and observability must stay reporting-only** (Block G). Events
  carry subject, source, outcome and a CLOSED reason code — **never a value, payload, url, key or
  body** — the buffer is bounded (an unbounded buffer in a long-lived process is a leak with a helpful
  name), recording never throws, and the module performs no I/O. **Do not let it change a decision.**
  Guards: `OBS-2`.
- **`apps/sandbox/src/lib/__tests__/authGate.test.ts` exercises the REAL gate against the REAL
  repository.** A wording change in `CLAUDE.md` can turn 7 sandbox tests red: words like _historical_,
  _prior_, _baseline_ and _was_ are RESERVED in the sentence around a published test count, because
  `checkCounts` reads them as historical markers (`review-gate.mjs:393`). Prose in a living document
  is INPUT to a mechanical gate.
- **Two states that documentation must never be allowed to collapse** (Strategy release
  closure, 2026-09-24). Both are the intended current seam, not defects:
  - `BLOCK G = MINIMUM USEFUL OBSERVABILITY INCREMENT` **≠** a complete market-evidence
    observability system. Instrumented: the DeFiLlama current-APY degrade paths. **Not**
    instrumented: the CoinGecko price path, both history paths. No drain, no persistence;
    the buffer is process-local and restart-volatile. **Do not later describe this as full
    end-to-end observability** (`5.446`).
  - `PERSISTENCE ARCHITECTURE READY` **≠** `ALL HISTORICAL EVIDENCE IS CURRENTLY PERSISTED`.
    Per-class retention, the persistence rights model and the provider-neutral replay
    contract are implemented; real provider history is **not** persisted in the evidence store (daily rates
    have their own table since 2026-12-23, `5.1135`) and **F-B**, the
    first real replay consumer, is **not built** (`5.447`) — and is **blocked on a per-source
    persistence decision (LC-LIC-01, recorded privately), not on engineering**: apart from
    those daily rates no provider history is persisted. **Being able to fetch a source never makes it persistable.**
- **Fixture-lane F-B is WITHDRAWN and MUST NOT be implemented** (`5.447`, 2026-09-24). The fixture
  series is authored (no truth value), always regenerable (no durability value), and rolls with the
  clock — persisting it would MANUFACTURE a staleness defect. **No workaround** through hidden cache
  retention, client storage or alternate semantics. Founder decision B25 covers only the W6
  CoinGecko-converted fee value, not history. Home: `docs/domains/practice/EVIDENCE_RETENTION.md` §6.
- **`ECONOMIC IDENTITY ≠ SYMBOL SIMILARITY`** (`5.442`, closed 2026-09-24). `jupiterJlp` has
  **no valid current-rate source** in the DeFiLlama feed: every JLP-bearing pool is either
  JLP used as lending collateral (0 %), a two-sided JLP DEX pair (0.7–24 %), or the unnamed
  `project-0` pool. **Do not substitute any of them.** The leg is CONTROLLED UNAVAILABLE and
  the refusal is already enforced by Stage H — a 68-day-old fixture is `MISSING`, so every
  strategy containing the leg is `REFUSED_BY_CONTRACT` and renders as unavailable.
  ⚑ **Do not pull the refusal into the provider:** `5.355` rules that consumer enforcement
  belongs to H, which sits behind F/G. ⚑ **The JLP-substitution prohibition above is
  UNCHANGED and still binding.**
  ⛑ **SUPERSEDED FOR MARKET LEGS, 2026-09-24 (`5.444` RULED).** This paragraph used to end
  _"Open and NOT Engineering's to answer (`5.444`): whether a market/price-return leg needs a
  current APY at all. Until Strategy + M&E + Product rule, preserve the controlled-unavailable
  behaviour."_ That is now **false as an instruction** and is quoted rather than deleted so
  the change of state is legible. The ruling is
  **`LEG → ECONOMIC RETURN MECHANISM → REQUIRED EVIDENCE`, never `EVERY LEG → APY`** — see
  the `TYPED CATALOGUE EVIDENCE REQUIREMENT` entry below.

- **`THE INSTRUMENTS ARE GUARDED TOO`** (Pre-I2 Block D, 2026-09-25). Four gates now enforce
  discipline this repository previously kept only as prose. Read this before writing or
  narrowing any guard.
  - **`PROSE-1`** — a record must cite every requirement its own controlling plan asserts
    (heading-level `required`/`must`/`mandatory`/`minimum`). It exists because **three of the
    `5.444` lane's five defects were prose contradicting the plan or the code**, and no
    instrument could see any of them. ⚑ It proves a requirement was not skipped in SILENCE;
    it cannot judge whether prose is true. Do not widen it to plan BODIES — measured, that
    flags 19 of 25 sections and becomes noise. ⛑ **2026-10-16 (R4-6):** a record checked against
    zero headings is listed as a PROVEN N/A with its measured reason; ids match as whole numbers;
    a record's own numbered heading is not a citation; block labels are exact (`BLOCK_E_`,
    `BLOCKS_EFG_`). ⚙ **`DOC-1` is two layers (R4-5):** the verdict classifies a private
    reference by git's ignore policy — never by the local disk — so it is identical in every
    clone; `review:doc1-local` verifies private targets only where their area exists here, FAILS
    a missing target or an unknown area when a private corpus is present, and is a SKIP when none
    is. A marker excuses only the reference it follows. ⛑ **2026-10-15:** a citation is the § number,
    the heading's TITLE, or every register id the heading names — never one shared word (that
    let "observability unchanged" satisfy §16); an unresolvable controlling-plan citation FAILS.
    It is manual and local (it reads gitignored `docs/audit`), not a CI gate.
  - **`EVID-15`** — no production read of a provider FORECAST field, and the adapter's
    `LlamaPool` interface may not declare one. `predictions.predictedClass` is prohibited on
    a Product surface under Voice Q3 without new authority. Guard the doorway, not just the room.
    ⛑ **2026-10-15:** it scans `apps/sandbox/src` too (its header always claimed so) and bans
    the parent `predictions` object, so passing it along whole is caught.
  - **`VAC-1`** — every `it()` in `packages/{defi,banking,investing}` and `apps/sandbox` must
    assert something. ⚑ It caught a regression within minutes of being built, when a regex edit
    emptied an S1 test of every assertion. `apps/web` is excluded (WEBSITE lane). ⛑ **2026-10-15:**
    tests are read by the TypeScript PARSER — a body is exactly its callback and an assertion is a
    real call, never a word in a comment or string; `it.todo` is exempt.
    ⛑ **2026-10-16 (R4-4 + correction):** an assertion is a matcher call on `expect(…)`, an
    `assert…` / `expect<Helper>(…)` call or `expect.assertions` — not an identifier named
    `expected` or a bare `expect(x)`. It counts only where it RUNS: liveness spreads from the
    test body to functions passed to a call, invoked in place (an `async` one only if awaited or
    returned) or called by name from live code; `then` / `rejects` / `resolves` chains count only
    if awaited or returned; dead branches (`if (false)`, `while (false)`, `false && …`, loops over
    `[]`, code after `return`) never count. Skipped tests and suites are flagged, including
    `it.skipIf(true)` / `it.runIf(false)` (a non-constant condition counts as running); an `async`
    helper runs only through an awaited or returned call; a promise held in a variable is settled
    only by an `await` / `return` in REACHABLE code (R4-4, third review); aliases,
    `test.extend`, `import * as v` and `const spec = it` are recognised; a parse error FAILS.
    SCOPE LIMIT: a source reading, not an execution — a condition false only at runtime, or a
    helper that swallows its own failure, is not detected.
    ⚑ **Do not go back to scanning braces by hand** — the scanner could not see regex literals.
  - **`CUR-2`** — no bare 2-decimal amount in any locale string. Closes a blind spot that was
    **still live**: `CUR-1` filters currency SYMBOLS, so `"This costs 500.00 …"` passed the
    whole suite. ⚑ Excluding a trailing `%` is load-bearing — without it the rule flags the
    reference fee `0.39%` in 12 existing strings and would be abandoned. ⛑ **2026-10-15:** the
    integer part may be plain `\d+`, so `1000.00` / `12345.67` are caught (the first pattern
    could not see an ungrouped 4+-digit integer); still zero false positives in four catalogues.
  - **Source-scanning guards strip comments with the TypeScript PARSER** (`CI-N1`, `CI-N3`,
    `PRU-1` via `packages/test-support/src/stripComments.ts`, 2026-10-15). A regex stripper deleted
    everything after `//`, so code following a URL in a string was never scanned. JSX text is
    not trivia: `<p> // docs</p>` is visible text, and a comment range starting inside it is kept.
    ⛑ **2026-10-16 (R4-3):** never walk INTO a JSDoc node — from inside `/** … // old */` the trivia
    scanner read the rest of the line as a comment and blanked the code after `*/`. A corpus
    test proves every code token survives. The same parser now backs `review-gate.mjs`'s exports
    row, whose regex copy hid a consumer that followed a URL string. CI-N3 and PRU-1 read
    imports through one shared parser, `runtimeImports` in `@diboas/test-support`, resolved by `apps/sandbox/src/test/importGraph.ts` (static, re-export,
    `import()`, `require()`, `import = require`, any `.js`/`.ts` suffix); CI-N3 judges REACH
    through the import graph, so a write behind a hook or a barrel is seen.
    ⚑ **Do not go back to a regex stripper.**
  - ⚑ **EVERY ONE carries a planted positive AND a negative control**, and each was MEASURED
    against the real corpus before being written. A guard that cannot fail, or that fires
    wrongly, is worse than no guard: the first lies, the second gets ignored.

- **`A FAKE RE-ENTRANCY FLAG IS WORSE THAN NONE`** (`5.108`, 2026-09-25). The `busy` flag in
  `WeeklyCycleScreen` / `RulesBuilderScreen` / `GoalDetailScreen` is **removed**. Each handler
  did `setBusy(true)` → a SYNCHRONOUS engine call → `setBusy(false)`, so React batched them and
  `busy` was never observed `true`: every `if (busy) return` was unreachable and every
  `disabled={busy}` a no-op. It could not be repaired — there is nothing to await.
  ⚑ **Do not reintroduce it.** ⛑ **Narrowed 2026-10-15 — the protection differs per action:**
  the WEEKLY cycle is guarded by engine-side idempotency (proven by `weeklyCycle.test.ts`
  _"harmless no-op on a double tap"_); a single EXIT refuses a position that is not open; STOP-ALL
  returns when nothing is open; RULE creation refuses a second active rule. **Strategy ENTRY has
  no domain idempotency** — `enterStrategy` mints a new `positionId` per call, and only UI state
  (the confirmation's reset) stands between a double tap and two positions. That is plan item
  P8d, not a solved case. Synchronous execution explains why `busy` was inert; it is not
  idempotency.

- **`TYPED CATALOGUE EVIDENCE REQUIREMENT`** (`5.444`, ruled + implemented 2026-09-24;
  `MERGED TO MAIN = NO`). A leg is asked only for what its **return mechanism** produces. An
  accrual (`lending`) leg owes a current rate, because the rate IS its return. A `market`
  leg owes nothing, because its return is its **price** — so a missing APY for it is not
  missing evidence, and it must never make a strategy unavailable.
  - **The single derivation is `legRequiresCurrentRate`** (`packages/defi/src/catalogueEvidence.ts`),
    resolved from `domainIdentityOf(...).kind`. Three production consumers read it:
    `rateAvailability.ts`, `provenance.ts`, `StrategyPicker.tsx`. ⚑ **Do not re-derive this
    question anywhere else, and never branch on a protocol id** — `jupiterJlp`, `sanctumInf`
    and `jito` behave identically because they are TYPED identically, not because any of them
    is named. `rateAvailability.ts` contains no protocol id at all, deliberately.
  - **AVAILABILITY and DISPLAYABILITY are two questions.** `strategyRateAvailability` decides
    whether a strategy may be offered; `strategyRateDisplay` decides whether a
    pool rate may be STATED. Collapsing them is what let a secondary representation
    gate a whole strategy. A heterogeneous strategy is **available with no rate**.
  - **The rate line states its age, and only `view/strategy.ts` chooses it (`5.814`).**
    `strategyRateDisplay` returns `{ apy, label }`: the label's kind comes from the origin
    (`strategyProvenance(...).apyProvenance`) and the age of every live leg
    (`currentFacingTimeState`, the one age derivation; every leg, documented ones included,
    is aged once and any MISSING leg withholds the rate). No Practice policy supports
    CURRENT, so a live rate reads "Pool rate, fetched {date}" (DELAYED) or "… over a week
    ago …" (STALE), dated by the stamp's own date. Components render it through `RateLine`
    and never name a `goalNew.apy…` id. ⚑ Do not add a policy argument in the view, a second
    age check, or a source-name test; `RATE-AGE-1` fails on each.
  - **Never renormalise a partial blend.** `strategyRateDisplay` returns on the FIRST
    non-accrual leg, before any arithmetic, so it structurally cannot emit a sum over weights
    that do not total 100. Measured: production blended `0.70 × skySsr + 0.30 × sanctumInf`
    and published it as one _"Current pool rate … (real, variable)"_ (the label of the day) — a lending APY averaged
    with an LST leg's reported APY under a single label.
  - **`MISSING ≠ 0` at the blend.** The replaced `blendedApy` read `apyPercent ?? 0`; a guard
    (`rateUnavailableInvariants.test.ts`) now fails if that name returns.
  - **The separator needs a left operand.** The meta line is
    `<rate clause> · <growth exposure>`; when the rate clause is withheld the middot goes with
    it. Shipping it unconditionally rendered a leading orphan mark in all four locales, found
    only by a rendered-string check at 375 px.
  - ⚑ **Growth exposure is a property of the STRATEGY, not of today's rate** — it stays true
    and stays rendered on every card that loses a rate.

  - ⛑ **An unsupported leg kind THROWS** (2026-10-15). The switch is exhaustive at compile
    time; at runtime an unknown kind used to return nothing, which made `legRequiresCurrentRate`
    answer "needs no current rate" — a silent default towards requiring NO evidence. Neither
    default is acceptable; `s1.catalogueEvidence.test.ts` pins the throw.

- **`CATALOGUE DECISIONS ARE OBSERVABLE, AND BOUNDED`** (`5.444` §16, 2026-09-24).
  Two decisions are recorded through the existing bounded ring: a leg resolving to
  `NOT_REQUIRED` (naming the leg, `source: null` — no source was consulted), and a refusal
  naming **which** leg's required evidence was missing.
  - ⚑ **`leg` carries a diBoaS catalogue `ProtocolId` — a DOMAIN identity, never a provider
    id, pool id or vendor SKU** (`PROVIDER ID ≠ DOMAIN IDENTITY`).
  - ⚑ **Use `recordEvidenceEventOnce` for decisions reached in a RENDER path, and
    `recordEvidenceEvent` for provider outcomes.** Measured: one picker render at
    `horizon=any` evaluates 29 legs, 9 of them market legs, and the ring holds 500 — recording
    per call fills it in ~20 renders and evicts the provider-degradation events. **Provider
    events must never be de-duplicated:** a source failing five times is five pieces of
    information.
  - ⚑ **The de-duplication window and the ring live in ONE module and are cleared together.**
    An earlier revision split them, so `drainEvidenceEvents()` emptied the ring while the
    window survived — a host wiring the drain would have been silently starved. Do not move
    the window out of `evidenceObservability.ts`.

- **`A CROSS-PACKAGE TEST READS dist/, NOT SOURCE`** (Block G, 2026-09-25; register `5.452`).
  `@diboas/banking|defi|investing` resolve through `package.json#exports` to `dist/`. A test in
  `apps/sandbox` that imports one of them asserts against the **last build**.
  - ⚑ **CI is not affected** — `turbo.json` declares `test: dependsOn ['^build']`. A direct
    `pnpm --filter <ws> exec vitest` run IS affected, and **it silently defeated two Block G
    sabotages**: planting `projectedBalance` on `projectionDisplay` and planting a PRU field on
    the goal reducer both left the sandbox tests GREEN while the source was mutated.
  - ⚑ **A gate whose verdict depends on how it was invoked is not a gate.** Any assertion about
    a PACKAGE's source belongs in that package's own suite, where the import is source-relative.
    `PRU-1` is split across two files for exactly this reason — the split is deliberate, not
    accidental duplication, and each file says so in its header. (`CI-N3` was split the same way
    until PR 2 deleted the static seam its package-side half tested; its three files now live in
    `apps/sandbox`, and the new seam `view/projection.ts` is app source, imported
    source-relative, so the same trap does not apply.)

- **`THE RATE LIMITER'S FALLBACK IS A LIMITER`** (`5.213`, 2026-09-25).
  `apps/sandbox/src/lib/security/rateLimiter.ts` is two-tier: Upstash Redis (a sliding window)
  when configured, a per-instance FIXED window when not.
  - ⚑ **Unconfigured Redis must degrade the limiter from DISTRIBUTED to PER-INSTANCE, never to
    ABSENT.** Sabotage-proven (fail-open fallback ⇒ 6 tests FAIL).
  - ⛑ **The Redis tier is the LIVE one** (2026-10-15: `UPSTASH_REDIS_REST_URL` /
    `UPSTASH_REDIS_REST_TOKEN` are set for Production and Preview — names measured, values never
    read). ⚑ **`@upstash/ratelimit` resolves `success: true, reason: 'timeout'` when Redis is
    slow** ("allow requests in case of network problems"), so a timed-out answer is NOT trusted:
    the local window decides. The call is bounded to 1 s (the library default was 5 s), and the
    in-memory window is capped at 10 000 clients. Proven through an injectable `RemoteLimiter`
    seam (refusal, allowance, timeout, throw), each sabotaged.
  - ⚑ **An unidentifiable caller collapses to ONE shared bucket (`'unknown'`), never to
    unlimited.** Otherwise the control is removable by deleting a header.
  - ⚑ **The fallback is PER INSTANCE — no global bound is demonstrated** (2026-10-16): during
    intermittent Redis failure a timed-out request is judged by its instance's own window and an
    answered one by Redis, so one client can be admitted by both tiers and several instances.
    An IPv6 client is keyed by its full address (documented by a unit test). Changing either is
    a rate-limit POLICY decision, not an engineering default.
  - ⚑ **The 429 is `no-store`.** The market routes are CDN-cached; a cached 429 would refuse
    every other client from the edge for the life of the entry.
  - ⚑ **The guard sits AHEAD of every provider call**, and a test asserts the provider count is
    zero on a limited request. A limiter after the fetch has limited nothing that costs
    anything. ⚑ **`/api/health` is deliberately NOT limited** — a liveness probe that can be
    rate-limited reports the limiter's state, not the service's.

- **`A DENIAL IS CLASSIFIED BY EXACT REVIEW, NEVER INFERRED BY THE DETECTOR`** (2026-10-16; was _"a compliance detector must tell an assertion from its denial"_, `CI-N4` / `CI-N2`, 2026-09-25;
  rewritten 2026-10-15 to keep ruling text out of this public file — requirement ids
  `LC-RR-01-02`, `LC-RR-01-10`, `LC-RR-01-11` are cited, their texts live in the private canon).
  Measured before either rule was chosen: a bare guarantee/promise token matches **12 sandbox
  strings**, and every one is a NEGATIVE statement the product deliberately carries
  (_"returns aren't guaranteed"_, _"No promises live here"_). A banned-word grep would have made
  the compliant catalogue red.
  - ⚑ **`CI-N4` blocks an UNQUALIFIED expectation of return**; a modelled / assumption-qualified
    phrasing passes by design. ⛑ **2026-10-15:** each CLAUSE is judged on its own — a denial or a
    qualifier anywhere in a string used to excuse every claim in it — and non-vacuity comes from
    in-test probes, never from website copy (fixing the website must not turn this gate red).
    ⛑ **2026-10-16 — PB-3 exact-text denial exceptions (founder decision).** Inferred negation
    and punctuation no longer pass anything (a qualifier WORD still satisfies rule 1, by its
    stated scope). A detected claim FAILS unless an exact, reviewed exception in
    `apps/sandbox/src/test/denialExceptions.ts` covers it (guard · rule · locale · key · sha256
    of the full text; a changed word, another key or another locale does not inherit it; a stale
    entry FAILS). Five review rounds each found claims the negation-attachment rule excused
    ("No return under 8%, guaranteed.", "No fees (bonus every week)."), so it was removed, not
    tightened again. The `?` exemption is gone (R4-12): punctuation never excuses a claim.
    Guarantee/return words match only at a word start ("compromisso", "Vertrag"); qualifier words
    are projection words only ("project" does not qualify); percentages written as words are
    figures, also directly after a guarantee word ("We guarantee eight percent a year."); `/` bounds a
    qualifier's reach like a dash, while rule 2 stays per sentence; `rentabilidad(e)` is a return word. Rule 2 still requires a figure — that scope is
    an engineering scope choice, and widening it needs its own authority.
    ⚑ **Never go back to inferring denials** (proximity or attachment). An exception is an
    ENGINEERING classification of one sentence, never a Legal clearance.
  - ⚑ **`CI-N2`'s copy scope is measured, not assumed.** ⛑ **2026-10-15:** its three framing
    patterns, run over the WHOLE catalogue in four locales, match one key — the disclaimer that
    DENIES credits are Rewards — so the five-namespace filter was dropped; es / pt-BR / de
    vocabulary was added (ten planted phrasings had slipped through), and German compounds
    ("Einzahlungsbonus", "Willkommensprämie") are detected since 2026-10-16. ⛑ **2026-10-16:** a
    matched term FAILS unless an exact-text exception covers it (see the `CI-N4` entry above);
    the only exceptions are `common.playDisclaimer` in four locales (measured: 4 of 2,412 strings).
    ⚑ **Portuguese "no" is "in the", not a denial** — the negation words (now only a HINT in the
    failure message) live ONCE in `apps/sandbox/src/test/negation.ts`, shared by `CI-N2` and
    `CI-N4`, because two copies drifted and the Brazil guard missed "No depósito receba um bônus".
  - ⚑ **`CI-N2`'s primary half is the MECHANISM:** a benefit that scales with funding is the
    violation whatever it is called. Hold the genesis grant at the real constant and vary only
    funding — varying the grant instead trips `creditCeilingReached` and proves nothing about
    deposits. The comparison credit (`5.453`) is covered since 2026-11-10 (platform #837): founder B9 / Q8 made
    it unconditional (no entry condition, once per ledger), and the gate fails if a position
    condition returns in the client or the engine.

- **`THE ROOT ERROR BOUNDARY HAS NO PROVIDERS, AND THAT SHAPES IT`** (`5.206`, 2026-09-25).
  `apps/sandbox/src/app/global-error.tsx` REPLACES the root layout, so there is no
  `IntlProvider`, no `params`, and no guarantee that `globals.css`/`tokens.css` have loaded.
  - ⚑ **`FormattedMessage` would THROW inside the boundary that exists to stop throwing.** Copy
    is resolved directly from the catalogue via `getMessages()`. ⛑ **2026-10-15:** the locale is
    read through `useSyncExternalStore` (server snapshot `en`, client snapshot from the URL), so a
    server-rendered path cannot hydrate mismatched. ⚑ Measured on a production build: a
    ROOT-LAYOUT crash sends an empty error shell and renders this screen client-only, so the old
    code showed no mismatch there — this is defensive, not the fix of an observed defect.
  - ⛑ **"Try again" calls `retry()` when Next provides it (stable since 16.3.0), else `reset()`**
    (both boundaries, 2026-10-15). `reset()` only re-renders the same children, so after a
    server-render error it usually fails again; `retry()` re-fetches.
  - ⚑ **NO TOKENS, deliberately.** A token reference here can resolve to nothing and render
    invisible text. The inline styles are the documented exception and are neutral greys — this
    surface must never be where a palette is re-stated.
  - ⚑ **NO new copy.** It renders the same `error.title` / `error.body` / `error.retry` keys
    `(app)/error.tsx` uses, live in all four locales. A guard asserts all three exist per locale.
  - ⚑ **Do NOT add `not-found.tsx` on the strength of a local test.** `5.267` chose a middleware
    rewrite to `/{locale}/missing` carrying a real 404; a `not-found.tsx` renders outside its own
    layout with no `<html lang>` and no locale. ⚠ **UNVERIFIED IN PRODUCTION (2026-10-15):**
    `next start` serves the branded page, but production answers `/en/missing` with Next's
    default 404 (`x-matched-path: /404`, cache HIT). Any change here is decided by evidence from
    a Vercel PREVIEW, not a local build (Pre-I2 closure contract, Track R — diboas-docs `lanes/webapp/PRE_I2_CLOSURE_CONTRACT.md` §5, local-only; register `5.482`).

- **`BOTH BOUNDARIES REPORT THROUGH ONE SINK, AND THE EFFECT IS REF-GUARDED`** (`5.206`, R-4).
  `lib/monitoring/reportError.ts` is the single entry point; it is bounded (50), never throws,
  and carries **no PII** under an exact-key assertion. ⛑ **2026-10-15: the record carries the
  error's NAME (bounded to an identifier) and DIGEST only — never its free-text message**,
  because `project()` serialises the offending event into its message and an event can carry a
  Goal's free-text name. No pattern can redact free text reliably; leaving it out can. The full
  error still reaches the LOCAL console. The unused `'api'` surface was removed. ⛑ **2026-10-16
  (R4-14):** each field is read on its own and kept only in its shape — `name` only as an
  identifier STRING (an object `name` could later stringify to Goal text), `digest` only as a
  Next.js digest (a numeric hash or a `NEXT_…` code); a throwing getter costs only its field.
  - ⚑ **`reactStrictMode: true` double-invokes every effect in dev.** Unguarded, each crash
    reported TWICE — and a sink that duplicates is a sink you stop trusting. The ref is keyed on
    the error IDENTITY so a genuinely new error still reports. Same reason `useSettleToNow`
    carries a module-level lock.
  - ⚑ **The EXTERNAL sink stays deferred behind a CLO question.** `Logger.ts` flags `ownerKey`
    (the account `users.id`) the moment logs reach a third party. Attaching Sentry is a Legal
    decision, not an engineering default. **This seam does not mean errors reach a dashboard.**

- **`A PLANTED POSITIVE PROVES THE CASE IT EMBODIES, AND NOTHING ELSE`** (retro-audit 2026-09-25;
  `5.455` · `5.456` · `5.457`). Three gates already declared LIVE were found weaker than stated,
  and each failure survived because the one example anyone checked happened to miss it.
  - ⚑ **`VAC-1` scanned the test NAME as part of the body** — `it('should assert …', () => {})`
    read CLEAN. Its own fixture is called _"should look like protection"_, a name with no
    assertion word, so the defect was structurally invisible to the proof. **Give each pattern
    member its own control, and probe a case the fixture does NOT embody.**
  - ⚑ **A ONE-WAY SABOTAGE PROVES ONE WAY.** The register index's `AGREEMENT` check fired only
    on `row=CLOSED, index=other`; the reverse — the index claiming CLOSED over a live row —
    passed silently, which is how open work disappears from the open set.
  - ⚑ **A JS CHARACTER CLASS OF ASTRAL EMOJI NEEDS THE `u` FLAG.** Without it the class is
    UTF-16 code UNITS, so `[🔴🟠🟡🟢📋]` matched any emoji sharing the high surrogate `0xD83D`
    (`🔧 🚀 🔒 📌`). It made the gate miss a real defect AND invent a false one at the same time.

- **`A PROJECTION SURFACE DISCLOSES ITS BASIS AND ITS EXCLUSIONS`** (`F-R11`, founder-approved
  2026-08-31; promoted here 2026-09-25 by `5.460` because the ruling existed only in a register
  row — the invariant `documentation-lifecycle.md` §1 forbids).
  - **The rule:** a projection surface must disclose the basis of its range and that it
    **excludes fees, inflation, taxes and sequencing** — since PR 2 the basis is the OBSERVED
    30-day average base pool rate over the observed months (`projection.disclosure`,
    `projection.disclosureUsdPools`, the `<details>` method; the old fixed static range is
    gone with `SCENARIO_RATES`) —
    keyboard- and screen-reader reachable, in all four locales, adopting Legal's
    _"Illustrative projection"_ lexicon. Unparked from `CR-10` into the **Legal P0 batch**.
  - ✅ **STATUS (PR 2): the basis, the qualifier and the exclusions are disclosed** on every
    outcome, ×4 locales: the tag in the Legal lexicon (_"Illustrative projection · not a
    forecast"_), `projection.disclosure` (yearly and nominal; fees, inflation, taxes and the
    order of results left out), `projection.disclosureUsdPools`, the caveat and the `<details>`
    method — asserted as rendered VALUES per case and locale (`Projection.test.tsx`).
  - **Who owns the wording:** drafted by CC and approved by the founder as Legal owner (B37;
    `DR-2026-10-31-practice-projection-live-rates-and-percent-format`, text in
    `DR-2026-11-05-pr2-wording-approval`), which supersedes the earlier "do not write this
    copy from engineering". The tag's v2 "or recommendation" was not shipped: it trips the
    corpus-wide advice-vocabulary guard and, in German ("Empfehlung"), CI-N2 — so the tag is
    the lexicon's own wording.
  - ⚑ `projection.caveat` (_"An assumption you can check, not a promise…"_) is honest and
    stays — it is **not** a substitute for this disclosure.

- **The /market Bitcoin cards write prices in each locale's dollar format** (`5.858`, MP-1c): pt-BR "US$ 77.435", es/de "77.435 $", en "$77,435", as the memo writes them; `gapDigits.test.ts` fails on a "$" written straight before a digit in pt-BR/es/de. The card titles (the condition's name) wait for the founder's wording.
- **A signal card's "about X%" gap has one decimal below 10% (`5.822`, market program MP-1b).** `generate.mjs` `gapDigits()` sets the decimals of the `gapAbs` slot (the unused `priorGapAbs` slot was deleted), so the card and the memo quote the same gap ("about 1.5%", not "about 1%") and a real gap never reads "about 0%" (two decimals below 0.05%). From 10% up the gap stays a whole percent; the choice is made on the value as `Intl` rounds it (the formatter the slot uses), not on `toFixed`, so 9.95 and 9.96 read "10", never "10.0"; a gap under 0.005% reads "0.00". The `*Precise` slots (two decimals) stay for the `/market/backdrop` depth sentences. Guard: `gapDigits.test.ts`; the memo side is `MEMO-FIG-1`.
- **Memo figures are read in the memo's own language (`5.642`, `MEMO-FIG-1`).** `figuresIn(text, locale)` in `memoFigureReconciliation.test.ts`: en uses the comma for thousands, pt-BR/es/de the dot, and a separator counts as thousands only when exactly three digits follow it; any other shape is reported. Never go back to guessing the convention per number, and never loosen the shape check (a German "1.4 %" would become 14 and pass as a structural number).
- **A published history point never changes after its run (`5.180`, `SNAP-IMMUT-1`).** A correction to a past week is a new run on a new day, never an edit to `historical.json` or a back-dated line in `run-archive.jsonl` (the archive must stay in time order). If the guard fails, restore the published value from git history.

## Market data store (`apps/web/scripts/market-data/`, founder decisions 2026-11-04)

> **Scope.** These rules govern the STORE (the collector and the private `diboas-analytics`
> `market/` folder it writes). **Since plan `5.760` increment 2 the Money Tools read it:**
> `apps/web/scripts/market-data/publish.mjs` writes every Money Tools price series except BTC
> (spot gold; fund total return from the store; B3 Ibovespa; DAX) and the eight FX rates (Fed
> H.10 month-end) from the store, a month only when every one of them has it COMPLETE (its
> month-end stored, or a later day: H.10 arrives a week late, so a new month waits a week), never
> removing a published month and refusing a non-positive value or an inconsistent bar, and records
> one hash per key of both files (BTC excepted) in `store-manifest.json` (gate `PUBLISH-1`).
> `read-store.sh` must NOT have its stdout captured (its first line on Actions is the
> `::add-mask::` command; a capture broke the weekly read in review). **Never edit those series by hand,
> and never bring back `tools-monthlies.mjs` or a manual FX step:** CI fails a series that no
> longer matches the manifest. BTC (`--append-btc`, Yahoo) and the score's inputs (FRED, Yahoo,
> gold futures `GC=F` for REL-01) stay on their current path until increment 3, together with the
> methodology bump (`5.138`).
>
> **2026-11-05 hand correction (before the 2026-11-09 run, founder ruling):**
>
> - `monthlyPrices.json`, from the store: DAX re-taken whole, every field (it was labelled one
>   month early, `5.756`); 12 Ibovespa month-end closes set to the official B3 close (`5.758`);
>   the total-return `close` of SPY, QQQ, URTH and TLT rebuilt from the store's closes and checked
>   distributions, each in its ex-date month, re-based so the latest month equals its price, with
>   2026-10 added (`5.633`). Not from the store: BTC 2026-05 is Yahoo's complete month (the
>   series' own source; Coin Metrics is 0.03% away), replacing the mid-month candle (`5.757`).
>   Unchanged: the open/high/low/`closePriceOnly` of every existing fund row, Ibovespa's
>   open/high/low, GOLD, and every other BTC month.
> - `monthlyFx.json`: 2026-08 to 2026-10 added for the eight currencies on the file's own basis
>   (ECB monthly average; BRL the BCB PTAX month-end buying rate), and BRL 2026-07 corrected from
>   a monthly average (5.113948) to that basis (5.0767). The method reproduces all 199 earlier
>   months exactly.
>
> **Do not re-run an old backfill over these rows, and do not "fix" a fund's `close` from a fresh
> Yahoo adjusted close:** that reintroduces the loss. The correction lasts until the next Yahoo
> append of a fund (the 2026-12-07 run): Yahoo's adjusted close re-bases history on every
> dividend and is missing TLT's 2026-10-01 and 2026-11-02 distributions, so that append loses
> dividends again unless the tools read the store first (`5.760`). `MONTHLY-RULES-1` sees only
> half of that: a row appended on a newer adjusted basis than the rows before it (the factor
> falls); a dividend absent from the source leaves the factor flat and passes it.

- **One source list for the /market score** (plan MP-3a, `5.300`/`5.765`, gate `SRC-REG-1`): `market-refresh/lib/source-registry.mjs`. Add, change or retire a score source there; the score's recency limits and quality checks and the freshness panel's rows are derived from it, and the view labels in `viewRegistry.ts` must match it (the drift test fails otherwise). Never reintroduce a hand-kept `RECENCY_SLA_DAYS`, `SOURCE_REGISTRY` or `WEEKLY_DESC`.
- **File locations live in `market-refresh/lib/paths.mjs`** (`REPO_ROOT`, `SHARED_DIR`, `RUN_ARCHIVE_PATH`, `MONTHLY_PRICES_PATH`); `providers/inrepo.mjs` keeps only the Bitcoin candle functions until the old path is deleted (MP-4c).
- **A store month is complete on its series' own calendar** (`market-data/calendar.mjs`, `5.850`): weekdays for exchange series, every day for Bitcoin (`calendar: 'daily'` in the catalogue), so a month ending on a weekend never publishes Friday's close as the month-end. The "a later day is stored" clause (an exchange holiday month-end) never applies to an every-day series: there a missing last day is a gap. The publisher and the score's reader share the helper.
- **The score's store reader** (`market-refresh/lib/store-inputs.mjs`, plan MP-3a; wired into `run.mjs` only in MP-4) returns the shapes the score reads today, from `daily/` only, over the same window each live fetch covers (FRED from 2023-01-01; the source list's `range` for Yahoo's Bitcoin and gold: the EMAs start at the window's first point, so a longer window would move REL-01/02 on the day MP-4 switches); it refuses, never drops, a malformed row (date, order, a non-decimal or empty close, missing columns), a missing Bitcoin day or an incomplete Bitcoin month before the newest (post-merge audit, 2026-11-11), and requires the store commit as a full 40-character sha; the fetch windows it mirrors are checked against the live fetch by SRC-REG-1; weekly closes are built by the engine's `strictFridayCloses` at the run clock, never from the store's `derived/weekly` (dated by collection day, finding N7).
- **The weekly refresh runs on Tuesday at 02:07 UTC** (plan MP-3b, founder answer 13 of 2026-11-10, moved the day; plan `5.1122`, founder 2026-12-15, moved the slot from 06:17 so the ETF collection's final pull at 01:17 is scheduled first; retry Wednesday 02:07, watchdog Tuesday 22:00 UTC): the Fed's dollar index and exchange rates and Friday's 10-year publish on Monday (FRED posted them at 21:16 UTC on 2026-12-14); Monday's Nasdaq is not in at 02:07 (FRED posted it at about 04:39 UTC the one time it was seen; on a federal-holiday Monday H.10 itself moves to Tuesday) and reaches the store the following week, which the score, reading the week to Friday, does not notice. 02:07 rather than 02:00: GitHub names the start of every hour as a high-load time. `retry-decision.mjs` measures a cycle from Tuesday 00:00 UTC (`cycleStartUtc`, `SCHEDULE_DAY_UTC`). **The watchdog's rule is the cycle, not an age:** it passes when a weekly run (not a rehearsal, not `cancelled` or `startup_failure`) was created since Tuesday 00:00 UTC (`refresh-watch.mjs`, which imports `cycleStartUtc`); a 24 h age measured from the watchdog's own late start would alarm every week once the refresh runs at 02:07. Do not move a cron without moving the retry's `RETRY_SCHEDULE` expression, the watchdog and their tests together (`weeklyResilience.test.ts` ties `RETRY_SCHEDULE` to the Wednesday cron read from the workflow).
- **The Tuesday top-up is fail-open, runs in its own job, and only on the schedule from `main`** (`TOPUP-1`, decisions B-2 and A-5): the weekly workflow's `topup` job calls `market-data-collect.yml` with `topup: true`. Keep: its own runner (the writer token never shares a disk with `pnpm install`), `git-auth.sh` sourced for the WHOLE git step (a per-command wrapper left the partial clone's on-demand blob fetches, during `checkout` and `rebase`, unauthenticated) and the clone deleted at the end, the bot identity exported for the whole commit step (GitHub's runners have none, so a rebase after a rejected push failed while `git -c user.*` covered only the commit), the job-level concurrency group `market-data-collect` (shared with Saturday), `continue-on-error` in top-up mode with the refresh on `!cancelled()`, and the PR-body section that names the series, those still blocked and those still a week behind (answer 13). Which series: the catalogue's `topUp` flag (Monday's late publications, plus Bitcoin and gold, whose 3-day and 5-day limits Saturday's Friday values pass by Tuesday and Wednesday) plus what the latest check report blocked, every unreached series when that report ended in a failure. `MARKET_TOPUP=off` is the kill switch. The retry counts a run whose `refresh` job succeeded as done (a cancelled top-up can leave the run cancelled), and a scheduled run skips when a refresh succeeded less than 5 days ago.
- **The panel equals its own read-time rule in every week** (`PIPE-5`, plan MP-3b): `deriveDataStatus` applies the twin's thresholds (`analytics-sdk/freshness.ts`) at the run instant and, when LOW, writes `low_confidence_causes`. The confidence rule is the exported `confidenceOf`; tests compare against it, never against a copy. Change one rule and you change the other in the same PR; the LOW-week case in `dataStatusDerivation.test.ts` fails otherwise.
- **The Money Tools reference results are compared in CI, and the harness is bound to the product** (post-merge audit, 2026-11-11; gates TOOLS-PT-1, TOOLS-VEC-1): every rate in `tools-stress-test.mjs` reads its rate table (`RATES`, checked equal to `constants.ts`), never a typed 7/10/14; PT1/PT3 run the product's retirement engine; `computeScenarios({ assetHistoryEndYm })` returns every scenario without writing, and all 140 vectors are compared with their tolerances, the asset-history ones pinned to one end month. Changing a product rate or formula means re-baselining the vectors in the same PR, with the reason in the file's note; never widen a tolerance to make a vector pass.
- **Scenario I's same-day correction must stay coherent:** it revises the dollar close and rebuilds MAC-01's state, values and sentence with the engine's own rule; a flipped state over unchanged numbers makes a sentence contradict itself, which no real run does.
- **The drift check always reports** (`PUBLISH-1`, plan MP-3b): `market-publish-drift.yml` runs on every PR and passes in seconds when no publish path changed, so it can be a required check. Its path decision lists the publisher's own `PUBLISHED_FILES`; add an output file there, never as a second literal list.

- **A day that passes a check only through the range rule is listed, never only counted (`5.776`, plan MP-2).** `compareCloses` returns `rangePassDays` with what was compared, and every collection's check report carries it. Every day beyond tolerance is listed too, with what let it through; the commit guard refuses any collection change under `checks/reviews/`. The range rule itself is unchanged (no tolerance change is allowed here). Bitcoin's stored value has a written `definition` in the catalogue: Coin Metrics' daily value is a late-day time average, not a last trade, so a fast last half hour can put it 3% from an exchange's close without either being wrong (2022-06-30). `range-pass-report.mjs` rebuilds the full list from stored responses, with no fetch; the reviewed record lives in the store under `market/checks/reviews/`.

- **The store lives in the private `diboas-analytics` repository under `market/`.** Collection runs
  here in Actions (`market-data-collect.yml`) and writes there through `MARKET_DATA_TOKEN`, scoped
  to that one repository and held as an environment secret of `market-data`, which only `main` may
  use (since 2026-11-11, register 5.872, gate `STORE-ENV-1`): the collection job declares the
  environment. **A called workflow gets an environment secret only when its caller passes it by
  name** (unpassed, it is an empty string and nothing errors): the weekly refresh's top-up call
  passes `MARKET_DATA_TOKEN` and nothing else, and the collection's `workflow_call` declares it
  `required: true` (5.1030: the 2026-11-24 top-up ran with no token). The value and the branch
  rule stay the environment's, because the job that reads it declares the environment. Each run's check report is written before the first
  series, after every series and at the end (`requested`, `complete`), so a run killed by its time
  limit still names what it did not reach (5.883). Data commits go to its `main`, under `market/` only; collector code
  changes go through a PR. Guard: `DATA-STORE-1`.
- **Append-only, enforced twice.** The collector never rewrites a stored day (a changed value is
  logged in `revisions.jsonl`, once per outcome, and blocks the series), and `commit-guard.mjs`
  refuses any staged deletion, rename, removed line or path outside `market/` before the workflow
  commits, because the analytics repository has no branch protection. Only the catalogue's
  `revisable` families accept and log a revision, each because its publisher's revised figure IS the
  published one: US M2 (the Fed revises months older than any overlap) and Eurostat's HICP, over
  their whole history; and the ECB's four MIR bank rates (the ECB publishes each month as provisional
  and confirms it a month later, sometimes at another value), only inside `revisionWindowMonths: 6`
  (the six newest stored months) and only on a date a check agreed with (founder ruling 2026-12-15,
  register `5.1118`); a reviewed `check` exception bound to the new value also counts as agreement
  (the approved plan's reading, not the ruling's words). Anything older, or unchecked, still blocks
  for review. The window is counted from the newest month stored before the run, by the collector
  and the guard alike. For a windowed file the commit guard re-checks that window from the file
  itself (it does not re-check the agreement) and refuses a removed month, a date written twice and
  an unreadable file; any revisable file that loses more lines than it gains is refused. The log's key is
  the change and its outcome (`accepted`, `kept_by_review`; a missing field reads as false), so a
  revision first refused and later kept or accepted gets one more line, never a repeat. Do not add
  `revisable` to a price series to make a block go away: the MIR window answered a measured
  publisher cycle, and a reviewed keep (`5.1117`) came first.
- **Fail closed, per series, and plan before writing.** A failed or empty check source, a check
  that shares under half the window's days or is shifted by a day, an unresolved outlier, a
  distribution disagreement or a non-trading ex-date blocks the series, and NOTHING is written to
  its values. Raw responses, the check report and revisions are always kept.
- **Only a reviewed exception bound to the exact fault unblocks it** (`checks/accepted-exceptions.json`
  in the store, validated by `exceptions.mjs`): a check exception names the source and the stored
  value it reviewed; a distribution exception stores an amount a source actually reported; a
  revision exception can only keep the stored value. Never widen a tolerance to pass a day. Where a
  series has two independent checks, a day one disputes and the other confirms passes (two of
  three sources agree) and is reported.
- **Total return is computed from closes and ex-dates, never from a provider's adjusted close**
  (it moves every time a dividend is paid; register `5.633`). Distributions merge across sources:
  Yahoo omitted TLT 2012-11-01, 2026-10-01, 2026-11-02 and QQQ 2020-09-21, which the issuer and
  Nasdaq list.
- **Source choices that review overturned or confirmed — do not revert without new evidence:**
  Bitcoin is the Coin Metrics reference rate, NOT Yahoo (Yahoo was 1-3% off two exchanges on 104
  days, mostly 2017-2019); Ibovespa is the official B3 close, NOT Yahoo (97 of 4,174 days beyond
  0.1%); gold is spot (CNBC `XAU=`), never the GLD fund or futures (founder 2026-11-04), checked
  against the LBMA PM fix (futures were measured and rejected as a check: basis up to 6.9%).
- **The weekly series calls the engine's own `strictFridayCloses`** (FRIDAY-1); there is no second
  copy of the rule.
- **Official statistics (2026-11-05, plan `5.760`):** consumer-price indices (`kind: 'index'`) are
  stored as index LEVELS and checked on their month-on-month change, never on levels: agencies
  publish the same index on different base years. A month the publisher skipped stays absent, and
  the change across it is compared only with a change over the same months. Interest rates are
  checked in absolute points. Zero is a value (`sameValue`). A check measures the SAME figure, not
  a related one (the overnight Selic is not a check for the CDI), and states its `relation`:
  `independent`, or `same-figure` (another publication of the same official number, which catches
  transport and parsing errors only). **Nothing is written that no check has published:** rows
  newer than every check are held (`HOLD_LIMIT`), and a stored value that changed at the source is
  checked like a new one. Official parsers read numbers strictly (never a decimal comma). A series
  whose only source starts after 2016 states its `historyLimit`. The commit guard's revisable list
  is the catalogue's `revisable` flag, not a second list. Only a run from `main` writes the store's
  `main`.

- **The weekly ETF collection (plan MP-5, gate `ETF-COLLECT-1`) owns `market/etf/` in the store, and the store collection never writes it.** `market-etf-collect.yml` pulls both providers four times each weekend, then on Tuesday pulls once more and writes the week's summary; Wednesday's fallback only writes a summary when the week has none, or the newest one waited on fund-days still settling. Keep:
  - **Commit A before the summary.** The pull is committed and pushed first, and the summary records that pushed commit (`ledger_commit`) and its ledger tree. A rebase may rewrite only the summary's own commit. Never compute the summary from an unpushed tree.
  - **The cutoff is the summary's own instant, capped at 23:59:59.999 UTC on the Tuesday after the reference Friday;** a summary asked for before that Tuesday is refused (exit 4). GitHub starts these schedules hours late, so a Wednesday run gets the cap and its own late pull does not count.
  - **One folder per writer.** `etf-commit.sh` stages `market/etf` only and guards with `--only market/etf/`, then guards every commit of `origin/main..HEAD` one by one before each push; the store collection guards with `--except market/etf/`. Both check a range commit by commit: a combined diff hides a line removed in one commit and put back in the next.
  - **The ETF growing files are checked byte by byte** (`commit-guard.mjs` `onlyAppends`): the old file must be a prefix of the new one. An append after a torn last line is one, while counting changed lines read the newline `appendJsonlLine` writes first as a removed line, so one torn tail would have blocked every later commit; the store collection's growing files are still checked by line count.
  - **Each provider's rows are written as that provider finishes, and a pull has a 9-minute budget** (`PULL_BUDGET_MS`; step limit 13, job 30): past it no new request starts, and a step killed at its timeout keeps what an earlier provider wrote. A provider counts as `recorded` only with rows for the whole universe.
  - **A call's `mode` input decides before the schedule:** a called run carries its CALLER's `github` context, schedule included. The weekly refresh's `etf` job calls it with `fallback`, never `final` (plan MP-12 A2): a download just before the refresh could turn a settled figure into a changing one and replace a good summary. A called run is listed under the refresh, not `market-etf-collect.yml`, so the two scheduled summary slots stay as the backup the ETF watchdog watches.
  - **`queue: max` on the concurrency group.** By default GitHub cancels an older PENDING run when a newer one arrives, and late-starting schedules can arrive together.
  - **The summary is an allow-list of aggregates** (`etf-summary.mjs` `buildSummary`): the weekly refresh reads it (plan MP-12), and that run's log is public. Fund-level flags and problems are reduced to counts; never copy a fund, ticker or per-fund value into it.
  - **The public log.** Steps print counts, statuses and fixed kinds; the collector's top-level handler prints only the error class (a JSON parse error quotes its input). No artifact, no step summary, no `set -x`. The provider keys live only in the pull step, the store token only in the clone and commit steps, and the collector never runs git. The steps share one runner, so the split limits what each step's code reads; it does not isolate them.
  - **No manual trigger** (decision A-5). A missed weekend shows on Wednesday night (`COLLECT-WATCH-1`'s ETF job, which matches the final and fallback slots by the run name; the watchdog's manual trigger runs only the store job); CC reports it and dispatches nothing.
  - **The slots (plan `5.1122` §2.2): P1 Saturday 22:41, P2 Monday 00:11, P3 Monday 06:11, P4 Monday 13:11, F Tuesday 01:17, F′ Wednesday 01:17 UTC.** F is scheduled before the weekly refresh (Tuesday 02:07 from 2026-12-22) and P4 at least 12 h before F; GitHub starts both hours late, so F running first is likely, not guaranteed: the refresh therefore asks for the summary itself before it reads the store (plan MP-12 A2), and F and F′ stay as the backup. Each cron string is written in three places, the `on.schedule` list, the mode `case` and `ETF_SUMMARY_SLOTS` in `collect-watch.mjs`, and pinned in `etfCollectWorkflow.test.ts`; the run name the watchdog matches is built at run time from the schedule. The test derives its mode, refusal and watch cases from the workflow's crons and asserts `ETF_SUMMARY_SLOTS` equals the final and fallback crons, so a slot changed in only one place fails. Never merge a change to these strings between a slot and its (late) start: a run created after the merge with an old string is refused as an unknown schedule.
  - **Use `git rev-parse --verify --quiet` to read a path at a commit:** without it a missing path is printed back on stdout, which broke the week with no ledger yet in testing.
  - The exchange calendar's runway check runs last and fails the run with under 120 days of coverage left: extend `etf-daily/calendar.mjs` before September 2028.

## Website rate limiter (`apps/web/src/lib/security/rateLimiter.ts`, P15 B1b, 2026-12-03 — do not regress)

- **A timed-out answer is not an answer.** `@upstash/ratelimit` answers `{ success: true, limit: 0, reason: 'timeout' }` when Redis is slow. Every website limiter sets `timeout: RATE_LIMIT_TIMEOUT_MS` (1000), detects a timeout by `reason` (never by `limit === 0`, which a real policy can carry), and then falls back: the general limiter to its in-memory window, the email limiter to a refusal in production (`reason: 'unavailable'`, reset 10 s ahead from the current whole second).
- **Every Redis client aborts each request** with the function-form signal `() => AbortSignal.timeout(REDIS_REQUEST_ABORT_MS)` (1500, after the library timeout). A fixed `AbortSignal` aborts once and then fails every later request until a cold start.
- **A verdict needs numbers;** a malformed result falls back like an error.
- **Fallback reports are throttled** to one per reason per minute per instance (the dedicated limiters' log per limiter and reason): each server `Logger.error` is a Sentry event.
- **The in-memory store** holds at most 10,000 keys: expired keys first, then the oldest; a renewed key moves to the end.
- **The Sentry relay is not on Upstash (P15 B1c, gate TUNNEL-OPEN-1).** `checkMonitoringTunnelRateLimit` is synchronous: 1000 a minute per address (an IPv6 /64 is one address), per instance, in its own 10,000-key memory window made by the same factory as the general fallback, so a relay flood never evicts the general limits' keys. It never refuses for want of a store (the founder's W4, 2026-11-19). `createDedicatedLimiter` has one caller, the email limiter (`rateLimitPrivacy.test.ts` counts it). The route forwards only from the production deployment (`VERCEL_ENV === 'production'`, or `next dev`) and only to `NEXT_PUBLIC_SENTRY_DSN`'s own project.
- **Only `rateLimiter.ts` imports the Upstash packages,** with inline options at every construction. Guard: RL-TIMEOUT-1 (`rateLimiterTimeout.test.ts`, `rateLimitPrivacy.test.ts`, `WaitlistApplicationService.test.ts`).
- **The browser Sentry SDK does not buffer:** a relay 429 drops envelopes until `Retry-After`.

## Gold history (`/learn/gold-history`, 2026-12-24 — do not regress)

- **The three timelines begin as Bitcoin History does (docs #456, 2026-12-29):** the `h1` stands in the bar with the periods and the archive button, the stage right below; no introduction (`page.intro` is gone in all three namespaces and four languages, with its `protectionClaims` exception), no way back of its own and no note strip under the timeline. The educational note and the date of the last check are said in each open story, and the note again at the end of the archive.

Twenty-two short stories on one timeline, authored here (unlike Bitcoin, nothing is synced): data in
`apps/web/src/lib/gold-history/timeline.json`, texts in the `gold-history` namespace under the same story ids.

- **The page is a shared one (2026-12-25, docs #421):** `components/Pages/StoryTimeline` knows no story. A timeline is a
  definition (`lib/timelines/define.ts`) built once in its own `data.ts`; the page passes it. Its own texts are one
  catalogue named like the definition's `namespace`; buttons and labels are shared (`story-timeline`). Element ids are the
  same on every timeline (`timeline-…`), story addresses are not touched. A new timeline needs: data, catalogue
  (registered in `@diboas/i18n`), its name in `TimelineNamespace`, a route that also loads `story-timeline` and `learn`
  (only a browser test sees a forgotten one), a palette class of the same name in `StoryTimeline.module.css`, its row in `timelineContrast.test.ts` and `storyWays.test.tsx` and in the catalogue
  reachability families, and tests of its own texts and facts.

- **The reading journey is Bitcoin's, imported, not copied:** `useTimelineHistory` and `dom.ts` from
  `components/Pages/BtcHistory`, navigation and search from `lib/btc-history`. They find the page through `#history`,
  `.cinema-object.is-current` and `.cinema-navigation`, so those are plain class names here and must stay. The hook's
  optional second argument is how this page brings the current story back into view; Bitcoin keeps the default.
- **Dialogs use the house `useFocusTrap`,** not Bitcoin's native `<dialog>` (that is a page-only exception). They are
  rendered at the end of `body`, above the header and the cookie banner, which shows again when the dialog closes. The rest of the page is `inert`
  meanwhile (Safari's Tab skips buttons, so the trap alone let focus out), and the backdrop's grid row is bounded, or the
  dialog grows to its content and nothing scrolls on a phone.
- **The stage (`TimelineStage.tsx`, 2026-12-25) looks like Bitcoin's and is built differently.** Here the current picture and at most two
  on each side stand in one grid cell, moved by `transform`; the stage is `overflow: clip`, so nothing can scroll it. A
  neighbour keeps 4 px or more from the current picture at every width. A step first gives the new button the focus with
  `preventScroll` and then changes the story: the other way round the focused button leaves the page and the browser
  scrolls. Neighbours are out of the Tab order and show no words (each has a spoken name); the ruler names all 22 stories. The large year stands
  only where the year is exact (`approximate` in the data).
- **Closing a story uses `useFocusTrap`'s `keepScroll`:** the button is taller than a phone's free height, and a plain
  `focus()` moved the page by 162 px. It showed only when the focus had really moved into the dialog, so a test that
  closes at once passes by luck.
- **Two fingers and one:** `touch-action: pan-y` alone also forbids pinch zoom, so the stage says `pan-y pinch-zoom`, and
  `[data-zoomed]` gives an enlarged page back to one finger. A synthesized pinch in a test ignores `touch-action`; two
  dispatched touches at least 170 px apart do not.
- **A sideways swipe is taken from the browser** (`useCarouselDrag`, both timelines, register `5.1181`): a `touchmove`
  listener that is not passive refuses it once the drag has begun. `touch-action` alone is not enough: Chrome still glides
  after the swipe and spends the next tap on stopping the glide, so the page gets the touch and no click. React's own
  `onTouchMove` is passive and cannot do this. Two fingers and an enlarged page stay with the browser.
- **`scroll-margin-top` on an element with an id is the site's** (`.main-page-wrapper [id]`), whatever its own class says.
  Ask the header where it ends instead of deriving it from a margin.
- **Short period names are shown, the full ones are spoken** (`aria-label` "short: full"), and an open story ends with
  the full name. `usePeriodBar.ts` marks the side on which the period bar hides more.
- **Colours are tokens** (`--gold-history-*`, given to the parts as `--timeline-*` by the palette class `.gold-history`), not
  literals. The class stands on the page and on the dialogs' backdrop, which is outside the page: without it a dialog has no
  colours. The section's ground is the timeline's own colour (`--timeline-ground`);
  in forced colours the large year is left out, or it would show through a picture.
- **Pictures (plan L25, docs #464, 2026-12-29):** four kinds in `lib/timelines/types.ts`. `original`: five authentic files
  served as their holders gave them. `photo`: a photograph or scan made smaller (longest side at most 1,600 px, never
  enlarged, `sourceWidth`/`sourceHeight` kept) and converted to WebP without metadata, with its credit, licence (and
  licence address where the licence has a page) and source. `illustration`: an AI picture made for the page, its caption
  says so in four languages, the line under it says "AI generated", and its stored WebP keeps one XMP, the IPTC
  "trained algorithmic media" mark (`lib/timelines/aiMarker.ts`); the resized copies the image service sends keep no
  metadata, so the visible caption and line are the disclosure every reader gets (audit, 2026-12-29). The SVG drawings with their "not a historical image"
  label are gone from all three timelines (PR 4b): no kind, label or style is left for them. The line under a picture follows Bitcoin History
  (`TimelineCredit.tsx`: author · licence · Original source; founder 2026-12-29). A rights statement ("Public domain", "No known restrictions") is written in the reader's language, as Bitcoin History does (`lib/timelines/licences.ts`); a Creative Commons code and the Open Government Licence's sentence stay as the licences write them. The old rule "no picture of a
  historical person or scene is ever generated" is replaced by the founder's decision 8 (DR-2026-12-29-learn-new-look-
  answers-5-to-10): the AI pictures show no historical person or scene and say what they are. A picture is never drawn
  larger than its own pixels (`TimelinePicture`). A changed picture gets a new file name (`/assets/` is cached for a year)
  and a new checksum in `timeline.json`. The derivation script and the originals' provenance are in the private docs
  (plan L25, `L25_SIM/`); the platform keeps the derivatives and their checksums.
- **Back into an open story returns to the line the reader left** (`TimelineStoryDialog`, only on the same history entry).
- **What both timelines share lives in Bitcoin's folder:** the focus of a step (`focusPicture`), the mark of an enlarged page
  (`useZoomedMark`), the drag and the history hook. A change there is a change to both; gate TIMELINES-1 runs on both.
- **1944 and 1971 are told only here;** other Learn pages link to `#story-bretton-woods` and
  `#story-gold-window-1971`. Story ids are public addresses: never rename one.
- Gates GOLD-INVARIANTS-1, GOLD-JOURNEY-1 and TIMELINES-1.

### Payment history (`/learn/payment-history`, 2026-12-25, docs #421)

Nine stories on the same `StoryTimeline`, seven AI illustrations and two photographs (plan L25), in its own blue (`--payment-history-*`).

- **A new timeline page is a definition and four lists:** `lib/<name>/timeline.json` + `data.ts`, the catalogue `<name>`,
  its small client component, its route on `TimelineRoute`, and the `TimelineNamespace` union, which makes the compiler
  ask for its sharing picture. `timelineContent`, `timelineContrast`, `timelineSeo`, `everyStory` and `storyWays` list the
  timelines by hand, and each fails until the timeline is in it. In `lib/learn/library.ts` say
  `timeline: true`: the address does not decide it.
- **SPEI was not the first and did not run day and night in 2004;** Faster Payments and UPI settle between banks
  afterwards. These are corrections of the brief, read at the sources; `paymentHistoryContent.test.ts` holds them.
- **No story praises or promises.** The one sentence with "free" denies it.
- **No picture shows a code a camera can read,** or a reader could pay a stranger's shop: each file was checked with a QR
  detector (the UPI photograph of a real shop also in 90 enlarged tiles) before its checksum went into
  `paymentHistoryContent.test.ts`. A new or changed picture is checked the same way first.

### Financial crises (`/learn/financial-crises`, 2026-12-25, docs #422)

Twelve stories on the same `StoryTimeline`, twelve photographs and scans (plan L25), in its own plum (`--financial-crises-*`).

- **What a named bank did is told from the authority's own page.** The Swiss court's ruling of 2025 on the Credit Suisse
  bonds is not final: check it before every change of that story. Researchers at the IMF count neither March 2023 nor
  Credit Suisse as a systemic crisis, and the page says so.
- **No shelter, no ranking, no forecast.** "Insurance", "guarantee" and "protected" stand only where a law or an authority
  did it, each use listed by hand in `financialCrisesContent.test.ts`. Never add a calculator or a product here.
- **Prices are told elsewhere:** Mexico and Ghana mention them as a consequence; hyperinflation and currency reforms have
  their own stories, and the Argentine "corralito" is told in the reforms.
- **Twelve stories fill the library's limit;** a thirteenth needs a filter on `/learn/stories` first (`library.test.ts`).

## Learn talks: the two extra talks (`/learn/where-saving-can-come-from`, `/learn/saving-at-your-pace`, docs #465, plan L26 — do not regress)

- **Two kinds of talk** (`lib/learn/types.ts`): `core`, the seven numbered talks on the prev/next spine, and `extra`,
  unnumbered, never with `prev`/`next`, paired by `pair` (A then B), in the group `practice` only. `getSeriesLessons`
  walks the core talks only; `getExtraLessons` lists the extras (live or announced); `getPairedLiveLesson` links only to a
  live extra partner. An extra talk's badge is `learn.arc.extraBadge`, never "Talk N of 7" (its series index is -1: read a
  talk by `getLesson(id)`, never by its place in the series).
- **Where they show:** a fourth group on `/learn/conversations` in an unnumbered list; after the seven in `LIBRARY`
  (search, counts, the ItemList); their own row at the end (A: All talks, Next = B; B: Previous = A, All talks; one "All
  talks" when a partner is not live). The site states eleven talks ("a series of seven and four extra ones", since talks C
  and D) in `learn-library`, `lib/seo/constants.ts` and `llms.txt`; `extraTalks.test.ts` holds the number everywhere.
- **Texts:** exactly the handoff of docs #465, with B's tool label, B's release-ordering wrap (no Practice challenge until
  it is live) and B's worked result in bold; arithmetic and quiz answers are recomputed from the shipped texts.
- **Pictures:** 1536 x 864 WebP (16:9 from the approved originals, never enlarged), decorative; the banner's vertical focus
  `illustrationFocusY` keeps the faces (`LessonHero`, an inline `object-position` the CSP allows).

## Learn talks C and D (`/learn/received-money`, `/learn/money-paths`, docs #482, plan L30 v3 — do not regress)

- **A second pair:** C (`pair.next` D) and D (`pair.prev` C), in the `practice` group after A and B; never linked across to
  A or B (`registryInvariants.test.ts`: every pair symmetric).
- **The Beat 3 tool slot is a choice** (`Beat3Tool` in `lib/learn/types.ts`, read through `lib/learn/beat3Tool.ts`): a panel
  (every other talk, and D since 2026-12-31: calculator 12, `payment-paths`, plan L29 B3), `{ link: ToolKey }` (C: a quiet
  link to the live Emergency Fund page, `beat3.toolLink`, counted as `learn_tool_deeplink_clicked`), or `'none'` (no talk
  today; the fallback stays pinned in `LessonThreeBeat.test.tsx` on a copy of each talk). The page loads panel texts and
  market data only for a panel. Without a tool, Beat 3 shows `beat3.introNoTool` (#482's paper-and-calculator sentence)
  and keeps the tagline and the question. A talk without a tool carries no text of that tool at all, not even an unshown
  one: Next sends a talk's texts to the browser, so a kept sentence would be in the page source (live check of #1207).
  A tool's sentence ships with the tool: D's came back with its panel, so D's texts print exactly as approved at the
  C/D release.
- **A related link is not a second tool** (`blocks.relatedTool`, plan L29 B3): one quiet link after the Beat 3 tool to
  another live calculator, with the talk's `beat3.relatedToolLink` text, counted as `learn_tool_deeplink_clicked` for
  THAT tool (not the talk's own panel). Only Talk 6 has one (calculator 12, docs #481 §8 words); never a second panel
  on a page (`extraTalks.test.ts`, `panels.test.ts`).
- **Calculator 12 in a panel:** the page's own renderer with `enableAnalytics={false}`, its disclaimer below it, and
  only its form and result texts sent (`PAYMENT_PATHS_TEXTS` in `lib/tools/panels.ts`; `paymentPathsWords.test.tsx`
  draws it with exactly those texts). Talk D is in the browser gate TOOL-PANEL-1's list, which `panels.test.ts` keeps
  equal to the registry.
- **D's no-lending sentence** is Talk 6's first sentence of `learn-clearing-debt` `beat3.intro[1]`, word for word, last in
  Beat 3 (`extraTalks.test.ts`).
- **Texts:** #482 rev. 2 with the changes of L30 v3 (approved by BAR, docs #515 8224555977), fingerprinted in
  `talkTexts.test.ts`; C's Practice sentence and any workbook or calculator-12 link wait until each is live in that
  language. C and D's claim check is narrowed by context (D is about returns, always as uncertain) and planted both ways.

## Learn stories (`/learn/monetary-reforms`, `/learn/franklin-compound-interest` and the stories after it, 2026-12-24 — do not regress)

One article page for every written Learn story: data in `apps/web/src/lib/stories/registry.ts` (blocks in order, named
links, sources), texts in the one `stories` namespace, page in `components/Pages/StoryArticle`.

- **Rendered on the server.** The article adds no script of its own (Next still repeats the
  rendered text in the page's data, as for any server component). Never pass the `stories` catalogue to
  `PageI18nProvider`, and never import the registry from a client component: the Learn page reads `lib/stories/cards.ts`.
- **One namespace for all stories,** so one place holds the texts and their approval. It is not named `learn-…`: that prefix is the talks' family in several checks.
- **Text marks:** `*emphasis*`, `<name>link</name>`, `[source,source]`. They become parts, never HTML. Sources are named
  in the text; the number the reader sees is the position in the registry.
- **Two titles:** `searchTitle` is for the tab and search only; heading, card, picture, shared link and breadcrumb keep `title`. Gold history does the same.
- **A changed text fails `storyContent.test.ts`** until it has been read again and its hash updated in `approved.ts`.
- **1944 and 1971 are told only in the gold timeline;** stories link to them.
- **The ending (docs #456, 2026-12-29):** the sources are folded (`components/UI/Disclosure`, printed whole), and the last element is one `components/UI/PairedNav` row: left the story before, right the story after, in the order of `STORIES`, "All stories" (`/learn/stories`) at either end. The way back to Learn stands only in the header. No other button after the sources.
- **Pictures** (`photos`) have a place. `opening`: after the first section in the page's order at every width; from 1100 px
  it sits beside the text by grid, never by `order`. `lead`: after the title. Or after a paragraph of a section. Its real width, height and checksum are in the registry with the holder's page, credit
  and rights. It uses `components/UI/PictureWithFallback`, shared with the gold page: if the file cannot be loaded, its
  description takes its place, also when the error came before React listened.
- **The line under a picture is Bitcoin History's** (plan L25, founder 2026-12-29), the same component as the timelines'
  (`CreditLine` in `StoryTimeline/TimelineCredit.tsx`): credit (the holder's words, with its language) · licence or a rights
  statement in the reader's language (a link where it has a page) · Original source; an AI illustration (`kind:
'illustration'`) says only "AI generated", and its caption says so in four languages. The words come from the
  `story-timeline` catalogue, which a story page loads with its own (`lib/stories/namespaces.ts`, one list for the page and
  its tests). Only the two German archive photographs (`unchanged: true`) are served as their original files
  (`unoptimized`), with what others changed; every other picture is WebP made smaller live.
- **A figure with numbers is a table** (`GrowingBalance`) **or a list with bars** (`ValueBars`: one scale from zero, the
  words as text, bars hidden from screen readers, neutral greys). No curve, and no colour that means gain or loss: it
  could look like a promise. The test calculates the numbers again in each language.
- **What a story must keep saying** is in `lib/stories/__tests__/meaning/<story>.ts`: its section titles, the sentences that carry its
  limits, and the words it may never use, in four languages. A new story brings its own file (`storyMeaning.test.ts` fails without it).
- **Small headings** (`heads`): an `h3` before the paragraphs whose positions the registry lists, never in a folded
  section. Splitting a paragraph moves the positions; the tests compare them with the texts in every language.
- **`CurrencyJobs`** shows four jobs as a list of equal cards, fewer in a row when large text needs the room.
  **`TwoExamples`** (`exchange-example`, `token-example`, `two-services`, `two-promises`, `two-speeds`) is a table of two cases: each case has a line of its own above its two cells (amounts, or sentences in `two-promises`), so words
  and amounts stay whole on a 320 px phone with doubled text (three columns do not fit there). Its example rates must stay
  far from any real rate of a country that speaks one of the four languages.
  A table whose cells hold sentences sets `words`: only there may a cell wrap, with a gap between the columns.
- **The phone banking story** names no amount of any deposit guarantee (they change), says in each paragraph whose country's
  rule it tells, and praises no service as safe (`storyContent.test.ts`, `meaning/phoneBanking.ts`).
- **The hyperinflation story** adds `two-speeds` (`TwoExamples`) and `three-cases` (the cards of `ThreeChanges`). Its links to other
  Learn pages stand inside sections, so the link-name test reads every paragraph. When inflation falls, prices keep rising more
  slowly: no text there may say they fall.
- **`TokenPath`** shows four numbered steps as words only: a drawn coin could look like an offer. **The stablecoins story**
  holds no earning word anywhere, not only near the token's name (`storyContent.test.ts` uses the GENIUS wall's own list),
  never names diBoaS, and names a company only as a dated report.
- **A folded section** (`folded`) keeps its heading visible and its paragraphs in a native `<details>`. The browser opens
  it when a source leads back into it (Chromium in CI; WebKit and Firefox checked by hand), so it needs no script. It is printed open.
- Story reading is not measured, as on the gold and Bitcoin pages.
- Gates STORY-INVARIANTS-1 and STORY-JOURNEY-1.

## Learn start page (`/learn`, `/learn/conversations`, `/learn/stories`, docs #412, 2026-12-25 — do not regress)

One list of everything Learn holds, `lib/learn/library.ts`, read from the three registries (talks, stories, tools). A new
talk, story or tool needs a topic there and, if readers use other words for it, `words` in `learn-library.json`.

- **The server builds the entries** (`libraryTexts.ts`) and hands the page only the texts it shows, so the catalogues do
  not travel. The browser filters that list itself (`find.ts`); typing asks no server and is not measured.
- **A search is kept in the page's history entry, never in the address** (`useQuestion.ts`, field `learnQuestion`): with the
  reader's consent Google Analytics reports every change of the address, also of its query only, past our own cleaning
  (`scrubUrl`). Written after a pause and at once before a link, Enter or leaving; reload and Back read it again. A write
  repeats Next's own fields of the entry (without `__NA` Back reloads the page) and waits for them after a jump inside the
  page (`JumpLinkHistory`). A link to the page itself, such as "Learn" in the menu, begins anew.
- **The search is a normal form** (`get`), the only one: it works without scripts, and `noLoadingScreen.test.ts` lets
  exactly this form pass. Sent like that, `q`, `topic`, `page` and `clear` stand in the address; scripts that arrive after
  all move them out before the first paint, and take over a word typed before they were ready.
- **What stands above the field stays while the reader types,** or Safari lets the field jump off the screen. The form moves
  up only when the answer would appear below the edge. Scrolling to the results is done by hand: Safari scrolls to a
  focused element later, and now and then not at all.
- **The start page opens with a photo (docs #456, 2026-12-29; featured stories removed):** `lib/learn/startPhoto.ts`,
  decorative (`alt=""`), `preload` with `fetchPriority="high"` (`priority` is deprecated in Next 16), `sizes="100vw"`, the only picture of the page. Its shade
  tokens `--learn-photo-shade-*`: from 1024 px strong to 55% of the width, then fading; below 1024 px one even shade.
  White text must stay readable over a white photo under each, so a longer title or a wider text column is checked by
  `learnLibraryContrast.test.ts` (the shares) and `learnLibrary.spec.ts` (where the text reaches). The three areas are
  white cards with one ink; no area has a colour of its own.
- **`#conversations`, `#stories` and `#tools`** on `/learn` are public addresses.
- The two areas have no search: they hold twelve entries or fewer, and `library.test.ts` fails with the thirteenth.
- Gates LEARN-LIBRARY-1 and LEARN-START-1.

## Money Tools: free workbooks and the index's three views (docs #427, 2026-12-24; second workbook docs #460, 2026-12-30; third workbook docs #480, 2026-12-31 — do not regress)

- **The files are data, not code:** `lib/tools-resources/registry.ts` holds, per resource and language, the two PDFs with
  size and SHA-256, the cover and the share picture; `RESOURCES` lists them in the index's order (the first workbook stays
  the featured card). A new edition replaces files and registry together, with the new approved list in `WORKBOOK-1`.
  The names are public addresses people have saved: never rename or remove one. The second workbook keeps the founder's
  approved file names, capitals included; so does the third (docs #480), under the names Dot validated.
- **One page for every workbook:** `ResourcePage` (every route) and `ToolsWorkbook` take the resource. Its own texts are
  a block of `tools-resources.json` (`workbook`, `savingSpace`, `oneAmount`); the lines every page shares (how to use it, the notes, the
  way back) stay in `workbook`, unchanged. Read every resource text through `lib/tools-resources/texts.ts`
  (`resourceText`, `resourceSeo`, `resourceHeading`): it names each block in full, which `catalogueReachability` needs,
  and it is where the first workbook's one-line "name: subtitle" and the second's two fields meet. After a question, the
  subtitle is a sentence on its own line.
- **The registry and the `tools-resources` texts stay on the server.** The only browser code of its own is
  `DownloadLink.tsx`. After an approved change of text or picture, update that block's or picture's value in
  `REVIEWED_TEXTS` / `REVIEWED_PICTURES` (`WORKBOOK-1`), for that language only. The fingerprints are per block, so a new
  resource leaves the existing blocks' values as they were.
- **The four challenges** (docs #458, #459, #461, #462) use the same page: their texts sit under `challenges.<id>` (read with the template `tools-resources.challenges.${id}.${key}`, kept equal to the registry by a test both ways), their heading is stacked (`headingStyle`), and the index lists them as one "Challenges with Adelaide" group (titles only on the Overview, so the calculators stay near the top on a phone). The approved German cover line of challenge 04 keeps its dash, pinned in `punctuationDashes.test.ts` and `workbook.test.ts`.
- **Its active-content check reads PDF names where they end** (whitespace or a delimiter): `/JS3K` inside encoded image
  data is another name, not a script key.
- **No "Money tools by Adelaide" strip** (docs #456, LUX-10 to LUX-12): it stood in `tools/layout.tsx` and also kept the pages clear of the fixed header. Each tools page now clears the header itself (`ToolPage`'s and the workbook's `.page`, with the desktop rule too), `/tools` is full-bleed under the header like Home, and no future resource page brings the strip back (`toolsRow.spec.ts`).
- **One row at the bottom of each calculator** (LUX-11): `PairedNav` with the previous and next calculator in the Calculators view's order (`toolNeighbours`), or "All calculators" to `/tools?view=calculators#calculators` where a side has no neighbour; it replaced "Try other money tools". The neighbours' names are read on the server and are not added to the page's messages.
- **`/tools` has three views as links:** Overview (no value), `?view=calculators`, `?view=resources`. Unknown values show the
  Overview. `?for=business` belongs to the calculators and always wins, because it is linked from outside. All views
  share the canonical address `/tools`; the workbook has its own page and is the one to share.
- **The workbook is not a calculator:** never a `ToolKey`, never in the calculators count (12 since 2026-12-31).
- **No `Content-Disposition: attachment`:** the link carries `download`; a browser inside another app, which often cannot
  save files, can then still show the PDF.
- Guards: `WORKBOOK-1`, `WORKBOOK-JOURNEY-1`; the event's consent in `tests/e2e/withdrawal/`.

## btc-history on diBoaS (`/learn/bitcoin-history`, plan P18, 2026-12-15 — do not regress)

"Bitcoin: The Human Story" is btc-history's interactive timeline, ported into the web app. btc-history stays the
author of its content; diBoaS owns the code (founder decisions `DR-2026-11-25-btc-history-port-founder-decisions`,
architecture delegated in `DR-2026-12-15-btc-history-architecture-delegated`).

- **Content arrives only through `apps/web/scripts/btc-history/sync.mjs`** from a btc-history checkout whose
  `npm run check` passes: the 12 catalogues (`btc-history-{ui,stories,images}` ×4), `lib/btc-history/data/`, and
  the WebP files under `public/assets/btc-history/`, each hashed into `data/SOURCE.json`. Never edit them here; the
  sync commit names `btc-history@<sha>` (gate BTC-SYNC-1). The interface texts diBoaS does not show (`LEFT_OUT_UI_KEYS`) are left out of
  the copy so the reachability ratchet stays exact: five only btc-history's standalone site reads, and what the founder
  removed from the diBoaS page on 2026-12-15 (plan P18 §14: the record-boundary bar, the caption bar, the bar under the
  ruler with its pause and browse buttons, the dialog's image-type label and date-precision line), listed as whole
  groups where a group went. The founder ruled the dialog's "AI generated" credit line sufficient AI disclosure; none
  of these comes back without the founder. The data folder
  is in `.prettierignore`: formatting it would break the recorded hashes (and `prettier --write` run from `apps/web`
  does not read the root ignore file: format named files only). The sync drops every WebP's EXIF and XMP chunks
  (`apps/web/scripts/btc-history/webp.mjs`): the agencies' photos carry names, contacts and camera serials.
- **The styles are one scoped CSS Module,** generated once by `apps/web/scripts/btc-history/scope-css.mjs` (BTC-SCOPE-1):
  every selector starts with `.root`; btc-history's colours and type scale stay literals (founder decision 7, a
  page-only exception to the token rule); fonts are diBoaS's; the stage height and scroll targets take
  `--nav-height` for the fixed header. The archive row's title is a `<span class="archive-row-title">`, not an `<h3>`
  (a heading inside a `<button>` is invalid); the generator restyles it with no visual change.
- **History writes never pass Next's state back** (`lib/btc-history/history.ts`): a write without a URL keeps the
  address and skips Next's router update. A shared `#story-` link opens without adding an entry and closes in place;
  a story the page opened closes with Back. The first render has nothing open; the fragment applies after hydration.
  **On an entry Next has not marked** (`history.state` without `__NA`, e.g. after the skip link) the page writes once
  and pushes nothing (`managedByNext`): Next copies `__NA` only from the current entry and reloads the page on Back
  to an entry without it. The tab title is restored only while it still shows the story's title (after a client
  navigation the next page owns it), and the dialog cleanup swallows the `close` event it causes itself.
- **Image `sizes` are measured, not guessed:** after any change to the files in `apps/web/scripts/btc-history/fingerprint.mjs`
  rebuild, `next start`, and run `node apps/web/scripts/btc-history/measure-image-sizes.mjs`; `images.test.ts` fails
  on a stale fingerprint.
- **Bundle budget:** the page's catalogues are no browser files since 2026-12-24 (gate I18N-CLIENT-1; until then every
  catalogue was one); the first-load cost is guarded by BTC-JOURNEY-1's per-language document budget.
- **The page's own scrolling (2026-12-25):** the hook takes scroll restoration over and always gives back `'auto'`. Giving
  back the value it found handed `'manual'` on after Back, and the next page opened where the timeline had been. A slow
  font no longer scrolls a reader who has begun to read.
- **A picture that is cut off takes no taps** (`.documentary-zoom img`): in Chrome the invisible part took the tap meant for
  the neighbour.
- Gates: BTC-SYNC-1, BTC-SCOPE-1, BTC-INVARIANTS-1, BTC-JOURNEY-1, TIMELINES-1 (`engineering-gates.md`).
