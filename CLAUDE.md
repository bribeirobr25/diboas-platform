# CLAUDE.md - diBoaS Platform

## Overview

diBoaS is a goal-driven wealth-building platform. The web app is a marketing and onboarding
site (waitlist, Money Tools, Learn and /market; its "Try Practice" links open the Practice app); the Practice app is a live play-money product. **No
production financial features are live.**

⚑ **Positioning is Brand's, not this file's.** The runtime still renders the legacy
side-pocket line; the ratified direction is Brand master v1.0.3. Resolve current positioning
through `AUTH-1` and `docs/full-view/BRAND_POSITIONING.md` — **do not author new surfaces from
the legacy line.**

## Tech Stack

- **Framework:** Next.js 16 (App Router, Turbopack)
- **Language:** TypeScript (strict mode)
- **UI:** React 18, Tailwind CSS 3
- **Monorepo:** Turborepo + pnpm 10.33 workspaces (supply-chain hardened: script-blocking allowlist + 3-day `minimumReleaseAge`; re-resolving commands need `--config.minimumReleaseAge=0`)
- **i18n:** react-intl (4 locales: en, pt-BR, es, de)
- **Testing:** Vitest, @vitest/coverage-v8, Lighthouse CI, Playwright + axe-core (the accessibility audit; `scripts/pa11y.mjs` keeps its old name)
- **Monitoring:** Sentry (error tracking; browser traces only after a consent that names them, none yet), PostHog (product analytics), GA4 (traffic analytics), web-vitals
- **Security:** DOMPurify, Upstash Redis rate limiting, AES-256-GCM encryption, HMAC blind indexing
- **Email:** Resend (transactional email with retry + backoff)
- **Database:** Neon PostgreSQL (serverless)
- **Component dev:** Storybook 10

**Stack rationale + when to reconsider it** (TS/Node app · Python quant · bought custody/ramp; the Rust/Go/Elixir triggers): `docs/tech/architecture-decisions.md` → **ADR-001**. Load-bearing architecture choices live there as revisitable ADRs.

## Architecture

```
diboas-platform/
  apps/web/            # Next.js web application (the live marketing/waitlist site)
  apps/sandbox/        # The diBoaS app: **Practice** mode live (play money); Real Money mode = parity build
                       #   behind a strict internal flag, never public until Legal moves the ring (domain: docs/domains/practice/).
                       #   ⚑ NAMING (F-R4, 2026-08-29): the PUBLIC/user-facing name is **Practice**;
                       #   "sandbox" is internal/dev vocabulary only (paths, package names, this file).
                       #   The label must keep communicating no-real-value (Legal). The in-app copy
                       #   sweep (~10 user-facing strings ×4 locales) is complete and guarded by COPY-3. —
                       #   real data/integrations except custody; LIVE + PUBLIC at app.diboas.com,
                       #   noindex (2026-08-22). Committed on main;
                       #   architecture ruling-complete (see docs/domains/practice/ARCHITECTURE.md).
  packages/email/      # @diboas/email - Email service (Resend)
  packages/i18n/       # @diboas/i18n - Internationalization
  packages/ui/         # @diboas/ui - Design system components
  packages/banking/    # @diboas/banking - event-sourced play ledger + Decimal.js fee math (backs apps/sandbox)
  packages/defi/       # @diboas/defi - strategy catalog-as-data + DeFiLlama/CoinGecko/gas providers (backs apps/sandbox)
  packages/investing/  # @diboas/investing - jobs split, goals, accrual replay (backs apps/sandbox)
  packages/format/     # @diboas/format - formatPercent ("7%", no space, every locale) for both apps
  packages/practice-tools/
                       # @diboas/practice-tools - packs the website's calculators into the one file the
                       #   Practice page loads on demand (never committed; 5.1165)
  packages/test-support/
                       # @diboas/test-support - TEST-ONLY: stripComments/parseSource (a devDependency;
                       #   every source-scanning test strips comments through it, 5.623), and the
                       #   parser-based text readers jsxTexts/sourceLiterals/decodeEntities (the
                       #   GENIUS wall's JSX and literal reads, C2-S G7, 5.921)
  config/              # Design tokens JSON + schema
  scripts/             # Build/validation scripts
  docs/                # Documentation: only docs/tech/, docs/integrations/, docs/testing/ live here (tracked).
                       #   Every other area lives in the PRIVATE repo diboas-docs, checked out beside
                       #   this one: read `docs/<area>/X` as `../diboas-docs/<area>/X` (same names).
    sandbox-app/       # REGISTER_INDEX.md — the register's ID namespaces
    domains/           # Rules per domain (practice, learn, market, product, tools, …)
    decisions/         # Decision records, one per ruling (index: decisions/README.md)
    lanes/             # Per-lane handoffs (webapp, market)
    tech/              # Technical guides (committed) — canonical engineering reference
      ux-governance/   #   UX enforcement layer (committed): anti-slop checklist, principles canon, usage protocol
    audit/             # Audit history, security findings ledger, pending-work queue
    security/          # Recon/diagnostics reference + API defensive review
    full-view/         # Product/business/brand bible + FEES.md (canonical fee source)
    monitoring/        # INFRASTRUCTURE_GUIDE.md — env-var + deploy-values reference
    integrations/      # Host-side wiring for analytics + market-editorial workflow
    playbooks/         # Playbook registry: index of every repeatable end-to-end process
                       #   + home of cross-domain playbooks (talk-series creation)
    tools/             # Money Tools suite docs + weekly live-data runbook
```

