/**
 * Market view shell (M2 — plan v3 D-M2-2/D-M2-5). THE single composition for
 * every market view: `/market` (the root view) and `/market/[view]` (live
 * views) both render this — one shell, no per-view page forks (principles
 * #4/#6). Extracted verbatim from the pre-M2 `page.tsx` with the eight
 * single-market couplings parameterized through the view registry:
 * namespace, data loader, source-label map, canonical/share path, breadcrumb,
 * article schema inputs, metadata (in `viewMetadata.ts`), and the hero copy
 * prefix.
 *
 * Grammar seam (D-M2-5): a 'scored' view (Bitcoin) is composed here, with the score in sight;
 * a 'state' view (the Backdrop) carries no score and is composed by StateViewSections.
 */

import { headers } from 'next/headers';
import type { SupportedLocale } from '@diboas/i18n/server';
import type { FallbackMessages } from '@/lib/analytics-sdk/types';
import { SEOMetadataFactory } from '@/lib/seo';
import { StructuredData } from '@/components/SEO/StructuredData';
import { PageI18nProvider } from '@/components/Providers';
import { loadPageNamespaces } from '@/lib/i18n/pageNamespaceLoader';
import { SectionErrorBoundary } from '@/lib/errors/SectionErrorBoundary';
import { MinimalFooter } from '@/components/Layout/Footer/MinimalFooter';
import { MarketCtaBand, MarketInteractionTracker } from '@/components/Market';
import { MARKET_EVENTS } from '@/lib/market/constants';
import { Container } from '@/components/UI/Container';
import {
  B2C_FOOTER_NAV,
  B2C_FOOTER_DISCLOSURES,
  MARKET_FOOTER_EXTRA_DISCLOSURES,
} from '@/config/landing-b2c';
import nextDynamic from 'next/dynamic';
import {
  RegimeScore,
  RegimeLabel,
  ConfidenceBadge,
  CalmSummary,
  EtfWeekChart,
  SignalCardsGrid,
  DataFreshnessBadge,
  ProductDisclaimer,
} from '@/components/Analytics';
// HistoricalRegimeChart is below-fold (renders after CalmSummary + SignalCardsGrid);
// lazy-load its JS chunk to free main-thread time for above-fold hydration.
// SSR stays on (no `ssr: false`) so the chart's SVG still ships in initial HTML
// for no-JS users and search engines.
const HistoricalRegimeChart = nextDynamic(() =>
  import('@/components/Analytics').then((m) => ({ default: m.HistoricalRegimeChart }))
);
import { HostRegulatoryDisclaimer } from '@/components/Legal';
import { fetchInitialAnalyticsData } from '@/lib/analytics-sdk/mock-client.server';
import { marketArticleSchema } from '@/lib/market/structuredData';
import { viewPath, type MarketViewDef } from '@/lib/market/viewRegistry';
import { MarketViewSwitcher } from './MarketViewSwitcher';
import { StateViewSections } from './StateViewSections';
import { MarketHero } from './MarketHero';
import { FundExample, GoalExample } from './Examples';
import { PriceSource } from './PriceSource';
import { TextSection } from './TextSection';
import styles from './page.module.css';

import {
  coverageNotes,
  historicalDateLabels,
  historicalMonthLabels,
  regimeLabelMap,
  lowConfidenceReason,
  editionDate,
  groupsInReadingOrder,
  outageKind,
} from '@/lib/market/presentationState';
import { etfWeekChartModel } from '@/lib/market/etfWeekChart';
import { historyChartMax } from '@/lib/market/historyAxis';

interface MarketViewShellProps {
  locale: SupportedLocale;
  view: MarketViewDef;
}

