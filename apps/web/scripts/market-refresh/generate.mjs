#!/usr/bin/env node
/**
 * generate.mjs — Stage 4 of the market-refresh pipeline (P3, plan §B Stage 4).
 *
 *   computed.json  ─▶  template library  ─▶  editorial JSONs (regime/signals/historical)
 *
 * Renders the GENERATED fields deterministically from `computed.json` using a
 * reviewed, finite template library (CLO GO 2026-07-11) — so weekly copy is
 * professionally translatable ONCE (F-M9 convergence) instead of hand-written
 * every cycle. Two modes:
 *
 *   node generate.mjs           — write the generated fields into the editorial JSONs
 *   node generate.mjs --check   — regenerate in memory and DIFF against the
 *                                 committed JSONs; exit 1 on drift (F-M4 in CI:
 *                                 a hand-edited generated field can never merge)
 *
 * OWNED (generated + --check-guarded) fields:
 *   - regime.summary.<locale>.plain            (the grandmother layer)
 *   - signals.json groups[].signals[].summary  (per-signal sentences)
 *   - signals.json groups[].summary            (per-group summaries)
 *   - regime.signal_groups[].summary           (group summary mirror)
 *   - regime.summary.<locale>.story, signals.json macro state_view.{story,figure}
 *                                              (the week told as a story, docs #368)
 *   - historical.json                          (append + 52-cap prune + seed flip)
 *   - NUMERIC ENGINE-MIRRORS (added 2026-07-27 — the weekly-workflow root-cause-B
 *     fix: these were hand-transcribed before, so any week the engine's result
 *     changed, the F-M4 reconcile gate correctly failed the automated refresh):
 *       regime.json  score / max_score / regime_code / regime_label /
 *                    environment_bias / last_updated_at (:= computed_at) /
 *                    signal_groups[].{points_awarded,status}
 *       signals.json groups[].{points_awarded,status} +
 *                    groups[].signals[].{state,points_awarded,max_points,last_updated_at}
 *       signals.json ETF-01's week_flows: the last week's days, from etf01-weekly.json (MP-12)
 *     All are pure deterministic transcriptions of computed.json — no editorial
 *     judgment. Group status comes from the SAME decision that selects the
 *     group summary copy (`groupStatus`; UNAVAILABLE when nothing in the group
 *     was evaluated), so the status chip and the copy cannot disagree.
 *     Per-signal last_updated_at: monthly-anchored → end of the anchor month;
 *     weekly-anchored → computed_at (preserves the committed semantics).
 *
 *   - regime.summary.<locale>.confidence_level  (:= data_status.overall_confidence,
 *     added 2026-08-24 / 5.131 — the hero badge and the data panel are ONE
 *     concept in doc-07 §21.1, and while this was editorial the page shipped
 *     "Moderate confidence" above a panel deriving HIGH. It is now --check-
 *     guarded like any other generated field: a hand-edit cannot merge.)
 *
 * PRESERVED (editorial-owned, never touched here): the research-memo voice
 * (regime.summary.<locale>.{short,detailed,mixed_signals,
 * key_*}) and data_status (P2's output). An `editorial-override.json` may
 * replace any single generated string for a cycle (judgment preserved).
 *
 * Plain-layer assembly (2026-07-28 restructure): the grandmother lead is
 *   [weekly opener] + [monthly "standing" read] + "What we're watching: …".
 * The weekly opener (weekly-openers.json) names the week-over-week score/band
 * move vs the prior snapshot — shown only once the ledger is real (not
 * synthetic_seed). The monthly standing (plain-summaries.json, per band ×
 * week-rotated variant, ISO-week % 3) is transition-agnostic (state + why) and
 * reads standalone when no opener applies. {watching} fills from
 * plain-phrases.json. This split killed the earlier week/month blur (a weekly
 * delta driving month-framed copy).
 *
 * synthetic_seed flip (founder ruling 2026-07-11): flips to false once the
 * archive holds >= REAL_SNAPSHOTS_FOR_FLIP distinct real run DAYS. Days, not
 * archive lines and not "consecutive" — counting lines overstated the real
 * history (a same-day re-run counted twice) and was one half of why 44 seed
 * points shipped as measured history in 5.127.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDirectInvocation } from './lib/invocation.mjs';
import { writeFileAtomic } from './lib/atomic.mjs';
import { readArchiveRows, runDayIndex } from './lib/archive.mjs';
import { signalSentence, stateReadSentence } from './lib/card-sentences.mjs';
import { groupStatus, groupSummary } from './lib/group-summaries.mjs';
import { activeOverrides } from './lib/editorial-overrides.mjs';
import { deriveDataStatus, DATA_STATUS_COMMENT } from './lib/data-status.mjs';
import {
  priorRun,
  composeStateLead,
  composeStateDepth,
  stateDepthSentence,
  stateOpening,
  STATE_BEAT_ORDER,
} from './lib/state-lead.mjs';
import { isWeekApart, planWeeklyOpener } from './lib/weekly-opener.mjs';
import { cycleCoverage } from './lib/coverage.mjs';
import { readEtfWeekly, weekFlows } from './lib/etf-weekly.mjs';
import { BANDS } from './lib/regime-engine.mjs';
import { gapDigits, renderTemplate, signalSlots } from './lib/signal-slots.mjs';
export { gapDigits };
import {
  composePlainSummary,
  isoWeek,
  plainParts,
  renderWeeklyOpener,
} from './lib/plain-summary.mjs';
import { BTC_WEEK_PATH, weekPriceFor } from './lib/btc-week.mjs';
import {
  checkStoryOverrides,
  bitcoinStory,
  conditionFigure,
  conditionsStory,
  monthBefore,
} from './lib/week-story.mjs';
import { btcMonths } from './providers/inrepo.mjs';
import { RUN_ARCHIVE_PATH, SHARED_DIR } from './lib/paths.mjs'; // 5.92: run-shared outputs

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const TPL_DIR = path.join(__dirname, 'templates');

const LOCALES = ['en', 'pt-BR', 'es', 'de'];
const REAL_SNAPSHOTS_FOR_FLIP = 8; // founder ruling 2026-07-11
const HISTORICAL_CAP = 52;
/** The group whose presentation IS /market/backdrop (state grammar). */
const STATE_VIEW_GROUP = 'macro_environment';