### App Router Structure

```
apps/web/src/app/
  [locale]/
    (landing)/             # All user-facing pages (single route group)
      about/               # About us — founder story, mission, beliefs
      business/            # B2B landing page
      market/        # Adelaide Market — Market Macro multi-view family (M3, 2026-08-13):
        [view]/      #   /market = umbrella; /market/bitcoin (scored view); /market/backdrop
                     #   (state view over the same weekly run). Weekly refresh via the
                     #   apps/web/scripts/market-refresh/ pipeline; the seven fetchers in
                     #   lib/analytics-sdk/mock-client.server.ts dispatch to per-view loaders
                     #   that read the committed data/market files (no analytics product is planned)
      delete-confirm/      # GDPR account deletion confirmation
      email-preferences/   # Email unsubscribe preferences
      help/                # Help center — FAQ by topic (6 topics)
      learn/               # Learn start page (docs #412): featured stories, one search over talks, stories and
                           #   tools, three areas; list in lib/learn/library.ts, texts in `learn-library`
        conversations/     # Everything in one area: the seven talks and the four extra ones (docs #465, #482) …
        stories/           # … and all stories
        [lesson]/          # The seven talks (all live 2026-07-16) and four extra ones (docs #465 and #482, unnumbered, off the spine; registry-driven at lib/learn/registry.ts:
                           #   3-beat talks + quiz + tool moment; each
                           #   opens a calculator in place; YouTube facade ships dark until recordings)
        bitcoin-history/   # "Bitcoin: The Human Story" — btc-history's timeline (plan P18); its content is
                           #   synced from btc-history by apps/web/scripts/btc-history/sync.mjs, never edited here
        gold-history/      # "Gold: the story of a metal people value" — 22 stories on the shared
                           #   components/Pages/StoryTimeline; data in lib/gold-history, texts in the
                           #   `gold-history` namespace, buttons and labels in `story-timeline`
        payment-history/   # "How money began to arrive in seconds" — nine stories of instant payments on the same
                           #   StoryTimeline; data in lib/payment-history, texts in `payment-history`
        financial-crises/  # "When money stopped flowing" — twelve financial crises, 1866 to 2023, on the same StoryTimeline
        monetary-reforms/  # "When countries change their money" — the first Learn story on the shared article page
                           #   (components/Pages/StoryArticle; registry lib/stories; texts in `stories`)
        franklin-compound-interest/  # "A gift designed to outlive its giver" — the second story on that page
        growth-is-not-a-straight-line/  # "Growth is not a straight line" — the third; undated, invented numbers
        germany-hyperinflation-1923/  # "When tomorrow's groceries cost more" — the fourth; two archive photographs (CC BY-SA)
        dollar-role-scenarios/  # "What if the dollar's role in the world changed?" — the fifth; undated, imagined scenarios
        stablecoins/            # "What are stablecoins?" — the sixth; no provider, price or advice, no wall exception
        phone-banking/          # "When the bank fit in your phone" — the seventh; four countries' rules with sources, invented fees
        hyperinflation-history/ # "When prices rise too fast" — the eighth; Germany, Hungary, Zimbabwe, no forecast and no shelter
      legal/               # Legal pages
        cookies/           # Cookie policy
        privacy/           # Privacy policy
        terms/             # Terms of use
      protocols/           # Protocol transparency page
      security/            # Security information
      share/               # Social sharing redirect (OG metadata)
      tools/               # Money Tools — 12-calculator suite. Entry point: money-jobs
                           #   (tool #11, "start" section), then payment-paths (calculator 12); then compound-interest, retirement,
                           #   goal-savings, emergency-fund, time-to-target, asset-history,
                           #   inflation-impact, currency-depreciation, card-fees, idle-cash
        resources/adelaide-money-workbook/  # free workbook, eight PDFs in public/assets/downloads (docs #427)
        resources/where-could-this-money-come-from/  # second free workbook, same page component (docs #460)
        resources/one-amount-different-paths/  # third free workbook, same page component (docs #480)
        resources/{a-little-at-a-time,at-my-own-pace,a-plan-to-get-there,four-weeks-to-get-started}/  # Challenges with Adelaide (docs #458-#462)
        money-jobs/        #   Money Jobs — give every part of a monthly amount a job (B2C
                           #   split + B2B runway; email-gated plan; ?for=business opens B2B)
  api/                     # API routes
    consent/               # Cookie/privacy consent (POST/DELETE)
    cron/                  # Audit-log retention purge (Vercel cron, daily 03:00 UTC)
    email/unsubscribe/     # RFC 8058 email unsubscribe
    health/                # Health check (liveness + readiness)
    monitoring/            # Sentry envelope tunnel (same-origin; bypasses ad-blockers)
    og/                    # Dynamic Open Graph image generation
    waitlist/              # Waitlist (signup, delete, position, referral, stats, note-removal)
```

### Source Organization (apps/web/src/)

- `components/` - UI components (Factory pattern with variants)
- `config/` - Feature configs, page configs, navigation
- `hooks/` - Custom React hooks
- `lib/` - Utilities, security, services
- `styles/` - Global CSS, design tokens CSS
- `types/` - TypeScript type definitions
- `test/` - Test setup and utilities

## Commands

### Development

```bash
pnpm dev:web          # Start web app dev server
pnpm dev:fresh        # Clean rebuild + dev server
pnpm dev:clean        # Kill port 3000 + restart
pnpm dev:reset        # Clean build cache (.next, .turbo) + restart dev server
```

