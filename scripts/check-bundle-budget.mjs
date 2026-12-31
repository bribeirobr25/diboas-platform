#!/usr/bin/env node
/**
 * Bundle-budget gate. Run after `pnpm --filter web build`.
 *
 * Phase 5.2 (audit/2026-05-09): replaces the original webpack-based
 * `WebpackPerformancePlugin` budget enforcement, which was inert under
 * Turbopack (removed in F1 audit, 2026-05-08). This Turbopack-aware variant
 * walks the actual built artifacts under `apps/web/.next/static/chunks` and
 * fails CI with a non-zero exit if peak asset, total size, or asset count
 * exceed the recorded baseline + headroom.
 *
 * Baselines from 2026-05-09 build (post-W2 + post-F1 + post-W7 + post-lint
 * + post-5.5 carousel-fill + post-5.1 Sentry tunnel handler):
 *
 *   files:  133  (was 132 pre-5.1 — added /api/monitoring route handler)
 *   total: ~3070 KB
 *   peak:   529 KB  (Turbopack runtime + Next.js client framework — framework-
 *                    level, can't reduce without React 19 / Turbopack tuning)
 *
 * Budget caps below = baseline + ~15-25% headroom. Goal: catch accidental
 * 500-KB-library imports, accidental de-optimization of optimizePackageImports,
 * or 100+ new chunks from a careless dynamic-import — NOT model real-world
 * First Load JS per route (that's a Phase 6 nice-to-have requiring Turbopack
 * manifest parsing).
 *
 * To recalibrate: update BUDGETS below + document the change in
 * docs/audit/PENDING_ALL.md (note current baseline + reason for new ceiling).
 *
 * Usage:
 *   pnpm --filter web build && pnpm check:budget
 */

import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';

