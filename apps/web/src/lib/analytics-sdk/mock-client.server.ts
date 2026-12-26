/**
 * The /market data layer's server-only fetchers. Used by the /market RSC to read editorial
 * JSON, flatten locale-keyed text, and produce `AnalyticsInitialData`, which the views render on
 * the server (there has been no client provider since 2026-10-21, NO-CLIENT-PROVIDER-1).
 *
 * Iteration 3: editorial data lives at `apps/web/data/market/` so a
 * non-engineering content owner can update the regime score and signals via
 * PR without touching engineering-owned code. The iter-2 fixtures at
 * `./fixtures/` remain in place for Storybook stories + the iter-2 fixture
 * drift test; they are NOT consumed by this server fetcher anymore.
 *
 * M2 (Market Macro, plan v3 D-M2-4): the static JSON imports moved into
 * per-view data modules (`./loaders/<slug>.server.ts`) so build-time inlining
 * survives per module (Turbopack resolveJsonModule constants — editorial PRs
 * reach production via Vercel rebuild, never runtime disk reads) while views
 * dispatch lazily through the static VIEW_DATA_LOADERS map below. Every
 * fetcher takes an optional `view` slug defaulting to the root view
 * ('bitcoin'), so pre-M2 call sites and tests are unchanged.
 *
 * Nothing is planned to replace these fetchers: no diBoaS Analytics product, SDK or serving layer
 * is planned (the founder: none "for now", `DR-2026-11-11-market-cleanup-decisions` item 13). Through the per-view loaders they read
 * the committed `data/market/` files; the names `mock-client` and `analytics-sdk` are historical (C2-S G1).
 */

import type { SupportedLocale } from '@diboas/i18n/server';
import { Logger } from '@/lib/monitoring/Logger';
import { ETF_FLOW_PROVIDERS } from '@/lib/market/constants';
import { applyReadTimeFreshness } from './freshness';
import type {
  AnalyticsInitialData,
  DataStatus,
  EtfWeekFlows,
  HistoricalRegimes,
  MethodologyData,
  ProductDisclaimerData,
  RegimeData,
  RegimeSummary,
  Signal,
  SignalGroup,
  WeekStory,
} from './types';

import type { RawViewData } from './loaders/bitcoin.server';

/** The default (root) view — Bitcoin, per the M2 view registry. */
const DEFAULT_VIEW = 'bitcoin';

/**
 * Static dispatch map: view slug → lazy import of its data module. STATIC
 * `import()` literals keep Turbopack's build-time JSON inlining per module;
 * the map itself is the registry seam (plan v3 D-M2-4 — new views add one
 * line here plus their `loaders/<slug>.server.ts`).
 */
const VIEW_DATA_LOADERS: Record<string, () => Promise<RawViewData>> = {
  bitcoin: () => import('./loaders/bitcoin.server').then((m) => m.viewData),
  backdrop: () => import('./loaders/backdrop.server').then((m) => m.viewData),
};

/** R-1′ invariant surface (M3): the registry drift test asserts every
 *  registered view slug has a loader — a registered-but-unloadable view would
 *  otherwise degrade to six silent nulls through the composite's catch. */
export function hasViewDataLoader(view: string): boolean {
  return view in VIEW_DATA_LOADERS;
}

async function loadViewData(view: string): Promise<RawViewData> {
  const loader = VIEW_DATA_LOADERS[view];
  if (!loader) {
    throw new Error(`unknown market view "${view}" — no data loader registered`);
  }
  return loader();
}

type LocalizedRegimeSummary = Record<SupportedLocale, RegimeSummary>;
type LocalizedText = Record<SupportedLocale, string>;

type RawRegimeFixture = Omit<RegimeData, 'summary'> & { summary: LocalizedRegimeSummary };
type RawSignal = Omit<Signal, 'summary' | 'title' | 'state_view'> & {
  title: LocalizedText | string;
  summary: LocalizedText;
  state_view?: { read: LocalizedText; figure?: Record<SupportedLocale, string | null> };
  week_flows?: EtfWeekFlows;
};
type RawSignalGroup = Omit<SignalGroup, 'signals' | 'title' | 'summary' | 'state_view'> & {
  title: LocalizedText;
  summary: LocalizedText;
  state_view?: {
    lead: LocalizedText;
    depth: LocalizedText;
    story?: Record<SupportedLocale, WeekStory>;
  };
  signals?: RawSignal[];
};

function pickLocale<T>(map: Record<SupportedLocale, T> | T, locale: SupportedLocale): T {
  // Defensive: if a fixture still has a flat string instead of a locale map,
  // return it unchanged so the page never renders `undefined`. Nothing is
  // logged here; the drift is caught by the locale-map assertions in
  // `analytics-sdk/__tests__/fixtures.test.ts`, not by this function.
  if (typeof map === 'string' || typeof map === 'number' || map === null || map === undefined) {
    return map as T;
  }
  const m = map as Record<SupportedLocale, T>;
  return m[locale] ?? m.en;
}