### Quality

```bash
pnpm type-check       # TypeScript checking (all workspaces)
pnpm lint             # ESLint (all workspaces)
pnpm test             # Vitest (all workspaces)
pnpm test:coverage    # Vitest with coverage + the COV-1 floors (what CI runs)
pnpm build            # Production build (all workspaces)
```

### Validation

```bash
pnpm validate:all              # Full pipeline: type-check -> lint -> test -> build -> budget -> design-tokens -> translations -> market-data -> sdk-invariant -> seo -> ux-canon
pnpm validate:design-tokens    # Validate design tokens against schema
pnpm validate:translations     # Check translation key parity across locales
pnpm validate:seo              # SEO gate: config bounds/uniqueness, route/OG parity, per-locale seo keys
pnpm check:dead-code           # Dead code detection (knip)
```

### Market data refresh (`/market` — Adelaide Market)

Build-time pipeline; never runs at request time. Editorial writes go out as a
PR, never a direct push (weekly workflow: `.github/workflows/market-refresh-weekly.yml`, **Tuesdays** 02:07 UTC since plan 5.1122 (06:17 from plan MP-3b), retry Wednesday 02:07; it first tops up the store with Monday's late series and Bitcoin, fail-open, `MARKET_TOPUP=off` to stop it, and asks for the week's ETF summary, fail-open, `MARKET_ETF_CALL=off`).

```bash
# full pipeline: fetch -> fail-closed quality gate -> engine -> computed.json (+ run archive)
node apps/web/scripts/market-refresh/run.mjs
node apps/web/scripts/market-refresh/run.mjs --append-btc    # also append the due monthly BTC candle (dual-source verified)
node apps/web/scripts/market-data/publish-etf-weekly.mjs --store <dir>/market --store-commit <sha>   # the public weekly ETF-01 record from the store summary (plan MP-12; aggregates only)
node apps/web/scripts/market-refresh/run.mjs --correct-etf   # re-score ETF-01 alone on the published run from etf01-weekly.json, then run generate.mjs
node apps/web/scripts/market-refresh/generate.mjs            # render editorial JSONs from the template library + auto-write the data_status panel (B3 2026-08-11; overrides need a _cycle stamp)
node apps/web/scripts/market-refresh/generate.mjs --check    # reconcile committed JSONs vs the generator (CI drift gate)
TOKEN=<read-only> bash apps/web/scripts/market-data/read-store.sh <dir>   # read the market data store (sparse, outside the repo; prints the commit)
node apps/web/scripts/market-data/publish.mjs --store <dir>/market --store-commit <sha>   # Money Tools series (all but BTC) + FX from the store
node apps/web/scripts/market-data/publish.mjs --check --store <dir>/market   # PUBLISH-1 drift: rebuild and compare by hash
gh workflow run market-refresh-weekly.yml --ref <branch> -f rehearsal=true   # rehearse the weekly run: no carry, no PR
node apps/web/scripts/market-data/publish.mjs --verify-manifest              # PUBLISH-1: committed series match store-manifest.json (CI)
node apps/web/scripts/data-fetchers/compute-regime.mjs       # thin CLI over the shared engine (manual score check)
node apps/web/scripts/market-refresh/simulate-next-week.mjs [--scenario=X] [--store=<dir>/market]   # rehearse next week through the blocking gate (A-S; G reads the store at the next Tuesday clock)
node apps/web/scripts/market-data/topup-series.mjs --store <dir>/market   # the series the Tuesday top-up would collect (--blocked: only the blocked ones)
```

### Formatting

```bash
pnpm format                    # Prettier format all files
pnpm format:check              # Check formatting (CI)
```

### Testing (web app)

```bash
pnpm --filter web test:watch   # Watch mode testing
pnpm --filter web test:coverage # Coverage report
```

### Storybook

```bash
pnpm --filter web storybook        # Start Storybook dev server (port 6006)
pnpm --filter web build-storybook  # Build Storybook for deployment
```

### Database

```bash
pnpm --filter web db:status            # Read-only: names the target database, lists applied / pending
pnpm --filter web db:migrate           # Prints the plan; applies NOTHING
pnpm --filter web db:migrate --yes     # Applies exactly that plan
pnpm --filter sandbox db:status        # The same three for the Practice app's own database
```

The migration files are **private**: they live only in `../diboas-docs/ops/db-migrations/{web,sandbox}/`, never in
this repository. One runner (`scripts/lib/migrate-runner.mjs`) serves both apps and refuses, before any write, a
missing folder, a checksum mismatch, a docs checkout off `main`, a tracking-table name mismatch, a re-run of an older
file, or a multi-statement file. Website `001`–`014` were applied by hand and are never re-run. Add one through a PR
there (`ops/README.md`).

### Production

```bash
pnpm --filter web start        # Start production server
```

### Audits

```bash
pnpm audit:full                # 15-point pre-launch audit
pnpm audit:ci                  # CI-friendly audit (non-interactive)
pnpm security:audit            # pnpm audit for vulnerabilities
pnpm performance:audit         # Lighthouse CI
pnpm accessibility:audit       # Playwright + axe-core, WCAG2AA
```

### Analytics

```bash
pnpm analytics:report          # Generate analytics report
```

## Coding Standards

### Component Pattern

Components use a **Factory pattern** with variant directories:

```
ComponentName/
  ComponentNameFactory.tsx    # Variant selector
  ComponentName.stories.tsx   # Storybook stories
  index.ts                    # Barrel export
  variants/
    VariantA/
      VariantA.tsx
      index.ts
```

