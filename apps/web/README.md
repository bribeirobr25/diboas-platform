# diBoaS Platform - Web Application

The main web application for diBoaS — a goal-driven wealth building platform (see the root `README.md` for product framing and current phase).

## Tech Stack

(See root `README.md` for the canonical version list — kept in sync there.)

- **Next.js** with App Router and Turbopack
- **React 18** with Server Components
- **TypeScript** (strict mode)
- **Tailwind CSS 3**
- **react-intl** for internationalization (4 locales: en, pt-BR, es, de)
- **Storybook** for component development
- **Sentry** for error monitoring (no session replay since 2026-12-17, register 5.902)

## Installation

This app is part of a monorepo. Install from the root:

```bash
# Navigate to project root
cd ../..

# Install all dependencies (builds workspace packages via Turborepo)
pnpm install
```

> Design tokens in `src/styles/design-tokens.css` are hand-maintained — there is no generate step (the generator is intentionally disabled).

## Development

### Start Development Server

From the **root directory**:

```bash
pnpm run dev:web
```

Or from this directory:

```bash
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000) to view the application.

### Available Routes

The app uses locale-based routing:

- `/en` - English (default)
- `/pt-BR` - Portuguese (Brazil)
- `/es` - Spanish
- `/de` - German

Main pages:

- `/[locale]` - Home page (B2C landing)
- `/[locale]/business` - B2B landing page (Payment Fees + Idle Cash goal cards)
- `/[locale]/about` - About page (founder story, mission, beliefs)
- `/[locale]/protocols` - Protocol transparency
- `/[locale]/help` - Help center (6 FAQ topics)
- `/[locale]/security` - Security information
- `/[locale]/market` - Adelaide Market — Market Macro umbrella (multi-view since M3 2026-08-13; weekly refresh pipeline; data from the private diBoaS Analytics store)
- `/[locale]/market/[view]` - Per-view pages: `/market/bitcoin` (scored) + `/market/backdrop` (state view over the same weekly run)
- `/[locale]/share` - Social sharing redirect (OG metadata)

Learning surface:

- `/[locale]/learn` - Learn start page — featured stories, one search over talks, stories and tools, three areas (`lib/learn/library.ts`)
- `/[locale]/learn/conversations`, `/[locale]/learn/stories` - Everything in one area
- `/[locale]/learn/[lesson]` - Individual talk — 3-beat talk + quiz + tool moment; each opens a calculator in place (YouTube facade ships dark until recordings)

Money tools (12 calculators):

- `/[locale]/tools` - Tools landing — purpose-grouped (Start / Grow / Protect / Target / Business)
- `/[locale]/tools/resources/adelaide-money-workbook` - Free workbook (eight PDFs: to fill in or print, four languages)
- `/[locale]/tools/resources/where-could-this-money-come-from` - Second free workbook (docs #460), same page component
- `/[locale]/tools/resources/one-amount-different-paths` - Third free workbook (docs #480), same page component
- `/[locale]/tools/resources/{a-little-at-a-time,at-my-own-pace,a-plan-to-get-there,four-weeks-to-get-started}` - The four Challenges with Adelaide (docs #458, #459, #461, #462), same page component
- `/[locale]/tools/money-jobs` - Money Jobs — give every part of a monthly amount a job (B2C split + B2B runway; suite entry point; email-gated plan)
- `/[locale]/tools/payment-paths` - Payment Paths — pay now or in installments, for a purchase or a debt (pure engine in `lib/payment-paths`, shared with Practice; nothing typed leaves the page)
- `/[locale]/tools/compound-interest` - Compound interest calculator (currency-hedge for non-USD locales)
- `/[locale]/tools/retirement` - Retirement planning
- `/[locale]/tools/goal-savings` - Goal savings
- `/[locale]/tools/emergency-fund` - Emergency fund time-to-target
- `/[locale]/tools/inflation-impact` - Inflation impact (inflation-only — no hedge per Q3a)
- `/[locale]/tools/time-to-target` - Time-to-target solver
- `/[locale]/tools/currency-depreciation` - Currency depreciation (with hedge math)
- `/[locale]/tools/asset-history` - Retrospective asset DCA replay (8 assets — BTC, SP500, QQQ, MSCI World, Gold, TLT, Ibovespa, DAX; monthly-precision FX path for cross-currency locales)
- `/[locale]/tools/card-fees` - B2B card fee savings
- `/[locale]/tools/idle-cash` - B2B idle cash yield (currency-hedge for non-USD locales)

Account / form pages:

- `/[locale]/delete-confirm` - GDPR account deletion confirmation
- `/[locale]/email-preferences` - Email unsubscribe preferences

Legal pages:

- `/[locale]/legal/privacy` - Privacy policy
- `/[locale]/legal/terms` - Terms of service
- `/[locale]/legal/cookies` - Cookie policy

> Routes that were listed in earlier revisions (`/future-you`, `/benefits`, `/banking-services`, `/investing`, `/cryptocurrency`, `/rewards`) do not exist in the current app — they belong to Phase 2+ product roadmap. Phase 2+ planning artifacts live in `docs/roadmap/need-future-analysis/` and `docs/mvp/` (diboas-analytics — the Adelaide Market data product) plus the CEO-confirmed architecture decisions captured in CLAUDE.md memory.

## Project Structure

```
apps/web/
├── src/
│   ├── app/                    # Next.js App Router
│   │   ├── layout.tsx          # Root layout
│   │   ├── page.tsx            # Root redirect
│   │   └── [locale]/           # Locale-based routing
│   │       └── (landing)/      # User-facing pages group
│   ├── components/             # React components
│   │   ├── Sections/           # Page sections (Hero, Carousel, etc.)
│   │   ├── Layout/             # Navigation & Footer
│   │   ├── UI/                 # UI primitives
│   │   └── Performance/        # Performance tracking
│   ├── config/                 # Configuration files
│   ├── lib/                    # Utilities & services
│   │   ├── analytics/          # Analytics tracking
│   │   ├── monitoring/         # Performance monitoring
│   │   ├── seo/                # SEO utilities
│   │   └── errors/             # Error handling
│   ├── styles/                 # Global styles
│   │   ├── design-tokens.css   # Hand-maintained CSS variables (canonical token source)
│   │   └── semantic-components.css
│   └── middleware.ts           # Next.js middleware
├── public/                     # Static assets
├── .storybook/                 # Storybook config
└── next.config.js              # Next.js config
```

## Available Scripts

### Development

```bash
pnpm dev              # Start dev server
pnpm build            # Build for production
pnpm start            # Start production server
pnpm lint             # Lint code
pnpm type-check       # Type check TypeScript
```

### Bundle Analysis

```bash
pnpm run bundle-size      # Check bundle size against budget
```

### Component Development

```bash
pnpm run storybook        # Start Storybook (port 6006)
pnpm run build-storybook  # Build Storybook
```

### Testing & Quality

```bash
pnpm test                 # Unit + integration tests (Vitest)
pnpm run test:watch       # Watch mode
pnpm run test:coverage    # Coverage report
pnpm run lighthouse       # Performance audit (Lighthouse CI)
pnpm run pa11y            # Accessibility audit (WCAG2AA)
```

## Component Architecture

Components use the **Factory Pattern** with variants:

```typescript
// Components are organized by section
Sections/
├── HeroSection/
│   ├── HeroSectionFactory.tsx      # Dynamic variant loader
│   ├── HeroSection.stories.tsx     # Storybook stories
│   ├── index.ts                    # Public exports
│   └── variants/                   # Different implementations
│       ├── FullBackgroundVariant.tsx
│       └── SplitLayoutVariant.tsx
```

### Creating a New Section

1. Create section folder in `src/components/Sections/`
2. Add Factory component for variant loading
3. Create variants in `variants/` subfolder
4. Add configuration in `src/config/`
5. Create Storybook stories
6. Export from `src/components/Sections/index.ts`

Example:

```typescript
// src/components/Sections/MySection/MySectionFactory.tsx
import dynamic from 'next/dynamic';

