# Infrastructure & Deployment

> Current state of the diBoaS platform infrastructure as of May 2026.
> Phase 1: pre-launch marketing site with waitlist functionality.

## 1. Overview

| Layer          | Technology                                          | Version          |
| -------------- | --------------------------------------------------- | ---------------- |
| Framework      | Next.js (App Router)                                | 16.2.11          |
| Language       | TypeScript (strict)                                 | 5.9.x            |
| UI             | React + Tailwind CSS                                | 18.3.x / 3.4.x   |
| Monorepo       | Turborepo + pnpm                                    | 2.11.x / 10.33.2 |
| i18n           | react-intl (en, pt-BR, es, de)                      | 6.4.x            |
| Testing        | Vitest + @vitest/coverage-v8                        | 5.1.x            |
| Component dev  | Storybook                                           | 10.3.x           |
| Database       | Neon PostgreSQL (@neondatabase/serverless)          | 1.0.x            |
| Email          | Resend (@diboas/email)                              | workspace        |
| Error tracking | Sentry (@sentry/nextjs)                             | 10.65.x          |
| Analytics      | PostHog (consent-gated, lazy-loaded)                | 1.399.x          |
| Rate limiting  | Upstash Redis (@upstash/ratelimit + @upstash/redis) | 2.0.x / 1.36.x   |
| Performance    | web-vitals                                          | 5.1.x            |
| Sanitization   | DOMPurify                                           | 3.4.x            |

Single web application (`apps/web`). No backend services, no microservices, no message queues.

> **This doc is the current-state, as-built stack.** For the _forward-looking_ rationale — why TypeScript/Node
> for the app, Python for quant, bought custody/ramp, and the **triggers that would make us reconsider** (Rust,
> Go, Elixir, …) — see **`docs/tech/architecture-decisions.md` → ADR-001 (backend & runtime stack)**.

## 2. Hosting — Vercel

- **Projects:** two, one per app: `diboas-platform-web` (Root Directory `apps/web`, diboas.com) and `diboas-platform-sandbox` (Root Directory `apps/sandbox`, app.diboas.com, the Practice app). Team / project IDs are held in the Vercel dashboard and `.env`, not published here.
- **Auto-deploy:** Pushes to `main` trigger production deployments.
- **Preview deployments:** off in BOTH projects. Each project's Ignored Build Step builds production only (web set by the founder; Practice set to the same on 2026-11-10, register `5.834`, after it had kept building every preview), and Vercel skips a production build when nothing in the project's Root Directory, its workspace packages or the lockfile changed (founder, 2026-11-10). A change ONLY to a repo-root file the build reads (e.g. `config/design-tokens.json`) does not deploy by itself (register `5.817`).
- **Cost settings (Pro, founder 2026-11-10):** fixed standard build machine, no on-demand concurrent builds; function max duration 30 s; Web Analytics off; deployments kept 7 days (production 14).
- **Runtime:** Node.js (serverless functions for API routes).
- **Build command:** the dashboard leaves it empty, so Vercel runs the framework default for each Root Directory (`next build`) with its monorepo handling; Turborepo orders workspace builds in CI and locally (`pnpm build`).
- **`apps/sandbox/vercel.json`** holds the same Dependabot deploy-gating for the Practice project (`5.834`) + the daily job that saves past rates (`/api/cron/rate-history`, 23:15 UTC; `5.1135`).
- **`apps/web/vercel.json`** holds Dependabot deploy-gating + the daily retention cron (`/api/cron/retention`, 03:00 UTC; P14, `5.863`). Vercel reads `vercel.json` from the project's Root Directory (`apps/web`), never the repository root: until `5.816` the file sat at the root and the cron was never deployed. Guarded by `apps/web/src/lib/__tests__/vercelProjectConfig.test.ts`. All other configuration is via the Vercel dashboard and `next.config.js`.

## 3. DNS & CDN — Cloudflare