### Key Conventions

- **Path alias:** `@/*` maps to `apps/web/src/*`
- **Barrel exports:** directories expose an `index.ts` barrel **where consumers use it** — unconsumed barrels are dead code and get deleted (knip Option A, founder 2026-07-11; `pnpm check:dead-code` guards files/deps/binaries)
- **Strict TypeScript:** No implicit any, strict null checks
- **Tailwind CSS:** Utility-first styling, design tokens via CSS custom properties
- **Error boundaries:** Layered (page-level, navigation-level, global)
- **Provider pattern:** Context providers for i18n, locale, analytics

### Security

- All user input sanitized with DOMPurify
- API routes require rate limiting (Upstash Redis). The one exception is the Sentry relay `/api/monitoring`, which keeps a per-instance memory cap and never refuses for want of a store (P15 B1c)
- PII encrypted with AES-256-GCM
- CSP: Nonce-based CSP generated per-request in `middleware.ts` (`'unsafe-inline'` prohibited for scripts) — live in **both** apps: `apps/web` since the F4 security batch, `apps/sandbox` since 2026-09-14 (register `5.212`; the sandbox shipped no CSP at all until then, which is what `5.212` recorded). The sandbox policy is deliberately TIGHTER (`connect-src`/`font-src` are `'self'`, no analytics hosts) and deliberately omits `upgrade-insecure-requests`, which breaks any HTTP origin; `docs/tech/engineering-gates.md` → `CSP-1`
- No hardcoded secrets - use environment variables
- CSRF protection on mutation endpoints
- Analytics libraries: lazy-loaded behind consent check via dynamic `import()` (never static import)
- PostHog: never imported at module level; use `import('posthog-js')` after consent

### React Performance Guidelines

Prioritized by real-world impact (ref: Vercel React Best Practices).

#### Apply now (all new code)

- **Defer `await` until needed:** Move `await` inside conditional branches — don't block on fetches that may not be used
- **`Promise.all()` for independent operations:** Never chain sequential `await`s when operations are independent
- **Lazy `useState` initialization:** Use `useState(() => compute())` when initial value requires computation (parsing, filtering, index building)
- **Derived state during render:** Compute values from props/state inline — don't store in state or sync via `useEffect`
- **Functional `setState`:** Use `setState(prev => ...)` when new state depends on previous state
- **Event handlers over effects:** Run user-triggered side effects in event handlers, not in `useEffect`
- **Explicit conditional rendering:** Use ternary `condition ? <X /> : null` instead of `&&` to avoid rendering falsy values like `0`
- **Extract default non-primitive values:** Hoist default objects/functions to module scope (`const NOOP = () => {}`)

#### Apply post-launch (product features)

- **Strategic Suspense boundaries:** Wrap async data sections to show shell UI while loading
- **`next/dynamic` with `ssr: false`:** For heavy client-only components (charts, editors, rich text)
- **Cross-request LRU caching:** For frequently accessed data shared across requests
- **`React.cache()` for per-request dedup:** Wrap repeated DB queries or auth checks within a single request
- **SWR for client-side data fetching:** Automatic deduplication, caching, and revalidation
- **`content-visibility: auto`:** For long scrollable lists (transaction history, activity feeds)
- **`useRef` for transient values:** Store frequently-changing non-UI values (mouse position, intervals) without re-renders
- **`useTransition` for non-urgent updates:** Mark search filtering, pagination as transitions to keep UI responsive
- **React Compiler:** When adopted, removes need for manual `useMemo`/`memo`

#### Already in place (do not regress)

The full register of locked-in implementation decisions (bundler / Turbopack, prefetch hygiene, color contrast, the currency-hedge math, tools-suite patterns, asset-history FX paths & data provenance, etc.) lives in **`docs/tech/implementation-notes.md`**. Read the matching entry there before changing any of those subsystems.

## i18n

- Reference locale: `en` (source of truth)
- Translations: `packages/i18n/translations/{locale}/`
- **51 namespaced JSON files** per locale — canonical registry is `SUPPORTED_NAMESPACES` in `packages/i18n/src/config.ts` (drift-guarded by `apps/web/src/lib/i18n/__tests__/namespaces.test.ts`); full annotated list in `packages/i18n/README.md`. Covers the landing/about/help/legal pages, the `tools-*` calculator suite, the market view namespaces (`market` shared + `market-bitcoin` + `market-backdrop`, M3 2026-08-13), and the three btc-history catalogues of `/learn/bitcoin-history` (`btc-history-ui`, `-stories`, `-images`; synced from btc-history, never edited here), `gold-history` and `payment-history`, and `story-timeline` (the buttons and labels every story timeline shares), and the four extra talks' catalogues (`learn-where-saving-can-come-from`, `learn-saving-at-your-pace`, docs #465; `learn-received-money`, `learn-money-paths`, docs #482), and `tools-payment-paths` (calculator 12, plan L29).
- Client/server split exports to avoid bundling React on server
- All new user-facing strings must be added to all 4 locales

## Design Tokens

