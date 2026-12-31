# @diboas/i18n - Internationalization Package

Complete internationalization solution for the diBoaS platform with support for 4 locales.

> **Scope:** This README is the canonical **namespace registry** (the 48-namespace inventory below) plus the package API reference. For app-level integration patterns — the config-translation layer (`useConfigTranslation`, `valuesByKey`), locale detection in middleware, SEO-per-locale, and the architecture principles — see `docs/tech/internationalization.md`.

## Supported Locales

- `en` - English (default)
- `pt-BR` - Portuguese (Brazil)
- `es` - Spanish
- `de` - German

## Features

✅ **Automatic Locale Detection** - Browser language detection with fallback to English
✅ **Complete Translation Coverage** - 51 namespaces per locale across all 4 locales (see Translation Files below)
✅ **Server & Client Support** - Separate entry points for optimal bundle size
✅ **Type-Safe** - Full TypeScript support
✅ **Zero Hardcoded Values** - All text externalized to JSON files
✅ **React-Intl Integration** - Built on industry-standard react-intl

## Installation

```bash
pnpm add @diboas/i18n
```

## Usage

### Server Components (Next.js App Router)

For server components, use the `/server` entry point which doesn't include React dependencies:

```typescript
import { DEFAULT_LOCALE, SUPPORTED_LOCALES, isValidLocale, loadMessages } from '@diboas/i18n/server';

export default async function Page() {
  const locale = 'en';
  const messages = await loadMessages(locale, 'landing-b2c');

  return <div>{messages.hero.title}</div>;
}
```

### Client Components

For client components that need react-intl hooks, use the `/client` entry point:

```typescript
'use client';

import { I18nProvider, useTranslation, useMessage } from '@diboas/i18n/client';

function MyComponent() {
  const intl = useTranslation();
  const title = useMessage('hero.title');

  return <h1>{title}</h1>;
}
```

### Configuration Only

If you only need configuration constants, use `/config`:

```typescript
import { SUPPORTED_LOCALES, DEFAULT_LOCALE } from '@diboas/i18n/config';
```

## Translation Files

