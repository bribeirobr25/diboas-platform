# Architecture Decision Records (ADRs)

> **What this is.** The durable, revisitable record of **load-bearing architecture decisions** for the diBoaS
> platform — the choices that are expensive to reverse and that new work must not silently drift from. Each
> ADR states the context, the decision, the alternatives weighed, the consequences, and — critically — the
> **triggers that should make us reconsider it**, so a decision is _decided_, not _defaulted_, and stays
> honest over time.
>
> **This is not** the per-feature do-not-regress changelog (that is `implementation-notes.md`) nor the
> current-state stack/deploy reference (that is `infrastructure.md`). ADRs are the _why_, at the platform grain.
>
> **Conventions.**
>
> - Numbered `ADR-NNN`, newest concerns appended. Status: **Proposed · Accepted · Superseded (by ADR-NNN) ·
>   Revisit-due**. Never delete a superseded ADR — mark it and link forward (the reasoning is the value).
> - Each ADR carries a **Review cadence** and **Triggers to reconsider**. When a trigger fires, the ADR is
>   re-opened and either re-affirmed (with a dated note) or superseded.
> - Material ADRs are CTO-board-reviewable artifacts; a change of an Accepted ADR is a board/founder event.

---

## ADR-001 — Backend & runtime stack: polyglot-by-boundary

- **Status:** Accepted — 2026-08-17. **Amended 2026-11-10 by ADR-002:** the market data spine's collection is Node, not Python (the quant/analytics boundary is unchanged).
- **Review cadence:** annually, or when any Trigger below fires.
- **Deciders:** founder + CC (this analysis); CTO-board-reviewable.
- **Supersedes:** nothing (first ADR).

### Context

diBoaS is a web application whose full scope spans **fiat on/off-ramp, on-chain transactions, DeFi protocol
integration, a social/community layer, and monetization**. The question raised (2026-08-17): are we choosing
the backend stack correctly by leaning on **TypeScript/Node** (app + API) and **Python** (quant/analytics),
or should we adopt **Rust, Go, Ruby on Rails, Python-everywhere, or another stack** — for security,
performance, and long-term fit?

The timing is deliberate: the sandbox Phase-2 build is intentionally client-side, and the _real_ backend
(accounts, persistence, ramp orchestration, on-chain execution) is a separate, not-yet-built track — so this
is the moment to ratify the direction before it is poured.

### The reframe that drives the decision

There is no single "backend." There are **four layers, each with its own right answer**; conflating them is
what makes the question feel harder than it is:

| Layer                                  | Responsibility                                                                                                | Choice                                                                                            | Verdict  |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- | -------- |
| **Web app + API / orchestration**      | the UI, and the glue that calls everything (custody, ramp, RPCs, data providers, DB)                          | **TypeScript / Next.js / Node** (Vercel serverless today; dedicated services if/when needed)      | **Keep** |
| **Quant / analytics / simulation**     | Monte Carlo, backtests, anomaly/depeg detection, the market data spine (collection is Node since **ADR-002**) | **Python** (pandas/numpy/scipy/scikit-learn), behind a **TS API**                                 | **Keep** |
| **Custody / signing / key management** | the highest-security surface                                                                                  | **Turnkey (TEE) — bought, not built**                                                             | **Keep** |
| **On-chain execution + fiat ramp/KYC** | settlement, bridging, on/off-ramp                                                                             | **Solana/Arbitrum + Jupiter/CCTP + a ramp provider** — existing **audited** protocols + providers | **Keep** |

The security and correctness that matter most here come from **architecture, not language**: you _buy_ custody
from a TEE specialist, _delegate_ KYC to the ramp (no diBoaS KYC — the W-13 ruling), and _integrate audited_
DeFi protocols rather than writing your own. None of that gets safer by changing the app language.

### Decision

**Keep the polyglot-by-boundary stack.** Specifically:

- **TypeScript/Node for the app, API, and orchestration** — for velocity, shared types with the React
  frontend (one schema validated end-to-end), and the best ecosystem for the _actual_ work of this layer,
  which is **I/O-bound integration glue with money-correctness discipline** (not CPU-bound compute, not a
  low-latency matching engine — DeFi settles on-chain, in seconds, which no language speeds up).
- **Python for quant/analytics**, kept **behind a TS API** (the boundary already ruled; see the analytics
  contract-shape open item below).
- **Buy the security-critical pieces** (custody/signing → Turnkey; ramp/KYC → the ramp provider) and
  **integrate audited on-chain protocols** rather than writing custody or custom protocols.

### Alternatives considered (judged against _our_ workload, not in the abstract)