- **Canonical token values:** `apps/web/src/styles/design-tokens.css` — **hand-maintained**. The `generate:design-tokens` generator is intentionally **disabled** (it would overwrite 2500+ lines of hand-tuned CSS — CRIT-1); edit this file directly, never regenerate.
- **`apps/sandbox` owns its own foundations:** `apps/sandbox/src/styles/tokens.css` — the six-theme semantic layer (`neutral`/`practice`/`real` × light/dark, built as palette → mode ramp → roles) guarded by `apps/sandbox/src/styles/__tests__/tokenArchitecture.test.ts`. It no longer copies the web file above (I-1d, register `5.215`); sandbox component CSS references roles only, never palette values or literals.
- Schema-validated subset (brand colors, typography, spacing, animation, z-index, breakpoints): `config/design-tokens.json` + `config/design-tokens.schema.json` — validated by `pnpm validate:design-tokens`.
- **Never hardcode colors, spacing, font-sizes, or radii in component CSS** — always reference a token (component CSS is fully tokenized; the only literals are documented exceptions: `em` relative sizing, `-1px` border-collapse, `@media print`).

## Environment Variables

- Documented in `apps/web/.env.example`
- `NEXT_PUBLIC_*` prefix for client-side variables
- Key categories: App URL, Analytics (GA4, Sentry, PostHog), Security (encryption, HMAC, CSRF, CSP), Rate limiting (Upstash Redis), Email (Resend), Database (Neon)
- Full reference: `docs/monitoring/INFRASTRUCTURE_GUIDE.md`

## Monitoring

Sentry (errors) · PostHog (product) · GA4 (traffic) · web-vitals. All consent-gated
where it matters, all lazy-loaded, all in `apps/web`.

**The operating playbook, every config invariant, and the verification and rotation runbooks
live in `docs/tech/MONITORING_OPS.md`. Read it before changing anything in this stack** — its
invariants exist because each one has already failed silently here once.

Two that bite immediately: **analytics libraries are never imported at module level** (dynamic
`import()` after consent), and **Sentry build secrets must be listed in `turbo.json#env`** or
Turborepo scrubs them and source-map upload is skipped (the build log names it; the build passes).

⚑ `apps/sandbox` has **no external error sink** — it reports through one local seam
(`lib/monitoring/reportError.ts`). Attaching a third-party processor is a Legal decision
(`ownerKey` handling), not an engineering default.

## Dependencies Between Packages

