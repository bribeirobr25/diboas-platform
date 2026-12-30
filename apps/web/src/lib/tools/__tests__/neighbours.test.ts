/**
 * The row at the bottom of each calculator (docs #456, LUX-11): the Calculators view's order, the list on the side
 * without a neighbour, its four texts in four languages, and the old "Try other tools" link and band text gone.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { SUPPORTED_LOCALES } from '@diboas/i18n/server';
import { SHIPPED_TOOLS } from '../constants';
import { toolNeighbours } from '../neighbours';

const ORDER = [
  'money-jobs',
  'payment-paths',
  'compound-interest',
  'retirement',
  'goal-savings',
  'asset-history',
  'inflation-impact',
  'currency-depreciation',
  'emergency-fund',
  'time-to-target',
  'card-fees',
  'idle-cash',
];

describe('the calculators row', () => {
  it('should follow the Calculators view, end to end', () => {
    expect([...SHIPPED_TOOLS].sort()).toEqual([...ORDER].sort());
    ORDER.forEach((key, i) => {
      expect(toolNeighbours(key as never), key).toEqual({
        previous: ORDER[i - 1],
        next: ORDER[i + 1],
      });
    });
  });

  it('should have its four texts, and no longer the strip or the old link, in every language', () => {
    for (const l of SUPPORTED_LOCALES) {
      const shared = JSON.parse(
        readFileSync(
          path.resolve(
            __dirname,
            `../../../../../../packages/i18n/translations/${l}/tools-shared.json`
          ),
          'utf8'
        )
      );
      expect(Object.keys(shared.nav).sort(), l).toEqual(['all', 'label', 'next', 'previous']);
      for (const v of Object.values(shared.nav)) expect((v as string).length, l).toBeGreaterThan(3);
      expect(shared.footer, l).toBeUndefined();
    }
  });
});
