import { describe, it, expect } from 'vitest';
import { draftAmount, goalPlan } from '../goalPlan';
describe('Goal contribution scenario', () => {
  it('excludes investment returns and rounds a suggestion up', () => {
    expect(goalPlan(5000, 500, 300, 12)).toMatchObject({
      projected: '4100.00',
      gap: '900.00',
      sum: '3600.00',
      needed: 375,
      ratio: 0.82,
    });
    expect(goalPlan(100, 0, 0, 3)?.needed).toBe(33.34);
    expect(goalPlan(5000, 500, 500, 12)?.completion).toBe(9);
    expect(goalPlan(5000, 500, 375, 12)?.completion).toBe(12);
    expect(goalPlan(5000, 5000, 0, 1)?.completion).toBe(0);
    expect(goalPlan(5000, 0, 0, 1)?.completion).toBeNull();
    for (const n of [0, 481, 1.2]) expect(goalPlan(1, 0, 1, n)).toBeNull();
    expect(goalPlan(100, 0, 999999999999, 480)).toBeNull();
    expect(goalPlan(0, 0, 0, 12)).toBeNull();
    expect(draftAmount('', 'de')).toBe(0);
    expect(draftAmount('999999999999999', 'en')).toBeNaN();
    expect(goalPlan(5000, 0, -1, 12)).toBeNull();
  });
  it('rejects ambiguous grouping, incomplete signs and extra decimals', () => {
    for (const locale of ['de', 'es', 'pt-BR'] as const) {
      expect(draftAmount('12,34', locale)).toBe(12.34);
      expect(draftAmount('1.234', locale)).toBeNaN();
    }
    expect(draftAmount('12.34', 'en')).toBe(12.34);
    for (const raw of ['-', '1e9', '1,000', '1.999', 'Infinity'])
      expect(draftAmount(raw, 'en')).toBeNaN();
  });
});