- `apps/web` depends on `@diboas/i18n`, `@diboas/ui`, `@diboas/email` and `@diboas/format`; `apps/sandbox` on `@diboas/banking`, `@diboas/defi`, `@diboas/investing`, `@diboas/format` and `@diboas/practice-tools` (which names `web` as a devDependency, so a change on the website rebuilds Practice); `@diboas/test-support` is a devDependency of both apps, `banking` and `defi` (every source-scanning test strips comments through it — `5.623`)
- Every workspace package an app imports must be built before that app's dev/build/tests: turbo's `^build` covers `build`/`test`/`lint`/`type-check`/`dev`; outside turbo, build `--filter='<app>^...'` (the app's dependencies; for `sandbox` add `--filter='!web'`, which `practice-tools` names only so that its changes count), never a hand-written package list (`pnpm dev:fresh`, `pnpm dev:sandbox` and the weekly /market workflow do this; guarded by `workspaceBuildOrder.test.ts`)
- Turborepo handles build ordering via `turbo.json` task dependencies
- **Dependency pinning strategy:** `next` is pinned exact (16.5.3 as of 2026-12-22 — bumped from 16.4.5 for eight advisories fixed in 16.5.2, five of them high; one applied here, at build time only, the font download; `pnpm audit` did not list them yet; before that 16.4.5 as of 2026-11-10, bumped from 16.4.3 for seven moderate advisories, among them GHSA-f3mh-rxg3-f5g2, HttpOnly cookie exposure on Edge routes; Dependabot cannot bump it because it never edits the root override, register 5.867; before that 16.4.3 as of 2026-10-27, bumped from 16.3.8 for two critical RCEs, GHSA-673q-mjm6-r5xr and GHSA-2464-fhr4-w9xw, and the Server Actions DoS GHSA-p3m5-59mp-jv5r; before that 16.3.8 for `next/og` GHSA-vcvr-r3jv-pc5j, PENDING_ALL 5.477; both `apps/web/package.json`, `apps/sandbox/package.json`, and root `package.json#pnpm.overrides.next` must stay aligned — AND the `postcss` devDep must match next's internal exact pin, see `docs/tech/implementation-notes.md` § postcss/storybook footgun). Other deps use caret ranges — `pnpm-lock.yaml` (committed) ensures reproducible builds. Do not delete or gitignore the lockfile.

## 12 Principles of Excellence

Condensed reference from `docs/tech/coding-standards.md`:

1. **Domain-Driven Design** — Organize around business domains, clear boundaries, events for cross-domain
2. **Event-Driven Architecture** — All state changes emit events (eventId, type, timestamp, correlationId)
3. **Service Agnostic Abstraction** — Interface-based, swappable providers, factory pattern
4. **Code Reusability & DRY** — Write once, shared packages, no duplication
5. **Semantic Naming** — [Domain][Entity][Action]Service, SCREAMING_SNAKE_CASE constants
6. **File Decoupling** — Single responsibility. Recommended file sizes: Services ~200 lines, Components ~150, Utils ~100. These are guidelines to encourage DRY and reusability, not hard limits. Consistency is the priority — a larger file that stays consistent and respects DRY is better than a forced split that creates duplication or breaks cohesion. Split when it improves clarity; don't split just to meet a line count
7. **Error Handling & Recovery** — Never crash, retry with backoff, circuit breakers, fallbacks
8. **Security & Audit** — Input validation, output encoding, rate limiting, encryption, PII masking
9. **Performance & SEO** — Code splitting, lazy loading, LCP <2.5s, FID <100ms, CLS <0.1
10. **Product KPIs & Analytics** — Track interactions, enrich with context, conversion funnels
11. **Concurrency & Race Conditions** — Locks, optimistic locking, queues, idempotency
12. **Monitoring & Observability** — Tracing, structured logging, health checks, Sentry

## Engineering Gates

Every quality domain maps to LIVE enforcement — CI job, lint rule, drift-guard test, or a
mandatory review row — in **`docs/tech/engineering-gates.md`**. That registry is the status
authority for every gate, and it lists UNENFORCED gaps honestly with dispositions. A gate is
never "live" until it is **built AND sabotage-proven in both directions**.

**"Review" has exactly two definitions, both git-tracked:**

- `docs/tech/increment-review-gate.md` — ONE change.
- `docs/tech/system-review-gate.md` — a BATCH (the seven fronts; the data lifecycle checked at
  its seams; cross-increment coherence).

Both require that **every PASS pastes its instrument** and that **`N/A` is proven, not
asserted**, and both end in a stated NOT-CHECKED list with owners.

**`AUTH-1` · CANON-FIRST AUTHORITY RESOLUTION is the first mechanical row of both.**
Before any authority question is raised, search the authority corpus: `pnpm review:auth`
(or `review:canon-index` / `review:citations` / `review:escalations`). It proves the corpus is
reachable, names what is `CITED · NOT REACHABLE` so a missing file never reads as _"no
authority exists"_, checks that every `file:line` citation still resolves, and fails any record
that escalates without a completed `CANON-FIRST SEARCH = COMPLETED` block.

⚑ **Authority packages are SEARCHED as authority and NEVER scanned as repository claims.**

**Any PR touching effects, timers, listeners, async flows or error paths cites the applicable
R-rows from `docs/tech/robustness-checklist.md` (PASS / N-A per row) in its self-check.**

## Race Condition & Async Patterns

- Every `useEffect` with timers → store IDs, clear in cleanup
- Every `useEffect` with async → use `mounted` flag or `AbortController`
- Every `addEventListener` → corresponding `removeEventListener` in cleanup
- Use refs (not state) for values that should not trigger re-renders
- Service classes with global listeners → store bound references, remove in `destroy()`
- Never include state-setter output in same effect's dependency array if the effect sets that state
- Server work that outlives the answer (email, audit row) → `runAfterResponse` in `apps/web` (`after()` in `apps/sandbox`), never a bare, `void` or `.catch()` call: Vercel may freeze it (gate `AFTER-RESPONSE-1`, `apps/web` only)

## Accessibility Standards

- WCAG 2.1 AA minimum compliance
- All interactive elements: native `<button>` or `<a>` (never `div role="button"`)
- All modals/dialogs: use `useFocusTrap` hook with `returnFocus: true`
- Minimum contrast: 4.5:1 for text, 3:1 for UI components — use `text-gray-500` minimum
- Touch targets ≥24×24 CSS px with spacing (WCAG 2.5.8) — includes range sliders (the input element is the target, not the track) and adjacent form controls. NOT covered by the accessibility audit (axe-core WCAG2AA) — review-time check (PSI 2026-07-17 lesson)
- Heading levels never skip (h1→h2→h3) — axe rates this best-practice tier, so the accessibility audit won't catch it either; review-time check (PSI 2026-07-17 lesson)
- Form groups: `<fieldset>` + `<legend>` for screen readers
- Dropdowns: handle Escape key, return focus to trigger
- Reduced motion: all animations must respect `prefers-reduced-motion`
- Skip navigation link required on all page layouts

## Error Handling Patterns

- Error boundaries: 4 layers — Root (`global-error.tsx`) > App (`error.tsx`) > Locale (`[locale]/error.tsx`) > Route group (`(landing)/error.tsx`) + per-section (`SectionErrorBoundary`)
- Loading states: a `Suspense` with its own fallback around a part that waits for something slow, never around a page's main text; in the website no `loading.tsx` above pages (`NO-SCRIPT-1`: the text must be readable without scripts). The Practice app keeps its loading screens
- API calls: use `fetchWithRetry` for user-facing operations (2 retries, exponential backoff)
- Third-party scripts: always dynamic `import()` with fallback (never static import for analytics)
- Global error handlers: single coordinator pattern — MonitoringService registers, delegates to ErrorReportingService

## Testing Requirements

- 80% coverage minimum for `lib/`, `hooks/`
- 60% coverage minimum for components
- 100% for security utilities
- **Enforced as a ratchet by COV-1** (`pnpm test:coverage` in CI; per-directory floors in each vitest config, raised never lowered; the web app is still below 80/60 — register `5.832`)
- Naming: `should [expected behavior] when [condition]`
- Required: hooks with async behavior, error handlers, security utilities, API routes
- **Every defect leaves a guard:** a confirmed bug, regression or side effect closes only with an
  automated guard that fails if it comes back, plus a recorded search for the same mistake elsewhere —
  `docs/tech/coding-standards.md` § Every defect leaves a guard; checked by `pnpm review:guards`
- Tools: Vitest + @testing-library/react
- Environment: node (default); DOM-based component tests opt into happy-dom per file (`// @vitest-environment happy-dom`)
- **`apps/sandbox` DOM test harness: ✅ BUILT (2026-08-08, R1 Phase 0)** — `@vitejs/plugin-react` +
  `happy-dom` + `@testing-library/react`, `globals: true`, `.tsx` in the include glob, sandbox-specific
  `setupFiles` (`apps/sandbox/src/test/setup.ts`). Default env stays `node`; component tests annotate
  `// @vitest-environment happy-dom` per file (the web app's split). The harness was proven by a
  deliberately-failing render test that FAILED before being corrected (`BottomSheet.test.tsx`).
- **`apps/sandbox` browser harness** (Q0, gate `HARNESS-1`): `pnpm --filter sandbox e2e` against a
  sandbox production build — multi-tab in one context, a real CDP tab freeze (**only** via the
  `freezable` fixture; Playwright's own pages cannot be frozen), and a build swap on one origin.
  Rules: `docs/tech/implementation-notes.md` § Sandbox browser harness.

## Current state

**Live since 2026-03-11.** Two products, one repository:

- **`apps/web` → `diboas.com`** — pre-launch marketing site: waitlist,
  the 12-tool Money Tools suite, the Learn program (seven numbered talks and four extra ones), and `/market` (Adelaide Market, weekly auto-refresh).
- **`apps/sandbox` → `app.diboas.com`** — the **Practice** app. 🚀 LIVE + PUBLIC since
  2026-08-22, **play money only**, `noindex`, geofence armed. Real Money mode is a parity
  build behind a strict internal flag — **`I-8` / Real is NOT AUTHORIZED**.

**Current phase:** Pre-I2 closure. **`I-2` has NOT started and does not start automatically.**

**Market lane** (`/market` and its weekly refresh): its open work is the market entries in
`docs/audit/PENDING_ALL.md`, whose header names the current market session handover.

⚑ **Private docs live in the private repo `diboas-docs`, checked out beside this one** (since
2026-10-30). Every `docs/<area>/…` path below and in records, except `docs/tech/`,
`docs/integrations/` and `docs/testing/`, is read at `../diboas-docs/<area>/…`. The gates resolve
it themselves (`scripts/lib/docs-root.mjs`, override with `DIBOAS_DOCS_DIR`). **Update both checkouts on
`main` before reading anything** (`git -C ../diboas-docs switch main && git -C ../diboas-docs pull --ff-only`,
and the same here): a stale checkout, or one left on a branch, reads an old register. Edit private docs
there, through a branch and PR. Media live in the private repo `diboas-media`. Start every session at `BRAIN.md`, the first page of `diboas-docs`; `AGENTS.md` here holds
the rules for every agent.

⚑ **Do not read a status out of prose — including this file.** Determine current work by the
procedure in `docs/tech/documentation-lifecycle.md` §4:

```text
current work     docs/audit/PENDING_ALL.md         + its machine-readable status index
current gates    docs/tech/engineering-gates.md    + its gate status index
current canon    pnpm review:auth  ·  `docs/full-view/canon/README.md` (local-only)
ID namespaces    docs/sandbox-app/REGISTER_INDEX.md
repository state git — never prose
```

**Test counts are measured, never carried.** Six per-package runs (`web`, `sandbox`,
`banking`, `investing`, `defi`, `format` — the only workspaces with a real test script); re-measure
immediately before publishing a figure. `pnpm review:counts` checks that what is published
agrees with itself.

**History** — per-lane implementation narrative, dated status entries and the count
progression — lives in `docs/audit/AUDIT_HISTORY.md`. It is evidence, not authority.

## Do-not-regress — the three sandbox covenants

**Compliance-critical. Never relax a guard, test or control below.**

| Covenant                                                                       | Guard                                                                                                  |
| ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------ |
| **US GENIUS** — a payment stablecoin is NEVER described as earning or yielding | `apps/web/src/lib/i18n/__tests__/genius-stablecoin-wall.test.ts`                                       |
| **Brazil** — no funding incentive, in mechanism or copy                        | `CI-N2` · `apps/sandbox/src/__tests__/ciN2NoFundingIncentive.test.ts`                                  |
| **Geofence** — CN/RU/KP, exact set, edge-enforced                              | `apps/sandbox/src/config/geofence.ts` (read `implementation-notes.md` § Canon intake 2026-09-07 first) |

Legal reviewed these on 2026-08-29 and **the guards, tests and controls are UNCHANGED — do not
relax any of them.** Each covenant's precise legal classification is Legal's, not this file's:
resolve it through `AUTH-1` (`LC-RR-01`, in the canon corpus) before writing any compliance
copy or claim.

Every other locked-in decision lives as an annotated entry in
**`docs/tech/implementation-notes.md`** — read the matching entry before touching those
subsystems.

## STOP conditions

**Agent ownership:** follow `AGENTS.md` and the private Brain. Claude Code remains the default
implementation owner. An additional Practice developer or independent disposable experiment
requires its own expressly effective, scoped Founder authority and the applicable qualification
and assignment or campaign record. A proposal or staged integration is not activation. If that
authority cannot be verified, keep the restrictive default. No change to merge delegation,
production access, compliance covenants or required review gates.

Stop and report rather than proceed when:

```text
authority is missing, unreachable or contradictory   (a missing document is NOT permission
                                                      to infer the rule)
the work needs a NEW vendor, account, API key or provider terms
the work would create Product, Legal, Brand, Growth, M&E or Token authority
a domain policy question has no ruling in canon
I-2 · I-8 / Real                                      NOT AUTHORIZED
```

**Git (founder ruling 2026-10-28):** standing go for every task to branch, commit, push and open a
PR. **The merge is the founder's, with these exceptions.** (1) **Dependabot's PRs** (founder 2026-11-11),
which Claude reviews, impact-analyses and tests, then merges itself when safe, or fixes or closes
(checklist: `docs/decisions/DR-2026-11-11-dependabot-merge-delegated.md`); a fix that goes beyond
Dependabot's own change is Claude's PR, and so is a Dependabot PR carrying any non-Dependabot commit
(PR-RECORD then requires the record). (2) **Three delegations**, each limited to the work its record
lists and ending when that work is done: the webapp lane's queue
(`docs/decisions/DR-2026-11-20-lane-1-9-merge-delegation.md`) and the market lane's pending work
(`docs/decisions/DR-2026-11-25-market-lane-merge-delegation.md`), and the founder's Learn and Money Tools list
(`docs/decisions/DR-2026-12-24-learn-lane-build-and-publish-go.md`). Claude merges such a PR only after the
founder's process and that record's pre-merge checks, with fresh green CI. Production data writes,
account or dashboard settings, new vendors or keys, Legal, Brand or Product questions with no ruling, and
I-2 and I-8/Real stay the founder's in every case, with one named exception for production data: the
market lane's store PRs to the private market data store, merged within that lane's delegation after
the full process and green checks (`docs/decisions/DR-2026-12-15-market-founder-answers.md`); the store
repository runs no CI, so for a store PR "green checks" means the evidence list pasted in its body
(`docs/decisions/DR-2026-12-17-market-founder-answers.md` § Question 3). After
verifying a merge, Claude may delete and clean up what that merge made obsolete. Sabotage restores still use a saved file copy verified by
`sha256`, never `git checkout`.

## Visual Development — human-first design workflow

**Design tokens are the source of truth.** `apps/web/src/styles/design-tokens.css` (web,
hand-maintained — the generator is deliberately disabled) and
`apps/sandbox/src/styles/tokens.css` (the six-theme semantic layer). **Never hardcode a
colour, spacing, font-size or radius** — reference a role token.

### Anti-slop defaults

No default purple/blue gradients or AI orbs · no gradient initial-circles · no pure `#000`/
`#FFF` · no repeated KPI strips · no card soup · no mixed icon families · **no emoji as UI
icons** · no empty/decorative charts · no uniform border-radius · no hierarchy by coloured box
alone · no generic SaaS templates · **no fake metrics, pricing or hallucinated features** · no
lorem ipsum · **no legacy fee figures** (current fees: `docs/full-view/FEES.md`).

### Visual check — after every front-end change

1. Start the dev server and get the network IP (`ifconfig en0 | grep "inet "`). **The Docker
   MCP browser cannot reach `localhost`** — use `http://<NETWORK_IP>:<port>`.
2. `browser_navigate` → `browser_snapshot` to discover sections.
3. **Screenshot each section individually** — a full-page shot hides spacing and sizing bugs.
4. Resize: desktop 1440×900 **and** mobile 375×812.
5. Click through **every** step/state of interactive components.
6. `browser_console_messages` — check for errors.
7. **Test German at 375px** — German runs ~30% longer; check overflow and that no hardcoded
   English leaks through.
8. Fix what you find before declaring done.

⚑ **If Docker MCP is unavailable, say so explicitly: _"I could not visually verify this."_
Never imply a visual pass happened when it did not.** A dev-mode screenshot of an error
surface proves nothing — Next renders its own overlay; use a production build.

### Build rules for UI work

Existing tokens only · the project's `LucideIcon` component (never `lucide-react` directly) ·
**never invent product claims, fee figures or capabilities** · every new user-facing string in
**all four locales** · Factory pattern with variants · motion respects
`prefers-reduced-motion` · regulatory disclaimers per locale.

**Mandatory pre-PR self-checks**, cited in the PR description:

- **Friction / dark-pattern** — `docs/tech/ux-governance/anti-slop-checklist.md` Part 3 (rows
  1–26), PASS/FAIL per row with UX-NN ids. **A FAIL on rows 10–17 (the veto list) blocks
  merge, regardless of measured lift.**
- **Voice** (any copy change) — `docs/tech/ux-governance/VOICE_RUBRIC.md` Q1–Q4. **A Q3 FAIL
  blocks merge** — never selling, promising, or advising about money. Non-English surfaces are
  scored in their own register; anything unconfirmable natively is tagged
  `[NATIVE PASS REQUIRED]`.

The governance layer (enforcement files, the asset gate, the storytelling companion) lives in
`docs/tech/ux-governance/`; `pnpm validate:ux-canon` guards its structure in CI.

## Documentation

**`CLAUDE.md` is session bootstrap — not an audit archive, decision log or document index.**
What belongs here, what does not, how a durable rule is promoted to its living owner, how
execution records are compacted at lane closure, and **how to resolve current authority** are
all defined in **`docs/tech/documentation-lifecycle.md`**. Read its §4 before assuming where
an authority lives.

```text
NO DURABLE RULE MAY EXIST ONLY IN A DISPOSABLE AUDIT ARTIFACT
NO HISTORICAL AUDIT ARTIFACT BECOMES CURRENT AUTHORITY BY EXISTENCE
```

**Deleting or cleaning up a document is delegated to Claude and is carried out only after Claude has verified the merge of the change that made it obsolete — the founder's merge, or a merge Claude made under `DR-2026-11-11-dependabot-merge-delegated` or a lane delegation (founder rulings 2026-10-28, 2026-11-11, 2026-11-20 and 2026-11-25).**
