# diBoaS Platform

Goal-driven wealth building platform. Open access and fair opportunities for everyone.

## Overview

diBoaS is a pre-launch marketing site with waitlist functionality, the Money Tools and Learn; its "App" links open the Practice app, which runs on play money. Live at [diboas.com](https://diboas.com) in 4 languages.

**Current phase:** Pre-launch waitlist. Live since March 11, 2026.

## Tech Stack

- **Framework:** Next.js 16.5.3 (App Router, Turbopack)
- **Language:** TypeScript ~5.9.3 (strict mode)
- **UI:** React 18.3.1, Tailwind CSS 3.4.17
- **Monorepo:** Turborepo 2.11.17 + pnpm 10.33.2
- **i18n:** react-intl 6.8.9 (4 locales: en, pt-BR, es, de)
- **Testing:** Vitest 5.1.2, @vitest/coverage-v8, Lighthouse CI, Playwright + axe-core (accessibility)
- **Monitoring:** Sentry 10.78.x (errors; browser traces only after a consent that names them, none yet), PostHog (product analytics), GA4 (traffic), web-vitals
- **Security:** DOMPurify 3.5.2, Upstash Redis (rate limiting), AES-256-GCM encryption, HMAC blind indexing
- **Email:** Resend (transactional email with circuit breaker)
- **Database:** Neon PostgreSQL (serverless)
- **Component dev:** Storybook 10.5.x
- **Hosting:** Vercel (auto-deploy from main branch)
- **DNS:** Cloudflare (DNS-only mode)

## Architecture

The repository today is the **pre-launch marketing site** — a single Next.js app in a Turborepo monorepo. The diagram below reflects what is actually built and running; the product's non-custodial money architecture is a **Phase 2+ roadmap** (see "Planned product architecture" below), not part of the current build.

```mermaid
flowchart TD
  Client["Browser · 4 locales · mobile-first"] --> Edge

  subgraph Edge["Next.js 16 App Router — Vercel + Turbopack"]
    MW["middleware.ts<br/>locale routing + per-request nonce CSP"]
    Pages["route group: (landing)<br/>+ /api routes"]
    MW --> Pages
  end

  subgraph Packages["Monorepo packages (Turborepo + pnpm)"]
    I18N["@diboas/i18n<br/>47 namespaces × 4 locales (lazy)"]
    UI["@diboas/ui — design system"]
    EMAIL["@diboas/email — Resend + retry/backoff"]
  end

  subgraph Services["Server-side services"]
    MD["marketDataService<br/>(provider-swap-ready)"]
    RL["Upstash Redis — rate limiting"]
    DB[("Neon PostgreSQL<br/>waitlist<br/>(AES-256-GCM + HMAC blind index)")]
  end

  subgraph Obs["Monitoring — consent-gated, lazy"]
    SENTRY["Sentry (same-origin tunnel)"]
    PH["PostHog (identified_only)"]
    GA["GA4 + web-vitals"]
  end

  Pages --> Packages
  Pages --> Services
  Pages --> Obs
```

### Engineering posture (built — verifiable in this repo)

- **Testing & CI:** strict TypeScript, **6,375 tests / 449 files (Vitest), measured 2026-11-12 on `main` `135f7de3`** across the workspace (web 3,519/241 · sandbox 1,998/154 · banking 181/7 · investing 102/6 · defi 509/40 · format 66/1 — tests/files per package, six per-package runs, none carried; both columns sum to the totals, checked by `review:counts`), Lighthouse CI + a Playwright/axe-core accessibility audit (WCAG 2.1 AA), and 13 GitHub Actions workflows: seven on every pull request (CI, security audit, accessibility, E2E, Lighthouse, the PR record, the market publish-drift check) and six on a schedule (the quarterly security scan, data freshness, and the /market lane's data collection, weekly refresh and their two watchdogs).
- **Security:** per-request **nonce-based CSP** (`'unsafe-inline'` prohibited for scripts), **AES-256-GCM** encryption for PII at rest, **HMAC blind indexing**, Upstash rate limiting, DOMPurify sanitization, and CSRF protection on mutation endpoints.
- **i18n:** 47 namespaces × 4 locales, lazy-loaded per locale × namespace, drift-guarded by a parity test.
- **Monitoring:** Sentry, PostHog, and GA4 — all consent-gated and lazy-loaded behind a cookie-consent check.

> **Product architecture is Phase 2+, not in this build.** The money product's design — non-custodial by design (users hold their own funds; diBoaS holds no key shares, and recovery runs through an integrated third-party provider), embedded wallets (Turnkey — secure enclaves with policy-controlled signing), multi-chain DeFi (stable strategies on Arbitrum, growth on Solana) — is roadmap. Those decisions live in [`CLAUDE.md`](./CLAUDE.md).

## Prerequisites

- **Node.js:** >= 22.0.0
- **pnpm:** >= 10.0.0

```bash
# Install pnpm via Corepack (recommended)
corepack enable
corepack prepare pnpm@10.33.2 --activate
```

## Installation

```bash
git clone <repository-url>
cd diboas-platform
pnpm install
```

## Development

```bash
pnpm dev:web          # Start web app dev server
pnpm dev:fresh        # Clean rebuild + dev server (use after package changes)
pnpm dev:reset        # Clean build cache + restart
```

The app is available at http://localhost:3000. Locale routes: `/en`, `/pt-BR`, `/es`, `/de`.

## Project Structure

```
diboas-platform/
  apps/web/              # Next.js web application (the live site)
  apps/sandbox/          # Play-money PRACTICE app — LIVE + PUBLIC at app.diboas.com since
                         #   2026-08-22 (still noindex; play money only). Public/user-facing
                         #   name = "Practice" (F-R4, 2026-08-29); "sandbox" is internal naming.
    src/
      app/               # App Router (pages, API routes, layouts)
      components/        # UI components (Factory pattern with variants)
      config/            # Feature configs, page configs, navigation
      hooks/             # Custom React hooks
      lib/               # Utilities, security, services, analytics
      styles/            # Global CSS, design tokens
      types/             # TypeScript type definitions
    public/              # Static assets (images, logos, favicon)
  packages/
    email/               # @diboas/email — Transactional email (Resend)
    i18n/                # @diboas/i18n — Internationalization (4 locales)
    ui/                  # @diboas/ui — Design system components
    banking/             # @diboas/banking — event-sourced play ledger + Decimal.js fee math (backs apps/sandbox)
    defi/                # @diboas/defi — strategy catalog + market-data providers (backs apps/sandbox)
    investing/           # @diboas/investing — jobs split, goals, accrual replay (backs apps/sandbox)
    format/              # @diboas/format — formatPercent ("7%", no space, every locale) for both apps
  config/                # Design tokens JSON + schema
  scripts/               # Build/validation scripts
  docs/                  # Documentation
```

## Commands

```bash
# Development
pnpm dev:web                   # Start web app
pnpm dev:fresh                 # Clean rebuild + start

# Quality
pnpm type-check                # TypeScript checking
pnpm lint                      # ESLint
pnpm test                      # Vitest (unit + integration)
pnpm build                     # Production build

# Validation
pnpm validate:all              # Full pipeline
pnpm validate:translations     # Translation key parity (4 locales)
pnpm validate:design-tokens    # Design tokens schema
pnpm check:dead-code           # Dead code detection (knip)

# Audits
pnpm audit:full                # 15-point pre-launch audit
pnpm security:audit            # pnpm audit (production deps)
pnpm performance:audit         # Lighthouse CI
pnpm accessibility:audit       # pa11y WCAG2AA
```

## Environment Variables

Copy `.env.example` and configure:

```bash
cp apps/web/.env.example apps/web/.env.local
```

Required for production: `NEXT_PUBLIC_BASE_URL`, `DATABASE_URL`, `RESEND_API_KEY`, `EMAIL_FROM_ADDRESS`, `ENCRYPTION_KEY`, `HMAC_KEY`, `INTERNAL_API_KEY`, `NEXT_PUBLIC_SENTRY_DSN`, `NEXT_PUBLIC_GA_ID`, `NEXT_PUBLIC_POSTHOG_KEY`, `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`. (The CSP nonce is generated per-request in `middleware.ts` — no secret env var needed.)

Full reference: `docs/monitoring/INFRASTRUCTURE_GUIDE.md`.

## Pages

| Route                                      | Description                                                                                                                                                          |
| ------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/`                                        | B2C landing page (waitlist, comparison table, goals)                                                                                                                 |
| `/business`                                | B2B landing page (Payment Fees + Idle Cash goal cards)                                                                                                               |
| `/about`                                   | About page (founder story, mission, beliefs)                                                                                                                         |
| `/strategies`                              | Investment strategies                                                                                                                                                |
| `/protocols`                               | Protocol transparency                                                                                                                                                |
| `/help`                                    | Help center (6 FAQ topics)                                                                                                                                           |
| `/security`                                | Security information                                                                                                                                                 |
| `/learn`                                   | Learn start page: featured stories, one search over talks, stories and tools, three areas                                                                            |
| `/learn/conversations`, `/learn/stories`   | Everything in one area                                                                                                                                               |
| `/learn/<talk>`                            | The seven talks (3-beat talks + quiz + tool moment; each opens a calculator in place)                                                                                |
| `/tools`                                   | Money tools landing — purpose-grouped calculators (11 tools)                                                                                                         |
| `/tools/money-jobs`                        | Money Jobs — give every part of a monthly amount a job (B2C split + B2B runway; the suite's entry point)                                                             |
| `/tools/resources/adelaide-money-workbook` | Free 12-page workbook, to fill in or print, in four languages                                                                                                        |
| `/tools/compound-interest`                 | Compound interest calculator (tool variant — currency-hedge for non-USD)                                                                                             |
| `/tools/retirement`                        | Retirement planning calculator                                                                                                                                       |
| `/tools/goal-savings`                      | Goal savings calculator                                                                                                                                              |
| `/tools/emergency-fund`                    | Emergency fund time-to-target calculator                                                                                                                             |
| `/tools/inflation-impact`                  | Inflation impact calculator                                                                                                                                          |
| `/tools/time-to-target`                    | Time-to-target calculator                                                                                                                                            |
| `/tools/currency-depreciation`             | Currency depreciation calculator (with hedge math)                                                                                                                   |
| `/tools/asset-history`                     | Retrospective asset DCA replay (8 assets, monthly-precision FX path for cross-currency)                                                                              |
| `/tools/card-fees`                         | B2B card fee savings calculator                                                                                                                                      |
| `/tools/idle-cash`                         | B2B idle cash yield calculator                                                                                                                                       |
| `/market`                                  | Adelaide Market — multi-view macro family (umbrella + `/market/bitcoin` + `/market/backdrop`; weekly refresh pipeline; data from the private diBoaS Analytics store) |
| `/email-preferences`                       | Email unsubscribe / notification preferences                                                                                                                         |
| `/delete-confirm`                          | GDPR account/waitlist deletion confirmation                                                                                                                          |
| `/share`                                   | Social sharing redirect (OG metadata)                                                                                                                                |
| `/legal/*`                                 | Terms, Privacy, Cookies                                                                                                                                              |

All pages available in `/en`, `/pt-BR`, `/es`, `/de`.

## Architecture Highlights

- **Factory pattern** with variants for components
- **4-layer error boundaries:** global > app > locale > route group + per-section
- **Nonce-based CSP** generated per-request (no `unsafe-inline` for scripts)
- **GDPR consent-gated analytics:** GA4 + PostHog only after "Accept"
- **PII encryption:** AES-256-GCM with HMAC blind indexing
- **Distributed rate limiting:** Upstash Redis with in-memory fallback
- **Email circuit breaker:** 3-layer resilience (retry + client error detection + circuit breaker)
- **Database query timeouts:** 8s timeout prevents hung serverless functions
- **11-calculator tool suite** (money-jobs entry point + 8 forward + asset-history retrospective + tools landing) with split engine (lesson non-hedged vs tools currency-hedged for non-USD locales); canonical effective-rate model `(1 + usdYield)(1 + localDep) − 1`
- **Service-agnostic numeric data:** all rates, inflation, depreciation, fees flow through `marketDataService.getSync()` (provider-swap-ready for live API)
- **"Digital dollar" terminology:** body copy avoids crypto/DeFi jargon; technical terms reserved for regulatory disclosures (MiCA / CVM / FTC / TILA)

## Documentation

`CLAUDE.md` is the source of truth for current decisions, conventions, and architecture. Each doc below owns one topic — point to it rather than duplicating its facts.

| Topic                                                                                       | Canonical doc                                             |
| ------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| Current decisions, coding standards, conventions                                            | `CLAUDE.md`                                               |
| Engineering guides (frontend, security, i18n, monitoring ops, design system)                | `docs/tech/`                                              |
| Financial / currency-hedge math                                                             | `docs/tech/financial-calculations.md`                     |
| Money Tools suite + validation + weekly data runbook                                        | `docs/tools/` · `docs/tech/TOOLS_VALIDATION.md`           |
| Monitoring ops + invariants                                                                 | `docs/tech/MONITORING_OPS.md`                             |
| Env vars + deploy values                                                                    | `docs/monitoring/INFRASTRUCTURE_GUIDE.md`                 |
| "Do-not-regress" decision register                                                          | `docs/tech/implementation-notes.md`                       |
| Fees (canonical)                                                                            | `docs/full-view/FEES.md`                                  |
| Business model, brand, wallet/custody architecture                                          | `docs/full-view/`                                         |
| Audit history, security findings, pending work                                              | `docs/audit/` · `docs/security/`                          |
| `diboas-analytics` (the private market data store; no separate product, founder 2026-11-11) | `docs/mvp/` _(⚠ NOT REACHABLE here — see `5.519`)_        |
| Regulatory + market deep-research (reference)                                               | `docs/researches/` _(⚠ NOT REACHABLE here — see `5.519`)_ |
| Phase-2 forward analysis (aspirational — verify vs `CLAUDE.md`)                             | `docs/roadmap/` _(⚠ NOT REACHABLE here — see `5.519`)_    |