const read = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const readIfExists = (p) => (fs.existsSync(p) ? read(p) : null);

const computed = read(path.join(SHARED_DIR, 'computed.json'));
const signalTpl = read(path.join(TPL_DIR, 'signal-sentences.json'));
const groupTpl = read(path.join(TPL_DIR, 'group-summaries.json'));
const signalLabels = read(path.join(TPL_DIR, 'signal-labels.json'));
const edgeTpl = read(path.join(TPL_DIR, 'edge-sentences.json'));
const weeklyTpl = read(path.join(TPL_DIR, 'weekly-openers.json'));
const plainTpl = read(path.join(TPL_DIR, 'plain-summaries.json'));
const phrases = read(path.join(TPL_DIR, 'plain-phrases.json'));
const storyTpl = read(path.join(TPL_DIR, 'week-story.json')); // docs #368, PR L
// State-grammar copy for /market/backdrop (5.140 + 5.141). Kept OUT of
// group-summaries.json so the scored Bitcoin view's points parenthetical is
// untouched — see that file's _comment.
const stateTpl = read(path.join(TPL_DIR, 'state-beats.json'));
// Cycle-scoped (B2): a stale or unstamped _cycle ⇒ the whole file is ignored
// with a warning — an override never outlives the cycle it was written for.
const overrides = activeOverrides(
  readIfExists(path.join(SHARED_DIR, 'editorial-override.json')),
  computed.computed_at
);
checkStoryOverrides(overrides);

// ── locale number formatting (Intl, matches the rest of the site) ──────────
// ── signal sentences ───────────────────────────────────────────────────────
const byId = Object.fromEntries(computed.signals.map((s) => [s.id, s]));

// Group-summary selection + the shared group maps live in
// lib/group-summaries.mjs (extracted 2026-08-11 for unit-testability). The
// selection context injects this cycle's computed state + template library.
const copyCtx = {
  byId,
  groupTotals: computed.group_totals,
  groupTpl,
  signalLabels,
  edgeTpl,
};

