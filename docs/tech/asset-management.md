# Asset Management

## Overview

All static assets live in `apps/web/public/assets/` and are served from the `/assets/` URL path. The codebase uses two referencing patterns: a centralized `ASSET_PATHS` config for shared/reusable assets, and direct string paths in page-level configs. Photographs go through `next/image`; which format to store them in, and the folders with their own rules, are in Image Formats below.

## Directory Structure

```
apps/web/public/assets/
├── icons/              # Decorative UI icons (AVIF, ~30 files)
│   ├── card.avif
│   ├── chart-growing.avif
│   ├── investing.avif
│   ├── learn-*.avif    # Learning section icons
│   ├── money-*.avif    # Finance-related icons
│   ├── rewards-*.avif  # Rewards section icons
│   └── safe-money.avif
├── images/             # Photography and product shots (~20 files)
│   ├── bed-*.avif      # Lifestyle scenes (bright/dark variants)
│   ├── card-*.avif     # Card product shots
│   ├── friends-*.avif  # Social/lifestyle
│   ├── global-*.avif   # International themes
│   ├── hand-*.avif     # Detail shots
│   ├── kitchen-*.avif  # Interior scenes
│   ├── payment-*.avif  # Payment UI mockups
│   ├── phone-*.avif    # App screen mockups
│   ├── street-*.avif   # Urban scenes
│   └── table-sunlight.avif
├── logos/              # Brand logos (5 files)
│   ├── logo.avif           # Full logo
│   ├── logo-icon.avif      # Icon only (used as favicon/apple-touch)
│   ├── logo-wordmark.avif  # Wordmark
│   ├── logo-icon-b2b.avif  # B2B icon variant
│   └── logo-wordmark-b2b.avif
└── navigation/         # Page-specific banners (7 files)
    ├── about-banner.avif
    ├── business-banner.avif
    ├── diboas-banner.avif
    ├── handy-ultra.avif
    ├── learn-banner.avif
    ├── rewards-banner.avif
    └── security-banner.avif
```

**Note:** The `ASSET_PATHS` config in `assets.ts` also defines paths for `socials/` and `mascots/` subdirectories. The `socials/` assets have shipped (`apps/web/public/assets/socials/`, referenced from `assets.ts`); `mascots/` physical files are not added yet (config pre-wired for upcoming assets).

## Image Formats

Most assets are still **AVIF**. **New photographs are stored as WebP** (or JPEG): since August 2026 our host no longer makes AVIF sources smaller, so a phone loads the whole file, while a WebP source is resized and still reaches the browser as AVIF. A local build does shrink AVIF, so nothing looks wrong on your machine (register `5.1180`, gate `LEARN-PICS-1` for the Learn pictures). Page-only rules are below. Next.js `<Image>` handles format negotiation and responsive sizing at build time. The `next.config.js` image optimization is configured for AVIF and WebP output formats.

**Exception 1, page-only: `public/assets/btc-history/`** (plan P18, `/learn/bitcoin-history`). Its 980 WebP files are btc-history's own pre-sized variants, copied only by `apps/web/scripts/btc-history/sync.mjs`, served as plain `<img srcset>` with measured `sizes`, never through `next/image`, and never edited by hand (gate `BTC-SYNC-1` re-hashes every file). The sync strips each file's EXIF and XMP metadata, which the source agencies' photos carry (names, contacts, camera serials); `images.test.ts` fails on any shipped file that still has it or whose real width differs from its name. Do not add other assets to that folder or convert its files to AVIF.

**Exception 2, page-only: the timelines' photographs and AI illustrations** in `public/assets/gold-history/`, `public/assets/payment-history/` and `public/assets/financial-crises/` (plan L25, 2026-12-29; the SVG drawings they replaced are gone, and no timeline may have one again: `timelineContrast.test.ts` holds the kinds, `timelineContent.test.ts` allows only WebP and AVIF files). They are WebP made from verified originals: longest side at most 1,600 px, never enlarged, no metadata, except one XMP on an AI illustration, its AI mark; at most 800 KB stored; served through the image service. `bretton-woods-final-act` stays AVIF, because it is only 19 KB and would grow.

