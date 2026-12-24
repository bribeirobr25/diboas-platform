# AGENTS.md — diBoaS platform

For every AI agent working in this repository (Claude Code, Codex, GPT Work and others).

## Start here

- **This repository is public.** Never commit secrets, local file paths, private document
  content or database structure, and never print them in CI output.
- **Private docs are not here.** The register, decisions, domain docs and lane records live in the
  private repository `diboas-docs`, checked out beside this one. Read its `BRAIN.md` first: it is
  the map, and it holds the rules every agent follows. A path such as `docs/audit/X` in a record
  means `audit/X` in `diboas-docs`; only `docs/tech/`, `docs/integrations/` and `docs/testing/`
  live here. Update both checkouts on `main` first: a stale checkout, or one left on a branch,
  reads an old register without saying so.
- **Project bootstrap:** `CLAUDE.md` (stack, commands, conventions, the three compliance
  covenants, STOP conditions).

## Who changes what

- **Only Claude Code changes code unless an expressly effective, scoped Founder exception
  applies.** This includes tests, fixtures, scripts and audit tools, even in disposable copies.
  Verify the applicable decision and effective activation record via the private Brain before
  using a standing exception; a narrow direct Founder exception requires its own recorded,
  explicit campaign authorization instead. A proposal, a partial integration, a role title or repository access is
  not authority. If effective authority is missing, unverified or conflicting, keep the restrictive
  default. Other agents analyse, verify and report.
  - A named additional Practice developer may change operative code only within an explicitly
    authorized assignment after effective eligibility and accepted knowledge, operational and
    assignment qualification. One implementation owner per batch; existing Claude Code
    assignments and other lanes remain unchanged. The Founder merges that developer's PRs.
  - Separately effective independent Practice experiment authority requires a named, approved
    campaign, disposable synthetic instruments outside operative repositories and CI, and
    documented non-author design/instrument acceptance before execution. Actual application
    mutation additionally requires specifically authorized isolation, qualified runtime and owner
    acknowledgement. No operative writes, production access, credential exposure, spend,
    self-review or delivery permission. A narrow direct Founder exception covers only its
    expressly authorized campaign. Findings are evidence, not implementation instructions.
- **The founder merges**, with these exceptions, all recorded in private docs. (1) Dependabot's pull
  requests, which Claude Code reviews, tests and merges when safe
  (`DR-2026-11-11-dependabot-merge-delegated`); a fix that goes beyond Dependabot's own change, or a
  Dependabot PR that carries another author's commit, is no longer Dependabot's and needs a PR record.
  (2) Three delegations, each limited to the work its record lists and ending when that work is
  done: webapp (`DR-2026-11-20-lane-1-9-merge-delegation`), market
  (`DR-2026-11-25-market-lane-merge-delegation`) and the founder's Learn and Money Tools list
  (`DR-2026-12-24-learn-lane-build-and-publish-go`); Claude Code merges such a PR only after the founder's
  process, the record's pre-merge checks and fresh green CI. Agents may branch, commit, push and open
  pull requests; nothing outside these exceptions merges without the founder, and production data,
  settings, new vendors or keys, unruled Legal/Brand/Product questions and I-2, I-8/Real stay the
  founder's in every case, with one named exception for production data: the market lane's store
  PRs to the private market data store, merged within that lane's delegation after the full process
  and green checks (`DR-2026-12-15-market-founder-answers`); the store repository runs no CI, so for
  a store PR "green checks" means the evidence list pasted in its body
  (`DR-2026-12-17-market-founder-answers` § Question 3).
- Agent-to-agent notes go in the private `diboas-docs` repository (`cc-sync/`, `gpt-sync/`), never
  in this one.
