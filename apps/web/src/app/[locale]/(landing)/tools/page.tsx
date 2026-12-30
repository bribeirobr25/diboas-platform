import { notFound } from 'next/navigation';
import { isValidLocale, SUPPORTED_LOCALES, type SupportedLocale } from '@diboas/i18n/server';
import { PageI18nProvider } from '@/components/Providers';
import { loadPageNamespaces } from '@/lib/i18n/pageNamespaceLoader';
import { StructuredData } from '@/components/SEO/StructuredData';
import { ToolsIndex, TOOLS_VIEWS, type ToolsView } from '@/components/Sections/ToolsIndex';
import { MinimalFooter } from '@/components/Layout/Footer/MinimalFooter';
import { B2C_FOOTER_NAV, B2C_FOOTER_DISCLOSURES } from '@/config/landing-b2c';
import { seoService } from '@/lib/seo';
import { socialCardMetadata } from '@/lib/seo/socialCard';
import {
  buildToolsIndexStructuredData,
  visibleTools,
  SHIPPED_TOOLS,
  TOOL_DESCRIPTORS,
  type ToolKey,
  type ToolSectionKey,
} from '@/lib/tools';
import type { Metadata } from 'next';
import type { LocalePageProps } from '@/types/page';
import { pageTitle } from '@/lib/seo/pageTitle';
import { RESOURCES, type Resource } from '@/lib/tools-resources/registry';
import { resourceHeading, resourceText } from '@/lib/tools-resources/texts';

export const dynamic = 'force-dynamic';

interface ToolsPageProps extends LocalePageProps {
  searchParams?: Promise<{ for?: string; view?: string }>;
}

const SECTIONS: ReadonlyArray<ToolSectionKey> = ['start', 'grow', 'protect', 'target', 'business'];

export async function generateMetadata({ params }: ToolsPageProps): Promise<Metadata> {
  const { locale } = await params;
  const validLocale = (isValidLocale(locale) ? locale : 'en') as SupportedLocale;
  const messages = await loadPageNamespaces(validLocale, ['tools-shared']);
  // English as x-default, as Learn and the workbook do (docs #501 P2).
  const languages = SUPPORTED_LOCALES.reduce<Record<string, string>>(
    (acc, lang) => {
      acc[lang] = seoService.generateCanonicalUrl('/tools', lang);
      return acc;
    },
    { 'x-default': seoService.generateCanonicalUrl('/tools', 'en') }
  );
  const title =
    messages['tools-shared.landing.seo.title'] ?? 'Money Tools: free financial calculators';
  const description =
    messages['tools-shared.landing.seo.description'] ??
    'Free money calculators to plan your retirement, emergency fund, and savings goals.';

  return {
    title: pageTitle(title),
    description,
    // SEO-6: emit the render-ready `tools` OG template as a social card.
    ...(await socialCardMetadata('tools', title, description, validLocale)),
    alternates: {
      canonical: seoService.generateCanonicalUrl('/tools', validLocale),
      languages,
    },
  };
}