// ── numeric engine-mirror maps (root-cause-B fix, 2026-07-27) ───────────────
// regime_code → display label / bias (fixture-confirmed pure maps,
// apps/web/src/lib/analytics-sdk/types.ts RegimeLabel/EnvironmentBias).
// The display label comes from the engine's ratified band table (one source;
// 2026-10-18 compliance pass — this was a hand-copied twin of BANDS[].label).
const REGIME_LABELS = Object.fromEntries(BANDS.map((b) => [b.code, b.label]));
const ENVIRONMENT_BIAS = {
  VERY_FAVORABLE: 'STRONG_ALIGNMENT',
  CONSTRUCTIVE: 'CONSTRUCTIVE',
  NEUTRAL_MIXED: 'MIXED',
  DEFENSIVE: 'DEFENSIVE',
  HOSTILE: 'HOSTILE',
};
/** '2026-06-01' (anchor month) → '2026-06-30T00:00:00Z' (end of that month). */
function monthEnd(anchor) {
  const y = Number(anchor.slice(0, 4));
  const m = Number(anchor.slice(5, 7));
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return `${anchor.slice(0, 7)}-${String(lastDay).padStart(2, '0')}T00:00:00Z`;
}
/** Committed vintage semantics: monthly signals date to their anchor month's
 *  end; weekly signals date to the refresh moment. */
function signalUpdatedAt(sig) {
  return sig.anchorKind === 'monthly' ? monthEnd(sig.anchor) : computed.computed_at;
}

// ── plain (grandmother) summary ─────────────────────────────────────────────
/** Most recent snapshot on a DIFFERENT date than today's (the prior refresh), or
 *  null if none — the basis for the week-over-week lead-in. */
function priorSnapshot() {
  const hist = read(path.join(SHARED_DIR, 'historical.json'));
  const snaps = hist.snapshots ?? [];
  const today = computed.computed_at.slice(0, 10);
  for (let i = snaps.length - 1; i >= 0; i -= 1) {
    if (snaps[i].date.slice(0, 10) !== today) return snaps[i];
  }
  return null;
}
/** Week-over-week lead-in for the plain read: names the score/band move since the
 *  prior refresh. Returns '' when the real weekly ledger isn't trusted yet
 *  (synthetic_seed) or there is no genuine prior — so the monthly "standing" read
 *  stands alone rather than claim a comparison against seed data. Priority:
 *  band change > score move > held. */
function weeklyOpener(locale) {
  const hist = read(path.join(SHARED_DIR, 'historical.json'));
  // FORCE_WEEKLY_OPENER=1 previews the opener before the real ledger flips
  // synthetic_seed to false (dev/preview only — never set in CI/prod, so the
  // committed output and the drift gate stay opener-off until the data is real).
  if (hist.synthetic_seed && !process.env.FORCE_WEEKLY_OPENER) return '';
  const priorSnap = priorSnapshot();
  // 2026-10-18: the cycle where the ETF-01 suspension starts separates the data
  // effect (points removed) from what the other signals did, so a suspension is
  // never narrated as a market move (lib/weekly-opener.mjs).
  const lastRun = previousRun();
  const today = computed.computed_at.slice(0, 10);
  const coverage = cycleCoverageNow();
  const parts = planWeeklyOpener({
    prior: priorSnap,
    score: computed.score,
    regimeCode: computed.regime_code,
    currentEtf: byId['ETF-01'],
    priorEtf: lastRun?.signals['ETF-01'],
    etfReturns: coverage.past_pauses.some((p) => p.returned_on === today),
    etfPauseStarts: coverage.suspended.some((p) => p.since === today),
    etfGap: coverage.reading_gap,
    // 2026-10-21: the ordinary openers say "this week"; with no snapshot 7±1
    // days back (a missed or extra run) the monthly standing read stands alone.
    weekly: isWeekApart(priorSnap?.date, computed.computed_at),
  });
  return renderWeeklyOpener(parts, weeklyTpl, locale, computed.max_score);
}
const plainCtx = (locale, signals = computed.signals) => ({
  plainTpl,
  phrases,
  regimeCode: computed.regime_code,
  computedAt: computed.computed_at,
  signals,
  opener: weeklyOpener(locale),
});
const plainSummary = (locale) => composePlainSummary(plainCtx(locale), locale);

/** What happened to our own ETF data this run, if anything: never told as a market move. */
function etfDataChange(coverage) {
  const today = computed.computed_at.slice(0, 10);
  if (coverage.suspended.some((p) => p.since === today)) return 'pause';
  if (coverage.past_pauses.some((p) => p.returned_on === today)) return 'return';
  if (coverage.reading_gap) return coverage.reading_gap.change === 'back' ? 'back' : 'gap';
  return null;
}

