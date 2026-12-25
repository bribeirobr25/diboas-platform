# Frontend Guide

> React components, pages, and UI patterns for the diBoaS pre-launch marketing site.

## 1. Overview

The frontend is a single Next.js 16 application (App Router, Turbopack) deployed at `diboas.com`. It serves as a marketing and onboarding site with waitlist functionality. There are no consumer-app or business-app subdomains; all routes live under `apps/web/`.

Key technologies: TypeScript (strict mode), React 18, Tailwind CSS 3, react-intl (4 locales: en, pt-BR, es, de), Sentry, PostHog (consent-gated), and Storybook 10 for component development.

## 2. Component Architecture

### Factory Pattern with Variants

Section-level components follow a Factory pattern:

```
ComponentName/
  ComponentNameFactory.tsx   # Variant selector
  ComponentName.stories.tsx  # Storybook stories
  index.ts                   # Barrel export
  variants/
    VariantA/
      VariantA.tsx
      index.ts
```

Examples: `HeroSection`, `CinematicHero`, `ComparisonTable`, `StartupTreasurySection` (B2B `/business` Section 2 — replaced the ComparisonTable slot there; ComparisonTable is still used on the B2C spine), `WedgeSection`, `TwoWorldsSection`, `ResultMoment`, `WaitlistSection`. (The orphaned post-Draper sections — GoalExampleCards, SidePocketStrip, SocialProofSection, FoundingMembersSection, HowItWorksGrid — were deleted 2026-07-07, MSG-07 prune.)

### Component Categories

| Directory           | Purpose                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `Sections/`         | Page sections (30+ components) with Factory pattern — including the 11-tool calculator suite (`MoneyJobsCalculator` is the /tools entry point) (`CompoundInterestCalculator` — shared by compound-interest/retirement/goal-savings — `EmergencyFundCalculator`, `TimeToTargetCalculator`, `IdleCashCalculator`, `InflationImpactCalculator`, `CurrencyDepreciationCalculator`, `CardFeesCalculator`, `AssetHistoryCalculator`, plus the Learn stack for `/learn` (`LearnLibrary` for the start page and its two areas; `Lesson`/`LessonThreeBeat`, `TalkArc`, `TalkQuiz` for the 7 talks)) |
| `UI/`               | Primitives: `CTAButtonLink`, `Container`, `CarouselDots`, `ContentCard`, `CurrencyInput`, `FlexBetween`, `LocaleLink`, `LucideIcon`, `ScrollReveal`, `SocialIcons`, `LessonHero`, `LessonProgressBar`, `CompoundChart`, `DisclaimerNote`, plus the redesign primitives `DivergenceChart`, `GoalRing`, `CountUp`                                                                                                                                                                                                                                                                            |
| `Layout/`           | `MinimalFooter`, `MinimalNavigation`, `ScrollDepthTracker`, `ScrollToHash`, `UtmCapture` (the full Desktop/Mobile `Navigation` + `SiteFooter` were removed 2026-04-04)                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `Providers/`        | `I18nProvider`, `LocaleProvider`, `PageI18nProvider`, `PostHogProvider`, `GoogleAnalyticsLoader`, `MarketDataContextProvider`, `SetHtmlLang`                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `Analytics/`        | Adelaide Market `/market` surface — `RegimeScore`, `SignalCard`, `SignalCardsGrid`, and related macro-regime components                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `Market/`           | `MarketCtaBand` (Adelaide closing band), `MarketHeroCanvas`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `WaitingList/`      | Waitlist form, confirmation, referral link (the modal and position display were deleted in P13)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `ErrorBoundary/`    | `RouteGroupError`, `PageErrorBoundary`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `SEO/`              | `StructuredData` (JSON-LD injection)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `CookieConsent/`    | GDPR-compliant cookie consent banner                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `LanguageSwitcher/` | Locale selection with keyboard navigation                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `Performance/`      | `MonitoringInit`, `WebVitalsTracker`, `PageViewTracker`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `Legal/`            | `LegalDocument`, privacy/cookie/terms content                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `Pages/`            | Page-level compositions (Protocols, Strategies)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |

### Server vs Client Components

`SectionContainer` is a server component (no `'use client'` directive). Most interactive components are client components. The `CompoundInterestCalculator` factory accepts an `engine='lesson' | 'tool'` prop (Phase 7 Q7a) — `'lesson'` is the default and uses non-hedged math for `/learn/compound-interest`; tool pages pass `'tool'` to opt into `calculateCompoundProjectionHedged()` for non-USD locale currency hedging.

## 3. Styling

### Tailwind CSS + CSS Modules + Design Tokens

- **Primary:** Tailwind CSS utility classes for layout and spacing.
- **CSS Modules:** Used alongside Tailwind for component-scoped animations and complex states (90+ `.module.css` files across the codebase).
- **Design tokens:** Defined in `apps/web/src/styles/design-tokens.css` as CSS custom properties. Tokens cover typography (3 breakpoint scales), colors, spacing, animation, z-index, and breakpoints.
- **Semantic layer:** `apps/web/src/styles/semantic-components.css` provides reusable class compositions.
- **Shared modules:** `styles/shared/` contains cross-component CSS modules (`carousel-controls.module.css`, `cta-button.module.css`).

All components reference design tokens via CSS custom properties rather than hardcoded values.

## 4. Accessibility (WCAG 2.1 AA)

### Implemented

- **Skip navigation:** The `(landing)` layout includes a skip-to-main-content link, localized via `common.json` translations.
- **Focus trapping:** `useFocusTrap` hook used in mobile navigation (`MinimalNavigation`); every dialog that opens must use it too.
- **Keyboard navigation:** `LanguageSwitcher` handles Escape key with focus return. `useCarousel` handles Arrow keys, Home, End, and Space for play/pause.
- **ARIA attributes:** 124+ usages of `aria-label`, `aria-describedby`, and `aria-live` across 65 files.
- **Reduced motion:** All animations respect `prefers-reduced-motion` (49 files reference it via CSS and JS).
- **Contrast:** Minimum 4.5:1 for text, 3:1 for UI components.
- **Semantic HTML:** Native `<button>` and `<a>` elements for interactive controls. Form groups use `<fieldset>` + `<legend>`.
- **Focus indicators:** Visible focus rings on all interactive elements via Tailwind's `focus-visible:` utilities.

## 5. Performance

### Build-Time Optimization (`next.config.js`)