function localizeSignal(raw: RawSignal, locale: SupportedLocale): Signal {
  // `week_flows` stays on the server (`fetchEtfWeekFlows`): signals reach a client component.
  const { title, summary, state_view, week_flows: _serverOnly, ...rest } = raw;
  return {
    ...rest,
    title: pickLocale(title, locale),
    summary: pickLocale(summary, locale),
    ...(state_view
      ? {
          state_view: {
            read: pickLocale(state_view.read, locale),
            ...(state_view.figure ? { figure: pickLocale(state_view.figure, locale) } : {}),
          },
        }
      : {}),
  };
}

function localizeSignalGroup(raw: RawSignalGroup, locale: SupportedLocale): SignalGroup {
  const { title, summary, state_view, signals, ...rest } = raw;
  return {
    ...rest,
    title: pickLocale(title, locale),
    summary: pickLocale(summary, locale),
    // MUST be picked explicitly: the `...rest` spread would pass the raw
    // locale MAP through and the view would render "[object Object]".
    ...(state_view
      ? {
          state_view: {
            lead: pickLocale(state_view.lead, locale),
            depth: pickLocale(state_view.depth, locale),
            ...(state_view.story ? { story: pickLocale(state_view.story, locale) } : {}),
          },
        }
      : {}),
    signals: signals?.map((s) => localizeSignal(s, locale)),
  };
}

function flattenRegime(raw: RawRegimeFixture, locale: SupportedLocale): RegimeData {
  return {
    ...raw,
    summary: pickLocale(raw.summary, locale),
    signal_groups: raw.signal_groups.map((g) =>
      localizeSignalGroup(g as unknown as RawSignalGroup, locale)
    ),
  };
}

export async function fetchRegime(
  locale: SupportedLocale,
  view: string = DEFAULT_VIEW
): Promise<RegimeData> {
  const data = await loadViewData(view);
  return flattenRegime(data.regime as unknown as RawRegimeFixture, locale);
}

export async function fetchHistoricalRegimes(
  view: string = DEFAULT_VIEW
): Promise<HistoricalRegimes | null> {
  // Pass-through per `resilience.test.ts` contract: this fetcher returns the
  // JSON shape as-is; per-endpoint suppression (including the synthetic-seed
  // gate added 2026-05-29 — see PENDING_ALL.md 5.27) lives in the page-level
  // conditional so the fetcher contract stays uniform across all 6 endpoints.
  const data = await loadViewData(view);
  return data.historical as unknown as HistoricalRegimes;
}

export async function fetchSignals(
  locale: SupportedLocale,
  view: string = DEFAULT_VIEW
): Promise<{ signal_groups: SignalGroup[] }> {
  const data = await loadViewData(view);
  const raw = data.signals as unknown as { groups: RawSignalGroup[] };
  return { signal_groups: raw.groups.map((g) => localizeSignalGroup(g, locale)) };
}

/**
 * The figures behind the ETF bars, or null when there is no reading. Checked here so that bad data
 * is reported like any failed read and costs the page the bars alone, not the signal rows.
 */
export async function fetchEtfWeekFlows(view: string = DEFAULT_VIEW): Promise<EtfWeekFlows | null> {
  const data = await loadViewData(view);
  const { groups } = data.signals as unknown as { groups: RawSignalGroup[] | null };
  const flows = groups?.flatMap((g) => g.signals ?? []).find((s) => s.id === 'ETF-01')?.week_flows;
  if (!flows) return null;
  const isDay = (v: unknown) =>
    typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && Number.isFinite(Date.parse(v));
  const dayAfter = (day: string, n: number) =>
    new Date(Date.parse(day) + n * 86_400_000).toISOString().slice(0, 10);
  const { week_end, provider, days, net_usd } = flows;
  if (
    !isDay(week_end) ||
    !Object.hasOwn(ETF_FLOW_PROVIDERS, provider) ||
    !days?.length ||
    !days.every((d) => isDay(d.session) && Number.isInteger(d.net_usd)) ||
    // Each day once, in order, inside the week the chart names.
    !days.every((d, i) => d.session >= dayAfter(days[i - 1]?.session ?? week_end, i ? 1 : -4)) ||
    days.at(-1)!.session > week_end ||
    days.reduce((sum, d) => sum + d.net_usd, 0) !== net_usd
  )
    throw new Error(`malformed week_flows for the week to ${week_end}`);
  return flows;
}

/**
 * 5.173: the ONLY fetcher that is not a pass-through, and deliberately so.
 * The generated panel is a snapshot of freshness at `computed_at`; this
 * endpoint's job is to answer "how fresh is this **now**", so the clock is
 * evaluated here, on every read. Downgrade-only — see `applyReadTimeFreshness`.
 */
