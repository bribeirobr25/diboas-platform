// The inputs that decide how wide each btc-history image is painted (plan P18, D-A8). data/image-sizes.json records
// the fingerprint it was measured against; imageManifest.test.ts fails when these files change without a re-measure.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const WEB = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const FINGERPRINT_FILES = [
  'src/components/Pages/BtcHistory/BtcHistory.module.css',
  'src/components/Pages/BtcHistory/TimelineImage.tsx',
  'src/components/Pages/BtcHistory/Carousel.tsx',
  'src/lib/btc-history/images.ts',
  'src/lib/btc-history/data/images.json',
  'scripts/btc-history/painted.mjs',
];

export function sizesFingerprint() {
  const h = createHash('sha256');
  for (const f of FINGERPRINT_FILES) h.update(f).update(readFileSync(path.join(WEB, f)));
  return h.digest('hex').slice(0, 16);
}