- **Rust** — genuinely better for memory-safety, raw performance, and _writing on-chain programs_ (Anchor).
  But diBoaS **integrates existing protocols; it does not write custom on-chain programs**, and the signing
  security one would reach to Rust to build is exactly what Turnkey already provides. For API glue it costs
  ~2–4× the dev time and a far smaller hiring pool. **Warranted only for a custom on-chain program** (a
  Phase-3+ "if"), and even then as one isolated crate, not a rewrite. → Trigger T1.
- **Go** — excellent concurrency, clean single-binary deploys, strong for a large independent microservice
  fleet. At this stage it buys little over Node for I/O work and **loses the shared-types advantage** with
  the TS frontend. A sound _per-service_ choice when a measured scale bottleneck demands it — not a _now_
  choice. → Trigger T2.
- **Ruby on Rails** — its sweet spot (server-rendered CRUD/admin) is already covered by Next.js; it is weaker
  at async integration work and adds a second language with no shared types. **Poorest fit** of the options
  for a 2026 React-frontend + heavy-integration + separate-quant-engine app.
- **Python everywhere** — right where it already is (quant), wrong as the whole app backend: weaker
  I/O-concurrency (GIL) than Node, bolt-on typing, and it would forfeit the TS-frontend unity. Keep it **at
  the quant boundary**.
- **Elixir / BEAM** (not raised, but the one worth keeping on the shelf) — exceptional for **real-time
  social/community at scale** (presence, live feeds, pub-sub, fault-tolerance). If the community layer
  becomes genuinely real-time-heavy, it is the strongest specialist option. Not now. → Trigger T3.

### Consequences

- **Kept:** development velocity and a unified TS surface while the product is still finding PMF; a small,
  well-understood operational footprint (serverless + a Python service + provider SDKs).
- **Obligations this decision creates:**
  - The **polyglot boundary must stay clean** — the TS↔Python contract is an **HTTP API** (per the analytics
    ruling), versioned and typed; Python is never imported into the Node runtime.
  - **Money-correctness discipline is load-bearing and must be _enforced_, not assumed** — TS will not stop
    float math on money. The mitigations are the existing architecture: `Decimal.js`, event-sourcing, the
    `reconcile()` conservation invariant, and the exhaustive-switch guard on the reducer. A language with
    native decimals or a stricter type system would _enforce_ rather than _rely on_ this — which is why
    Trigger T4 exists — but not enough to justify rewriting a money engine that is built and tested.
  - The security posture depends on the **buy/delegate/integrate** choices holding — if any of custody, ramp,
    or "audited protocols only" is ever revisited, this ADR's security rationale must be re-examined.

### Triggers to reconsider (the revisit mechanism)

Re-open this ADR when any of these fires — each names the _specific_ layer, not the whole stack:

- **T1 — custom on-chain program.** If diBoaS ever writes its own Solana/EVM program: **Rust/Anchor** (or
  Solidity) for that program only — the client stays TS.
- **T2 — a measured service bottleneck.** If a specific service (market-data ingestion, real-time
  social/notification fanout, or on-chain transaction orchestration) hits a _measured_ throughput/latency
  wall that Node can't meet economically: evaluate **Go/Rust** for **that one polyglot microservice** behind
  the same API — not a stack change.
- **T3 — real-time social at scale.** If the community layer becomes presence/live-feed/chat-heavy: evaluate
  **Elixir/BEAM (Phoenix)** for that service.