**Exception 4, page-only: `public/assets/downloads/`** (docs #427, free material people download). PDFs are copied byte for byte from the founder's approved list and never optimised or re-saved: the reader's copy must be the approved one (`WORKBOOK-1` checks size and SHA-256). Share pictures there are JPEG, because social networks do not read AVIF reliably. Covers are AVIF. `next.config.js` gives this folder one hour of cache and keeps the PDFs out of search.

**Pictures of the Learn stories: `public/assets/stories/`**, WebP, made from verified originals as the timelines' pictures are (Exception 2: at most 1,600 px, never enlarged, no metadata but an AI picture's mark), and made smaller live. **Exception 3:** the two German archive photographs (`unchanged: true`) stay the holder's original JPEG, served as they are (`unoptimized`), with the note on what others changed before us; every other picture, Creative Commons ones included, is resized and converted, a technical change that needs no note (plan L25, 2026-12-29). Source, credit, rights, real size and checksum are in `apps/web/src/lib/stories/registry.ts`; the test allows no other file in the folder.

**The photo of the Learn start page: `public/assets/learn/start-writing.webp`** (docs #456, 2026-12-29), the site's own `public/assets/navigation/learn-banner.avif` (sha256 `66a6ee85…40a6`, kept) stored again as WebP (sha256 `6cc8c365…67b0`), quality 90, 1536 × 1024, no metadata, so that the host makes it smaller for a phone; `lib/learn/startPhoto.ts` names it and LEARN-PICS-1 checks it.

When adding new assets:

- Store photographs as WebP, quality about 90, without personal metadata; the site makes the small AVIF versions itself. A file that takes another format gets a new address, and the old one a redirect in `next.config.js` (a picture replaced by another, such as the Gold necklace by the crown, takes its redirect away with it)
- Use kebab-case file names (e.g., `phone-balance.webp`)
- Keep icons under 50 KB; hero/product images under 500 KB

## Asset References

### Centralized config (preferred for shared assets)

`apps/web/src/config/assets.ts` exports `ASSET_PATHS` and type-safe helper functions. It supports an optional `NEXT_PUBLIC_CDN_URL` env var for CDN prefixing in production.

```typescript
import { ASSET_PATHS } from '@/config/assets';

// Direct access
<Image src={ASSET_PATHS.LOGOS.ICON} alt="diBoaS" ... />

// Helper functions
import { getNavigationAsset, getSocialRealAsset } from '@/config/assets';
const banner = getNavigationAsset('LEARN_BANNER');
```

Used by: navigation components, SEO constants.

### Direct paths in page configs

Landing page configs (`landing-b2c.ts`, `landing-b2b.ts`, `benefitsCards-pages.ts`) use inline `/assets/...` strings mapped to section image props.

```typescript
// apps/web/src/config/landing-b2c.ts
const IMAGES = {
  hero: '/assets/images/phone-banner.avif',
  step1: '/assets/images/payment-bright.avif',
  // ...
};
```

### SEO and metadata

`layout.tsx` and `metadata-factory.ts` reference logo paths directly for `apple-touch-icon` and JSON-LD structured data.

## Logo Variants

> Rebuilt 2026-07-13/16 (F-BRAND / G-3 brand wiring — see `docs/tech/implementation-notes.md` for the full rationale). The legacy `logo.avif` / `logo-icon.avif` / `logo-wordmark.avif` / `*-b2b.avif` set was deleted after zero-ref verification.

| File                                        | Use case                                                                             |
| ------------------------------------------- | ------------------------------------------------------------------------------------ |
| `logo-icon-monogram.avif`                   | Palm-"B" monogram (256px) — JSON-LD/SEO logo references                              |
| `logo-wordmark-onlight.{avif,webp}`         | Transparent wordmark FOR light surfaces (`BrandWordmark` component)                  |
| `logo-wordmark-ondark.{avif,webp}`          | Transparent wordmark FOR dark surfaces (`BrandWordmark` component)                   |
| `public/favicon.ico` + `public/icons/*.png` | Favicon set (16/32) + PWA icons (apple-touch, 192, 512, maskable) — monogram-derived |
| `apps/web/brand-source/*.png`               | Official ~900 KB source PNGs (git-kept for re-export; moved OUT of the served tree)  |

Naming rule: `-onlight` / `-ondark` = FOR light/dark surfaces. Favicon is always the monogram, never the wordmark (illegible at 16–32px).

## Adding New Assets

1. **Add the file** to the appropriate `public/assets/` subdirectory using kebab-case naming, photographs as WebP (see Image Formats).
2. **Register in config** (if the asset will be reused across components): add a key to `ASSET_PATHS` in `apps/web/src/config/assets.ts`.
3. **Reference via `next/image`**: always use the `<Image>` component for automatic optimization, responsive sizing, and lazy loading. Set `priority={true}` only for above-the-fold images.
4. **Provide alt text**: all images require descriptive alt text for accessibility.