/**
 * The run the score is compared with, for the story: the previous run day of the archive, and only
 * if it is also the previous point of the score history. Otherwise nothing is told as a change.
 */
function comparedRun() {
  const run = previousRun();
  return run && run.day === priorSnapshot()?.date.slice(0, 10) ? run.signals : null;
}

/** This cycle's inputs of the two stories (lib/week-story.mjs). */
function storyContext() {
  const months = btcMonths();
  return {
    signals: computed.signals,
    priorById: comparedRun(),
    storyTpl,
    edgeTpl,
    weekPrice: weekPriceFor(readIfExists(BTC_WEEK_PATH), Date.parse(computed.computed_at)),
    monthBefore: monthBefore(months, byId['BTC-01']),
    etfDataChange: etfDataChange(cycleCoverageNow()),
  };
}

// ── assemble the generated object per locale ────────────────────────────────
function applyOverride(pathKey, value) {
  return pathKey in overrides ? overrides[pathKey] : value;
}

/** Raw run-archive.jsonl ('' if absent). */
function readArchiveText() {
  const archivePath = RUN_ARCHIVE_PATH;
  return fs.existsSync(archivePath) ? fs.readFileSync(archivePath, 'utf8') : '';
}

/** Previous run day and its signals, for the moved-vs-held beat selector
 *  (5.141) and the suspension-aware weekly opener. */
function previousRun() {
  return priorRun(readArchiveText(), computed.computed_at);
}

/** This run's pauses and returns, over the days the chart will show. */
function cycleCoverageNow() {
  const chartDays = nextHistorical(realSnapshotCount()).snapshots.map((s) => s.date.slice(0, 10));
  return cycleCoverage(
    computed.signals,
    readArchiveText(),
    computed.computed_at,
    chartDays,
    priorSnapshot()?.date.slice(0, 10)
  );
}

function generate() {
  const out = { plain: {}, signalSummaries: {}, groupSummaries: {}, stateView: {}, story: {} };
  const story = storyContext();
  const macroSignals = computed.signals.filter((s) => STATE_BEAT_ORDER.includes(s.id));
  const lastRun = previousRun();
  const priorById = lastRun?.signals ?? null;
  // "this week" wording only against a run 7±1 days back (2026-10-21).
  const weekly = isWeekApart(lastRun?.day, computed.computed_at);
  const renderDepth = (id, locale, template, prior) =>
    renderTemplate(
      template,
      signalSlots(byId[id], locale, prior),
      `state depth ${id} (${byId[id].state}, ${locale})`
    );
  for (const loc of LOCALES) {
    out.plain[loc] = applyOverride(`summary.plain.${loc}`, plainSummary(loc));
    for (const s of computed.signals) {
      out.signalSummaries[s.id] = out.signalSummaries[s.id] ?? {};
      out.signalSummaries[s.id][loc] = applyOverride(
        `signal.${s.id}.${loc}`,
        signalSentence(s, loc, { signalTpl, edgeTpl })
      );
    }
    for (const g of Object.keys(computed.group_totals)) {
      out.groupSummaries[g] = out.groupSummaries[g] ?? {};
      out.groupSummaries[g][loc] = applyOverride(
        `group.${g}.${loc}`,
        groupSummary(copyCtx, g, loc)
      );
    }
    // State-grammar copy for /market/backdrop. Generated like everything else
    // here, so it regenerates weekly and the --check gate makes a hand-edit
    // un-mergeable; the scored view never reads it.
    out.stateView[loc] = {
      lead: applyOverride(
        `stateView.lead.${loc}`,
        composeStateLead(copyCtx, stateTpl, loc, priorById, weekly)
      ),
      depth: applyOverride(
        `stateView.depth.${loc}`,
        composeStateDepth(copyCtx, stateTpl, loc, priorById, renderDepth, weekly)
      ),
      reads: Object.fromEntries(
        STATE_BEAT_ORDER.map((id) => [
          id,
          applyOverride(
            `stateView.read.${id}.${loc}`,
            stateReadSentence(byId[id], loc, { stateTpl, edgeTpl })
          ),
        ])
      ),
      figures: Object.fromEntries(
        STATE_BEAT_ORDER.map((id) => [id, conditionFigure(byId[id], storyTpl, loc)])
      ),
    };
    out.story[loc] = applyOverride(
      `story.${loc}`,
      bitcoinStory(story, plainParts(plainCtx(loc), loc), loc)
    );
    out.stateView[loc].story = applyOverride(
      `stateView.story.${loc}`,
      conditionsStory(
        story,
        {
          lead: out.stateView[loc].lead,
          opening: stateOpening(copyCtx, stateTpl, loc),
          phrases: plainParts(plainCtx(loc, macroSignals), loc).phrases,
          depth: (id) =>
            stateDepthSentence(copyCtx, stateTpl, loc, id, priorById, renderDepth, weekly),
        },
        loc
      )
    );
  }
  return out;
}

