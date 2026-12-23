/**
 * The ETF-01 card title is fixed text, shown in weeks of inflows and of outflows alike, so it may
 * not name a direction (founder, 2026-12-23, #1114).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = join(__dirname, '../../../..');
const etfTitle = (file: string): Record<string, string> => {
  const { groups } = JSON.parse(readFileSync(join(ROOT, file), 'utf8'));
  const signals = groups.flatMap((g: { signals: object[] }) => g.signals);
  return signals.find((s: { id: string }) => s.id === 'ETF-01').title;
};

describe('the ETF-01 title', () => {
  it.each(['data/market/shared/signals.json', 'src/lib/analytics-sdk/fixtures/signals.json'])(
    'should be neutral in every language in %s',
    (file) => {
      expect(etfTitle(file)).toEqual({
        en: 'ETF Flows',
        'pt-BR': 'Fluxos de ETFs',
        es: 'Flujos de ETFs',
        de: 'ETF-Zu- und -Abflüsse',
      });
    }
  );
});
