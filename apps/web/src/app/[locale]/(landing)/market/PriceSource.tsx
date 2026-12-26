/**
 * Where Bitcoin's weekly price comes from, shown wherever that price is told (docs #368, PR L):
 * the Bitcoin page and the overview. Nothing without a price.
 */
import type { MarketTranslate } from '@/lib/market/presentationState';
import styles from './page.module.css';

export function PriceSource({ t, date }: { t: MarketTranslate; date: string | null }) {
  if (!date) return null;
  return (
    <p className={styles.priceSource} data-market-price-source>
      {t(
        'dashboard.priceSource',
        "Bitcoin's weekly price: Coin Metrics reference price in US dollars, Friday, {fridayDate}"
      ).replace('{fridayDate}', date)}
    </p>
  );
}