// ── historical append + prune + seed flip ───────────────────────────────────
function nextHistorical(archiveRealCount) {
  const hist = read(path.join(SHARED_DIR, 'historical.json'));
  const date = `${computed.computed_at.slice(0, 10)}T00:00:00Z`;
  const snaps = hist.snapshots.filter((s) => s.date !== date);
  snaps.push({ date, score: computed.score, regime_code: computed.regime_code });
  const pruned = snaps.slice(-HISTORICAL_CAP);
  const seed = archiveRealCount >= REAL_SNAPSHOTS_FOR_FLIP ? false : hist.synthetic_seed;
  return { ...hist, synthetic_seed: seed, snapshots: pruned };
}
function realSnapshotCount() {
  // 5.127 (audit remediation 2026-08-24): count DISTINCT run DAYS, not archive
  // lines. The archive legitimately contains same-day doubles (a manual re-run
  // after a correction) and off-cadence pairs; counting lines overstated how
  // much real history existed and was one half of why 44 seed points shipped
  // as measured history. The other half was a hand-flip of synthetic_seed.
  // 5.302: the day-grouping rule itself now lives in archive.mjs, shared with
  // priorRunSignals, so the two cannot answer "which days are real" differently.
  const archivePath = RUN_ARCHIVE_PATH;
  if (!fs.existsSync(archivePath)) return 0;
  return runDayIndex(readArchiveRows(fs.readFileSync(archivePath, 'utf8'))).size;
}

// ── write / check ───────────────────────────────────────────────────────────
/**
 * Write JSON in the repo's committed style. Prettier collapses short primitive
 * arrays (e.g. data_status.delayed_sources) that JSON.stringify always expands
 * — without this, every generate-written regime.json fails CI `format:check`
 * (found 2026-07-27 fixing the weekly workflow). Falls back to raw stringify
 * if prettier isn't installed (the output is still valid JSON; CI formatting
 * is then the caller's job).
 */
async function writeJsonFormatted(p, obj) {
  let text = JSON.stringify(obj, null, 2) + '\n';
  try {
    const { format } = await import('prettier');
    text = await format(text, { parser: 'json', filepath: p });
  } catch {
    /* prettier unavailable — raw JSON.stringify remains valid */
  }
  // 5.302: temp + rename. These four files are read by the site build; a
  // truncated regime.json is a broken page, not a missing one.
  writeFileAtomic(p, text);
}

/** The bars' figures: there only with a reading, and never another week's (`weekFlows` throws). */
function setWeekFlows(shown, computedSignal, drift) {
  const flows = weekFlows(computedSignal, readEtfWeekly);
  if (JSON.stringify(shown.week_flows ?? null) === JSON.stringify(flows)) return;
  drift.push(`signals.${shown.id}.week_flows`);
  if (flows) shown.week_flows = flows;
  else delete shown.week_flows;
}

