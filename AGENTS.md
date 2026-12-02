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

- **Only Claude Code changes code**, including tests, fixtures, scripts and audit tools, even in
  a disposable copy. Other agents analyse, verify and report; they describe the change they need
  and its acceptance criteria, and Claude Code builds it.
- **The founder merges**, with these exceptions, all recorded in private docs. (1) Dependabot's pull
  requests, which Claude Code reviews, tests and merges when safe
  (`DR-2026-11-11-dependabot-merge-delegated`); a fix that goes beyond Dependabot's own change, or a
  Dependabot PR that carries another author's commit, is no longer Dependabot's and needs a PR record.
  (2) Two lane delegations, each limited to the work its record lists and ending when that work is
  done: webapp (`DR-2026-11-20-lane-1-9-merge-delegation`) and market
  (`DR-2026-11-25-market-lane-merge-delegation`); Claude Code merges such a PR only after the founder's
  process, the record's pre-merge checks and fresh green CI. Agents may branch, commit, push and open
  pull requests; nothing outside these exceptions merges without the founder, and production data,
  settings, new vendors or keys, unruled Legal/Brand/Product questions and I-2, I-8/Real stay the
  founder's in every case.
- Agent-to-agent notes go in the private `diboas-docs` repository (`cc-sync/`, `gpt-sync/`), never
  in this one.
