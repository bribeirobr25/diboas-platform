'use client';
/**
 * The credit line in the story dialog: author, then the licence or rights statement, then the source page. A licence
 * with a URL is linked (CC BY/BY-SA require author, licence link and source); a rights statement without one is plain
 * text, so readers can tell it from an open licence. An image without a source page is AI-generated.
 */
import { imageFor } from '@/lib/btc-history/data';
import type { BtcText } from './useBtcText';

export function ImageCredit({ art, text }: { art: number; text: BtcText }) {
  const image = imageFor(art);
  const page = image.registry === 'pilot' ? undefined : image.page;
  if (!page) return <p className="documentary-credit">{text.t('credit.aiGenerated')}</p>;
  const { credit: author = '', license } = text.image(art);
  const licenseUrl = image.registry === 'pilot' ? undefined : image.licenseUrl;
  const licence = license ? (
    licenseUrl ? (
      <a href={licenseUrl} target="_blank" rel="noopener noreferrer">
        {license} ↗
      </a>
    ) : (
      license.replace(/\.$/, '')
    )
  ) : null;
  return (
    <p className="documentary-credit">
      {author ? <>{author} · </> : null}
      {licence ? <>{licence} · </> : null}
      <a href={page} target="_blank" rel="noopener noreferrer">
        {text.t('credit.originalSource')} ↗
      </a>
    </p>
  );
}