async function patchEditorial(gen, write) {
  const regimePath = path.join(SHARED_DIR, 'regime.json');
  const signalsPath = path.join(SHARED_DIR, 'signals.json');
  const regime = read(regimePath);
  const signals = read(signalsPath);
  const drift = [];
  const setField = (obj, key, want, label) => {
    if (obj[key] !== want) {
      drift.push(label);
      obj[key] = want;
    }
  };

  const setJson = (obj, key, want, label) => {
    if (JSON.stringify(obj[key]) !== JSON.stringify(want)) {
      drift.push(label);
      obj[key] = want;
    }
  };

  // ── numeric engine-mirrors (root-cause-B fix): pure transcription of
  //    computed.json. Before 2026-07-27 these had NO automated writer, so any
  //    week the engine's result changed, the F-M4 reconcile gate failed the
  //    weekly workflow (07-20: REL-01 flipped ACTIVE → rel total 1→2 while
  //    signals.json still said 1). ─────────────────────────────────────────
  setField(regime, 'score', computed.score, 'regime.score');
  setField(regime, 'max_score', computed.max_score, 'regime.max_score');
  setField(regime, 'regime_code', computed.regime_code, 'regime.regime_code');
  setField(regime, 'regime_label', REGIME_LABELS[computed.regime_code], 'regime.regime_label');
  setField(
    regime,
    'environment_bias',
    ENVIRONMENT_BIAS[computed.regime_code],
    'regime.environment_bias'
  );
  setField(regime, 'last_updated_at', computed.computed_at, 'regime.last_updated_at');
  // 2026-10-18: which signals this cycle could not assess, and since which run
  // day (lib/coverage.mjs). Always written, empty when nothing is suspended, so
  // the page never has to guess and the drift gate covers it like the rest.
  const coverage = cycleCoverageNow();
  if (JSON.stringify(regime.coverage) !== JSON.stringify(coverage)) {
    drift.push('regime.coverage');
    regime.coverage = coverage;
  }
  for (const g of regime.signal_groups) {
    setField(
      g,
      'points_awarded',
      computed.group_totals[g.id],
      `regime.signal_groups.${g.id}.points_awarded`
    );
    setField(
      g,
      'status',
      groupStatus(byId, g.id, computed.group_totals[g.id]),
      `regime.signal_groups.${g.id}.status`
    );
  }
  for (const g of signals.groups) {
    setField(g, 'points_awarded', computed.group_totals[g.id], `signals.${g.id}.points_awarded`);
    setField(
      g,
      'status',
      groupStatus(byId, g.id, computed.group_totals[g.id]),
      `signals.${g.id}.status`
    );
    for (const s of g.signals) {
      const c = byId[s.id];
      if (!c) continue; // a registry drift is caught by the market vitest, not silently synced
      setField(s, 'state', c.state, `signals.${s.id}.state`);
      setField(s, 'points_awarded', c.points, `signals.${s.id}.points_awarded`);
      setField(s, 'max_points', c.weight, `signals.${s.id}.max_points`);
      setField(s, 'last_updated_at', signalUpdatedAt(c), `signals.${s.id}.last_updated_at`);
      if (s.id === 'ETF-01') setWeekFlows(s, c, drift);
    }
  }

  for (const loc of LOCALES) {
    setJson(regime.summary[loc], 'story', gen.story[loc], `regime.summary.${loc}.story`);
    if (regime.summary[loc].plain !== gen.plain[loc]) {
      drift.push(`regime.summary.${loc}.plain`);
      regime.summary[loc].plain = gen.plain[loc];
    }
  }
  for (const g of regime.signal_groups) {
    for (const loc of LOCALES) {
      const want = gen.groupSummaries[g.id]?.[loc];
      if (want && g.summary[loc] !== want) {
        drift.push(`regime.signal_groups.${g.id}.summary.${loc}`);
        g.summary[loc] = want;
      }
    }
  }
  for (const g of signals.groups) {
    for (const loc of LOCALES) {
      const gw = gen.groupSummaries[g.id]?.[loc];
      if (gw && g.summary[loc] !== gw) {
        drift.push(`signals.${g.id}.summary.${loc}`);
        g.summary[loc] = gw;
      }
    }
    // /market/backdrop's lead + depth ride on the macro group, the group the
    // state view IS. Additive: the scored view's mapper spreads unknown keys
    // through untouched, so Bitcoin is unaffected.
    if (g.id === STATE_VIEW_GROUP) {
      g.state_view = g.state_view ?? { lead: {}, depth: {} };
      for (const loc of LOCALES) {
        for (const field of ['lead', 'depth']) {
          const want = gen.stateView[loc]?.[field];
          if (want && g.state_view[field][loc] !== want) {
            drift.push(`signals.${g.id}.state_view.${field}.${loc}`);
            g.state_view[field][loc] = want;
          }
        }
        g.state_view.story = g.state_view.story ?? {};
        setJson(
          g.state_view.story,
          loc,
          gen.stateView[loc].story,
          `signals.${g.id}.state_view.story.${loc}`
        );
      }
    }
    for (const s of g.signals) {
      for (const loc of LOCALES) {
        const sw = gen.signalSummaries[s.id]?.[loc];
        if (sw && s.summary[loc] !== sw) {
          drift.push(`signals.${s.id}.summary.${loc}`);
          s.summary[loc] = sw;
        }
        const read = gen.stateView[loc]?.reads[s.id];
        if (read && s.state_view?.read[loc] !== read) {
          drift.push(`signals.${s.id}.state_view.read.${loc}`);
          s.state_view = s.state_view ?? { read: {} };
          s.state_view.read[loc] = read;
        }
        const figure = gen.stateView[loc]?.figures[s.id];
        if (figure !== undefined) {
          s.state_view.figure = s.state_view.figure ?? {};
          setJson(s.state_view.figure, loc, figure, `signals.${s.id}.state_view.figure.${loc}`);
        }
      }
    }
  }

  // ── data_status (B3, 2026-08-11 — closes Follow-up L): ONE derivation
  //    written to BOTH panels, so the F-M6 mirror holds by construction and
  //    the --check gate makes a hand-edited panel un-mergeable. ─────────────
  const derivedStatus = deriveDataStatus(computed);
  if (JSON.stringify(regime.data_status) !== JSON.stringify(derivedStatus)) {
    drift.push('regime.data_status');
    regime.data_status = derivedStatus;
  }
  // ── confidence_level: the SAME derivation as the panel (5.131, audit
  //    2026-08-24). The hero badge reads `summary.confidence_level`; the panel
  //    below it reads `data_status.overall_confidence`. doc-07 §21.1 defines
  //    ONE concept, but the summary field was hand-editorial and nothing
  //    reconciled the two — so the page shipped "Moderate confidence" in the
  //    badge above a panel deriving HIGH from seven FRESH sources. Deriving it
  //    here (rather than deleting the field) keeps the published SDK schema
  //    and the analytics-swap contract intact. ─────────────────────────────
  for (const loc of LOCALES) {
    if (regime.summary[loc].confidence_level !== derivedStatus.overall_confidence) {
      drift.push(`regime.summary.${loc}.confidence_level`);
      regime.summary[loc].confidence_level = derivedStatus.overall_confidence;
    }
  }

  const dataStatusPath = path.join(SHARED_DIR, 'data-status.json');
  const nextDataStatus = { _comment: DATA_STATUS_COMMENT, ...derivedStatus };
  if (JSON.stringify(read(dataStatusPath)) !== JSON.stringify(nextDataStatus)) {
    drift.push('data-status.json');
  }

  const nextHist = nextHistorical(realSnapshotCount());
  const curHist = read(path.join(SHARED_DIR, 'historical.json'));
  if (JSON.stringify(curHist) !== JSON.stringify(nextHist)) drift.push('historical.json');

  if (write) {
    await writeJsonFormatted(regimePath, regime);
    await writeJsonFormatted(signalsPath, signals);
    await writeJsonFormatted(dataStatusPath, nextDataStatus);
    await writeJsonFormatted(path.join(SHARED_DIR, 'historical.json'), nextHist);
  }
  return drift;
}

