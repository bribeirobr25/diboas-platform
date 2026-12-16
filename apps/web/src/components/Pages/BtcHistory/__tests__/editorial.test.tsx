/**
 * Every story's artwork and credit line as rendered (port of btc-history tests/editorial-check.mjs; plan P18,
 * BTC-INVARIANTS-1): raster images only, every src and srcset entry a shipped file, lazy thumbnails, and a credit line
 * that says AI-generated or links its source, with the licence and author where the licence requires them.
 */
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { IntlProvider } from 'react-intl';
import { describe, expect, it } from 'vitest';
import { events, imageFor, imagesData } from '@/lib/btc-history/data';
import { variantPath } from '@/lib/btc-history/images';
import { ImageCredit } from '../ImageCredit';
import { TimelineImage } from '../TimelineImage';
import { useBtcText } from '../useBtcText';
import { btcMessages } from './messages';

interface Rendered {
  id: string;
  art: number;
  carousel: string;
  archive: string;
  dialog: string;
  credit: string;
}

function renderAll(locale: string): Rendered[] {
  const out: Rendered[] = [];
  function Harness() {
    const text = useBtcText();
    for (const e of events) {
      const t = text.image(e.art);
      out.push({
        id: e.id,
        art: e.art,
        carousel: renderToStaticMarkup(<TimelineImage art={e.art} context="carousel" text={t} />),
        archive: renderToStaticMarkup(<TimelineImage art={e.art} context="archive" text={t} />),
        dialog: renderToStaticMarkup(<TimelineImage art={e.art} context="dialog" text={t} />),
        credit: renderToStaticMarkup(<ImageCredit art={e.art} text={text} />),
      });
    }
    return null;
  }
  renderToStaticMarkup(
    <IntlProvider
      locale={locale}
      messages={btcMessages(locale)}
      onError={(err) => {
        throw err;
      }}
    >
      <Harness />
    </IntlProvider>
  );
  return out;
}

const variantFiles = new Map(
  Object.entries(imagesData.variants).flatMap(([src, v]) =>
    v.widths.map((w) => [variantPath(src, w), w] as const)
  )
);
const esc = (s: string) =>
  s
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/'/g, '&#x27;');

describe('btc-history artwork and credits', () => {
  const rendered = renderAll('en');

  it('should render one distinct raster composition per story, every file a shipped variant', () => {
    expect(rendered).toHaveLength(events.length);
    expect(new Set(rendered.map((r) => r.carousel)).size).toBe(events.length);
    for (const r of rendered) {
      expect(r.carousel, r.id).toContain('<img');
      expect(r.carousel, r.id).not.toContain('<svg');
      expect(r.carousel + r.dialog + r.archive, r.id).not.toMatch(/NaN|undefined|null/);
      for (const img of (r.carousel + r.archive + r.dialog).match(/<img [^>]*>/g) ?? []) {
        const src = img.match(/ src="([^"]+)"/)?.[1] ?? '';
        expect(variantFiles.has(src), `${src} in ${r.id}`).toBe(true);
        const set = img.match(/ srcSet="([^"]+)"/i)?.[1];
        expect(set, `srcset in ${r.id}`).toBeTruthy();
        expect(img.match(/ sizes="([^"]+)"/)?.[1], `sizes in ${r.id}`).toMatch(/\d+px$/);
        for (const c of (set as string).split(', ')) {
          const [file, w] = c.split(' ');
          expect(variantFiles.get(file), `${c} in ${r.id}`).toBe(Number(w.slice(0, -1)));
        }
        expect(img, r.id).toContain('decoding="async"');
      }
    }
  });

  it('should load archive thumbnails lazily and carousel and dialog images eagerly', () => {
    for (const r of rendered) {
      expect(r.carousel + r.dialog, r.id).not.toContain('loading=');
      expect((r.archive.match(/<img /g) ?? []).length, r.id).toBe(
        (r.archive.match(/loading="lazy"/g) ?? []).length
      );
    }
  });

  it('should credit every image: AI-generated, or its source with licence and author where required', () => {
    const catalogue = JSON.parse(btcMessagesRaw()) as {
      images: Record<string, Record<string, string>>;
    };
    for (const r of rendered) {
      const image = imageFor(r.art);
      const page = image.registry === 'pilot' ? undefined : image.page;
      const t = catalogue.images[String(r.art)] ?? {};
      expect(r.credit.startsWith('<p class="documentary-credit">'), r.id).toBe(true);
      expect(r.credit, r.id).not.toMatch(/undefined|null|· ·|· <\/p>|<p[^>]*> ·/);
      for (const a of r.credit.matchAll(/<a [^>]*>/g)) {
        expect(a[0], r.id).toContain('target="_blank"');
        expect(a[0], r.id).toContain('rel="noopener noreferrer"');
      }
      if (!page) {
        expect(r.credit, r.id).toBe('<p class="documentary-credit">AI generated</p>');
        continue;
      }
      expect(r.credit, r.id).toContain(`href="${esc(page)}"`);
      expect(r.credit, r.id).toContain('Original source');
      if (t.license) expect(r.credit, r.id).toContain(esc(t.license.replace(/\.$/, '')));
      if (image.registry !== 'pilot' && image.licenseUrl)
        expect(r.credit, r.id).toContain(`href="${esc(image.licenseUrl)}"`);
      if (/^(CC BY|GPL)/.test(t.license ?? '')) expect(r.credit, r.id).toContain(esc(t.credit));
    }
  });

  it('should open no new tab without rel="noopener noreferrer" anywhere in the page components', () => {
    const dir = path.resolve(__dirname, '..');
    for (const f of readdirSync(dir).filter((n) => n.endsWith('.tsx')))
      for (const a of readFileSync(path.join(dir, f), 'utf8').matchAll(/<a\b[^>]*>/g))
        if (a[0].includes('_blank')) expect(a[0], f).toContain('rel="noopener noreferrer"');
  });

  it.each(['pt-BR', 'es', 'de'])(
    'should render every artwork and credit in %s without a missing message',
    (locale) => {
      expect(renderAll(locale)).toHaveLength(events.length);
    }
  );
});

function btcMessagesRaw(): string {
  return readFileSync(
    path.resolve(
      __dirname,
      '../../../../../../../packages/i18n/translations/en/btc-history-images.json'
    ),
    'utf8'
  );
}