- **Bundler:** Turbopack — `next build` in Next.js 16 uses Turbopack by default. Do not pass `--webpack` (silently drops middleware; see B1 audit fix). Chunk splitting follows Turbopack's defaults.
- **`experimental.optimizePackageImports`:** Tree-shaking for 14 packages including `lucide-react`, `react-intl`, `@radix-ui/react-icons`, `@diboas/ui`, `@diboas/i18n`.
- **Asset budgets:** Turbopack-aware bundle-budget gate (`scripts/check-bundle-budget.mjs`, run via `pnpm check:budget` after `pnpm build`). Walks `apps/web/.next/static/chunks/*.{js,css}` post-build and fails CI on regression — caps: 650 KB peak asset, 3790 KB total JS (12-25 from 3590 and 3660, for the calculators that open in place; LOWERED 2026-12-24 from 5250, when browser code stopped reaching the i18n server module: 71 files instead of 239, gate I18N-CLIENT-1; before that progressively recalibrated from 3700 — 2026-06-17→3950, 06-19→4096, 07-01→4200, 07-02→4800, 07-16→4900 for the 24 lazy per-locale talk i18n chunks, 08-13→4950 for the market views, then LOWERED 10-30→4220 when the investor vertical left, 12-15→5250 for the Bitcoin timeline — driven by the cinematic hero's GSAP/`three` deps plus the tools/learn growth (and, until 2026-10-30, the investor vertical); `three` core is dynamic-imported via `useWebGLScene`, kept out of critical JS so peak stays <650, and since 2026-07-17 the hero renders a single static frame on software-GL rasterizers — the PSI TBT fix, do-not-regress entry in `implementation-notes.md`), 512 KB total CSS, 90 JS chunks (CSS recalibrated 2026-07-16; chunks lowered 2026-10-30 and, from 245, to 80 on 2026-12-24). The script (`scripts/check-bundle-budget.mjs`) is authoritative for these caps. Replaced the original webpack-plugin enforcement (was inert under Turbopack — F1 audit 2026-05-08, M3 reworked 2026-05-09).
- **Compiler:** `removeConsole` and `reactRemoveProperties` enabled in production.
- **Compression:** `compress: true` in Next.js config.
- **Standalone output:** Removed 2026-05-08 (W6 audit fix). Vercel handles its own bundling; standalone is for self-hosted Docker only.

### Image Optimization

- **Next.js `<Image>`:** AVIF and WebP formats configured. Device sizes from 640px to 3840px.
- **Priority loading:** Above-fold hero images use `priority` prop.

### Caching

- **Static assets:** Immutable `Cache-Control` headers for `/_next/static/` and `/fonts/`.
- **Waitlist stats:** `useWaitlistStats` provides a `sessionStorage` cache (5-minute TTL) for `WaitlistSection` consumers.

### Dynamic Imports

No component uses `next/dynamic` with `ssr: false` today: its last two users, Dream Mode's page and the waitlist modal's provider, were deleted in plan P13 PR-2 (2026-11-20). The CinematicHero and Learn components explain in their own comments why they avoid it.

### Performance Targets

- LCP < 2.5s
- FID < 100ms
- CLS < 0.1

Tracked via `WebVitalsTracker` and `MonitoringInit` components.

## 6. Responsive Design

### Breakpoints (from `design-tokens.css`)

| Token                  | Width  | Usage                                                                     |
| ---------------------- | ------ | ------------------------------------------------------------------------- |
| `--breakpoint-mobile`  | 480px  | Small phones                                                              |
| `--breakpoint-tablet`  | 768px  | Tablets                                                                   |
| `--breakpoint-desktop` | 1024px | Laptops (navigation breakpoint; with larger browser text later, at 64rem) |
| `--breakpoint-wide`    | 1280px | Desktop                                                                   |
| `--breakpoint-ultra`   | 1440px | Large displays                                                            |

### Approach

- **Mobile-first:** Base styles target mobile; Tailwind responsive prefixes (`md:`, `lg:`, `xl:`) add desktop enhancements.
- **Typography scales:** Design tokens define separate font sizes for mobile, tablet, and desktop.
- **Touch support:** `useSwipeGesture` hook provides swipe-left/right gestures for carousels on touch devices.
- **Mobile navigation:** `MinimalNavigation` handles the mobile menu with focus trapping.

## 7. State Management

The pre-launch site uses lightweight client-side state only:

- **`useState` / `useRef`:** Component-local state for forms, carousels, modals, and UI toggles.
- **Context providers:** `LocaleProvider` (current locale), `I18nProvider` / `PageI18nProvider` (translations), `PostHogProvider` (analytics, consent-gated).
- **`sessionStorage`:** waitlist stats cache (`useWaitlistStats`). Campaign values and the button label are held in memory only (the attribution hold, W-D1); nothing is stored on the device for attribution.
- **Race condition prevention:** `useCarousel` uses `StateMachine`, `MutexLock`, `SafeInterval`, and `CleanupManager` from `@/lib/utils/RaceConditionPrevention`.
- **Event bus:** `ApplicationEventBus` for cross-component communication (waitlist signup events propagate stats updates).

No global state library (Redux, Zustand, etc.) is used. No server state fetching library (SWR, React Query) is used.

## 8. Custom Hooks

All hooks live in `apps/web/src/hooks/`:

| Hook                     | Purpose                                                                                                                                                                                                                |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `useCalculatorAnalytics` | Shared open/compute analytics for the bespoke standalone calculator tools (emergency-fund, idle-cash, inflation-impact, time-to-target, …). Format-A events via `analyticsService`.                                    |
| `useCarousel`            | Carousel state, auto-rotation, keyboard nav, pause-on-hover, swipe integration. Uses mutex locks and state machine for race condition prevention.                                                                      |
| `useCountUp`             | rAF-driven eased number count-up for figure reveals; respects `prefers-reduced-motion` and cancels the frame on unmount.                                                                                               |
| `useFocusTrap`           | Traps keyboard focus within modals/dialogs. Returns focus to trigger element on close.                                                                                                                                 |
| `useImageLoading`        | Tracks image load states across multiple images. Fires callback when all images are loaded.                                                                                                                            |
| `useImpressionTracking`  | Fires a one-time analytics impression event the first time the attached element is ≥50% in view (IntersectionObserver). SSR-safe; idempotent per mount. Powers `section_viewed` / `wedge_shown` / `hero_proof_viewed`. |
| `useInView`              | Reduced-motion-safe one-shot IntersectionObserver trigger for draw-on / reveal animations.                                                                                                                             |
| `useMarketData`          | SSR-safe accessor for market data — returns fallback data synchronously on first render (no hydration mismatch), then updates from `MarketDataService`.                                                                |
| `useMarketWedge`         | Resolves the per-market wedge figure from `marketDataService` (bank rate / inflation / currency-depreciation per locale); normalizes percent vs decimal units.                                                         |
| `useResultShare`         | Money Tools result-moment share — builds the `/share` OG URL and shares via `useWebShare`; Format-A `share_initiated`/`share_completed` (no PII), gated by `enabled`.                                                  |
| `useSwipeGesture`        | Touch gesture detection (swipe left/right) for carousel components. Configurable threshold.                                                                                                                            |
| `useUtmCapture`          | On first client load, removes the two legacy attribution keys and passes the URL's campaign values to the in-memory attribution hold (`lib/analytics/utmAttribution.ts`); nothing is stored (W-D1).                    |
| `useWaitlistStats`       | Fetches waitlist stats with `fetchWithRetry`, caches in `sessionStorage` (5-min TTL), listens for real-time updates via `ApplicationEventBus`.                                                                         |
| `useWebShare`            | Shared Web Share + copy-fallback engine (native sheet → clipboard, `copied` timer, AbortError no-op). Consumed by `useResultShare` + `MarketCtaBand`; analytics via `onInitiated`/`onCompleted` callbacks.             |

Additional component-scoped hook in `WaitingList/hooks/`: `useWaitlistForm` (the modal's `useWaitlistModalForm` was deleted with it in P13 PR-2).

## 9. Error Handling

### Error Boundaries (4 layers + per-section)

1. **Root:** `global-error.tsx` catches unhandled errors app-wide (Next.js global boundary).
2. **App:** `app/error.tsx` for the top-level layout shell.
3. **Locale:** `[locale]/error.tsx` for locale-scoped errors.
4. **Route group:** `(landing)/error.tsx` catches errors within the landing route group.
5. **Per-section:** `SectionErrorBoundary` (`lib/errors/SectionErrorBoundary.tsx`), plus the React-component wrapper `PageErrorBoundary` (`components/ErrorBoundary/`), for granular UI fallback within a route.

### Loading States

- No `loading.tsx` above the pages: it would send a spinner first and hide the text behind a script (`NO-SCRIPT-1`).
- A part that waits for something slow gets its own `Suspense` inside the page, never around the main text.

### API Resilience

- `fetchWithRetry` utility for user-facing API calls (2 retries, exponential backoff).

## 10. SEO

- **Dynamic metadata:** `generateMetadata` in page files produces per-route title, description, Open Graph, and Twitter Card tags.
- **Structured data:** `StructuredData` component injects JSON-LD into pages.
- **OG image generation:** `/api/og` route for dynamic Open Graph images.
- **Sitemap and robots:** Configured for search engine indexing.

---

**For component examples:** Run `pnpm --filter web storybook` (port 6006).
**For design tokens:** See `apps/web/src/styles/design-tokens.css`.