const __dirname = path.dirname(url.fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const CHUNKS_DIR = path.resolve(REPO_ROOT, 'apps/web/.next/static/chunks');

const BUDGETS = {
  // Peak single asset (.js OR .css). Baseline 529 KB (Turbopack runtime).
  // Anything above 650 KB likely means a heavy library landed in framework.
  maxAssetKB: 650,

  // Total bytes across all .js chunks. Baseline ~3000 KB.
  // Recalibrated 2026-06-17 (cinematic redesign): 3700 → 3950 KB. The GSAP +
  // Three.js cinematic hero adds one DELIBERATE, SHARED, LAZY async chunk
  // (~547 KB raw / ~147 KB gzip — `three` core, named-export tree-shaken, no
  // examples/loaders) reached only via dynamic import() in useWebGLScene, so it
  // is NOT in the initial/critical JS (peak single asset stays 547 KB < 650 KB
  // cap; LCP unaffected). The total-JS sum counts it regardless. New ceiling
  // ~3950 KB keeps the guard's purpose (catch ACCIDENTAL heavy imports) while
  // admitting the one approved library. See docs/audit/PENDING_ALL.md.
  //
  // Recalibrated 2026-06-19 (redesign-v2, additive phases): 3950 → 4096 KB.
  // FINALIZED 2026-06-20 (redesign-v2 Phase 8): kept at 4096 KB. The
  // "Adelaide's World" redesign modernized surfaces IN-PLACE (motion
  // primitives, DivergenceChart/GoalRing, ResultMoment, wedge + Market CTA
  // band) rather than duplicating the old design, so it left NO superseded
  // dead code for a sweep to remove (knip stays at the pre-redesign baseline).
  // The expected "net JS drops at the end" therefore did not materialize: the
  // new primitives are permanent product, and the bundle settled at ~4083 KB.
  // 4096 KB was the snug FINALIZED ceiling (~13 KB / 0.3% headroom over actual)
  // — tight enough to still catch accidental heavy imports (peak/chunk caps
  // unchanged). See REDESIGN_BUILD_PLAN.md §2 + docs/audit/PENDING_ALL.md.
  // Recalibrated 2026-06-30 (investor vertical PR1): 4096 → 4140 KB. The new
  // /investors + gated /investor-room routes add ~54 KB of permanent product
  // JS (two small client forms + the room error boundary; no new heavy library
  // — peak chunk + asset count unchanged). 4140 KB restores ~40 KB / 1%
  // headroom over the ~4099 KB actual while keeping the accidental-heavy-import
  // guard intact. See INVESTOR_VERTICAL_PLAN.md.
  // CORRECTED 2026-07-01 → 4200 KB. The ~4099 KB above was an INCREMENTAL-build
  // undercount; a CLEAN `rm -rf .next && build` of the same investor PR1 commit
  // totals ~4157 KB (all investor-route client chunks present), so 4140 would
  // fail clean CI. 4200 KB = ~43 KB / ~1% headroom over the clean-build truth.
  // (The "How it works" visual scaffold added 0 — not imported by any page, so
  // it is correctly tree-shaken; verified by stashing it: total unchanged.)
  // Recalibrated 2026-07-02 (investor-room document content, PR3): 4200 → 4800 KB.
  // The gated /investor-room/[doc] pages render the full investor documents,
  // stored as the `investor-docs` i18n namespace (generated blocks[] mirroring the
  // source MD). Because i18n namespaces load via the client-reachable dynamic-
  // import context, the ~178 KB/locale × 4 content lands as DELIBERATE, LAZY,
  // per-namespace chunks (~+444 KB EN; ~4625 KB total). These chunks download
  // ONLY for authenticated investors opening a document — never on any public
  // marketing route — so there is ZERO public-user runtime/LCP impact; only the
  // on-disk total (this metric) grows. 4800 KB covers all 4 locales incl. the
  // Phase-2 native-translation expansion (German ~+30% text), with ~1% headroom,
  // while the peak-asset (650 KB) + chunk-count guards stay unchanged to still
  // catch accidental heavy imports. See INVESTOR_ROOM_DOCS_PLAN_2026-07-02.md §7.
  // Recalibrated 2026-07-16 (Phase-4 batch; was 4800, baseline hit 4812):
  // talks 2-7 land as 24 LAZY per-locale i18n chunks (~103 KB total JS,
  // ~4 KB each, loaded only when that talk page is visited in that
  // locale). Content growth, not library weight; the series is complete
  // at 7 talks (9 with the two extra talks of docs #465). 4900 keeps the accidental-heavy-import guard meaningful.
  // Recalibrated 2026-08-13 (Market Macro M3, PR #502; was 4900, clean
  // baseline hit 4919): the activation adds 8 LAZY per-locale i18n chunks
  // (market-bitcoin + market-backdrop x4 locales, ~2-8 KB each — the
  // backdrop's educational explainers are the bulk) plus the umbrella keys
  // in the shared market namespace x4. Same deliberate-lazy class as the
  // investor-docs / talks recalibrations above: chunks download only on
  // /market routes in that locale; zero public-route LCP impact. All M3
  // page composition is server components (umbrella, state sections,
  // switcher) — no new client library weight; peak chunk + asset count
  // unchanged. 4950 = ~31 KB / ~0.6% headroom over the clean-build truth.
  // LOWERED 2026-10-30 (investor vertical removed, register 5.708): the
  // /investors page, the room, its document namespace (~178 KB/locale × 4 of
  // lazy chunks) and the request form are gone. CI measures 3990 KB / 234 chunks
  // (main, 2026-10-30; it was 4696 / 248 before the removal); a local clean build
  // measures more (4178 / 235, env-dependent chunks). 4220 passes both and still
  // catches an accidental heavy import (~230 KB / 5.5% over the CI truth).
  // Recalibrated 2026-12-15 (btc-history, plan P18 D-A4c; was 4220, a local clean
  // build hit 5165): /learn/bitcoin-history adds its page chunk (~147 KB: the
  // timeline, its data and image manifest) and 12 LAZY per-locale catalogue
  // chunks (btc-history-stories ~150-195 KB, -images ~41-48 KB, -ui ~8 KB, × 4).
  // Same deliberate-lazy class as the talks and the old investor-docs: the
  // catalogues reach the visitor once, in the page payload, through
  // PageI18nProvider; the chunks exist only because the i18n package's
  // dynamic-import context makes every catalogue file a chunk (a server-only
  // loader was tried first and changed nothing). No new library; peak asset and
  // chunk caps unchanged. 5250 passes the local clean build (~85 KB / 1.6%
  // headroom) and CI (which measures ~190 KB less) while still catching an
  // accidental heavy import.
  // LOWERED 2026-12-24 (docs #389): the sentences above about catalogue chunks were true
  // because browser code reached the i18n SERVER module (four imports and two index files), which
  // made every catalogue file a chunk. That is gone (gate I18N-CLIENT-1): a local clean build
  // measures 3409 KB / 71 files, before 5236 / 239. 3500 leaves ~2%.
  // Recalibrated 2026-12-25 (docs #412; was 3500, a local clean build hit 3507 / 76 files, main
  // 3452 / 73): the Learn start page and its two area pages. About half of the growth is the
  // bundler's own copies of the shared footer (26 KB each, one per new kind of page). A reader
  // loads 25 KB more on /learn (1145 -> 1170 KB, before compression) and no more than before on the
  // area pages. No new library; peak asset and chunk caps unchanged. 3590 leaves ~2%.
  // Recalibrated 2026-12-25 (docs #415; was 3590, a local clean build hit 3588 / 81 files): the
  // calculators that open inside talks and stories, each a file fetched at the first click (Money
  // Jobs 10.5 KB; the plan and the business side stay on its tool page). 3660 leaves ~2%.
  // Recalibrated 2026-12-25 (docs #415, second time; was 3660, a local clean build hit 3717 / 86 files, main 3588 / 81):
  // Currency Depreciation and Asset History open in their stories. Most of the growth is the bundler's own copies of the
  // click-loaded calculators for one more kind of page (Gold); a reader loads 7 to 8 KB more at first on the two stories
  // (Gold 1185 -> 1193 KB, before compression). No new library; peak asset cap unchanged. 3790 leaves ~2%.
  maxTotalJsKB: 3790,

  // Total bytes across all .css chunks. Baseline ~384 KB across 10 files
  // (Tailwind base + design tokens + all CSS modules; Turbopack doesn't
  // tree-shake CSS as aggressively as @next/bundle-analyzer might in
  // webpack mode). 500 KB ceiling = ~30% headroom. Catches accidental
  // bundling of Tailwind's full unminified output (~3 MB) or large
  // unintended CSS imports.
  // Recalibrated 2026-07-16 (PR #430; was 500, baseline hit 501): the learn
  // Phase-3 components (TalkQuiz, VideoFacade, talk spine nav, share-icon
  // row) are real shipped surface, ~5 KB combined. Phase-4 talks reuse the
  // talk template and add ZERO css, so 512 is a stable ceiling, not a
  // creeping ratchet. See docs/audit/PENDING_ALL.md.
  maxTotalCssKB: 512,

  // Number of .js chunks. Baseline 132. Turbopack splits organically per
  // dynamic import; ceiling = headroom to catch accidental dynamic()-everything
  // regressions.
  // CORRECTED 2026-07-01 → 210. The investor vertical PR1 (3 new routes + the
  // page/room/[doc]/access/api client chunks) raised the clean-build JS chunk
  // count to 203; the PR1 pass measured against an incremental build that
  // undercounted, so the 200 cap was left and would fail clean CI. 210 = ~3%
  // headroom over the 203 clean-build actual. (The "How it works" scaffold adds
  // 0 chunks — not page-imported, tree-shaken.)
  // RECALIBRATED 2026-07-11 → 220. Money Jobs (tool #11) adds the route chunk,
  // the calculator client chunk, and 4 lazy i18n chunks (tools-money-jobs ×
  // en/pt-BR/es/de per the MIG-8 per-namespace split) → clean-build actual 212.
  // 220 = ~4% headroom. Documented in docs/audit/PENDING_ALL.md.
  // Recalibrated 2026-07-16 (Phase-4 batch; was 220, baseline hit 237):
  // +24 deliberate lazy i18n chunks (talks 2-7 x 4 locales). 250 keeps
  // the dynamic()-everything guard meaningful.
  // LOWERED 2026-10-30 (investor vertical removed, 5.708): CI measures 234
  // chunks, a local clean build 235. 245 = ~4% headroom over either.
  // LOWERED 2026-12-24: 71 files without the catalogue chunks. 80 leaves room for a few real ones.
  // Recalibrated 2026-12-25 (docs #415; was 80, hit 81): one file per calculator opened in place.
  // And again the same day (was 86, hit 86): the two history calculators, and the copies named above.
  // Recalibrated 2026-12-31 (plan L29 B3; was 90, CI hit 91): calculator 12 opened in place in talk D, one file per
  // calculator opened in place as on 2026-12-25. No new library; peak and total JS caps unchanged. 94 leaves ~3%.
  maxAssetCount: 94,
};

if (!fs.existsSync(CHUNKS_DIR)) {
  console.error(`✖ Build artifacts not found at ${CHUNKS_DIR}.`);
  console.error('  Run `pnpm --filter web build` before `pnpm check:budget`.');
  process.exit(2);
}

const allFiles = fs.readdirSync(CHUNKS_DIR);
const jsFiles = allFiles.filter((f) => f.endsWith('.js'));
const cssFiles = allFiles.filter((f) => f.endsWith('.css'));

let totalJs = 0;
let totalCss = 0;
let peak = 0;
let peakName = '';
for (const f of [...jsFiles, ...cssFiles]) {
  const size = fs.statSync(path.join(CHUNKS_DIR, f)).size;
  if (f.endsWith('.js')) totalJs += size;
  else if (f.endsWith('.css')) totalCss += size;
  if (size > peak) {
    peak = size;
    peakName = f;
  }
}

const totalJsKB = totalJs / 1024;
const totalCssKB = totalCss / 1024;
const peakKB = peak / 1024;

const failures = [];
if (peakKB > BUDGETS.maxAssetKB) {
  failures.push(`peak asset ${peakKB.toFixed(0)} KB > ${BUDGETS.maxAssetKB} KB cap (${peakName})`);
}
if (totalJsKB > BUDGETS.maxTotalJsKB) {
  failures.push(`total JS ${totalJsKB.toFixed(0)} KB > ${BUDGETS.maxTotalJsKB} KB cap`);
}
if (totalCssKB > BUDGETS.maxTotalCssKB) {
  failures.push(`total CSS ${totalCssKB.toFixed(0)} KB > ${BUDGETS.maxTotalCssKB} KB cap`);
}
if (jsFiles.length > BUDGETS.maxAssetCount) {
  failures.push(`JS chunk count ${jsFiles.length} > ${BUDGETS.maxAssetCount} cap`);
}

const summary =
  `bundle: ${jsFiles.length} JS (${totalJsKB.toFixed(0)} KB) + ` +
  `${cssFiles.length} CSS (${totalCssKB.toFixed(0)} KB), ` +
  `peak ${peakKB.toFixed(0)} KB (${peakName})`;

if (failures.length) {
  console.error(`✖ Bundle budget exceeded — ${summary}`);
  for (const f of failures) console.error(`  - ${f}`);
  console.error('');
  console.error('To recalibrate, update BUDGETS in scripts/check-bundle-budget.mjs');
  console.error('and document the new baseline + reason in docs/audit/PENDING_ALL.md.');
  process.exit(1);
}

console.log(`✓ ${summary} (within budget)`);