export async function MarketViewShell({ locale, view }: MarketViewShellProps) {
  // Grammar branch (M3a): 'scored' renders the gauge/signals/history
  // composition; 'state' renders the condition composition
  // (StateViewSections) — shared chrome (hero/outage/data-status/CTA/
  // methodology/footer) is common to both.

  // The shared 'market' namespace always loads (page chrome + the switcher's
  // per-view labels at market.views.<slug> — a view's OWN namespace is only
  // loaded for the view being rendered, so cross-view labels live in the
  // shared namespace). Deduped for the root view where both are 'market'.
  const namespaces = Array.from(new Set(['market', view.namespace, 'landing-b2c']));
  const pageMessages = await loadPageNamespaces(locale, namespaces);

  // 5.299: pass middleware's x-request-id so a failed endpoint read is
  // correlatable with the client door. Absent id simply omits the tag.
  const correlationId = (await headers()).get('x-request-id') ?? undefined;
  const initialData = await fetchInitialAnalyticsData(locale, view.slug, { correlationId });

  const path = viewPath(view);

  // i18n keys read directly from the namespace dictionary so server components
  // can pass strings down to the market components without going through the
  // client-only `useTranslation` hook.
  // M3a FALLBACK CHAIN (plan v3 D-M3-4, the critical audit finding): view
  // namespace → shared 'market' namespace → literal. Without the middle step,
  // a view whose namespace ≠ 'market' would silently resolve all 47 shared
  // keys to EN literals in de/es/pt-BR. For the root view (namespace =
  // 'market') the chain is behavior-identical to the old single prefix.
  // NOTE: the switcher's cross-view labels (market.views.<slug>) bypass t()
  // by design — shared-namespace-direct; the chain governs view-prefixed keys.
  const t = (key: string, fallback: string) =>
    pageMessages[`${view.namespace}.${key}`] ?? pageMessages[`market.${key}`] ?? fallback;

  // 3-level breadcrumbs for subpath views (M3b): Home → Adelaide Market →
  // the view; the root view keeps the 2-level trail.
  const marketPageName = pageMessages['market.hero.title'] ?? 'Adelaide Market';
  const home = pageMessages['landing-b2c.seo.jsonLd.breadcrumbHome'] ?? 'Home';
  const breadcrumbData = SEOMetadataFactory.generateBreadcrumbs(
    view.status === 'live-at-root'
      ? [
          { name: home, url: '/' },
          { name: marketPageName, url: path },
        ]
      : [
          { name: home, url: '/' },
          { name: marketPageName, url: '/market' },
          {
            name: pageMessages[`market.views.${view.slug}`] ?? t('hero.title', 'Adelaide Market'),
            url: path,
          },
        ],
    locale
  );

  // Article JSON-LD (iter-4 §3.4). Sourced from the editorial regime data via
  // `marketArticleSchema()` — datePublished = regime.last_updated_at. Helper
  // returns null when regime is missing or last_updated_at is not ISO-8601;
  // `<StructuredData data={[...].filter(Boolean)} />` filters it out so the
  // page still emits breadcrumbs even when Article cannot.
  const siteUrl = process.env.NEXT_PUBLIC_BASE_URL || 'https://diboas.com';
  const articleDescription = t(
    'seo.description',
    'A calm read on the financial markets, starting with Bitcoin. Understand the environment, not the next price move.'
  );
  const articleHeadline = t('hero.title', 'Adelaide Market');
  const articleData = marketArticleSchema({
    data: initialData,
    locale,
    siteUrl,
    description: articleDescription,
    headline: articleHeadline,
    path,
  });

  const heroTitle = t('hero.title', 'Adelaide Market');
  const heroSubtitle = t(
    'hero.subtitle',
    'A conversation about what happened in the markets, what we are watching this week, and how understanding all of it can help you reach your goals.'
  );

  const confidenceLabels = {
    HIGH: t('dashboard.confidence.HIGH', 'High confidence'),
    MODERATE: t('dashboard.confidence.MODERATE', 'Moderate confidence'),
    LOW: t('dashboard.confidence.LOW', 'Low confidence'),
  } as const;

  const regimeLabels = regimeLabelMap(t);

  const freshnessLabels = {
    FRESH: t('dashboard.freshness.FRESH', 'Fresh'),
    DELAYED: t('dashboard.freshness.DELAYED', 'Delayed'),
    STALE: t('dashboard.freshness.STALE', 'Stale'),
    UNAVAILABLE: t('dashboard.freshness.UNAVAILABLE', 'Unavailable'),
  } as const;

  const fallbackMessages: FallbackMessages = {
    outageTitle: t('fallback.outageTitle', 'Live data is temporarily unavailable'),
    outageBody: t(
      'fallback.outageBody',
      'We are reconnecting to our data sources. Past readings are kept.'
    ),
    partialOutageTitle: t('fallback.partialOutageTitle', 'Some data sources are delayed'),
    partialOutageBody: t(
      'fallback.partialOutageBody',
      'Most measures are up to date. One or more of our sources are running late, so confidence may be lower than usual.'
    ),
  };

  const regime = initialData.regime;
  const historical = initialData.historical;
  const signals = initialData.signals;
  const dataStatus = initialData.dataStatus;
  // The history chart's scale (5.915): the regime's, else the methodology's, else the ratified 14
  // (`historyChartMax`); the chart renders whenever it has history, as before.
  const maxScore = historyChartMax(regime?.max_score, initialData.methodology?.max_score);
  // 2026-10-21 (owner-approved copy): a LOW badge says why, from the causes the
  // read-time check recorded at the same instant. Nothing renders otherwise.
  const lowReason = lowConfidenceReason(
    dataStatus,
    (id) => (view.sourceLabelKeys[id] ? t(view.sourceLabelKeys[id], id) : id),
    locale,
    {
      lead: t('dashboard.lowReason.lead', 'Why confidence is low:'),
      etf: t(
        'dashboard.lowReason.etf',
        'we do not have complete, settled figures for money going into and out of the big Bitcoin funds (ETF flows). This measure counts for zero points until we do.'
      ),
      staleOne: t(
        'dashboard.lowReason.staleOne',
        '{sources} has not been updated on time, so this reading uses older data than usual.'
      ),
      staleOther: t(
        'dashboard.lowReason.staleOther',
        '{sources} have not been updated on time, so this reading uses older data than usual.'
      ),
      unavailable: t(
        'dashboard.lowReason.unavailable',
        '{count} of our data sources are not answering right now, so this reading looks at fewer measures than usual.'
      ),
    }
  );
  // 2026-10-18: reduced coverage while a signal is suspended (regime.coverage,
  // generator-written). Read from the data, never inferred here: the score note shows on the
  // cycles computed under it, the chart note for as long as the chart holds a paused week.
  const { score: coverageNote, chart: chartCoverageNote } = coverageNotes(
    regime?.coverage,
    // The notes appear only with a regime; they name the scale the score is read on (as before).
    regime?.max_score ?? 14,
    locale,
    {
      score: t(
        'dashboard.coverageNote',
        'Fewer measures than usual: we have paused the measure that follows money going into and out of the big Bitcoin funds (ETF flows) while we check its data. Its {points} points do not count, and the score is still read out of {max}. If the score changes because of this, that is a change in our data, not a move in the market.'
      ),
      pause: t(
        'dashboard.chartPauseNote',
        'From {since} to {date}, the scores leave out the fund-flow measure, which was paused. A change at either end can mix two things: that measure leaving or returning, and moves in the other measures.'
      ),
      gap: t(
        'dashboard.chartGapNote',
        'On {dates}, we had no reading for the fund-flow measure, so it is not part of the score there.'
      ),
      gapMoves: t(
        'dashboard.chartGapMovesNote',
        'Changes in the score around this gap ({dates}) can come from the gap itself, not only from the other measures.'
      ),
      chart: t(
        'dashboard.chartCoverageNote',
        'From {date}, the scores leave out the paused fund-flow measure. A change at that point can mix two things: its points coming out, and moves in the other measures.'
      ),
    }
  );
  // The ETF bars (plan MP-12): finished rows, or null when ETF-01 has no reading this week.
  const etfWeek = initialData.etfWeekFlows
    ? etfWeekChartModel(initialData.etfWeekFlows, locale, {
        title: t(
          'dashboard.etfWeek.title',
          'Money in and out of the big Bitcoin funds, day by day: {range}'
        ),
        amount: t('dashboard.etfWeek.amount', '${value} million'),
        amountOne: t('dashboard.etfWeek.amountOne', '${value} million'),
        totalOut: t(
          'dashboard.etfWeek.totalOut',
          'Over the week, {amount} more came out than went in.'
        ),
        totalIn: t(
          'dashboard.etfWeek.totalIn',
          'Over the week, {amount} more went in than came out.'
        ),
        totalEven: t(
          'dashboard.etfWeek.totalEven',
          'Over the week, about as much went in as came out.'
        ),
        day: t('dashboard.etfWeek.day', 'Day'),
        moreOut: t('dashboard.etfWeek.moreOut', 'More out'),
        moreIn: t('dashboard.etfWeek.moreIn', 'More in'),
        difference: t('dashboard.etfWeek.difference', 'Difference, in millions of US dollars'),
        shortWeek: t(
          'dashboard.etfWeek.shortWeek',
          'The US stock market was closed on {days}, so that week had {count} trading days.'
        ),
        source: t('dashboard.etfWeek.source', 'Source: {provider}.'),
        sourceEstimates: t(
          'dashboard.etfWeek.sourceEstimates',
          "Source: {provider}. These are the provider's estimates, not figures published by the funds."
        ),
      })
    : null;
  const productDisclaimer = initialData.productDisclaimer;
  const outage = outageKind(view.grammar, {
    hasRegime: Boolean(regime),
    signalGroups: signals?.signal_groups,
  });
  // An edition from before the story shows its summary under the same heading.
  const story = regime?.summary.story;
  const priceDate = editionDate(story?.price_day ?? undefined, locale);

  const sources = dataStatus?.sources ?? [];
  const shownSources =
    view.grammar === 'state' ? sources.filter((src) => view.sourceLabelKeys[src.source]) : sources;
  const priceSource = view.grammar === 'scored' ? <PriceSource t={t} date={priceDate} /> : null;

  return (
    <PageI18nProvider pageMessages={pageMessages}>
      <StructuredData
        data={[breadcrumbData, articleData].filter(Boolean) as Record<string, unknown>[]}
      />

      {/* 2026-10-21: no client data provider. The old provider received the whole page's data
          as a client prop (~27 KB per page in the RSC payload) and no component read it:
          every section renders on the server from `initialData`, read by the server
          fetchers in `mock-client.server.ts`. */}
      <div className={`main-page-wrapper ${styles.editorial}`}>
        <MarketHero
          title={heroTitle}
          line={heroSubtitle}
          updatedAt={regime?.last_updated_at ?? dataStatus?.last_successful_update_at ?? undefined}
          locale={locale}
        />

        {/* View switcher (D-M2-6): renders null until the registry exposes a
              second destination — invisible in M2 by design. */}
        <MarketViewSwitcher
          activeSlug={view.slug}
          labelFor={(v) => pageMessages[`market.views.${v.slug}`] ?? v.slug}
          navLabel={pageMessages['market.umbrella.switcherAriaLabel'] ?? 'Market views'}
        />

        {/* Outage banner (B-2, robustness / Principle-7 fix): without the data the page is made of
              it says so instead of collapsing in silence. Which data that is depends on the page
              (`outageKind`). The per-source DELAYED/UNAVAILABLE states stay with the freshness
              badges, so this never noises on ordinary lag. */}
        {outage === 'full' ? (
          <Container size="md">
            <div className={styles.outageBanner} role="status">
              <strong>{fallbackMessages.outageTitle}</strong>
              <span>{fallbackMessages.outageBody}</span>
            </div>
          </Container>
        ) : outage === 'partial' ? (
          <Container size="md">
            <div className={styles.outageBanner} role="status">
              <strong>{fallbackMessages.partialOutageTitle}</strong>
              <span>{fallbackMessages.partialOutageBody}</span>
            </div>
          </Container>
        ) : null}

        <Container size="md">
          {view.grammar === 'scored' && regime ? (
            <SectionErrorBoundary
              sectionId="market-regime-band"
              sectionType="dashboard"
              enableReporting
              context={{ page: 'market', section: 'regime', view: view.slug }}
            >
              <TextSection
                step="happened"
                title={t('steps.happened', 'What happened')}
                paragraphs={story?.happened.length ? story.happened : [regime.summary.plain]}
              />
              {/* The score is never behind a fold and never before the story (gate MARKET-ORDER-1). */}
              <TextSection step="reading" title={t('steps.reading', 'Our reading')}>
                <div className={styles.gaugeWrap}>
                  <RegimeScore
                    // 5.390: a client component receives only the fields its
                    // props declare. Passing the whole loaded JSON serialised
                    // its internal `_comment` / `_translation_status` notes
                    // into every page's payload.
                    data={{
                      score: regime.score,
                      max_score: regime.max_score,
                      regime_code: regime.regime_code,
                    }}
                    ariaLabel={t('dashboard.scoreAriaLabel', 'Current macro environment score')}
                  />
                  <div className={styles.pills}>
                    <RegimeLabel data={regime} labels={regimeLabels} />
                    <ConfidenceBadge
                      // 5.173 rider: the badge and the panel below it are ONE
                      // concept (doc-07 §21.1) — 5.131 exists because they
                      // disagreed once already. `summary.confidence_level` is
                      // the BUILD-time twin, frozen at `computed_at`; once the
                      // panel re-evaluates freshness at read time, reading the
                      // frozen field here would reinstate 5.131 in the opposite
                      // direction: a HIGH badge above two DELAYED sources.
                      // Take the live value, and fall back to the frozen one
                      // only when the panel itself failed to load.
                      level={dataStatus?.overall_confidence ?? regime.summary.confidence_level}
                      labels={confidenceLabels}
                    />
                  </div>
                </div>
                {lowReason ? (
                  <p className={styles.confidenceReason} data-market-low-reason>
                    <strong>{lowReason.lead}</strong> {lowReason.sentences.join(' ')}
                  </p>
                ) : null}
                {coverageNote ? (
                  <p className={styles.coverageNote} data-market-coverage-note>
                    {coverageNote}
                  </p>
                ) : null}
              </TextSection>
              <TextSection
                step="why"
                title={t('steps.why', 'Why it matters')}
                paragraphs={[
                  t(
                    'why',
                    "Bitcoin's price can change a lot in a few days, and the price alone does not tell you much about what is going on around it. So every week we look at four things: Bitcoin's own trend, money conditions, the money going into and out of the big funds, and how Bitcoin compares with gold and the Nasdaq stock index, along with how that index is doing. That gives you context. It says nothing about where the price goes next."
                  ),
                ]}
              />
              <TextSection
                step="watching"
                title={t('steps.watching', 'What we are watching')}
                paragraphs={[story?.watching]}
              />
              <TextSection
                step="life"
                title={t('steps.life', 'What it has to do with your life')}
                paragraphs={[
                  t(
                    'life',
                    'Think of something you want by a certain date: a trip, a course, a new home. If the money for it is in something whose value changes a lot, like Bitcoin, you cannot know today how much there will be on that day. Our reading cannot tell you either: it describes the conditions now, not your goal and not the future.'
                  ),
                ]}
              >
                <GoalExample t={t} />
              </TextSection>
            </SectionErrorBoundary>
          ) : null}

          {view.grammar === 'state' && signals ? (
            <StateViewSections viewSlug={view.slug} signalGroups={signals.signal_groups} t={t} />
          ) : null}

          {view.grammar === 'scored' && (signals?.signal_groups.length || regime) ? (
            <SectionErrorBoundary
              sectionId="market-signals"
              sectionType="dashboard"
              enableReporting
              context={{ page: 'market', section: 'signals', view: view.slug }}
            >
              <section className={styles.section}>
                <div className={styles.secHead}>
                  <h2 className={styles.h2}>
                    {t('dashboard.signalsSectionTitle', 'How we reached this reading')}
                  </h2>
                </div>
                {/* The rows render their own disclosure (M3.5); the grid takes no label props
                      (the unused ones were removed in C2-S G1). */}
                {signals?.signal_groups.length ? (
                  <SignalCardsGrid
                    groups={groupsInReadingOrder(signals.signal_groups)}
                    unavailableLabel={freshnessLabels.UNAVAILABLE}
                    signalContent={{
                      'ETF-01': (
                        <>
                          <FundExample t={t} />
                          {etfWeek ? <EtfWeekChart chart={etfWeek} /> : null}
                        </>
                      ),
                    }}
                    openSignals={etfWeek ? ['ETF-01'] : undefined}
                  />
                ) : null}
                {/* The analyst memo, unchanged, behind a native <details> (no JS needed). Its measure
                      belongs to CalmSummary (52ch): no className here (5.373). */}
                {regime ? (
                  <details
                    className={styles.memoFold}
                    data-market-event={MARKET_EVENTS.MEMO_OPENED}
                  >
                    <summary className={styles.memoToggle}>
                      {t('dashboard.memoToggle', 'Read the full weekly memo')}
                    </summary>
                    <CalmSummary data={regime.summary} length="detailed" />
                  </details>
                ) : null}
              </section>
            </SectionErrorBoundary>
          ) : null}

          {view.grammar === 'scored' &&
          historical &&
          historical.snapshots.length > 0 &&
          !historical.synthetic_seed ? (
            <SectionErrorBoundary
              sectionId="market-historical"
              sectionType="dashboard"
              enableReporting
              context={{ page: 'market', section: 'historical', view: view.slug }}
            >
              <section className={styles.section}>
                <div className={styles.secHead}>
                  <h2 className={styles.h2}>{t('dashboard.historicalTitle', 'Score over time')}</h2>
                  <p className={styles.secLead}>
                    {t(
                      'dashboard.historicalLead',
                      'How the score has moved, week by week, since we started publishing this reading.'
                    )}
                  </p>
                </div>
                <HistoricalRegimeChart
                  data={{ snapshots: historical.snapshots }}
                  range="1Y"
                  ariaLabel={t(
                    'dashboard.historicalAriaLabel',
                    'Macro environment score for each week since the framework went live'
                  )}
                  tableLabels={{
                    date: t('dashboard.historicalTableDate', 'Date'),
                    score: t('dashboard.historicalTableScore', 'Score'),
                    regime: t('dashboard.historicalTableRegime', 'Regime'),
                  }}
                  regimeLabels={regimeLabels}
                  dateLabels={historicalDateLabels(historical.snapshots, locale)}
                  monthLabels={historicalMonthLabels(historical.snapshots, locale)}
                  maxScore={maxScore}
                />
                {chartCoverageNote ? (
                  <p className={styles.coverageNote} data-market-chart-coverage-note>
                    {chartCoverageNote}
                  </p>
                ) : null}
              </section>
            </SectionErrorBoundary>
          ) : null}

          {dataStatus && shownSources.length > 0 ? (
            <SectionErrorBoundary
              sectionId="market-data-status"
              sectionType="dashboard"
              enableReporting
              context={{ page: 'market', section: 'data-status', view: view.slug }}
            >
              <section className={styles.section}>
                <div className={styles.secHead}>
                  <h2 className={styles.h2}>{t('dashboard.dataStatusTitle', 'Data sources')}</h2>
                  <p className={styles.secLead}>
                    {t(
                      'dashboard.dataStatusLead',
                      'How up to date each of our data sources is right now.'
                    )}
                  </p>
                </div>
                <ul className={styles.srcPills}>
                  {shownSources.map((src) => (
                    <li key={src.source}>
                      <DataFreshnessBadge
                        source={src.source}
                        label={
                          view.sourceLabelKeys[src.source]
                            ? t(view.sourceLabelKeys[src.source], src.source)
                            : src.source
                        }
                        status={src.status}
                        labels={freshnessLabels}
                      />
                    </li>
                  ))}
                </ul>
                {priceSource}
              </section>
            </SectionErrorBoundary>
          ) : (
            // Tied to the price, not to the panel: a price is never shown without its source.
            priceSource
          )}
        </Container>

        {/* The invitation to Practice, after everything about the market, and share. */}
        <MarketInteractionTracker key={view.slug} view={view.slug} />
        <MarketCtaBand
          locale={locale}
          headline={t('cta.headline', 'What do you want to achieve?')}
          body={t(
            'cta.body',
            'Try giving your money a goal in Practice, our App. It runs on play money, so no real money moves.'
          )}
          shareLabel={t('cta.share', 'Share')}
          shareCopied={t('cta.shareCopied', 'Link copied')}
          shareUrl={`${siteUrl}/${locale}${path}`}
          shareText={t(
            'cta.shareText',
            'Adelaide Market: a calm read on the financial markets, without the noise.'
          )}
          shareTitle={t('hero.title', 'Adelaide Market')}
        />

        {/* Source and disclaimers — dark editorial block (full-bleed). */}
        <section className={styles.method}>
          <Container size="md">
            {/* The source note (founder 2026-11-11, DR-2026-11-11-market-cleanup-decisions item 5):
                one plain sentence replaces the methodology heading, lead, "coming soon" link and
                "Powered by" line; the two regulatory disclaimers below stay. The Bitcoin view
                names the ETF source, so its own namespace says who calculates the scores
                instead (founder 2026-12-23). */}
            <p className={styles.dataSource}>
              {t('dashboard.dataSource', 'All data comes from diBoaS Analytics.')}
            </p>

            {productDisclaimer ? (
              <ProductDisclaimer
                text={productDisclaimer.text[locale] ?? productDisclaimer.text.en}
              />
            ) : null}

            <HostRegulatoryDisclaimer
              className={styles.methodNote}
              text={t(
                'disclaimer.host.regulatory',
                'diBoaS does not provide investment advice. The framework on this page summarizes the macro and structural environment of the markets it covers for educational purposes only. Crypto-asset values are highly volatile and your capital is at risk. Information is intended for residents of the EU, US, UK, and Brazil where local distribution is permitted; nothing here constitutes a solicitation in any other jurisdiction.'
              )}
            />
          </Container>
        </section>

        <MinimalFooter
          taglineKey="landing-b2c.footer.tagline"
          navLinks={B2C_FOOTER_NAV}
          disclosureKeys={B2C_FOOTER_DISCLOSURES}
          extraDisclosureKeys={MARKET_FOOTER_EXTRA_DISCLOSURES}
        />
      </div>
    </PageI18nProvider>
  );
}