Translation files are organized by locale × namespace (51 namespaces per locale since calculator 12's `tools-payment-paths` was added on 2026-12-31, plan L29; 50 since talks C and D, `learn-received-money` and `learn-money-paths`, were added on 2026-12-30, docs #482; 48 since the two extra talks `learn-where-saving-can-come-from` and `learn-saving-at-your-pace` were added on 2026-12-30, docs #465; 46 after `strategies` left with `/strategies` on 2026-12-29, plan P34; before that added `financial-crises` for `/learn/financial-crises`, `payment-history` for `/learn/payment-history` and `story-timeline`, the interface texts every story timeline shares, 2026-12-25; before that `learn-library` for the Learn start page and its search, 2026-12-25; before that `tools-resources` for the free workbook on Money Tools, 2026-12-24; before that `stories` for the Learn stories (first `/learn/monetary-reforms`) and `gold-history` for `/learn/gold-history`, 2026-12-24; before that the three btc-history catalogues of `/learn/bitcoin-history`, plan P18, 2026-12-15; before that the demo's `preDemo` removed in plan P13 PR-1, 2026-11-19, and Dream Mode's `dreamMode` and `preDream` in PR-2, 2026-11-20; and `market-bitcoin.json` + `market-backdrop.json`, the Market Macro per-view namespaces, M3 2026-08-13):

```
packages/i18n/translations/{en, pt-BR, es, de}/
├── about.json                          # About page
├── btc-history-images.json             # /learn/bitcoin-history: image text and credits (synced from btc-history)
├── btc-history-stories.json            # /learn/bitcoin-history: the 125 stories (synced from btc-history)
├── btc-history-ui.json                 # /learn/bitcoin-history: interface text (synced from btc-history)
├── common.json                         # Navigation, buttons, forms
├── faq.json                            # FAQ content
├── gold-history.json                   # /learn/gold-history: glossary and the 22 stories
├── payment-history.json                # /learn/payment-history: glossary and the nine stories
├── financial-crises.json               # /learn/financial-crises: glossary and the twelve stories
├── story-timeline.json                 # Interface texts of every story timeline (buttons, labels, search, credits)
├── stories.json                  # the Learn stories, one entry each: /learn/monetary-reforms, /learn/franklin-compound-interest, /learn/growth-is-not-a-straight-line, /learn/germany-hyperinflation-1923, /learn/dollar-role-scenarios, /learn/stablecoins, /learn/phone-banking, /learn/hyperinflation-history
├── landing-b2b.json                    # B2B landing page (qualitative Two-Worlds cards + fee table)
├── landing-b2c.json                    # B2C landing page
├── landing-help.json                   # Help center
├── learn.json                          # Shared Learn texts: start page title, talk list, story cards, reading page
├── learn-library.json                  # /learn, /learn/conversations, /learn/stories: areas, search, topics, featured, search words (never shown)
├── learn-compound-interest.json        # Lesson 01 + Beat 2 vignettes + calculator
├── learn-money-objective.json          # Talk 2 (live 2026-07-16)
├── learn-pay-yourself-first.json       # Talk 3 (live 2026-07-16)
├── learn-ten-percent.json              # Talk 4 (live 2026-07-16)
├── learn-seventy-percent.json          # Talk 5 (live 2026-07-16)
├── learn-clearing-debt.json            # Talk 6 (live 2026-07-16)
├── learn-putting-it-together.json      # Talk 7 (live 2026-07-16)
├── learn-where-saving-can-come-from.json # Extra talk A (docs #465)
├── learn-saving-at-your-pace.json      # Extra talk B (docs #465)
├── market.json                         # Adelaide Market — BTC macro-regime dashboard (/market)
├── protocols.json                      # Protocol transparency
├── security.json                       # Security page
├── share.json                          # Social sharing
├── waitlist.json                       # Waitlist signup
├── tools-resources.json                # Money Tools: the free workbook, its page and the index views (/tools/resources/adelaide-money-workbook)
├── tools-shared.json                   # Cross-tool common copy (scenarios, disclaimer, hedge note, warnings, confidence labels)
├── tools-asset-history.json            # Asset History calculator (8 assets, per-asset descriptions, gain badge)
├── tools-card-fees.json                # B2B Card Fees calculator
├── tools-compound-interest.json        # Compound Interest tool page
├── tools-currency-depreciation.json    # Currency Depreciation tool
├── tools-emergency-fund.json           # Emergency Fund tool
├── tools-goal-savings.json             # Goal Savings tool
├── tools-idle-cash.json                # B2B Idle Cash tool
├── tools-inflation-impact.json         # Inflation Impact tool
├── tools-money-jobs.json               # Money Jobs tool (#11 — /tools entry point)
├── tools-retirement.json               # Retirement tool
├── tools-time-to-target.json           # Time-to-Target tool
└── legal/
    ├── cookies.json                    # Cookie policy
    ├── privacy.json                    # Privacy policy
    └── terms.json                      # Terms of use
```

Namespace parity across the 4 locales is enforced by `scripts/validate-translations.js` (run via `pnpm validate:translations`).

**`tools-shared` (Phase 6C):** cross-tool common copy — scenario captions (Conservative/Historical/Optimistic), action buttons, default disclaimer. The `disclaimer` key carries the Q5(B) Phase-7 currency-hedge sentence (4 locales). Scenario labels carry no currency suffix (the former `scenarios.digitalDollarSuffix` was deleted 2026-11-11, register `5.812`).

**Banned-term grep gate (Phase 7 Q4):** body copy must not contain `stablecoin`, `USDC`, `DeFi`, `tokenized`, `yield farming`, `liquidity pool`, `blockchain`, or `APY`/`APR` outside regulatory disclosure keys (`*.disclosure*`, `*.regulatoryFootnote*`, `*.tilaDisclosure*`, `*.usDisclosure*`). See `docs/audit/_archive/PRE_PHASE_7_TOOLS_POLISH.md` §5.3 for the bash gate.

## API Reference

### Server-Safe Functions

```typescript
// Load messages for a specific namespace (one of the 48 — see Translation Files)
loadMessages(locale: SupportedLocale, namespace: string): Promise<Messages>

// Load all namespaces
loadAllMessages(locale: SupportedLocale, namespaces?: string[]): Promise<Messages>

// Flatten nested messages for react-intl
flattenMessages(messages: object, prefix?: string): Record<string, string>

// Validate locale
isValidLocale(locale: string): boolean

// Get safe locale with fallback
getSafeLocale(locale: string | null | undefined): SupportedLocale
```

### Client Hooks

```typescript
// Get intl instance
useTranslation(): IntlShape

// Format message
useMessage(id: string, defaultMessage?: string): string

// Format message with values
useMessageWithValues(id: string, values?: object, defaultMessage?: string): string

// Format date
useDateFormat(date: Date | number, options?: Intl.DateTimeFormatOptions): string

// Format number
useNumberFormat(value: number, options?: Intl.NumberFormatOptions): string

// Format currency
useCurrencyFormat(value: number, currency: string): string
```

## Automatic Locale Detection

The middleware automatically detects user locale from:

1. URL path segment (`/pt-BR/about`)
2. `Accept-Language` header from browser
3. Fallback to English (`en`)

### Example Redirects

- User visits `/` with Portuguese browser → Redirects to `/pt-BR/`
- User visits `/` with Spanish browser → Redirects to `/es/`
- User visits `/` with German browser → Redirects to `/de/`
- User visits `/` with any other language → Redirects to `/en/`

## Adding New Translations

1. Add translation key to `translations/en/{namespace}.json`
2. Translate to other locales (`pt-BR`, `es`, `de`)
3. Use the translation key in your components

## Best Practices

✅ **DO** use `/server` entry point in Server Components
✅ **DO** use `/client` entry point in Client Components
✅ **DO** keep translations organized by namespace
✅ **DO** provide default messages as fallbacks

❌ **DON'T** use main entry point in server components
❌ **DON'T** hardcode text - use translation keys
❌ **DON'T** mix server and client imports

## Bundle Optimization

The package provides separate entry points to optimize bundle size:

- `@diboas/i18n/server` - ~40KB (no React dependencies)
- `@diboas/i18n/client` - ~1.5KB (+ react-intl peer dependency)
- `@diboas/i18n/config` - ~2.7KB (constants only)

Browser code (a `'use client'` file and everything it imports) takes the language list from `@diboas/i18n/config`, never from `@diboas/i18n` or `/server`: those load catalogues, and one such import makes every translation file a browser file (gate I18N-CLIENT-1).

## Example: Full Implementation

```typescript
// app/[locale]/layout.tsx (Server Component)
import { isValidLocale, type SupportedLocale } from '@diboas/i18n/server';

export async function generateStaticParams() {
  return [
    { locale: 'en' },
    { locale: 'pt-BR' },
    { locale: 'es' },
    { locale: 'de' }
  ];
}

export default async function Layout({ children, params }: Props) {
  const { locale } = await params;

  if (!isValidLocale(locale)) {
    notFound();
  }

  return <div lang={locale}>{children}</div>;
}
```

## TypeScript Support

Full TypeScript support with exported types:

```typescript
import type { SupportedLocale, LocaleConfig, I18nProviderProps } from '@diboas/i18n';
```

## Status

✅ **Complete** - All 4 locales implemented
✅ **Production Ready** - Build and type-check passing
✅ **Automatic Detection** - Browser language detection working
✅ **Zero Hardcoded Values** - All text externalized

---

**For implementation details**, see the source code in `packages/i18n/src/`