- **Domain:** diboas.com (registered via GoDaddy).
- **DNS:** Cloudflare in **DNS-only mode** (not proxied / no orange cloud).
- **SSL:** Managed by Vercel (automatic via Let's Encrypt). Cloudflare does not terminate TLS.
- **No Cloudflare WAF, caching, or Workers** — Cloudflare is used strictly for DNS resolution.

## 4. Database — Neon PostgreSQL

- **Provider:** Neon serverless PostgreSQL (project ID held in the Neon dashboard and `.env` — not published here).
- **Driver:** `@neondatabase/serverless` (HTTP-based, no persistent connections).
- **Usage:** Waitlist signups, referral tracking and position data. (The investor contact requests table, migration `014`, is no longer written since 2026-10-30 and is dropped by migration `015`, which the founder runs, register `5.709`.)
- **Migrations:** `pnpm --filter web db:migrate` prints the plan; `db:migrate --yes` applies it (the shared runner `scripts/lib/migrate-runner.mjs`, run by plain `node` with `apps/web/.env.local`; it names the target database first and refuses unsafe plans before any write). The migration files live only in
  the private `diboas-docs` checkout beside this repository (`ops/db-migrations/web/`, register `5.709`); the runner
  stops before touching the database when that folder is missing.
- **Status check:** `pnpm --filter web db:status`.
- **Env var:** `DATABASE_URL` (pooled connection string from Neon console).
- **Backups:** Managed by Neon (point-in-time recovery included in their service).

## 5. Email — Resend

- **Package:** `@diboas/email` (workspace package).
- **Provider:** Resend API.
- **Sending domain:** Configured via `send.adelaide` subdomain DNS records.
- **Env vars:** `RESEND_API_KEY`, `EMAIL_FROM_ADDRESS`, `EMAIL_REPLY_TO`.
- **Usage:** Waitlist confirmation emails.

## 6. Rate Limiting — Upstash Redis

- **Packages:** `@upstash/ratelimit` + `@upstash/redis`.
- **Fallback:** In-memory rate limiting when Upstash credentials are not configured, when Redis errors, or when it gives no answer within 1 s (the email limiter refuses in production instead). The Sentry relay never uses Upstash: it has its own per-instance memory window (P15 B1c).
- **Three tiers configured via env vars:**
  - **Strict** (sensitive endpoints like signup): 5 req / 60s
  - **Standard** (general API): 30 req / 60s
  - **Lenient** (read-only): 100 req / 60s
- **Env vars:** `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, `RATE_LIMIT_PREFIX`.

## 7. Monitoring

> **Operational playbook:** `docs/tech/MONITORING_OPS.md` (committed) — verification procedures, troubleshooting, rotation runbooks, incident archive.
>
> **Org-specific values** (current DSN, project IDs, dashboard links): `docs/monitoring/INFRASTRUCTURE_GUIDE.md` (local-only).

The monitoring operating invariants (PostHog ingest-host, CSP full-label wildcards, Sentry build secrets in `turbo.json#env`, DSN-active check, tunnel-path, GA4 two-stage loading) are **owned by `MONITORING_OPS.md` § E** — do not restate them here. The sub-sections below cover only the infra-facing facts (which config files, which env vars) that belong in this deployment doc.

### Sentry (error tracking + consent-gated browser perf tracing; no session replay)

- **Package:** `@sentry/nextjs` 10.78.x.
- **Config files:**
  - `apps/web/src/instrumentation.ts` — Next.js root instrumentation; wires server/edge Sentry configs based on `NEXT_RUNTIME`; also exports `onRequestError` hook for server-side error capture (RSC, route handlers, middleware)
  - `apps/web/sentry.server.config.ts` — Node.js runtime (loaded by `instrumentation.ts` when runtime is `nodejs`)
  - `apps/web/sentry.edge.config.ts` — middleware + edge routes (loaded when runtime is `edge`)
  - `apps/web/src/instrumentation-client.ts` — browser; auto-loaded by Next.js 16 (replaces legacy `sentry.client.config.ts`); no session replay (removed 2026-12-17, register 5.902; `MONITORING_OPS.md` § B)
- **Tunnel route:** `apps/web/src/app/api/monitoring/route.ts` — same-origin POST endpoint that forwards Sentry envelopes to our own Sentry project only, and only from the production deployment (P15 B1c; `docs/tech/MONITORING_OPS.md` § B). Bypasses ad-blockers AND keeps the CSP narrow (no `connect-src` exposure to Sentry's hostname). Manual handler — Turbopack does NOT auto-generate the tunnel route.
- **Build plugin:** `apps/web/next.config.js` § `sentryWebpackPluginOptions` — uploads source maps + tags releases. Configured with `tunnelRoute: '/api/monitoring'`. `silent: true` to reduce build-log noise; missing variables and failed uploads are still named in the log.
- **Release and environment labels:** the SDK injects the deployed commit (never pass `release`); `next.config.js` fixes the environment at build time (`production`, `preview`, `local`, `development`). Details: `MONITORING_OPS.md` § B; gate `SENTRY-LABELS-1`.
- **Runtime env var (browser):** `NEXT_PUBLIC_SENTRY_DSN`
- **Build-time env vars** (must also be in `turbo.json#tasks.build.env`): `SENTRY_AUTH_TOKEN`, `SENTRY_ORG`, `SENTRY_PROJECT`, `VERCEL_ENV`
- **Alert-link env vars** (read by `apps/web/src/lib/monitoring/alertUtils.ts`): `NEXT_PUBLIC_SENTRY_ORG`, `NEXT_PUBLIC_SENTRY_PROJECT`

### PostHog (product analytics, feature flags, surveys, session replay)

- **Package:** `posthog-js` 1.399.x.
- **Provider:** `apps/web/src/components/Providers/PostHogProvider.tsx` — lazy `import('posthog-js')` inside a `useEffect` after `hasAnalyticsConsent()` returns true. NEVER imported at module level.
- **Config source:** `apps/web/src/config/env.ts` § `POSTHOG_CONFIG`.
- **Env vars:** `NEXT_PUBLIC_POSTHOG_KEY`, `NEXT_PUBLIC_POSTHOG_HOST`.
- **SDK init options + consent integration + the load-bearing ingest-host rule:** see `MONITORING_OPS.md` § C (canonical). Not restated here.

### Google Analytics 4

- **Config files:** inline Consent Mode v2 bootstrap in `apps/web/src/app/layout.tsx`; consent-gated script loader in `apps/web/src/components/Providers/GoogleAnalyticsLoader.tsx`.
- **Env var:** `NEXT_PUBLIC_GA_ID` (format: `G-XXXXXXXXXX`).
- **Two-stage loading mechanism** (Lighthouse Workstream D) — see `MONITORING_OPS.md` § D (canonical). Not restated here.

### web-vitals

- **Package:** `web-vitals` 5.1.x.
- **Loaded:** Dynamic `import()` with sample rate. Reports through the Sentry tunnel route (`/api/monitoring`) to keep all monitoring traffic same-origin.

### No Prometheus, Grafana, Datadog, New Relic, or LogRocket in production.

The `.env.example` lists placeholders for these services, but none are integrated into application code.

## 8. CI/CD — GitHub Actions

The workflows are in `.github/workflows/`. Five run on push/PR (`ci.yml`, `security.yml`, `accessibility.yml`, `e2e.yml`, `lighthouse.yml`); others run only on a schedule (among them `market-refresh-weekly.yml`, `market-refresh-watchdog.yml`, `security-scan-quarterly.yml`). `security.yml` runs on both. For the consolidated cross-system view of every recurring job (including the Vercel cron), see **Scheduled jobs — every cadence in one place** at the end of this section.

### `ci.yml` — Quality gate

- **Triggers:** Push to `main`, PRs targeting `main`.
- **Runner:** `ubuntu-latest`, Node.js 24 (Vercel's current default per 2026-02-27 platform update; bumped from 20 in `ci.yml`), pnpm (cached).
- **Steps (sequential):**
  1. `pnpm install --frozen-lockfile`
  2. `pnpm format:check`
  3. `pnpm type-check`
  4. `pnpm lint`
  5. `pnpm check:dead-code` (knip: unused files, dependencies, binaries)
  6. `pnpm review:authorities` (the gate registry's own check)
  7. `pnpm review:doc1` (a reference presented as authority resolves)
  8. `pnpm test`
  9. `/market` staleness backstop, then the reference-data freshness check (each blocks only changes to its own data)
  10. `node scripts/check-market-data-jargon.mjs` (Phase-7 jargon ban + no-direct-market-data-import guard)
  11. `pnpm validate:sdk-invariant`
  12. `pnpm validate:translations`
  13. `pnpm validate:design-tokens`
  14. `pnpm validate:seo`
  15. `pnpm validate:ux-canon`
  16. `pnpm check:ux-greps`
  17. `pnpm build` (one retry for the `5.88` font-fetch flake)
  18. `pnpm check:budget` (bundle-budget gate)
  19. `pnpm --filter web build-storybook` (Storybook build artifact)

### `security.yml` — Secrets scan + dependency audit

- **Triggers:** Push to `main`, PRs targeting `main`, weekly cron (Monday 00:00 UTC).
- **Jobs:**
  1. **gitleaks** — secret-scanning over full history (`fetch-depth: 0`), configured by `.gitleaks.toml`; hard-fails on any unallowlisted secret.
  2. **Dependency audit** — `pnpm audit --prod --audit-level=critical`. On a real finding: Slack notification via `slackapi/slack-github-action`, then the job fails. A second step runs `pnpm audit --audit-level=critical` over development packages too and only warns (`::warning`; Slack on the weekly run): it never fails the job (founder, 2026-12-22).
- **Endpoint-outage-aware (since PR #428):** npm retired the bulk-advisory endpoints pnpm 10.33 calls (HTTP 410 → `ERR_PNPM_AUDIT_BAD_RESPONSE`). That specific error is treated as an **infrastructure warning, not a finding**, so an npm outage no longer reddens every PR; any other audit failure still fails the job. Dependency coverage during the outage leans on the Snyk PR checks + the quarterly scan. Remove the outage branch when pnpm ships the endpoint fix.

### `accessibility.yml` — pa11y WCAG2AA

- pa11y accessibility scan (WCAG 2.1 AA) on PR/push.

### `e2e.yml` — Playwright

- End-to-end Playwright suite on PR/push.

### `lighthouse.yml` — Lighthouse CI (advisory)

- Core Web Vitals + category assertions on PR/push. Currently **warn-only**
  (`continue-on-error: true`; assertions are `["warn", …]`) — does not block merge
  pending threshold calibration against CI-runner noise (see PENDING_ALL §5.37).

### `market-refresh-weekly.yml` — Adelaide Market data refresh (scheduled)

- **Triggers:** weekly cron (**Tuesdays 02:07 UTC** since plan 5.1122, founder 2026-12-15, so the ETF collection's final pull at 01:17 is scheduled before it; Tuesdays 06:17 from plan MP-3b, 2026-11-10, after the Fed and FRED publish on Monday; Mondays before) + manual `workflow_dispatch`. Friday's Fed and FRED values were in at 21:16 UTC on Monday 2026-12-14 (one week read; on a federal-holiday Monday H.10 moves to Tuesday); Monday's Nasdaq is not (FRED posted it at about 04:39 UTC the one time it was seen), so the store gets it the following week, and the score, which reads the week to Friday, is unaffected. _(:17 not :00 was adopted on the premise that GitHub drops runs at popular cron minutes (5.151). The record says otherwise (5.183): no run of this workflow has been dropped, and every one starts hours late (+1h06m to +7h19m through 2026-09-07; 12:19-15:24 UTC since; 8h04m to 24h59m from 2026-11-10 to 12-16 over both slots, Tuesday runs 8h41m to 20h31m). 02:07 rather than 02:00: GitHub names the start of every hour as a high-load time. A Wednesday 02:07 attempt (C1d) and the Tuesday 22:00 watchdog cover a late, failed or missing Tuesday; a scheduled run skips when a refresh succeeded less than 5 days ago.)_
- **Top-up (plan MP-3b, `TOPUP-1`):** on the Tuesday schedule from main, a `topup` job first calls `market-data-collect.yml` (`workflow_call`, `topup: true`) to collect Monday's late series, Bitcoin and gold, and any series Saturday blocked, into the private store. Its own job and runner; the writer token `MARKET_DATA_TOKEN` is an environment secret of `market-data` (deployment branches: `main` only), read by the called job, which declares that environment; the caller passes it by name (registers 5.872 and 5.1030, gate `STORE-ENV-1`); fail-open (it never stops the refresh or fails the run); the PR body names what it did; repository variable `MARKET_TOPUP=off` disables it.
- **Weekly ETF summary (plan MP-12 A2, `ETF-STEP-1`):** on the scheduled runs from main, an `etf` job calls `market-etf-collect.yml` (`mode: fallback`) for the week's aggregate summary, beside the top-up and before the store is read. It downloads nothing. The caller passes the store token and the two provider keys by name, because the called workflow requires them (`STORE-ENV-1`). Fail-open; the PR body says what it did, and warns when too few pulls came before the cutoff; repository variable `MARKET_ETF_CALL=off` disables it.
- **Guards (2026-09-29, PENDING_ALL 5.464/5.465; carry since 2026-10-28, 5.632):** an open refresh PR is carried, not refused: the run lays its data paths onto `main` and updates the same PR, and refuses, before anything is computed, only on a non-data change on the branch, a data change on `main` since the PR opened, a LEDGER CHECK FAILED title, more than one open PR, or a branch that moved during the run. _(Superseded: "the FIRST step refuses to run while a refresh PR is still open … merge that PR and re-dispatch".)_ `concurrency: market-refresh` (queue, never cancel) stops a manual dispatch racing the cron; a missing or refused ETF summary never stops the run and is said in the PR body. It enforces the 14-day staleness backstop (`MARKET_STALENESS_ENFORCE=1`).
- **What it does:** runs the full `/market` build-time pipeline — fetch (dual-source verified) → fail-closed quality gate → regime engine → `computed.json` → generate editorial copy from the reviewed template library → reconcile (`generate.mjs --check`) + jargon gate + market vitest.
- **Output:** opens a PR on branch `editorial/market-refresh-auto` (labels `market-refresh`, `needs-editorial-review`, plus `memo-rewrite-required` when the analyst memo quotes figures this cycle no longer produces — that PR is titled `MEMO REWRITE REQUIRED` and its CI is red until a human updates the memo ×4 locales). A PR titled `LEDGER CHECK FAILED, do not merge as is` means either that a JSONL ledger was not only appended to (for example, part of a row left by a failed write), or that the check could not complete, so integrity is UNVERIFIED (not proven damaged); its body says which, nothing is repaired automatically, and it outranks the other titles (gate LEDGER-PR-CHECK-1, 2026-10-20). A PR titled `ETF NEEDS REVIEW before merge` (label `etf-needs-review`) holds a week whose ETF data a person must look at first; it ranks above the memo title. It **never pushes to `main`** — a human reviews the plain-language copy and merges. The 14-day staleness gate is the backstop; an open refresh PR is carried into the next run (C1a, 2026-10-28), so an unmerged PR can hold several weeks and its memo flags a rewrite; merging weekly keeps it to one. _(Superseded: "each Monday's PR self-resets, so unmerged weeks accrue no debt".)_
- **ETF-01 (plan MP-12, 2026-12-22):** read from the weekly summary in the market data store; without one the run succeeds and ETF-01 publishes no reading. `POLYGON_API_KEY` has no reader in a workflow any more (the retired code goes in PR B). Full design lives in the pipeline scripts (`apps/web/scripts/market-refresh/`); editorial workflow: `docs/integrations/market-editorial.md`.

### `market-refresh-watchdog.yml` — dropped-run alarm (scheduled)

- **Triggers:** weekly cron (**Tuesdays 22:00 UTC** since plan MP-3b; Mondays before; deliberately late in the day) + manual `workflow_dispatch`. _(An earlier 09:23 slot assumed 1–2h delays; the 2026-08-31 run was **7h19m** late, which would have produced a false alarm. PENDING_ALL 5.151.)_
- **Does:** lists the recent `market-refresh-weekly.yml` runs and fails closed when none that is not a rehearsal, and did not end `cancelled` or `startup_failure`, was **created since this cycle's start, Tuesday 00:00 UTC** (`apps/web/scripts/market-refresh/refresh-watch.mjs`, which takes `cycleStartUtc` from `retry-decision.mjs`; plan 5.1122). A sparse checkout of `apps/web/scripts/market-refresh` and Node run the rule; a failure of either is a red run, a false alarm. No data, no PR; permissions are `actions: read` + `contents: read`. From the 02:07 slot to the 22:00 watchdog slot is 19h53m; a refresh created after the watchdog's own (also late) start alarms falsely. _(Superseded 2026-12: "fails closed if none started within 24h" (`MAX_AGE_HOURS`), measured from the watchdog's own late start, which would alarm every week once the refresh runs at 02:07. "No checkout" no longer holds.)_
- **Why:** on 2026-08-31 the weekly refresh did not run at its scheduled time — workflow active, cron intact, yet nothing at 06:00; it eventually started at **13:19 UTC, 7h19m late**, and nobody would have known either way. GitHub delays and sometimes drops scheduled runs under load. Unwatched, `/market` ages to its 14-day staleness gate with no signal (PENDING_ALL 5.151). _(Since 2026-10-28 (C1a) a run that refuses to carry an open PR still counts as "created" here, by design: that run's own failure email is the signal. Superseded wording: "a run the open-PR guard stops", 2026-09-29.)_
- **Deliberately checks "a run was created", not "a run succeeded":** a refresh that runs and legitimately fails a data gate is the fail-closed pipeline working, and that already notifies.

### `market-data-collect-watchdog.yml` — missed store collection alarm (scheduled, plan MP-3b)

- **Triggers:** weekly cron (**Sundays 23:00 UTC**) + manual `workflow_dispatch`.
- **Does:** lists `market-data-collect.yml` runs from `main` and fails (`collect-watch.mjs`) when no scheduled or manual collection started since Saturday 00:00 UTC, with the remedy: Actions → Market data collection → Run workflow from `main` (a person does it; CC never dispatches a collection). Permissions `actions: read` + `contents: read`; no secret (`COLLECT-WATCH-1`).

### `practice-rate-sources.yml` — Practice rate sources (scheduled)

- **Triggers:** daily cron (**05:41 UTC**) + manual `workflow_dispatch`.
- **Does:** `apps/sandbox/scripts/rate-sources/check.mjs` reads the free addresses Practice takes its interest rates from (DeFiLlama current and past rates), DeFiLlama's website figures, and the Aave, Compound and Sky contracts through two public servers, and compares them. It fails when a source closes, changes shape, stops updating or disagrees with the contract (`RATE-SOURCE-1`, register `5.1135`). Permissions `contents: read`; no secret, no install, nothing written.
- **When it fails:** re-run once. If it fails again, the table in the run's summary names the source; tell the webapp lane.

### `market-source-check.yml` — Market source check (scheduled, TEMPORARY)

- **Triggers:** daily cron (**10:37 UTC**) + manual `workflow_dispatch`.
- **Does:** `apps/web/scripts/market-catalogue/source-check.mjs` asks 42 free sources one question each, to see which of them answer GitHub's servers (register `5.1147`, step J0). It prints a short name, a fixed phrase and the HTTP status; never an address or a value. Permissions `contents: read`; no secret; nothing stored. A source that refuses is recorded, so the run fails only when none answers.
- **Remove it** with its script, its test and its line in `pipelineInvocation.test.ts` once every source has three results; after 2027-01-31 it asks nothing.

### `security-scan-quarterly.yml` — Deep security scan (scheduled)

- **Triggers:** quarterly cron (**day 1 of Jan/Apr/Jul/Oct, 06:00 UTC**) + manual `workflow_dispatch`.
- **What it does:** read-only, no state changes — `scripts/security-scan.sh --live` (passive recon against production + local dependency/secrets checks) followed by a **Snyk full-project test** (`--severity-threshold=critical`).
- **Why it exists:** closes the F24 blind spot — `pnpm audit` reads the npm/GHSA DB only, so Snyk-only advisories with **no CVE** (e.g. `SNYK-JS-ESBUILD-17750822`) are invisible to `security.yml`. The Snyk step is the only automated coverage for those on a repo cadence.
- **Secret:** `SNYK_TOKEN` arms the Snyk step; it skips cleanly (warning, still green) when unset. Output uploads as a 400-day artifact; findings are triaged manually into the security findings ledger. A failing run marks the cadence red so it can't silently rot. See `docs/tech/security-playbook.md` §quarterly scan.

### What is NOT in CI

- No staging deployment step.
- No CodeQL scanning.
- **Note:** Snyk scanning IS covered — as PR checks via the Snyk GitHub App (not a workflow file in this repo) plus the quarterly `security-scan-quarterly.yml` step above. It is simply not a `.github/workflows/` file, which is why it does not appear in the catalog.

### Scheduled jobs — every cadence in one place

Recurring jobs run without human action, across two systems (Vercel cron + GitHub Actions). This table is the single source of truth for "what runs on a timer and why"; the per-workflow detail is above and (for the Vercel cron) in §2.

| Job                         | Cadence   | Cron                                                     | System                                            | What / why                                                                                                                                                                                                                                                                                                                      | Fails how                                                                                                                                                                                                                                                                                                                      |
| --------------------------- | --------- | -------------------------------------------------------- | ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Retention job**           | Daily     | `0 3 * * *` (03:00 UTC)                                  | Vercel cron → `/api/cron/retention`, daily        | Six purges: `audit_logs` past 90 days (`AUDIT_LOG_RETENTION_DAYS`), email delivery rows past 3 years, their orphans (none if over 25: the brake), stored error text, expired deletion links and idempotency rows (P14, `5.863`). Bearer-authed against `CRON_SECRET`; inert (503) until set.                                    | Counts in the response; a failed purge or a tripped brake answers 500 and logs an error (Sentry); the others still run.                                                                                                                                                                                                        |
| **Practice past rates**     | Daily     | `15 23 * * *` (23:15 UTC)                                | Vercel cron → `/api/cron/rate-history` (Practice) | Saves the day's rates of Sky, Aave and Compound, from DeFiLlama and from their contracts, in Practice's own database; keeps 731 days (`5.1135`). Bearer-authed against `CRON_SECRET`; inert (503) without it. `RATE-SOURCE-1` fails the next morning when the last run saved no contract rate, and a day later for DeFiLlama's. |
| **Practice rate sources**   | Daily     | `41 5 * * *` (05:41 UTC)                                 | GitHub `practice-rate-sources.yml`                | Reads the free addresses Practice takes its rates from and compares them with the protocols' own contracts. DeFiLlama says two of them will close.                                                                                                                                                                              | Red run + email to the owner; one public server down only warns.                                                                                                                                                                                                                                                               |
| **Market source check**     | Daily     | `37 10 * * *` (10:37 UTC)                                | GitHub `market-source-check.yml`                  | Temporary: which free sources answer GitHub's servers, before the catalogue's monthly job is built (`5.1147`). Red only when none answers.                                                                                                                                                                                      |
| **Security audit**          | Weekly    | `0 0 * * 1` (Mon 00:00 UTC)                              | GitHub `security.yml`                             | gitleaks + `pnpm audit` (critical). Catches vulnerabilities in already-merged deps that generate no commit.                                                                                                                                                                                                                     | Slack alert + red run on a real production finding; npm-endpoint outage warns only. A critical in development tools: Slack message and warning, never a red run.                                                                                                                                                               |
| **Market refresh**          | Weekly    | `7 2 * * 2` (Tue 02:07 UTC; retry `7 2 * * 3`)           | GitHub `market-refresh-weekly.yml`                | Regenerates `/market` regime data + editorial copy; opens a review PR (never pushes). Keeps the publicly-indexed weekly-cadence page honest without a manual chore.                                                                                                                                                             | Red run on pipeline/gate failure; 14-day staleness gate is the backstop.                                                                                                                                                                                                                                                       |
| **Market refresh watchdog** | Weekly    | `0 22 * * 2` (Tue 22:00 UTC)                             | GitHub `market-refresh-watchdog.yml`              | Asserts a Market Refresh run was CREATED since Tuesday 00:00 UTC. Read-only (`actions: read`); never touches data or opens a PR. Exists because the 2026-08-31 run started 7h19m late and nothing would have noticed either way (PENDING_ALL 5.151). Checked late in the day so an ordinary delay is not mistaken for a miss.   | Red run = no refresh was created this cycle, or the check itself failed; the runs it ignored and the remedy are printed in the error (`gh workflow run market-refresh-weekly.yml --ref main`). Known limits: a manual dispatch since Tuesday 00:00 also satisfies it, and the watchdog is itself a schedule GitHub could drop. |
| **Deep security scan**      | Quarterly | `0 6 1 1,4,7,10 *` (day 1 of Jan/Apr/Jul/Oct, 06:00 UTC) | GitHub `security-scan-quarterly.yml`              | Live recon + Snyk full-project test. Closes the no-CVE advisory blind spot (F24) that `pnpm audit` can't see.                                                                                                                                                                                                                   | Red run marks the cadence so it can't rot silently; artifact retained 400 days.                                                                                                                                                                                                                                                |

**Cross-references:** enforcement view in `docs/tech/engineering-gates.md` (Security & Performance rows); runtime-monitoring procedures in `docs/tech/MONITORING_OPS.md`; secret arming/verification in `docs/monitoring/INFRASTRUCTURE_GUIDE.md`.

## 9. Security — Middleware

The Next.js middleware (`apps/web/middleware.ts`) runs on every non-static request and provides:

- **CSP nonce:** base64 of 16 random bytes per request via Web Crypto (`crypto.getRandomValues` + `btoa`) — Edge Runtime has no `node:crypto`. Scripts require `nonce-<24-char-base64>` — no `unsafe-inline` in production. See `docs/tech/security.md` §2 for the full rationale.
- **Request ID:** Unique `x-request-id` header per request.
- **Locale detection:** Cookie > Accept-Language > default (`en`). Redirects bare paths to locale-prefixed paths.
- **Fail-open:** On middleware error, the request passes through without CSP rather than returning 500.

**Not in middleware (per-route concerns):** PII encryption (AES-256-GCM) lives in `apps/web/src/lib/security/encryption.ts` and is invoked by API route handlers that touch persisted PII (waitlist signup, email preferences). CSRF Origin validation lives in `apps/web/src/lib/security/csrf.ts` and is applied via `applyCsrf()` from `routeHelpers.ts` on mutation endpoints. `CSRF_ADDITIONAL_ORIGINS` configures the allowed-origin list consumed by that helper.

## 10. Environment Variables

Documented in `apps/web/.env.example` (~120 variables across these categories):

| Category      | Examples                                                                                                                                                       |
| ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Application   | `NEXT_PUBLIC_APP_URL`, `NODE_ENV`                                                                                                                              |
| Database      | `DATABASE_URL`                                                                                                                                                 |
| Email         | `RESEND_API_KEY`, `EMAIL_FROM_ADDRESS`                                                                                                                         |
| Cal.com       | `NEXT_PUBLIC_CAL_LINK`, `NEXT_PUBLIC_CAL_EMBED_SCRIPT`                                                                                                         |
| Waitlist      | `FOUNDING_MEMBER_CAP`, `INTERNAL_API_KEY`                                                                                                                      |
| Cron          | `CRON_SECRET` (Bearer-auths the daily Vercel crons: `/api/cron/retention` on the website, `/api/cron/rate-history` in Practice; a different value per project) |
| Analytics     | `NEXT_PUBLIC_GA_ID`, `NEXT_PUBLIC_SENTRY_DSN`, `NEXT_PUBLIC_POSTHOG_KEY`                                                                                       |
| Security      | `ENCRYPTION_KEY`, `HMAC_KEY`, `CSRF_ADDITIONAL_ORIGINS`                                                                                                        |
| Rate limiting | `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`                                                                                                           |
| Feature flags | `NEXT_PUBLIC_ENABLE_BOOKING`, `NEXT_PUBLIC_ENABLE_REFERRALS`                                                                                                   |
| Brand / SEO   | `NEXT_PUBLIC_BRAND_NAME`, `NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION`                                                                                               |

Secret rotation policy: 90-day cycle for `ENCRYPTION_KEY`, `HMAC_KEY`, `RESEND_API_KEY`, `INTERNAL_API_KEY`, `UPSTASH_REDIS_REST_TOKEN`, `CRON_SECRET`.

## 11. Node.js & Runtime

- **Required:** Node.js >= 22.0.0, pnpm >= 8.0.0 (enforced in root `package.json` `engines`).
- **CI:** Node.js **24** (set in both workflow files; bumped 20 → 24, audit/2026-05-08, to match Vercel's current default per the 2026-02-27 platform update).
- **Vercel:** Node.js 24.x in dashboard — **matches CI.** Earlier note about a 20.x mismatch is stale: per the 2026-02-27 Vercel platform update, Node 24 LTS is the default; CI was bumped to align (Vercel runtime + CI both on Node 24).
- **`engines` field:** pins `>= 22.0.0` (founder decision 2026-07-10, prompted by verification finding V-1: a script imported the Node-22-only `fs.globSync` while the floor still claimed 20, a crash on any Node the repo nominally supported but nobody ran). Every real environment satisfies it: local dev 22.x, CI + Vercel 24.x.
- **Next.js runtime:** `nodejs` (not Edge) for server functions. `NEXT_RUNTIME` is set by the framework per execution context (`nodejs` / `edge`) — it is read, not configured; `instrumentation.ts` switches on it to load the matching Sentry config. Middleware (`apps/web/middleware.ts`) runs in the Edge Runtime regardless of this setting — see `docs/tech/security.md` §2 for the Edge-Runtime constraints on CSP nonce generation.

## 12. Build Configuration — Turborepo

Defined in `turbo.json`. All tasks depend on upstream workspace builds (`^build`):

| Task         | Cache | Outputs                    | Notes                           |
| ------------ | ----- | -------------------------- | ------------------------------- |
| `build`      | Yes   | `.next/**`, `dist/**`      | Env vars declared for cache key |
| `dev`        | No    | —                          | Persistent (watch mode)         |
| `lint`       | Yes   | —                          | Depends on package builds       |
| `type-check` | Yes   | —                          | Depends on package builds       |
| `test`       | Yes   | `coverage/**`              | Depends on package builds       |
| `lighthouse` | Yes   | `lighthouse-reports/**`    | Depends on build                |
| `pa11y`      | Yes   | `accessibility-reports/**` | Depends on build                |
