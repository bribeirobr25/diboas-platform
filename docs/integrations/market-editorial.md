# Adelaide Market — Editorial Handoff Guide

> **Scope:** The editorial JSON-update workflow for `/market` only (cadence, per-field rules, PR flow). Host-side integration wiring: `apps/web/src/lib/analytics-sdk/` and `docs/tech/iter5-sdk-migration-map.md` (the local pointer `docs/integrations/diboas-analytics.md` _(⚠ NOT REACHABLE — deleted local-only 2026-10-29)_). The analytics product spec and drift log (`docs/mvp/`) were deleted on the founder's confirmation and are not reachable here (`5.471`, `5.519`). Do not duplicate either here.

> **Audience:** the editorial owner of `/market` (Adelaide Market). The macro analyst, content owner, or designated curator who keeps the regime score, signal states, and commentary fresh.
> **Goal:** ship a regime-score / signals / commentary update in under 30 minutes, end-to-end, without engineering hand-holding.
> **Weekly review checklist additions (2026-08-19):** (1) **The analyst memo (`summary.detailed`) and `key_supportive_factors`/`key_headwinds` are the LAST hand-editorial fields — the pipeline never regenerates them.** Every weekly review updates their cycle-dependent clauses, ESPECIALLY for any signal whose STATE changed this cycle (the 2026-08-17 lesson: the first hands-free cycle carried a stale "ETF unavailable" memo clause against a scored 2/2 group; 5.99 tracks template-generating these clauses). (1b) **A drifted memo no longer blocks the PR (2026-08-31, 5.151).** The memo gate used to sit in the bot's pre-flight, so a cycle whose figures had moved killed the job and opened **nothing**. Now the PR always opens when the DATA is sound; if the memo is stale it arrives titled **"MEMO REWRITE REQUIRED"**, labelled `memo-rewrite-required`, with the orphaned figures quoted in the body — and its CI is red until a human updates the four editorial fields ×4 locales on the branch. Red CI on that PR is the gate working, not a flake. (2) **Unreviewed-weekly-PR policy = AUTO-HOLD (founder-ratified 2026-08-19; it was "Unreviewed-Monday" before the run moved to Tuesday):** if no one reviews/merges the bot PR, it simply waits — the page keeps serving the last cycle with visible dates and an honestly aging freshness panel (14-day staleness gate backstops). No auto-publish. This is the chosen policy, not an accident.
> **⭐ MERGE THE WEEKLY PR BY WEDNESDAY (the run is on Tuesday since plan MP-3b, 2026-11-10; it was "before the next Monday") — BUT AN UNMERGED WEEK IS NO LONGER LOST (C1a, 2026-10-28, `5.632`).**
> If the previous refresh PR is still open, the next run **carries** it: it starts from `main`, lays that
> PR's data (and your memo edits, which live in `regime.json`) on top, adds its own week, and updates the
> same PR. The PR body then has a section **"This PR carries an unmerged week"** naming the carried run days
> and ETF weeks; the memo still describes the earlier week, so rewrite it for the latest one before merging.
> The run **refuses**, naming why and what to do in the log, when carrying would lose or misstate
> something: the PR branch holds a non-data change (move it to its own PR); `main` changed a data file the
> PR also changes (update the PR branch from `main`); a ledger on the branch is not a clean append (fix it
> on the branch, see "LEDGER CHECK FAILED"); more than one refresh PR is open (merge the older one); the run
> did not start from `main`; or the branch moved during the run (run again). A refusal keeps that week's
> ETF collection as the run artifact. If you recover from that artifact, append only the new week's row to
> the PR branch's ledger: the artifact holds `main`'s ledger, not the PR's. **Never close an open refresh PR
> unmerged to get past a refusal**: that throws away its week. _(SUPERSEDED 2026-10-28: "The workflow now
> refuses to run while a refresh PR is still open (its first step) … rewrite that PR's memo if required,
> merge it, then re-run" — the 2026-09-29 `5.464` rule.)_ The PR body now lists **every** stale memo
> figure plus any "latest spot-ETF week" finding (`5.467`/`5.469`); fix them all in four locales, not only the
> first. If the body has an ETF-01 collection section, read its title and note (the same text as the run's log
> annotation). _"ETF-01 collection did not record a complete snapshot this week"_ is used only when that is
> established: an incomplete pull refused and kept as evidence (that week can still be collected), or a week
> already recorded as incomplete (preserved, not collected again). _"ETF-01 collection step ended with an
> error"_ means the run did not establish whether the week was recorded. No note promises anything about later
> scoring. A week recorded before a later failure in the same
> step gets no section, only a log notice. **If the PR's `quality` check fails on the `5.1054` tests of
> `genius-stablecoin-wall`, reword the `/market` sentence it names, never the test (§6). If it fails on anything
> OTHER than those or `memoFigureReconciliation`**
> (2026-10-06, `5.478`): a test that reads the monthly series the pipeline writes is pinning a moving value.
> It is declared in `releaseGateBoundary.test.ts#PIPELINE_DATA_READERS`; fix the test to assert a rule or a
> value derived from the same series (never widen a band), and confirm with
> `pnpm market:simulate-next-week` scenario D.
>
> **⭐ THE MEMO DERIVATION RULE (2026-09-12 — added after it was broken, by me).** When you rewrite the
> four editorial fields, **derive every claim from `computed.json` and `run-archive.jsonl` — never from
> the previous cycle's memo prose.** Read the previous memo only to avoid repeating its phrasing, never
> to carry its facts.
>
> This is not a style preference. On 2026-09-12 I rewrote the memo against the engine, correctly, for
> every figure — and then wrote that the US 10-year _"firmed slightly rather than easing"_ because the
> previous cycle's memo said _"yields firmed to 4.74%"_ and I carried the verb. The archive says the
> opposite: 08-31 close **4.74** / trend **4.5294**; 09-07 close **4.73** / trend **4.5485**. The yield
> **eased**, its trend **rose**, and the gap **narrowed** from +0.21 to +0.18. Wrong in four languages,
> live, on a page whose identity is accuracy.
>
> **`memoFigureReconciliation` cannot save you here, by design.** It proves every numeral is one the
> engine published at the precision quoted — `4.73` and `4.55` both were. Its own docstring says it
> _"cannot prove a number is used in the RIGHT sentence"_. **Direction, tense and comparison are
> outside every automated gate we have.** They are checked by you, against the archive, or not at all.
>
> Practical form: for each claim of movement, open the last two `run_at` entries in
> `run-archive.jsonl`, compare the signal's `values`, and let the sign of the change choose the verb.
> The current side is already on disk in `computed.json` — the bot's run wrote it. **Do not run
> `run.mjs` to "check the current numbers":** it fetches, rewrites `computed.json` and appends a run
> day to the ledger, which is a publication act, not a read (5.313). If you want a live recomputation,
> `node apps/web/scripts/data-fetchers/compute-regime.mjs` WITHOUT `--archive` is the read-only one.
> Since 2026-10-18 it runs the same quality checks as the pipeline (shape, outliers, recency) before
> it scores, so it refuses the same data the pipeline would refuse: a failed check is an answer about
> the data, not a broken tool. It used to score whatever it fetched.

> **Last updated:** 2026-09-12 (the memo derivation rule above — added after I broke it; see also 5.313 on why a "quick check" must not be `run.mjs`). Prior: 2026-08-13 (M3 note: the SAME weekly data files now feed THREE surfaces — the /market umbrella, /market/bitcoin, and /market/backdrop; the editorial workflow below is UNCHANGED — one run, one PR, three pages). Prior: 2026-08-11 (B1–B4: cycle-scoped `_cycle` overrides, `mixedBackdropOnly` REL variant, AUTO-GENERATED `data_status` panel, weekly-PR format gate + full CI via PAT). Prior: 2026-07-12 (P2/P3 automation) · 2026-05-14 (iteration 3).

---

## 1. What this doc is for (and what it isn't)

**It covers:** weekly / daily editorial updates to the live data shown on `/market`. Editing JSON, opening a PR, getting it merged, and confirming the change is live.

**It does NOT cover:**

- Adding new fields, new endpoints, or new signal types. Those are engineering changes (the SDK contract). Request them via the standard product channel.
- Anything inside `apps/web/src/` (engineering-owned code).
- The other `docs/integrations/diboas-analytics.md` file (deleted local-only 2026-10-29) — that one covers the analytics-platform integration itself, not the editorial workflow on this host.

If the answer to your question isn't in this doc, escalate to engineering.

---

## 2. Directory layout

All editorially-owned data lives under one path:

```
apps/web/data/market/shared/
  regime.json                 # Current regime score + label + summary + signal groups
  historical.json             # since-inception weekly series of past regime scores (one point per real run)
  signals.json                # Detailed per-signal data (used by the expandable cards)
  data-status.json            # Per-upstream-source freshness pills (CoinGecko, FRED:M2SL, etc.)
  methodology.json            # Canonical methodology metadata (version, bands; no URL since 2026-11-11)
  product-disclaimer.json     # Educational-framing disclaimer text (legal-driven; rare edits)
```

**State-grammar copy (`/market/backdrop`, 2026-08-24).** The backdrop lead is NOT `groups[].summary` (that one keeps its "(N of M points)" for the scored Bitcoin view). It is generated separately into `groups[macro_environment].state_view` from `apps/web/scripts/market-refresh/templates/state-beats.json`. **The beats report CHANGE, not level:** each condition selects a `moved*` or `hold*` variant by comparing its state to the PREVIOUS RUN DAY in `run-archive.jsonl`, and falls back to `hold` when there is no prior run. Never rewrite a beat to describe a level ("the dollar has slipped below its trend") — it would imply a recency the data does not have, every week. Never add a duration ("for six weeks"): the archive starts 2026-07-11, so any duration is a floor. Editorial overrides work here too, keyed `stateView.lead.<locale>` / `stateView.depth.<locale>`, and `stateView.read.<signal id>.<locale>` for the sentence in a condition row (since 5.1133 a `signal.<id>.<locale>` override corrects the Bitcoin card only).

**Reproducible compute helper:** `apps/web/scripts/data-fetchers/compute-regime.mjs` is the engineering-owned, doc-02-conformant compute path for the 11-signal registry. It pulls the underlying data (FRED, Yahoo, in-repo BTC monthlies), applies the strict-Friday weekly resampling convention (locked — never use intra-week values as "the latest weekly close"), enforces the §5.1 confirmed-candle rule on BTC monthly signals, and prints per-signal state + group totals + score. Run it before every refresh and copy the resulting state/points into `regime.json` + `signals.json`. ETF-01 is now auto-derived by the P4 pipeline from the Polygon shares-outstanding ledger (`apps/web/scripts/market-refresh/lib/etf-flows.mjs`), NOT a manual feed — it warms up over 5 weekly snapshots and stays UNAVAILABLE (not weak) until then. **Since 2026-10-19 ETF-01 is suspended** (UNAVAILABLE, 0 points) until an explicit founder decision; see §8 "ETF-01 suspension". **Preferred path: run the full pipeline `apps/web/scripts/market-refresh/run.mjs` + `generate.mjs`, not this CLI-copy step** — the CLI remains for a quick manual score check only, and since 2026-10-18 it applies the pipeline's quality checks first and refuses data that fails them.

### What each file drives on the rendered page

| File                                                    | UI element it powers on `/market`                                                                                                                                                                                                                                           |
| ------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `regime.json`                                           | Big "10 / 14" score badge, "Constructive" / "High confidence" pills, detailed summary paragraph, the 4 signal-group cards (BTC Structure / Macro Environment / Institutional Demand / Relative Strength).                                                                   |
| `historical.json`                                       | The "Score over time" line chart.                                                                                                                                                                                                                                           |
| `signals.json`                                          | The per-card sub-signal list that appears when a user clicks "Show signals" on a card (BTC vs. long-term MA, etc.).                                                                                                                                                         |
| `signals.json` → `groups[macro_environment].state_view` | **`/market/backdrop` only** (added 2026-08-24): the state-grammar `lead` (points-free opening + one beat per condition) and `depth` (the numbers, behind a toggle). GENERATED from `templates/state-beats.json`; `--check` rejects a hand-edit. The scored views ignore it. |
| `data-status.json`                                      | The "Data sources" pill row (CoinGecko · FRESH, FRED:M2SL · DELAYED, etc.).                                                                                                                                                                                                 |
| `methodology.json`                                      | The scale metadata (max score, score-band ranges); no link since 2026-11-11.                                                                                                                                                                                                |
| `product-disclaimer.json`                               | The educational disclaimer, after the "All data comes from diBoaS Analytics." note and above the host's regulatory disclaimer.                                                                                                                                              |

### Intentional divergence from `apps/web/src/lib/analytics-sdk/fixtures/` (L5 round-3)

The iter-2 fixtures at `apps/web/src/lib/analytics-sdk/fixtures/` (including `regime-constructive.json`) are **engineering-owned** Storybook + drift-test reference data. They started byte-identical to your editorial copies on day 1 and will intentionally diverge as you update the live copy.

**You should NOT edit anything inside `apps/web/src/`** to "keep parity" with your editorial changes. That directory is engineering's, serves a different purpose (testing component shape), and editing it bypasses the CODEOWNERS review chain. The two-location split is intentional per the iter-3 plan §6.3.

---

## 3. Editorial cadence guidance

| File                      | Cadence                                     | Trigger                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| ------------------------- | ------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `regime.json`             | Weekly (or as the macro environment shifts) | The **Tuesday** refresh run writes it and opens the weekly PR (moved from Monday by plan MP-3b, founder 2026-11-10: the Fed's dollar index and exchange rates and Friday's 10-year publish on Monday, so a Monday run read them a week late); the memo is written on Tuesday on that PR's branch, and the founder merges by Wednesday. _(Superseded: "The Monday refresh run writes it"; and earlier "Tuesday before close is the default rhythm", a pre-automation cadence, `5.471`.)_ |
| `historical.json`         | **Pipeline-owned — never edit by hand**     | `generate.mjs` appends one point per real run and flips `synthetic_seed`. Hand-adding a point publishes history that never happened (5.127). A 52-entry cap still exists in code and will start dropping the oldest points around mid-2027, at which point the "since the framework went live" copy needs revisiting — tracked as **5.139**.                                                                                                                                            |
| `signals.json`            | Weekly                                      | Per-signal `state` + `last_updated_at`. Some sub-signals will be stale faster than others.                                                                                                                                                                                                                                                                                                                                                                                              |
| `data-status.json`        | AUTO-GENERATED weekly (B3, 2026-08-11)      | Written by `generate.mjs` from `computed.json` anchors + the ETF ledger — never hand-edit; `--check` enforces.                                                                                                                                                                                                                                                                                                                                                                          |
| `methodology.json`        | Rare                                        | Only on methodology version bump.                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `product-disclaimer.json` | Very rare                                   | Only on legal-driven copy change.                                                                                                                                                                                                                                                                                                                                                                                                                                                       |

**Hard floor:** `regime.json#last_updated_at` MUST be within **14 days**. Since 2026-09-29 (founder ruling, `5.468`) the backstop **blocks only where the market is the subject**: the weekly refresh workflow and any PR/push that touches market data or code (CI diffs the change and sets `MARKET_STALENESS_ENFORCE=1`). Other lanes' CI gets a visible `::warning::` and passes, and a local `pnpm validate:market-data` only warns. It still catches the "we forgot for a month" failure mode for this lane, without freezing everyone else's PRs. The rule lives in `apps/web/scripts/market-refresh/lib/staleness.mjs`; run it directly to check the age: `node apps/web/scripts/market-refresh/lib/staleness.mjs`.

---

## 4. Per-field rules

### `regime.json`

| Field              | Constraint                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `score`            | Integer 0–14                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `max_score`        | Always `14` (don't change)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `regime_code`      | One of: `VERY_FAVORABLE`, `CONSTRUCTIVE`, `NEUTRAL_MIXED`, `DEFENSIVE`, `HOSTILE`. The score-to-band mapping table lives in `methodology.json#score_bands` — keep these aligned.                                                                                                                                                                                                                                                                                                                                                        |
| `regime_label`     | Free string. Editorial doesn't need to translate this — the page reads localized regime labels from the host's translation files (`packages/i18n/translations/*/market.json`). Keep the English string here aligned with the host's `dashboard.regimeLabels.*` for SDK-shape consistency.                                                                                                                                                                                                                                               |
| `environment_bias` | One of: `STRONG_ALIGNMENT`, `CONSTRUCTIVE`, `MIXED`, `DEFENSIVE`, `HOSTILE`. Editorial judgment call.                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `summary`          | Object keyed by locale (`en`, `pt-BR`, `es`, `de`) — see §5 below for the translation workflow. Each locale has `short`, `detailed`, `mixed_signals` (boolean), `key_supportive_factors` (array of strings), `key_headwinds` (array of strings). **`confidence_level` is NO LONGER editorial** — since 2026-08-24 (5.131) the generator derives it from `data_status.overall_confidence` and `--check` rejects a hand-edit.                                                                                                             |
| `signal_groups`    | Array of 4 objects: BTC Structure (6 max pts), Macro Environment (3 max pts), Institutional Demand (2 max pts), Relative Strength (3 max pts) = 14 total. Each group has localized `title` + localized `summary`.                                                                                                                                                                                                                                                                                                                       |
| `data_status`      | Per-source freshness — MUST mirror `data-status.json` exactly (same source set, same per-source entries, same `overall_confidence` / `last_successful_update_at` / `delayed_sources` / `unavailable_sources`). This is an audit gate: the embedded inline copy and the standalone file are the same contract surface served two ways. The only legal divergence is the `_comment` metadata key in `data-status.json` (no runtime presence). After editing, sanity-check with a JSON diff that the per-source arrays are byte-identical. |
| `last_updated_at`  | ISO-8601 UTC timestamp. Must be within 14 days (staleness backstop — blocks market changes + the weekly run; warns elsewhere, see §3).                                                                                                                                                                                                                                                                                                                                                                                                  |
| `coverage`         | **Generator-owned — never hand-edit** (2026-10-18). `{ suspended: [{ signal_id, points, since }] }`, empty when nothing is suspended. Drives the reduced-coverage notes beside the score and the chart; `since` is the first archived run day computed under the suspension. See §8 "ETF-01 suspension".                                                                                                                                                                                                                                |

### `historical.json`

| Field            | Constraint                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `range`          | `"since-inception"` — the series starts when the framework went live (2026-07-11), NOT a rolling year                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `snapshots`      | One entry per REAL pipeline run — `date` (ISO date), `score` (integer 0–14), `regime_code` (the 5-band enum). **There is no minimum count, and you must never add one.** Every entry must correspond 1:1 to a distinct `run_at` day in `run-archive.jsonl`; the guard is `fixtures.test.ts` → "should publish only snapshots backed by a real archived run". A length floor is what made inventing history the only way to go green (5.127) — the old `>= 50` assertion is deleted, do not reinstate it here or in code. **Only the pipeline appends; never hand-add a point.**                             |
| `synthetic_seed` | Boolean, **generator-owned — never hand-edit it** (`generate.mjs#nextHistorical`, which flips it to `false` once `run-archive.jsonl` holds >= 8 distinct real run DAYS). When `true`, the trend-chart section on `/market` is suppressed via `!historical.synthetic_seed`. **A hand-flip of this flag is the documented root cause of the 2026-08-24 live defect** (commit `37b23b20` set it `false` while 44 illustrative seed points were still in the file, publishing seed as measured history — 5.127/5.27). The flag exists so it can never outrun the data; editing it by hand defeats exactly that. |

### `signals.json`

Same shape as `regime.json#signal_groups` but with the full per-signal array populated (the per-card sub-signals). Each signal under `signals[*].signals[*]` has a localized `title` + localized `summary`.

### `data-status.json`

| Field                | Constraint                                                                                                                                                                   |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `overall_confidence` | `HIGH` / `MODERATE` / `LOW`                                                                                                                                                  |
| `sources[*]`         | Each source has `source` (string), `status` (`FRESH` / `STALE` / `DELAYED` / `UNAVAILABLE`), `last_updated_at`, `expected_next_update_at`, `stale_after`, optional `message` |

**AUTO-GENERATED since B3 (2026-08-11):** both this file and `regime.json#data_status` are written by `generate.mjs` from one derivation (`scripts/market-refresh/lib/data-status.mjs` — status rules per cadence class, F-M3 laggard window, warm-up ledger honesty), so the mirror holds by construction and a hand edit fails the `--check` drift gate + the golden test (`dataStatusDerivation.test.ts`). **Mirror audit gate** (still the contract): this file and `regime.json#data_status` MUST list the same source set with byte-identical per-source entries. The only legal divergence is this file's `_comment` metadata key (no runtime presence). Quick check: `node -e "const r=require('./regime.json').data_status; const s=require('./data-status.json'); console.log(r.sources.map(x=>JSON.stringify(x)).sort().join('\n')===s.sources.map(x=>JSON.stringify(x)).sort().join('\n'))"` should print `true`.

### `methodology.json`

Versioned schema metadata. Edit only on methodology version bump, or to remove a non-scoring metadata field by founder decision (the `methodology_url` link was removed 2026-11-11: there is no diBoaS Analytics product, so nothing links to it; weights, bands and groups were untouched, so the version did not change). METH-3 keeps this file and `analytics-sdk/fixtures/methodology.json` identical: edit both.

### `product-disclaimer.json`

Object keyed by locale. Legal-driven. Edit only on disclaimer copy change.

---

## 5. Translation workflow (4 locales mandatory)

Every locale-keyed string field MUST carry all 4 locales: `en`, `pt-BR`, `es`, `de`. The drift-guard tests fail if any locale key is missing or empty.

**Recommended flow:**

1. Draft the English text first.
2. Send the new English copy to your translator (or use your TMS).
3. Paste the translations back into the `pt-BR`, `es`, `de` slots.
4. Run `pnpm validate:market-data` locally — this catches missing locale keys and Phase 7 jargon hits before you push.

**Don't push English-only edits and plan to translate later.** CI will reject the PR.

**Numbers in the memo follow each locale's own convention (`MEMO-FIG-1`, market program MP-1b, `5.642`).** The memo figure gate reads each locale the way its readers do:

| Locale | Thousands | Decimal | Example     | Percent |
| ------ | --------- | ------- | ----------- | ------- |
| en     | `,`       | `.`     | `77,434.75` | `4.94%` |
| pt-BR  | `.`       | `,`     | `77.434,75` | `4,94%` |
| es     | `.`       | `,`     | `77.434,75` | `4,94%` |
| de     | `.`       | `,`     | `77.434,75` | `4,94%` |

A thousands separator must be followed by exactly three digits, and a figure never starts a thousands group with 0 (`0.020` in German is reported, not read as 20). Anything else written the other locale's way (a pt-BR `4.94%`, a German `1.4%`, an English `0,9%`) is reported as "not written in that locale's convention" and the PR stays red until it is fixed. The percent sign sits right after the number in every locale (`PCT-1`).

---

## 6. Phase 7 jargon ban (digital-dollar policy)

The following terms are **banned in editorial body copy**:

```
USDC, stablecoin, DeFi, tokenized, yield farming, liquidity pool, blockchain
```

Use **"digital dollar"** / **"dólar digital"** / **"Digital-Dollar"** / **"dólar digital"** instead. The ban also applies to "APY" in body copy (TILA Reg DD compliance text in `disclosure` / `disclaimer` keys is exempt).

**The weekly memo, the `/market` titles and `editorial-override.json` name no stablecoin at all, "digital dollar" included** (gate GENIUS-WALL-1, since 2026-12-17): reword the sentence without it. The test that enforces it runs in the pull request's CI (`genius-stablecoin-wall.test.ts`), not in `pnpm validate:market-data`.

The `pnpm validate:market-data` check enforces the jargon ban above via `scripts/check-market-data-jargon.mjs`. Matches inside keys with `disclosure`, `disclaimer`, or `regulatoryFootnote` in the path are exempted as the regulatory-carveout.

Reference: `CLAUDE.md` §"Digital dollar terminology + jargon ban (Phase 7 Q2a/Q4/2026-05-13)".

---

## 7. Step-by-step PR workflow

> **Read first (C1a, 2026-10-28; `5.471`).** The weekly refresh PR is where editorial work happens: rewrite the memo fields **on that PR's branch** (`editorial/market-refresh-auto`). The manual flow below is only for an out-of-cycle change while **no** refresh PR is open. If a refresh PR is open and you merge a data change to `main` that touches a file the PR also changes, the next run refuses to carry the PR until its branch is updated from `main` (GitHub: "Update branch"); it never closes or overwrites the PR.

> **P2 pipeline first (2026-07-11):** every refresh now STARTS with
> `node apps/web/scripts/market-refresh/run.mjs` (add `--append-btc` when a
> monthly candle is due — it appends only after Yahoo↔CoinGecko dual-source
> verification, ≤0.5%). The run fails closed on stale/corrupt/missing data
> (quality gate), prints per-signal anchors (F-M3), and writes
> `apps/web/data/market/shared/computed.json` — the machine truth your editorial
> edits must agree with. The reconciliation vitest
> (`computedReconciliation.test.ts`) fails CI whenever `regime.json` /
> `signals.json` scores disagree with `computed.json`, so transcription
> errors can no longer merge (F-M4). Then follow the steps below for the
> editorial copy itself.
>
> **P3 generator (2026-07-11):** the signal sentences, group summaries, and
> the plain-language `summary.plain` "grandmother layer" (rendered on
> `/market` ABOVE the research-memo `detailed` voice) are now GENERATED from
> a reviewed template library (`apps/web/scripts/market-refresh/templates/`)
> by `generate.mjs` — do NOT hand-edit those fields; run the generator and
> commit its output (`generate.mjs --check` is the CI drift gate,
> `generatedCopyReconciliation.test.ts`). Only the memo-voice fields
> (`summary.short`/`detailed`/`key_*`) stay hand-authored. For a
> cycle-specific override, use `apps/web/data/market/shared/editorial-override.json`
> — it MUST carry a `_cycle: "YYYY-MM-DD"` key matching the cycle date
> (computed.json `computed_at`); overrides are cycle-scoped (B2, 2026-08-11)
> and an unstamped or stale file is IGNORED with a warning, so a forgotten
> override can never pin old copy onto a new cycle. Re-run the generator
> after writing it. The whole flow is automated weekly by
> `.github/workflows/market-refresh-weekly.yml` (Tuesdays 02:07 UTC → PR,
> never a direct push; 02:07 since plan 5.1122, 2026-12; Tuesdays 06:17 from
> plan MP-3b, 2026-11-10; Mondays before).

```bash
# 1. Get the latest main
git checkout main
git pull

# 2. Create your editorial branch (date in name for easy tracking)
git checkout -b editorial/regime-update-2026-05-21

# 3. Edit the JSON files in apps/web/data/market/shared/

# 4. Validate locally BEFORE pushing
pnpm validate:market-data

# 5. Commit (clear message describing the editorial action)
git add apps/web/data/market/shared/
git commit -m "editorial: regime drop 11→10 — macro slips to mixed after FRED:M2SL print"

# 6. Push and open a PR
git push -u origin editorial/regime-update-2026-05-21

# 7. PR auto-routes to the editorial CODEOWNERS reviewer.
#    CI runs validate:all + the visual-loop checks.
#    Once approved + green, merge to main.
```

On merge, Vercel auto-deploys `main`. The new build inlines your updated JSON into the bundle. The fresh `/market` page goes live typically within **3–10 minutes**.

---

## 8. What to do when things go wrong

### `pnpm validate:market-data` fails locally

| Error pattern                                         | Fix                                                                                                     |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `Phase 7 jargon gate FAILED — banned terms found`     | Reword the sentence without the term. Do not swap in "digital dollar": GENIUS-WALL-1 blocks it here.    |
| `INVALID_JSON`                                        | Open the file in an editor with JSON syntax highlighting; fix the trailing comma / missing quote / etc. |
| Vitest test fails on locale-key check                 | One of your locale slots is missing or empty. Restore all 4 locale keys with non-empty strings.         |
| Vitest test fails on `score within [0, 14]`           | You set the score outside the valid range.                                                              |
| Vitest test fails on `last_updated_at within 14 days` | Update the timestamp to today (UTC).                                                                    |

### The PR's CI is red on a check you don't recognize

Don't fix engineering checks yourself — escalate to engineering. The CI tests cover schema parity, translation parity, bundle budget, etc. Two checks are editorial: the `validate:market-data` gate above, and GENIUS-WALL-1 when it names a `/market` file (§6).

### You merged the PR but `/market` still shows the old data after 15 minutes (NF7 round-3.6)

Editorial updates reach production via **Vercel auto-deploy**, not via ISR re-reading files. If you don't see your change after ~10 minutes:

1. **Check the Vercel dashboard first** — has the new deploy gone live? If not:
   - CI may have failed silently (look at the GitHub Actions tab for a red X).
   - The Vercel project may be paused.
   - The PR may have merged into a branch other than `main`.
2. **Don't wait the full hour** expecting ISR to catch up. ISR's `revalidate: 3600` is the upper bound for stale-cache flush after a new deploy is already live — it's not the delivery mechanism.
3. If Vercel shows a successful deploy but the page still looks old, flag engineering. Don't keep refreshing — it's likely a CDN cache issue they'll need to look at.

### You need to revert an editorial change

```bash
git checkout main
git pull
git revert <SHA-of-editorial-merge-commit>
git push origin main
```

This opens an inverse PR that, once merged, restores the previous state. Vercel auto-deploys the revert.

### You see a Sentry alert for `/market`

You don't need to act on Sentry alerts — those route to engineering. They cover SSR render errors, hydration mismatches, etc., which aren't editorial concerns.

### ETF-01 cannot strictly invoke §4.5 partial-data because too few trailing weeks are visible

> **⚠️ HISTORICAL — do not follow this as a procedure (marked 2026-08-24).** Everything in this
> subsection describes the pre-P4 world, when ETF-01 was read by hand from CoinGlass/Farside and an
> editor wrote the verdict. There is no manual ETF-01 step any more: `resolveEtfSignals()` in
> `apps/web/scripts/market-refresh/lib/etf-flows.mjs` is the single route for BOTH entry points
> (pipeline and the `compute-regime.mjs` check), reading the Polygon shares-outstanding ledger and
> falling back to `etf01-manual.json` only when that ledger is empty. Leaving this readable as live
> procedure is how `compute-regime.mjs` went two months contradicting the published score (5.136).
> Kept for the §4.5-vs-§10.1 reasoning, which still governs how the ENGINE scores a gap.

ETF-01 (Institutional Demand, 2 pts) requires **≥3 of the trailing 4 weekly aggregates positive**, evaluated against the most recent confirmed Friday close. The default CoinGlass `/etf/bitcoin` page only renders the trailing ~10 trading days — typically 1 fully-confirmed prior week plus the current in-progress week — so you often cannot directly observe 3 of the 4 trailing weeks anchored at the confirmed Friday close.

Two valid paths to a 0-pt verdict, both producing identical scoring:

| Path                       | When to use                                                                                                 | State to write | Message framing                                                                                                             |
| -------------------------- | ----------------------------------------------------------------------------------------------------------- | -------------- | --------------------------------------------------------------------------------------------------------------------------- |
| §4.5 partial-data INACTIVE | ≥2 of trailing 4 weeks are confirmed net-negative AND you can observe that data directly                    | `INACTIVE`     | "INACTIVE per §4.5 — N of trailing 4 weeks confirmed net-negative"                                                          |
| §10.1 UNAVAILABLE          | <2 of trailing 4 weeks are confirmable from your source(s), even if the visible direction supports INACTIVE | `UNAVAILABLE`  | "UNAVAILABLE per §10.1 — insufficient data for full trailing-4 evaluation; visible direction would otherwise read INACTIVE" |

Default to the more conservative §10.1 path when in doubt — overclaiming "confirmed net-negative" weeks that you can't actually see on the source is the methodology error to avoid. Both paths award 0 pts so the score outcome is invariant; only the messaging surfaces (signal-card summary + `data-status.json` source message) differ.

**ETF-01 source RESOLVED (2026-07-11, P4):** the founder approved the free **Polygon shares-outstanding** route. Weekly flow = Δshares × NAV proxy across the 11 spot-BTC funds; the pipeline records one snapshot per Friday to an append-only ledger and activates ETF-01 on the doc-02 §8.3 rule (≥3 of trailing 4 weekly flows positive). It warms up over 5 snapshots (first snapshot 2026-07-10 → scores ~2026-08-10) and reports UNAVAILABLE-not-weak until then. The CoinGlass 404 / Farside-Cloudflare story below is retained only as historical context for why Polygon was chosen.

~~The deeper fix is the canonical Farside manual feed~~ — SUPERSEDED 2026-07-11 by the Polygon shares-outstanding route (P4); Farside is no longer needed.

---

### ETF-01 suspension (2026-10-18) — what it is and what editors do

**The rule.** ETF-01 (Institutional Demand, 2 points) is **suspended**: it is scored `UNAVAILABLE` with
`values.variant: 'suspended'` and contributes **0 points**, through the engine's existing treatment of
`UNAVAILABLE`. The constant and its record live in `apps/web/scripts/market-refresh/lib/etf-suspension.mjs`;
`resolveEtfSignals()` applies it on every route, the manual fallback included.

- **Reason.** The data route cannot support a weekly evaluation. For 10 of the 11 funds the Polygon/Massive
  ticker-overview endpoint returns share counts that stay constant or move once a quarter (they match the
  SEC report cover pages), and its documented contract carries no observation date for the count. In
  practice ETF-01 was measuring one fund (IBIT), and the per-fund age guard could never fire.
- **Decision and start.** Founder decision 2026-10-18; first cycle computed under it: **2026-10-19**.
  Introduced on branch `fix/market-etf01-suspension-2026-10-19`, commit `5f90f386` (the squash-merge commit
  on `main` supersedes this reference once the PR merges).
- **End condition.** Only an **explicit founder decision**, made by changing `ETF01_SUSPENSION` in a reviewed
  PR and backed by a data route that supports a weekly evaluation. A successful collection, a clean ledger or
  a healthy flow window **never** reactivates it, and the tests assert exactly that.
- **What does NOT change.** Methodology stays **v1.1.0**; weights, thresholds, bands and the 14-point scale are
  unchanged and nothing is renormalised. Collection is still attempted weekly. Earlier archive lines and
  published cycles keep the state they were computed with.
- **Complete records only (2026-10-19).** A collection enters `etf-shares-weekly.jsonl` only when every fund
  has a share count and a price. An incomplete pull (the 2026-10-19 run returned prices and no share counts)
  is refused as ledger data and kept, with what came back, in `etf-snapshot-attempts.jsonl`; the ledger is
  untouched and the same week can still be collected. The record anchored 2026-10-16, written before this
  rule, stays as it is: it is never filled in, deleted or treated as a week or a zero flow. The panel row
  counts records and complete records apart, and its dates (`last_updated_at`, `expected_next_update_at`,
  `stale_after`) follow the latest COMPLETE record's conventional Friday anchor; they are not observation
  dates (the route provides none) and not collection times. A failing collection therefore lets the row age,
  and the confidence rule applies unchanged: LOW once it passes `stale_after`. Completeness is not
  currentness: a complete record is never described as a usable week.

**What readers see** (all generated, all four locales, no hand edit):

| Surface                            | While suspended                                                                                                                                                                                                        |
| ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ETF-01 signal sentence             | "We have paused the measure of money going into and out of the big Bitcoin funds (ETF flows)… a gap in our data, not a sign that money is leaving or that demand is weaker."                                           |
| Institutional Demand group         | "…not scored while we have that measure paused… The reading is missing, not weak (0 of 2 points)." Status `UNAVAILABLE` (2026-10-19); the closed row shows 0/2 with "Unavailable" instead of the bar.                  |
| Plain read, on the cycle it STARTS | Opens by stating the suspension and the points it removed, then what the OTHER signals did against the previous score minus those points. It never calls the drop a market move. Later cycles use the ordinary opener. |
| Beside the score and the chart     | A reduced-coverage note from `regime.coverage`; the chart note dates it from the first suspended run.                                                                                                                  |
| Data sources panel                 | "Bitcoin ETF flows · Unavailable"; the row message says why and that collection does not reactivate it.                                                                                                                |
| Confidence                         | At most **MODERATE** (one unavailable source, the existing rule). Every route to **LOW** is unchanged.                                                                                                                 |
| Umbrella card                      | No week-over-week direction on the cycle the suspension starts.                                                                                                                                                        |

**Changing a generated sentence.** The wording lives in `apps/web/scripts/market-refresh/templates/` (and the
fixed page text in the `market*` translation files) in a plain voice: plain words first, a technical name once,
in parentheses. `PLAIN-VOICE-1` pins every string by hash, so any edit fails until its pin in
`plainVoiceBaseline.json` changes too: change both only for approved text, in all four languages, then run
`generate.mjs`. It also refuses a term from `config/market-voice-terms.json`. It cannot tell whether an approved
sentence is true in every state: check each new one against the rule in `regime-engine.mjs`.

**Memo rule while suspended.** The hand-written memo (`summary.<locale>.{detailed,short,key_*}`) must:

- on the start cycle, separate the **data effect** (ETF-01's points removed) from what the other signals
  actually did; never write that the score "fell" or the environment "weakened" because of the suspension;
- never quote ETF flows as current institutional demand, and never list ETF-01 as a supportive factor or a
  headwind (it is neither: it is unavailable);
- keep every figure reconcilable with `computed.json` (`memoFigureReconciliation` still applies).

**Never** hand-edit ETF-01's state, points or `regime.coverage`; regenerate through the pipeline.

### The weekly PR is titled "LEDGER CHECK FAILED, do not merge as is" (2026-10-20)

**What it means.** Before opening the weekly PR, the workflow compares every JSONL ledger in `apps/web/data/market/shared/` with the commit it started from (`main` for the scheduled run). A ledger may only grow by complete rows. The title appears when that is not true. Typically a write failed part-way and left a fragment of a row at the end of `etf-shares-weekly.jsonl`, `etf-snapshot-attempts.jsonl` or `run-archive.jsonl`. The title also appears when the check itself could not complete (for example, Git could not read a ledger's committed version). The body then says the ledgers' integrity is **UNVERIFIED**: nothing was found wrong, and nothing was ruled out. The PR body names the file and the problem; the "Ledger append check" step log has the detail.

**What to do.** **Do not merge as is.** Merging would make the fragment a permanent line of a public append-only ledger. While the PR stays open, the next run refuses to carry it; since C1a (2026-10-28) that refusal reads the ledgers themselves, so once the fix below is on the branch the next run carries the PR again, whatever its title says. Nothing was removed or repaired automatically, by design. **Ask the market lane (CC) to handle it.**

**The rule (owner decision 2026-10-21):** on the PR branch, **remove only the bytes this run added** to the ledger, and state the removal in the PR (file, byte count, checksum before and after, and why). Rows already on `main` are never touched. If the run's addition was a fragment, that week's new row is lost; for the suspended ETF-01 the week counts 0 points, and a damaged row was not usable either. Keeping the fragment and recording it was considered and rejected: a broken line on `main` stays in the public ledger and can affect how later runs read it.

**Before removing anything:**

- **preserve** the original file, the PR diff, checksums and the run log;
- **verify the actual case:** which bytes this run added, whether any valid row came with them, and whether derived data written in the same run is consistent with the raw ledger. If the affected bytes are uncertain, stop for case-specific review.

**Never:**

- edit or truncate a row that was already on `main`;
- truncate a file automatically.

Readers skip an unparseable line and the next append starts a fresh line, so an isolated fragment usually leaves the same parsed rows. **That alone does not prove the publication is unaffected** (provenance, raw-versus-derived consistency), which is why the case is verified, not assumed.

### The weekly run failed after the ETF step had recorded the week (2026-10-21)

**What happens:** every step after the ETF collection runs only if the previous ones succeed. When a later step fails (a stale input, a source outage, a data check), no PR opens, and this week's ETF record would be lost with the runner. The run therefore keeps both files as an artifact named `etf-ledger-<run id>`, for 90 days:

- `etf-shares-weekly.jsonl`;
- `etf-snapshot-attempts.jsonl`.

**What to do:** ask the market lane to recover it. Recovery is a manual, reviewed change that **appends only** the missing complete week to `main`'s ledger; it never rewrites existing rows. The ledger check then verifies it in the next weekly PR.

### A monthly series is missing a month (2026-10-21)

- **The tools series** (SP500, QQQ, MSCI_WORLD, GOLD, TLT, IBOVESPA, DAX) and the FX rates
  (plan `5.760` increment 2): `apps/web/scripts/market-data/publish.mjs` rebuilds them every week
  from the market data store (collected on Saturdays), so a missing month cannot leave a hole. A
  month is published only once EVERY one of those series and every currency has it complete (its
  month-end is stored). The Fed's exchange rates reach the store about a week late, so in the
  first week of a month nothing new is published, and the PR body's section **"Money Tools series
  (from the market data store)"** says which series are still waiting. The next weekly run
  publishes it.
- **The tools series were not published at all** (C1c, 2026-10-21; since increment 2: the store
  could not be read, or `publish.mjs` refused it): the committed series stay as they are, the run
  continues, and the same PR section says why. It is not a reason to hold the PR: these series
  feed the Money Tools only, never the /market score. The next run retries; if the same reason
  shows for several weeks, ask the market lane to look at the store. `publish.mjs` refuses, rather
  than publish, a value that is not a positive number, a bar that does not hold its own close, and
  a run that would remove a month the site already shows.
- **BTC is different:** a gap stops the refresh, because the score is never computed over a missing month. The run fails with "does not follow the last row … (expected …)". Ask the market lane to append the missing month(s) first, with the usual dual-source check, as a reviewed change, then re-run.

### Reverting the store publisher (plan `5.760` §8.13)

Increment 2 (`publish.mjs`) can be reverted on its own, but **never mix the two writers' rows**:
the store's gold is spot (USD per troy ounce) and the old file's is the GLD fund (USD per share),
about ten times apart, and its exchange rates are Fed month-ends where the old ones were ECB
monthly averages (BRL: the PTAX month-end).

1. Revert the increment's commit in a branch from `main`.
2. Take `monthlyPrices.json` and `monthlyFx.json` whole from the commit before the increment
   (`git show <commit before #827>:apps/web/src/lib/market-data/data/monthlyPrices.json`), then put
   back every BTC row `main` has gained since (BTC was never written by `publish.mjs`). Delete
   `store-manifest.json`.
3. Keep the 2× level-jump rule in `monthlySeriesRules.test.ts` (it arrived with the increment,
   so the revert removes it: re-apply that test hunk), then run
   `node apps/web/scripts/market-refresh/tools-monthlies.mjs` (restored by the revert) to append the
   months since, and `pnpm --filter web exec vitest run src/lib/asset-history`. A file that mixes
   the two writers fails the 2× rule.
4. Open it as one reviewed PR, with the old → new values listed.

### The Tuesday run was missed or failed: the Wednesday second attempt (C1d, 2026-10-21; moved a day by plan MP-3b, 2026-11-10)

The workflow is also scheduled on **Wednesdays at 02:07 UTC** (06:17 until plan 5.1122, 2026-12). Its first job decides, from the run history:

- this cycle (since Tuesday 00:00 UTC) already has a successful run: it skips;
- otherwise (Tuesday's run was dropped by GitHub or failed): it runs the full refresh, **carrying** an open refresh PR if there is one (C1a, 2026-10-28; previously it skipped while a PR was open).

A manual dispatch always refreshes; the Tuesday schedule refreshes unless a refresh succeeded less than 5 days before (so a manual run late in the week moves that week's refresh to the hand-run one, and the run shows a yellow warning saying so); only a run whose refresh job succeeded counts as the week's refresh, never a run that skipped. **Merge each weekly PR by Wednesday, and so that it is live before Friday 20:00 UTC:** past that hour the weekly sources go past their stale date and the page drops to LOW confidence. A Wednesday-only run is 9 days after the previous Monday-or-Tuesday run, so that week loses the "this week" wording (WEEK-WORDING-1's 6..8 days), honestly. The Tuesday-night watchdog still alarms on a missed Tuesday; dispatching by hand stays the faster fix. A Wednesday skip shows as a short green run in the Actions list; that is expected. _(Superseded 2026-11-10: the Monday run and the Tuesday second attempt.)_

### The store top-up did not finish, or a series is still blocked (plan MP-3b, decision B-2)

Before the Tuesday refresh reads the store, a **top-up** job collects the series published on Monday (the Fed's broad dollar index and exchange rates, the 10-year, the Nasdaq Composite) and Bitcoin, plus any series Saturday's collection blocked. It never stops the refresh. The PR's **Market data store top-up** section says what happened:

- **collected …**: nothing to do;
- **still blocked: …**: those series keep their last checked values in the store; read the top-up job's log for the reason. Before plan MP-4 the /market score fetches its own sources, so its checks are unaffected; a series the score itself cannot read still stops the run as before;
- **stopped before reporting**: read the top-up job's log; the store was read as it stood;
- **skipped**: a rehearsal, a run from a branch, or the repository variable `MARKET_TOPUP` is `off` (the kill switch: set it to `off` to stop the top-up without a code change).

### The Saturday collection did not run (COLLECT-WATCH-1)

A watchdog runs on **Sunday at 23:00 UTC** and fails when no scheduled store collection started since Saturday 00:00 UTC (GitHub drops or delays scheduled runs). The remedy is in its log: a person dispatches **Market data collection** from `main` in the Actions tab (CC never dispatches a collection), then checks that the next refresh reads the new store commit.

## 9. What this doc deliberately does NOT cover

- **Adding a new signal** (e.g., a sixth BTC structure indicator) — this is an engineering change (SDK contract extension). Request via product channel.
- **Adding a new locale** beyond the 4 supported (`en`, `pt-BR`, `es`, `de`) — engineering change (touches translation infrastructure).
- **Changing the score band cutoffs** (e.g., making CONSTRUCTIVE 8–11 instead of 9–11) — methodology change; requires methodology version bump in `methodology.json` and editorial review of all historical snapshots.
- **Changing the page layout or the order of sections on `/market`** — engineering change.
- **Configuring CODEOWNERS** to add additional editorial reviewers — engineering change; requires `.github/CODEOWNERS` edit + access verification.

If you're unsure whether a change is editorial or engineering, default to engineering — they can route the work or hand it back if it's editorial.

---

## 10. Reference links

- Phase 7 jargon ban policy: `CLAUDE.md` (search for "digital dollar")
- i18n locale list + naming conventions: `docs/tech/internationalization.md`
- ETF-01 net-flow sourcing + source fetchability / headless-browser policy: `docs/researches/MoneyTools_LiveData_Consolidated.md` §4.5
- canonical-vs-live drift log (signal-taxonomy + score-band decisions, D1/D2): formerly `docs/mvp/…/diboas_platform.md` §23, deleted (not reachable here; `5.471`, `5.519`)
- reproducible compute helper (strict-Friday weekly resampling locked, §5.1 candle-lock for BTC monthlies, evaluates all 11 signals — ETF-01 now auto-derived from the Polygon shares-outstanding ledger, P4): `apps/web/scripts/data-fetchers/compute-regime.mjs`
- standing pre-launch carry-forwards (chart strategy, Farside acquisition, LBMA replacement): `docs/audit/PENDING_ALL.md` items 5.27 / 5.28 / 5.29
