# Internationalization (i18n)

> Config-driven, DRY internationalization for the diBoaS platform across 4 locales.

**Last updated:** 2026-06-02 (condensed — the pre-Phase-6 implementation log and the stale 2-namespace file tree were removed; the canonical namespace inventory now lives in `packages/i18n/README.md`).

## Overview

The platform supports **4 locales** — English (`en`, reference/source of truth), Brazilian Portuguese (`pt-BR`), Spanish (`es`), German (`de`) — with automatic browser-language detection and a reusable, config-driven translation system.

- **Canonical namespace inventory** (currently **51 namespaces per locale**, measured 2026-12-31, after calculator 12's `tools-payment-paths` was added (plan L29); 50 on 2026-12-30, after talks C and D's catalogues were added (docs #482, plan L30); 48 earlier that day, after the two extra talks' catalogues were added (docs #465); 46 on 2026-12-29, after `strategies` was removed with `/strategies` (plan P34, `5.1136`); before it, on 2026-12-25, after `financial-crises` (the timeline of financial crises), `payment-history` (the timeline of instant payments), `story-timeline` (the interface texts every story timeline shares), `learn-library` (the Learn start page, its two areas and its search), `stories` (the Learn stories in one catalogue, first `/learn/monetary-reforms`) and `gold-history` were added; before it the three btc-history catalogues were added (plan P18) and, on 2026-11-20, the demo's `preDemo` (P13 PR-1) and Dream Mode's `dreamMode` and `preDream` (P13 PR-2) were removed, from `SUPPORTED_NAMESPACES` in `packages/i18n/src/config.ts`) + the Phase-7 Q4 banned-term grep gate: **`packages/i18n/README.md`**.
- **Translation files:** `packages/i18n/translations/{en,pt-BR,es,de}/<namespace>.json` (+ `legal/` subdirectory).
- **Parity enforcement:** `pnpm validate:translations` (`packages/i18n/scripts/validate-translations.js`) checks key parity across all 4 locales — required before any PR that touches copy.
- **All new user-facing strings must be added to all 4 locales.** German text runs ~30% longer than English — verify components handle expansion.

## W-D1 consent and attribution keys (2026-11-25)

Added ×4: `waitlist.form.joinNotice` (with a `<link>` to the Privacy Policy), `waitlist.form.noteConsent`, `waitlist.form.noteConsentCampaignOnly`, `common.cookieConsent.settings`, `common.emailPreferences.{removeNoteButton,noteRemoved,noNote,noteRemovalError}`, and the cookie and privacy policies' notice, signup-records, storage-table and note entries. Deleted ×4: `waitlist.form.privacyNote`, `waitlist.error.consentRequired`, `tools-money-jobs.gate.gdprLabel`, the last `common.waitingList.errors.*` keys (with the unimported `ERROR_CODES`), and the `noSpam` keys of `landing-b2c` and `landing-b2b`. Consent texts are versioned: changing the wording of a box, the join notice, the banner or a policy note paragraph needs a new version in `config/consent-texts.json` (CONSENT-TEXT-1), never an edit of a pinned one.

## Recent additions (2026-05-23)

Phase I + audit-followup work added the following keys across all 4 locales. Translation parity verified via `pnpm validate:translations`.

**`tools-shared.json`:**

- `scenarios.conservativeTooltip` / `historicalTooltip` / `optimisticTooltip` — scenario-rate explainer (Phase I.4)
- `scenarios.tooltipLabel` — accessibility label for the `?` trigger
- `warnings.over30Years` — >360-month stop-condition advisory (Phase I.3)
- `confidence.high` / `medium` / `low` — confidence-stratification badge labels (Phase I.1)
- `labels.usdEquivalent` — "≈ {usd} USD today" parenthetical on forward tools (Audit follow-up Part 3)

**`tools-asset-history.json`:**

- `inputs.assetDescriptions.{BTC,SP500,QQQ,MSCI_WORLD,GOLD,TLT,IBOVESPA,DAX}` — per-asset hover tooltip (v1.5 TLT UX work)
- `inputs.gainBadgeTooltip` — explanation of the `(+N%)` / `(−N%)` gain/loss badge next to the terminal value

**`tools-emergency-fund.json`:** `output.unreachable` — "At this savings rate, inflation outpaces your bank's return" (Phase I.2)

**`tools-time-to-target.json`:** `output.cannotReach` rewritten from "—" to an explicit "Out of reach at this contribution…" sentence (Phase I.2)

**`tools-inflation-impact.json`:** `output.uncertaintyMedium` / `uncertaintyLow`; **`tools-currency-depreciation.json`:** `output.uncertaintyMedium` — confidence-stratification footnotes (Phase I.1)

## Translation Integration Layer

**File:** `apps/web/src/lib/i18n/config-translator.ts`

The reusable translation-resolution system for config-driven components. Components stay decoupled from translations — they reference translation keys in their config, and the factory resolves them.

- `useConfigTranslation<T>()` — recursively translates config objects (supports an optional `valuesByKey` map for ICU `{slot}` injection — see below)
- `useTranslate()` — simple one-off translations
- `useTranslateWithValues()` — translations with interpolation
- `useNamespacedTranslation()` — scoped translations
- `withTranslations()` — higher-order function for translation-aware configs (mirrors `useConfigTranslation`, same optional `valuesByKey` arg)

### `valuesByKey` extension (Phase 7 Followup, 2026-05-20)

`useConfigTranslation` and `withTranslations` accept an optional 3rd-positional `valuesByKey: Map<string, Record<string, string | number | boolean | Date>>`. The map keys are fully-qualified translation ids (e.g. `'landing-b2c.fees.rows.adding.diboas'`); the values are slot-name → slot-value records (e.g. `{ rate: '0.48%', min: '$0.25', max: '$25' }`). When the recursion resolves a key matched in `valuesByKey`, the values are passed to `intl.formatMessage` for ICU `{slot}` substitution.

```ts
const valuesByKey = new Map([
  ['landing-b2c.fees.rows.adding.diboas', { rate: '0.48%', min: '$0.25', max: '$25' }],
  ['landing-b2c.fees.rows.cashout.diboas', { rate: '0.48%' }],
]);
const translated = useConfigTranslation(config, undefined, valuesByKey);
```

**Canonical builder pattern (omnibus map):** `apps/web/src/lib/market-data/feeComparisonValues.ts` exports `buildAllFeeValues(fees, locale)` returning a single `Map<string, Record<string, string>>` covering all migrated landing-page rate-citation keys. Consumers wrap it in `useMemo([locale])` and pass it to `useConfigTranslation`. Verified consumers: `FeeTable`, `ProseSection`, `FAQAccordionFactory`. Components with their own local `t` helpers that need rate values extend the helper with an optional `values?` parameter instead of taking an omnibus-map dependency (the former examples, `B2BGoalCards`/`GoalExampleCard`, were deleted 2026-07-07 — `CurrencyDepreciationCalculator`'s `t` follows the same pattern).

**Import-path constraint:** the builder imports `formatRate` from `@/lib/market-data/formatters` and `formatCurrency` from `@/lib/compound-interest` — these MUST stay split. The market-data barrel re-exports a 2-arg `formatCurrency` that hardcodes 0 decimals + `Math.round()`, which would silently break minFee rendering ($0.25 → "$0"). The 3-arg `Intl.NumberFormatOptions`-aware version lives in `lib/compound-interest`.

**Dev-mode safety:** the recursion includes a `NODE_ENV === 'development'` warning that scans the resolved ICU template for `{slot}` markers and `console.warn`s if any are missing from the values record. Stripped from production by `removeConsole`.

**Backward compatibility:** the 3rd arg is optional — existing `useConfigTranslation(config)` / `useConfigTranslation(config, translationKeyMap)` call sites are unchanged.

## Package Architecture

The `@diboas/i18n` package ships three entry points to keep React out of the server bundle:

| Entry point           | Size                   | Contents                                                                                                                                              |
| --------------------- | ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@diboas/i18n/server` | ~40 KB                 | Server-safe (no React): `loadMessages`, `loadAllMessages`, `flattenMessages`, `isValidLocale`, `getSafeLocale`, `SUPPORTED_LOCALES`, `DEFAULT_LOCALE` |
| `@diboas/i18n/client` | ~1.5 KB (+ react-intl) | `I18nProvider`, `useTranslation`, `useMessage`, and the formatting hooks                                                                              |
| `@diboas/i18n/config` | ~2.7 KB                | Constants only                                                                                                                                        |

Browser code (a `'use client'` file and everything it imports) takes the language list from `@diboas/i18n/config`, never from `@diboas/i18n` or `/server`: those load catalogues, and one such import makes every translation file a browser file (gate I18N-CLIENT-1).

See `packages/i18n/README.md` for the full API reference and usage examples. **Never** use the main entry point in Server Components, and never mix server/client imports.

## Automatic Locale Detection

**File:** `apps/web/middleware.ts`

Detection order: URL path segment (`/pt-BR/about`) → `Accept-Language` header → fallback to `en`. Bare paths redirect to the locale-prefixed equivalent.

- `Accept-Language: pt-BR` → `/pt-BR`
- `Accept-Language: es` → `/es`
- `Accept-Language: de` → `/de`
- any unsupported language → `/en`

The middleware also applies the per-request CSP nonce and security headers (see `docs/tech/security.md` §2) and the `x-request-id` header.

## SEO per Locale

Each locale gets unique titles/descriptions, `hreflang` tags for all locales, and canonical URLs. `generateStaticParams` pre-renders all 4 locale roots.

## Architecture Principles

- **Service-agnostic abstraction:** components render variants (`<HeroSection variant="…" />`); the factory resolves translations internally via `useConfigTranslation` — components never know about the translation implementation.
- **DRY / config-driven:** all config files use translation keys, never hardcoded English. Adding a language = add the locale's JSON files + extend `SUPPORTED_LOCALES`.
- **No hardcoded values:** all user-facing content comes from translation files; non-content values (URLs, flags) come from environment variables.

## Voice & cultural quality — the UX half (C-5, 2026-07-19)

This document is the **engineering** of four locales (namespace parity, the resolution layer, `validate:translations`, German +30% expansion awareness). It does **not** cover whether a translation is culturally _alive_ vs merely _faithful_ — that quality question is owned by the voice layer:

- **`docs/tech/ux-governance/VOICE_RUBRIC.md` § "The four-locale rule"** is the authority: score each locale in its own register (never against the English), a perfect translation can still fail the rubric (flat in the target language), and mark anything you can't confirm natively `[NATIVE PASS REQUIRED]`. Register decisions (German `Sie`/`du`, peninsular vs LatAm Spanish, Brazilian-plain Portuguese) and native financial phrasing live there, not here.
- **UX convention:** language selectors use explicit **endonym labels** ("Deutsch", "Português", "Español"), never country flags (English ≠ USA); local number/date/currency formats via `Intl`. **One exception, ruled:** a percentage is written `7%` in every locale — the sign right after the number, never the de/es CLDR `7 %` — so percentages go through `formatPercent` from `@diboas/format`, never `Intl` with `style: 'percent'` (founder 2026-10-31, register `5.729`, gate `PCT-1`). (Verified 2026-07-19: the desktop dropdown is compliant; the mobile inline selector was corrected from flags to labels — see `LanguageSwitcher.tsx`.)
- **Engineering suggestion (CTO/infra backlog, not governance):** pseudo-localization in CI catches text-expansion overflow before a translator is paid.