const variants = {
  default: dynamic(() => import('./variants/DefaultVariant')),
  alternative: dynamic(() => import('./variants/AlternativeVariant')),
};

export function MySectionFactory({ variant = 'default', ...props }) {
  const Component = variants[variant];
  return <Component {...props} />;
}
```

## Design Tokens

This app uses a design token system for consistent styling:

### Using Design Tokens

```css
/* In your CSS files */
.my-component {
  color: var(--color-primary);
  font-size: var(--font-size-lg);
  spacing: var(--spacing-md);
}
```

### Updating Design Tokens

Edit `src/styles/design-tokens.css` directly — it is the **hand-maintained** canonical source (the `generate:design-tokens` generator is disabled; it would overwrite the hand-tuned CSS). Run `pnpm validate:design-tokens` to check the schema-validated subset in `../../config/design-tokens.json`. Never hardcode colors/spacing/font-sizes/radii in component CSS — always reference a token.

## Internationalization

Using react-intl for translations:

```typescript
import { useIntl } from 'react-intl';

export function MyComponent() {
  const intl = useIntl();

  return (
    <h1>
      {intl.formatMessage({ id: 'home.hero.title' })}
    </h1>
  );
}
```

Translation files are in `../../packages/i18n/translations/`.

## Environment Variables

Copy the example file and configure:

```bash
cp .env.example .env.local
```

The `.env.example` file contains 50+ configuration options organized by category:

| Category      | Description                         |
| ------------- | ----------------------------------- |
| Application   | Base URLs, domain, environment      |
| Email         | Resend (transactional email)        |
| Database      | Neon PostgreSQL connection string   |
| Cal.com       | Booking calendar integration        |
| Waitlist      | Storage path, API keys              |
| Analytics     | GA4, Sentry, PostHog                |
| Security      | Encryption, CSRF, rate limiting     |
| Feature Flags | Toggle integrations on/off          |
| Brand         | Company name, tagline, social links |

`.env.example` is the authoritative variable reference (full descriptions inline); `docs/monitoring/INFRASTRUCTURE_GUIDE.md` holds the org-specific values. See also `docs/tech/infrastructure.md` § Environment Variables.

## Performance Optimization

### Code Splitting

Variants are automatically code-split using `next/dynamic`:

```typescript
const HeroVariant = dynamic(() => import('./variants/FullBackground'));
```

### Image Optimization

Use Next.js Image component:

```typescript
import Image from 'next/image';