export default async function ToolsLandingPage({ params, searchParams }: ToolsPageProps) {
  const { locale: localeParam } = await params;
  const locale = localeParam as SupportedLocale;

  if (!isValidLocale(locale)) {
    notFound();
  }

  const sp = (await searchParams) ?? {};
  // C41 close (2026-05-25): explicit allowlist for ?for= audience filter. Pre-fix,
  // any value other than `business` silently fell through to `null` (show all),
  // so a typo'd marketing link `?for=biz` rendered the unfiltered page with no
  // signal. When a new audience is added (e.g. retail), extend VALID_AUDIENCES.
  const VALID_AUDIENCES = ['business'] as const;
  type AudienceFilter = (typeof VALID_AUDIENCES)[number];
  const audienceFilter: AudienceFilter | null =
    typeof sp.for === 'string' && (VALID_AUDIENCES as readonly string[]).includes(sp.for)
      ? (sp.for as AudienceFilter)
      : null;

  // Docs #427: `?view=`, same allowlist rule. The business filter belongs to the calculators, so it wins.
  const view: ToolsView =
    audienceFilter !== null
      ? 'calculators'
      : (((TOOLS_VIEWS as readonly string[]).find((v) => v === sp.view) as ToolsView | undefined) ??
        'overview');

  // Load every shipped tool's namespace so the cards on the landing render
  // their titles + taglines. Forgetting one here yields icon-only cards on
  // the landing — verified during 6D audit.
  const [pageMessages, resourceMessages] = await Promise.all([
    loadPageNamespaces(locale, [
      'tools-shared',
      ...SHIPPED_TOOLS.map((toolKey) => `tools-${toolKey}`),
      'landing-b2c',
    ]),
    // Rendered here and never sent to the browser as a catalogue.
    loadPageNamespaces(locale, ['tools-resources']),
  ]);

  const get = (k: string, fallback = ''): string => pageMessages[k] ?? fallback;
  const resource = (k: string): string => resourceMessages[`tools-resources.${k}`];

  // UX-15 (F-7 upgrade, founder-approved 2026-07-11): each section states its
  // real calculator count — a verifiable number, resolved server-side because
  // `get` is a flat lookup (no ICU interpolation client-side).
  const countFor = (n: number): string =>
    n === 1
      ? get('tools-shared.landing.sections.countOne')
      : get('tools-shared.landing.sections.countOther').replace('{count}', String(n));

  const sections = Object.fromEntries(
    SECTIONS.map((section) => [
      section,
      {
        title: get(`tools-shared.landing.sections.${section}.title`),
        question: get(`tools-shared.landing.sections.${section}.question`),
        count: countFor(
          SHIPPED_TOOLS.filter((toolKey) => TOOL_DESCRIPTORS[toolKey].section === section).length
        ),
      },
    ])
  ) as Record<ToolSectionKey, { title: string; question: string; count: string }>;

  const cards = Object.fromEntries(
    SHIPPED_TOOLS.map((toolKey) => {
      const namespace = `tools-${toolKey}`;
      return [
        toolKey,
        {
          title: get(`${namespace}.landing.cardTitle`),
          tagline: get(`${namespace}.landing.cardTagline`),
        },
      ];
    })
  ) as Partial<Record<ToolKey, { title: string; tagline: string }>>;

  // The structured data names exactly the tools this view shows (docs #491 SD-02).
  const indexStructuredData = buildToolsIndexStructuredData({
    locale,
    shippedTools: visibleTools(SHIPPED_TOOLS, view, audienceFilter),
    toolNames: Object.fromEntries(
      SHIPPED_TOOLS.map((toolKey) => [toolKey, get(`tools-${toolKey}.landing.cardTitle`)])
    ) as Partial<Record<ToolKey, string>>,
  });

  // The first workbook's card shows its whole name, as before; a stacked title stands alone.
  const toCard = (r: Resource) => {
    const { title, subtitle, separator } = resourceHeading(r, resourceMessages);
    return {
      href: r.path,
      cover: r.editions[locale].cover,
      coverAlt: resourceText(r, resourceMessages, 'coverAlt'),
      kind: resourceText(r, resourceMessages, 'kind'),
      name: separator === ': ' ? `${title}: ${subtitle}` : title,
      about: r.group === 'challenges' ? subtitle : resourceText(r, resourceMessages, 'about'),
      badge: resourceText(r, resourceMessages, 'badge'),
      open: resource('workbook.open'),
    };
  };
  const CHALLENGES = RESOURCES.filter((r) => r.group === 'challenges');

  return (
    <PageI18nProvider pageMessages={pageMessages}>
      {indexStructuredData && <StructuredData data={[indexStructuredData]} />}
      <ToolsIndex
        locale={locale}
        shippedTools={SHIPPED_TOOLS}
        view={view}
        audienceFilter={audienceFilter}
        copy={{
          heroKicker: get('tools-shared.landing.hero.kicker'),
          heroHeadline: get('tools-shared.landing.hero.headline'),
          heroSubtitle: get('tools-shared.landing.hero.subtitle'),
          sections,
          cards,
          filterChip: {
            all: get('tools-shared.landing.filterChip.all'),
            business: get('tools-shared.landing.filterChip.business'),
            ariaLabel: get('tools-shared.landing.filterChip.ariaLabel'),
          },
          views: {
            name: resource('views.name'),
            overview: resource('views.overview'),
            calculators: resource('views.calculators'),
            resources: resource('views.materials'),
          },
          totalCount: countFor(SHIPPED_TOOLS.length),
          resources: {
            title: resource('views.materials'),
            intro: resource('intro'),
            // The first workbook's card shows its whole name, as before; a question stands alone.
            cards: RESOURCES.filter((r) => r.group === 'workbooks').map(toCard),
            group: {
              title: resourceText(CHALLENGES[0], resourceMessages, 'kind'),
              items: CHALLENGES.map(toCard),
            },
          },
        }}
      />
      <MinimalFooter
        taglineKey="landing-b2c.footer.tagline"
        navLinks={B2C_FOOTER_NAV}
        disclosureKeys={B2C_FOOTER_DISCLOSURES}
      />
    </PageI18nProvider>
  );
}
