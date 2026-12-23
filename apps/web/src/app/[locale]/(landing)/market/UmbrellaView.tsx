/**
 * The /market umbrella (M3 — plan v3 D-M3-3). Renders when the registry has
 * zero 'live-at-root' views and ≥1 'live' view (resolveRootRendering mode
 * 'umbrella' — the M3c activation state). UNREACHABLE until then: built
 * inert in M3a per the plan.
 *
 * One card per switcher destination in SPINE order (R-4: no sorting exists
 * here to get wrong). Band WORDS + direction only — no numbers (MM-2).
 * Cards degrade INDEPENDENTLY (CTO R-1′): a null feed renders that card's
 * label + a calm unavailable line, never blank, never dropped; all-degraded
 * → the umbrella-level outage banner (the shell's honesty pattern).
 */

import { headers } from 'next/headers';
import type { SupportedLocale } from '@diboas/i18n/server';
import { SEOMetadataFactory } from '@/lib/seo';
import { StructuredData } from '@/components/SEO/StructuredData';
import { PageI18nProvider } from '@/components/Providers';
import { loadPageNamespaces } from '@/lib/i18n/pageNamespaceLoader';
import { SectionErrorBoundary } from '@/lib/errors/SectionErrorBoundary';
import { MinimalFooter } from '@/components/Layout/Footer/MinimalFooter';
import { MarketCtaBand, MarketInteractionTracker } from '@/components/Market';
import { MARKET_EVENTS } from '@/lib/market/constants';
import { Container } from '@/components/UI/Container';
import { LocaleLink } from '@/components/UI/LocaleLink';
import {
  B2C_FOOTER_NAV,
  B2C_FOOTER_DISCLOSURES,
  MARKET_FOOTER_EXTRA_DISCLOSURES,
} from '@/config/landing-b2c';
import { ProductDisclaimer } from '@/components/Analytics';
import { HostRegulatoryDisclaimer } from '@/components/Legal';
import { fetchInitialAnalyticsData } from '@/lib/analytics-sdk/mock-client.server';
import { marketCollectionSchema } from '@/lib/market/structuredData';
import { umbrellaCardModel, type UmbrellaCardModel } from '@/lib/market/umbrellaModel';
import { switcherDestinations, viewPath } from '@/lib/market/viewRegistry';
import { BACKDROP_CONDITIONS, regimeLabelMap, editionDate } from '@/lib/market/presentationState';
import { MarketHero } from './MarketHero';
import { MarketViewSwitcher } from './MarketViewSwitcher';
import { PriceSource } from './PriceSource';
import { TextSection } from './TextSection';
import styles from './page.module.css';

const CONDITION_LABEL_KEYS: Record<string, string> = Object.fromEntries(
  BACKDROP_CONDITIONS.map((c) => [c.id, c.key])
);

interface UmbrellaViewProps {
  locale: SupportedLocale;
}