export async function fetchDataStatus(
  view: string = DEFAULT_VIEW,
  now: Date = new Date()
): Promise<DataStatus> {
  const data = await loadViewData(view);
  return applyReadTimeFreshness(data.dataStatus as unknown as DataStatus, now);
}

/** No page renders the methodology text since 2026-11-11 (the band became a source note); it is
 *  kept because the history chart's scale reads its `max_score` (market clean-up C2-S). */
export async function fetchMethodology(view: string = DEFAULT_VIEW): Promise<MethodologyData> {
  const data = await loadViewData(view);
  return data.methodology as unknown as MethodologyData;
}

export async function fetchProductDisclaimer(
  view: string = DEFAULT_VIEW
): Promise<ProductDisclaimerData> {
  const data = await loadViewData(view);
  return data.productDisclaimer as unknown as ProductDisclaimerData;
}

/** The reads — used as the report tag. */
type AnalyticsEndpoint =
  | 'current-regime'
  | 'historical-regimes'
  | 'signals'
  | 'etf-week-flows'
  | 'data-status'
  | 'methodology'
  | 'product-disclaimer';

/**
 * Report a fetcher failure, then degrade exactly as before (PENDING_ALL 5.299).
 *
 * WHY THIS EXISTS: the six catches below used to be bare `.catch(() => null)`.
 * The degradation was right — one source going dark must not blank the page —
 * but it was SILENT: a malformed `regime.json` in production rendered the
 * outage banner and told nobody. There was no `Logger`, no `Sentry` and no
 * `captureException` anywhere in `analytics-sdk/` or `lib/market/`, and the
 * shell's `SectionErrorBoundary`s cannot help because this catch runs BEFORE
 * any boundary. Principle 7 ("log all errors with correlation IDs") and
 * Principle 12 ("error tracking (Sentry)") both ask for exactly this.
 *
 * INVARIANT: this function ALWAYS resolves to `null`. Reporting must never
 * turn a degraded read into a crash, so Sentry failures are swallowed too.
 *
 * `correlationId` rides on `tags`, never `extra` — `beforeSend` scrubs
 * `user`/`extra`/`breadcrumbs` but not `tags`, so it is the only place the id
 * survives to correlate with the client door (do-not-regress E-2,
 * MONITORING_OPS § E). No PII is ever put on tags.
 *
 * Runtime note: both market routes are `ƒ` (dynamic, server-rendered on
 * demand), so this never runs during `next build` and needs no build-phase
 * guard. If 5.67 ever makes locale rendering static, revisit that — a build
 * would then emit one event per prerendered path.
 */
async function reportFetchFailure(
  endpoint: AnalyticsEndpoint,
  view: string,
  error: unknown,
  correlationId?: string
): Promise<null> {
  const err = error instanceof Error ? error : new Error(String(error));
  Logger.error(
    'market analytics fetch failed',
    { surface: 'market', endpoint, view, correlationId },
    err
  );
  try {
    const Sentry = await import('@sentry/nextjs');
    Sentry.captureException(err, {
      tags: { surface: 'market', endpoint, view, ...(correlationId ? { correlationId } : {}) },
    });
  } catch {
    /* Sentry absent or uninitialised in this runtime — degradation still holds. */
  }
  return null;
}

export interface AnalyticsFetchOptions {
  /** Middleware's `x-request-id`, for server↔client correlation (E-2). */
  correlationId?: string;
  /** Evaluation instant for read-time freshness (5.173). Injected for tests. */
  now?: Date;
}

/**
 * One-shot composite — invoked by the /market view shell RSC. Falls through
 * individual fetcher failures so a single source going dark does not blank
 * the page, and REPORTS each one (5.299).
 *
 * The options bag carries per-request context (the correlation id, and the clock `now`
 * that tests inject) without changing the positional arguments.
 */
export async function fetchInitialAnalyticsData(
  locale: SupportedLocale,
  view: string = DEFAULT_VIEW,
  options: AnalyticsFetchOptions = {}
): Promise<AnalyticsInitialData> {
  const { correlationId, now = new Date() } = options;
  const onFail = (endpoint: AnalyticsEndpoint) => (e: unknown) =>
    reportFetchFailure(endpoint, view, e, correlationId);

  const [regime, historical, signals, etfWeekFlows, dataStatus, methodology, productDisclaimer] =
    await Promise.all([
      fetchRegime(locale, view).catch(onFail('current-regime')),
      fetchHistoricalRegimes(view).catch(onFail('historical-regimes')),
      fetchSignals(locale, view).catch(onFail('signals')),
      fetchEtfWeekFlows(view).catch(onFail('etf-week-flows')),
      fetchDataStatus(view, now).catch(onFail('data-status')),
      fetchMethodology(view).catch(onFail('methodology')),
      fetchProductDisclaimer(view).catch(onFail('product-disclaimer')),
    ]);

  return {
    regime,
    historical,
    signals,
    etfWeekFlows,
    dataStatus,
    methodology,
    productDisclaimer,
  };
}
