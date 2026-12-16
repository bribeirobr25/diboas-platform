/** Bitcoin's issuance schedule, exact in integer satoshis (btc-history `app/issuance.mjs`). */
export const INTERVAL = 210_000;
const INITIAL_SUBSIDY = BigInt(5_000_000_000);

/** The block subsidy in satoshis at a height; zero from the 64th halving on. */
export function subsidySats(height: number): number {
  return Number(INITIAL_SUBSIDY >> BigInt(Math.min(64, Math.floor(height / INTERVAL))));
}

/** Every satoshi scheduled from the genesis block through `height`, inclusive. */
export function scheduledSatsThrough(height: number): bigint {
  let total = BigInt(0);
  for (let era = 0; era <= Math.min(32, Math.floor(height / INTERVAL)); era++) {
    const blocks = Math.min(INTERVAL, height - era * INTERVAL + 1);
    total += BigInt(blocks) * (INITIAL_SUBSIDY >> BigInt(era));
  }
  return total;
}

/** The share of the 21 million cap scheduled through a height, as a percentage. */
export const shareOfCap = (sats: bigint) => (Number(sats) / 1e8 / 21_000_000) * 100;