// Run ONLY when invoked directly: importing a writing script must be a no-op.
// Why, and the two footguns in the obvious implementation: lib/invocation.mjs.
// (generatedCopyReconciliation.test.ts shells out to `--check` rather than
// importing, so nothing legitimate needs the imported path to do work.)
if (isDirectInvocation(import.meta.url)) {
  const checkMode = process.argv.includes('--check');
  const gen = generate();
  const drift = await patchEditorial(gen, !checkMode);

  console.log(`\n=== market generate (Stage 4) — ${checkMode ? 'CHECK' : 'WRITE'} ===`);
  console.log(
    `  variant: week ${isoWeek(computed.computed_at.slice(0, 10)) % 3} · weekly-opener: ${weeklyOpener('en') ? 'on' : 'off (seed/no prior)'}`
  );
  console.log(`  plain (en): ${gen.plain.en.slice(0, 120)}…`);
  if (checkMode) {
    if (drift.length) {
      console.error(`\n✖ ${drift.length} editorial field(s) drift from the generator:`);
      for (const d of drift) console.error(`    - ${d}`);
      console.error('\n  Regenerate: node apps/web/scripts/market-refresh/generate.mjs\n');
      process.exit(1);
    }
    console.log('  ✓ editorial JSONs match the generator (no drift)\n');
  } else {
    console.log(
      `  wrote ${drift.length} changed field(s) across regime.json / signals.json / historical.json\n`
    );
  }
}