export async function UmbrellaView({ locale }: UmbrellaViewProps) {
  const pageMessages = await loadPageNamespaces(locale, ['market', 'landing-b2c']);
  const t = (key: string, fallback: string) => pageMessages[`market.${key}`] ?? fallback;

  const destinations = switcherDestinations();
  // 5.299: see MarketViewShell — one read of the request id for all cards.
  const correlationId = (await headers()).get('x-request-id') ?? undefined;
  const perDestination = await Promise.all(
    destinations.map(async (view) => ({
      view,
      data: await fetchInitialAnalyticsData(locale, view.slug, { correlationId }),
    }))
  );
  const cards: { model: UmbrellaCardModel; label: string }[] = perDestination.map(
    ({ view, data }) => ({
      model: umbrellaCardModel(view, data),
      label: pageMessages[`market.views.${view.slug}`] ?? view.slug,
    })
  );
  const allDegraded = cards.length > 0 && cards.every((c) => !c.model.available);

  // Shared-run vintage for the schema + hero date: the first available
  // scored destination's regime (all destinations ride the same weekly run).
  const sharedRegime = perDestination.find((d) => d.data.regime)?.data.regime ?? null;
  const productDisclaimer =
    perDestination.find((d) => d.data.productDisclaimer)?.data.productDisclaimer ?? null;

  const siteUrl = process.env.NEXT_PUBLIC_BASE_URL || 'https://diboas.com';
  const heroTitle = t('hero.title', 'Adelaide Market');
  const heroSubtitle = t(
    'hero.subtitle',
    'A conversation about what happened in the markets, what we are watching this week, and how understanding all of it can help you reach your goals.'
  );

  const breadcrumbData = SEOMetadataFactory.generateBreadcrumbs(
    [
      { name: 'Home', url: '/' },
      { name: heroTitle, url: '/market' },
    ],
    locale
  );
  const collectionData = marketCollectionSchema({
    locale,
    siteUrl,
    name: heroTitle,
    description: t(
      'seo.description',
      'A calm read on the financial markets, starting with Bitcoin. Understand the environment, not the next price move.'
    ),
    lastUpdatedAt: sharedRegime?.last_updated_at,
    itemPaths: destinations.map((v) => viewPath(v)),
  });

  const regimeLabels: Record<string, string> = regimeLabelMap(t);
  const directionLabel = (d: 'up' | 'down' | 'held') =>
    d === 'up'
      ? t('umbrella.direction.up', 'improved this week')
      : d === 'down'
        ? t('umbrella.direction.down', 'eased this week')
        : t('umbrella.direction.held', 'held this week');

  const linkText = (slug: string, label: string) =>
    slug === 'bitcoin'
      ? t('umbrella.links.bitcoin', 'Understand what happened with Bitcoin')
      : slug === 'backdrop'
        ? t('umbrella.links.backdrop', 'Understand the conditions behind the markets')
        : label;

  return (
    <PageI18nProvider pageMessages={pageMessages}>
      <StructuredData
        data={[breadcrumbData, collectionData].filter(Boolean) as Record<string, unknown>[]}
      />

      <div className={`main-page-wrapper ${styles.editorial}`}>
        <MarketHero
          title={heroTitle}
          line={heroSubtitle}
          updatedAt={sharedRegime?.last_updated_at}
          locale={locale}
          dateFirst
        />

        <MarketViewSwitcher
          activeSlug="umbrella"
          labelFor={(v) => pageMessages[`market.views.${v.slug}`] ?? v.slug}
          navLabel={t('umbrella.switcherAriaLabel', 'Market views')}
        />

        {allDegraded ? (
          <Container size="md">
            <div className={styles.outageBanner} role="status">
              <strong>{t('fallback.outageTitle', 'Live data is temporarily unavailable')}</strong>
              <span>
                {t(
                  'fallback.outageBody',
                  'We are reconnecting to our data sources. Past readings are kept.'
                )}
              </span>
            </div>
          </Container>
        ) : null}

        <Container size="md">
          <SectionErrorBoundary
            sectionId="market-umbrella-cards"
            sectionType="dashboard"
            enableReporting
            context={{ page: 'market', section: 'umbrella' }}
          >
            <section className={styles.section}>
              <ul className={styles.umbrellaGrid}>
                {cards.map(({ model, label }) => (
                  <li key={model.slug} className={styles.umbrellaCard}>
                    <h2 className={styles.umbrellaCardTitle}>{label}</h2>
                    {/* Someone telling you the week, then the state in small words. No score
                        number (MM-2). An edition without lines shows the state row alone. */}
                    {!model.available ? (
                      <p className={styles.umbrellaCardRead}>
                        {t('umbrella.cardUnavailable', 'This read is temporarily unavailable.')}
                      </p>
                    ) : (
                      <>
                        {model.lines.map((line) => (
                          <p key={line} className={styles.umbrellaCardPlain}>
                            {line}
                          </p>
                        ))}
                        {model.grammar === 'scored' && model.bandCode ? (
                          <p className={styles.umbrellaCardMeta} data-band={model.bandCode}>
                            <strong>{regimeLabels[model.bandCode] ?? model.bandCode}</strong>
                            {model.direction ? <> · {directionLabel(model.direction)}</> : null}
                          </p>
                        ) : model.conditions ? (
                          <p className={styles.umbrellaCardMeta}>
                            {model.conditions
                              .map((c) => {
                                const key = CONDITION_LABEL_KEYS[c.id];
                                return t(`umbrella.conditions.${key}.${c.word}`, key);
                              })
                              .join(' · ')}
                          </p>
                        ) : null}
                      </>
                    )}
                    {/* The link is its own few words, so a screen reader hears where it goes and
                        not the whole card; CSS stretches it over the card. */}
                    <LocaleLink
                      href={model.path}
                      prefetch={false}
                      className={styles.umbrellaCardLink}
                      data-market-event={MARKET_EVENTS.VIEW_SWITCHED}
                      data-market-value={model.slug}
                    >
                      {linkText(model.slug, label)}
                    </LocaleLink>
                  </li>
                ))}
              </ul>
              <PriceSource
                t={t}
                date={editionDate(sharedRegime?.summary.story?.price_day ?? undefined, locale)}
              />
            </section>
          </SectionErrorBoundary>
          <TextSection
            step="why"
            title={t('steps.why', 'Why it matters')}
            paragraphs={[
              t(
                'umbrella.why',
                'The dollar, interest rates and the markets can seem far away, but they touch everyday things: what a trip costs, the terms of a loan, what your savings can buy. Here we tell you what happened, in plain words. What you do with it is up to you.'
              ),
            ]}
          />
        </Container>

        <MarketInteractionTracker view="umbrella" />
        <MarketCtaBand
          locale={locale}
          headline={t('cta.headline', 'What do you want to achieve?')}
          body={t(
            'cta.body',
            'Try giving your money a goal in Practice, our App. It runs on play money, so no real money moves.'
          )}
          shareLabel={t('cta.share', 'Share')}
          shareCopied={t('cta.shareCopied', 'Link copied')}
          shareUrl={`${siteUrl}/${locale}/market`}
          shareText={t(
            'cta.shareText',
            'Adelaide Market: a calm read on the financial markets, without the noise.'
          )}
          shareTitle={heroTitle}
        />

        <section className={styles.method}>
          <Container size="md">
            {/* The source note (founder 2026-11-11, DR-2026-11-11-market-cleanup-decisions item 5):
                one plain sentence replaces the methodology heading, lead, "coming soon" link and
                "Powered by" line; the two regulatory disclaimers below stay. */}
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