<Image
  src="/path/to/image.avif"
  alt="Description"
  width={800}
  height={600}
  priority={true} // For above-the-fold images
/>
```

### Font Optimization

Fonts are optimized using `next/font`:

```typescript
import { Geist } from 'next/font/google';

const geistSans = Geist({
  subsets: ['latin'],
  display: 'swap',
  preload: true,
});
```

## Storybook

View and develop components in isolation:

```bash
pnpm run storybook
```

Open [http://localhost:6006](http://localhost:6006)

Stories are co-located with components:

- `HeroSection.stories.tsx`
- `ProductCarousel.stories.tsx`
- etc.

## SEO

### Metadata

Configure metadata in page files:

```typescript
export async function generateMetadata({ params }): Promise<Metadata> {
  return {
    title: 'Page Title',
    description: 'Page description',
    openGraph: {
      title: 'OG Title',
      description: 'OG Description',
    },
  };
}
```

### Structured Data

Use the StructuredData component:

```typescript
import { StructuredData } from '@/components/SEO/StructuredData';

<StructuredData data={[organizationData, breadcrumbData]} />
```

## Error Handling

Components are wrapped in error boundaries:

```typescript
import { SectionErrorBoundary } from '@/lib/errors/SectionErrorBoundary';

<SectionErrorBoundary
  sectionId="hero-section"
  sectionType="HeroSection"
  enableReporting={true}
>
  <HeroSection />
</SectionErrorBoundary>
```

## Troubleshooting

### Port Already in Use

```bash
# Kill process on port 3000
lsof -ti:3000 | xargs kill -9

# Use different port
pnpm dev -- -p 3001
```

### Type Errors

```bash
# Rebuild workspace packages
cd ../..
pnpm run build

# Type check
pnpm run type-check
```

### Storybook Build Issues

```bash
# Clear Storybook cache
rm -rf .storybook-static node_modules/.cache

# Reinstall
pnpm install
```

## Learn More

- [Next.js Documentation](https://nextjs.org/docs)
- [React Documentation](https://react.dev)
- [Tailwind CSS](https://tailwindcss.com/docs)
- [Storybook](https://storybook.js.org/docs)
- [react-intl](https://formatjs.io/docs/react-intl/)

## Deployment

See the [main README](../../README.md) for deployment instructions.

---

Part of the diBoaS Platform monorepo