- **T4 — money-correctness incident.** If a production defect is traced to language dynamism in the ledger/
  money path (a decimal/rounding/exhaustiveness class the guards didn't catch): evaluate a stricter core
  (native-decimal language or a typed money kernel) for the ledger _only_.
- **T5 — the analytics contract shape.** _Dormant since 2026-11-11: no diBoaS Analytics product is planned (the founder: none "for now", `DR-2026-11-11-market-cleanup-decisions` item 13); reopen only if one is._ The **Node/TS-vs-Python** boundary for analytics is _stack-verified_
  (Python engines behind a TS API) but the **contract shape is not** — `diboas-analytics/LEDGER.md` (that
  repo's source-of-truth, flagging a 2026-08-12 docs-vs-code disagreement) and doc-07 are unread. Settle this
  at the R1.1 seam; start there, not at the recommendation.

### Where the real risk lives (and it is language-agnostic)

The architecture attention a crypto-fintech actually needs is **the reliability of the async money flows** —
idempotency, provider-webhook dedup (the `provider_events` inbox), retries/circuit-breakers, the `reconcile()`
invariant on every money-touching event, and the write-authority model (the D-q/D-l/D-m work in the sandbox
architecture map). None of that is improved by a language switch; all of it must be built regardless.

### References

- Provider stack + FC rulings (Turnkey/ramp/Jupiter/CCTP, Solana-hub + Arbitrum): `docs/sandbox-app/SANDBOX_ARCHITECTURE_AND_FLOWS.md` _(⚠ NOT REACHABLE — see `5.458`)_.
- Current deployed stack (as-built): `docs/tech/infrastructure.md`.
- Money-math model + guards: `docs/tech/financial-calculations.md`; the event-sourced ledger in `packages/banking`.
- Analytics boundary (contract-shape item T5, dormant since 2026-11-11): `diboas-analytics/LEDGER.md` + doc-07; the Phase-2 sequence's analytics note.

---

## ADR-002 — The market data store: a private repository of checked daily files, collected by Node in the platform's Actions

- **Status:** Accepted — 2026-11-10 (founder, program decision B-14, `decisions/DR-2026-11-10-market-program-plan-approval.md` in the private docs repository; the store's rules are the founder decisions of 2026-11-04).
- **Review cadence:** annually, or when any Trigger below fires.
- **Deciders:** founder + CC (market lane).
- **Supersedes:** nothing; it **deviates from ADR-001** for the market data spine (see Consequences).

### Context

The website's market figures (the `/market` score and the Money Tools' history) came from several live fetches at build or run time, each with its own checks and none stored. A provider that changed, revised or failed silently changed what the site published, and nothing could be re-checked later. The founder ruled on 2026-11-04 that all market data lives in one private store, collected daily, checked against a second source wherever one exists, and kept append-only.

### Decision

- **The store is a private repository** (`diboas-analytics`, folder `market/`): daily values per series, the raw responses exactly as received (with their sha256), every cross-source check report, reviewed exceptions and records, and derived weekly/monthly files built from the stored days.
- **The collector is Node**, in the platform repository (`apps/web/scripts/market-data/`), run by the platform's GitHub Actions on Saturday's schedule (`market-data-collect.yml`) and, since plan MP-3b, as the weekly refresh's Tuesday **top-up** (the same workflow through `workflow_call`, in its own job, only on the schedule from `main`). It writes the store with a token scoped to that repository only, sent as a request header (`git-auth.sh`): never in a URL or in the clone's `.git/config`, and the clone is deleted at the end of the job. Before each commit a commit guard refuses deletions, renames, removed lines (except in `derived/**`, rebuilt each run, and the daily files of revisable series, whose changes are logged) and any path outside `market/`, and refuses collection changes to the reviewed files (`checks/accepted-exceptions.json`, `checks/reviews/`).
- **The website's interface is committed files.** `publish.mjs` writes the Money Tools' series from the store into the platform repository, recording the store commit (`store-manifest.json`); the drift check `PUBLISH-1` rebuilds the series from the store at that commit and compares them (it runs on every PR; it becomes a guarantee once it is a required check, decision B-8, and the gate stays PARTIAL until then). The website never reads the store at request time. The `/market` score moves to the store through one reader (`apps/web/scripts/market-refresh/lib/store-inputs.mjs`, plan MP-3a) in plan MP-4.
- **One source list** for the score (`apps/web/scripts/market-refresh/lib/source-registry.mjs`, gate `SRC-REG-1`) links each score source to its store series.

### Alternatives considered

- **Python for the market data spine** (ADR-001's stated choice for quant/analytics): rejected for the collector because the work is I/O-bound collection, parsing and checking, the consumers (the weekly pipeline, the publisher, the tests) are already Node in this repository, and one language for the pipeline keeps one set of parsers, checks and tests. Quant analysis (the score's maths, research) is unaffected.
- **A hosted database** (Neon/Postgres) as the store: rejected for now. Files in git give an append-only history, a reviewable diff for every change, and pinning by commit, at no cost; a database would need its own audit trail to match that.
- **Live fetches with caching** (the previous model): rejected; it cannot re-check or reproduce a past figure.

### Consequences

- Every published market figure is reproducible from a store commit, and every stored day carries the check that let it in (since plan MP-2, also the days that passed only through a range rule).
- **Deviation from ADR-001**, stated: the market data spine is Node, not Python. ADR-001's Python boundary still applies to quant/analytics beyond collection.
- Costs: the store grows with raw responses (gzipped); a collection can be blocked by a failing check, and then its series keeps its last good data until a person reviews it.
- **The trust boundary, stated (MP-3b review):** "append-only" is enforced by the collection workflow, not by GitHub. The store's plan offers no branch protection, so the commit guard runs inside the same workflow, and anyone holding the writer token, or able to run a modified workflow that receives it, could rewrite history. The token is a repository secret, available to a workflow on any branch a collaborator pushes; the workflow itself refuses to write the store's `main` from any branch but `main`. `derived/**` is rebuilt in full each run, and the daily files of revisable series (M2, HICP) may change lines, logged in `revisions.jsonl`. _(Note 2026-12-17: the founder's ruling of 2026-12-15 adds the ECB's four MIR bank rates, accepted only inside the six newest stored months and when a check agreed; the commit guard re-checks the window, not the agreement, from the file; register `5.1118`. The decision is unchanged.)_ **Owed:** move the writer token into a GitHub Environment limited to `main` (a repository setting the founder changes; register row in the private docs).

### Triggers to reconsider

- The store's size makes clone or sparse checkout slow for the weekly run (minutes, not seconds).
- A consumer needs the data at request time, or at a frequency above daily.
- Quant work needs the store's history in Python at scale (then a Python reader, not a second collector).
- A provider's terms require keeping data out of git.

### References

- The store's rules: `market/README.md` in `diboas-analytics`; DATA-STORE-1 and PUBLISH-1 in `docs/tech/engineering-gates.md`; `docs/tech/implementation-notes.md` § Market data store.

---

## ADR-003 — Command decisions in the application layer: the Practice ledger's rules as pure functions

- **Status:** Accepted — 2026-11-24 (plan P12 v4 merged; decisions `DR-2026-11-18-p12-s1a-decisions` with its 2026-11-21 amendment, in the private docs repository; register `5.1008`).
- **Review cadence:** at S2b (the server ledger), or when any Trigger below fires.
- **Deciders:** CC (webapp lane, under the founder's delegation) · the founder (approved by merging the plan).
- **Supersedes:** nothing.

### Context

Each Practice ledger command (`apps/sandbox/src/lib/ledger/{journey,rules,credits,simEvents}.ts`) reads the live state, decides, and writes (append, persist, notify, side stores) in one function, so its rule can run only in the browser. Accounts need a server route that applies exactly the same rules to a stored history (S2b); written twice, the two would drift.

### Decision

- **Every command splits into a pure decision and a thin adapter.** `decideX(intent, env, ctx)` returns the events to append, the effects to run, the result and an outcome; the adapter keeps today's name and signature, supplies `ctx` (a lazy state reader, new ids, the clock, called where today's code calls them) and does the writing. No caller changes.
- **Home: `apps/sandbox/src/lib/ledger/decide/`**, inside the application layer. `decide/` holds each command's **preconditions and composition**; **computation rules stay in `packages/*`** (`@diboas/banking`, `@diboas/investing`, `@diboas/defi`). The fee helpers in `decide/fees.ts` are the one provisional exception (they may move to `packages/banking` with the migration plan).
- **Purity is a gate, not a convention** (`LEDGER-DECIDE-1`, added with S1a's PR-2): no clock, storage, network, randomness or writer import in `decide/`; the domain packages reached only through an allow-list of named imports.
- **Behaviour is proven unchanged, not assumed** (`LEDGER-CHAR-1`, PR-1): every command's exact behaviour is recorded on today's code before any source moves, and a CI job compares the old and new code's output directly.

### Alternatives considered

- **A new package for the decisions:** rejected for now. It would drag `advancePlanner`, `weeklyCycle` and `growthConstants` with it, and S2b's routes live in the same Next app.
- **Rewriting the commands server-side when accounts arrive:** rejected; it is exactly the build-twice drift this prevents.
- **A command bus or framework:** rejected; plain functions and a `ctx` seam are enough, and add no layer (ARCHITECTURE §1: no new layers).

### Consequences

- The browser today and the server later apply one rule set; S1b (stricter rules) and S1c (the command contract) edit one place.
- The behaviour lock (`LEDGER-CHAR-1`) is heavy by design: about 385 recorded cases, and tens of MB of expected-output files. A case changes only by name (a register id, plan P12b).

### Triggers to reconsider

- S2b needs the decisions outside `apps/sandbox` (then a package, with its own purity gate).
- A second app needs the same rules.
- The migration plan moves the fee helpers to `packages/banking`.

### References

- Plan P12 (`audit/WEBAPP_PLANS_2026-11-04/P12_S1A_COMMAND_SPLIT.md`, private docs); gate `LEDGER-CHAR-1` in `docs/tech/engineering-gates.md` and `LEDGER-DECIDE-1`.
