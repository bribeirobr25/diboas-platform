'use client';
/** The issuance schedule explorer shown in the last three stories (btc-history `IssuanceExplorer.tsx`). */
import { useState } from 'react';
import {
  INTERVAL,
  scheduledSatsThrough,
  shareOfCap,
  subsidySats,
} from '@/lib/btc-history/issuance';
import type { BtcText } from './useBtcText';

export const ISSUANCE_STORIES: ReadonlySet<string> = new Set([
  'fifth-halving',
  'issuance-ends',
  'twenty-million',
]);

export function IssuanceExplorer({ text }: { text: BtcText }) {
  const [era, setEra] = useState(5);
  const height = era * INTERVAL;
  const subsidy = subsidySats(height) / 1e8;
  const scheduled = scheduledSatsThrough(height);
  const total = Number(scheduled) / 1e8;
  const share = shareOfCap(scheduled);
  const { t, formatNumber } = text;
  return (
    <section className="issuance-explorer">
      <span className="eyebrow">{t('issuance.eyebrow')}</span>
      <h3>{t('issuance.title')}</h3>
      <label htmlFor="issuance-era">{t('issuance.halvings', { count: era })}</label>
      <input
        id="issuance-era"
        type="range"
        min="0"
        max="33"
        step="1"
        value={era}
        onChange={(e) => setEra(Number(e.target.value))}
      />
      <div className="issuance-values" aria-live="polite">
        <div>
          <small>{t('issuance.blockHeight')}</small>
          <strong>{formatNumber(height)}</strong>
        </div>
        <div>
          <small>{t('issuance.subsidy')}</small>
          <strong>{formatNumber(subsidy, { maximumFractionDigits: 8 })} BTC</strong>
        </div>
      </div>
      <div
        className="supply-track"
        role="img"
        aria-label={t('issuance.share', {
          percent: formatNumber(share, { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
        })}
      >
        <i style={{ width: `${share}%` }} />
      </div>
      <p>
        {t('issuance.cumulative', { amount: formatNumber(total, { maximumFractionDigits: 8 }) })}
      </p>
      <p className="room-note">{t('issuance.note')}</p>
    </section>
  );
}
