/**
 * Each group sentence is true for every combination of states that can select it (docs #368, PR T).
 * The claims below are written by hand from the sentences, not derived from the selection code, so
 * a rule that picks the wrong sentence fails here. Reads no weekly data.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  GROUP_SIGNALS,
  groupSummary,
} from '../../../../scripts/market-refresh/lib/group-summaries.mjs';

const TPL = join(__dirname, '../../../../scripts/market-refresh/templates');
const tpl = (f: string) => JSON.parse(readFileSync(join(TPL, f), 'utf8'));
const groupTpl = tpl('group-summaries.json');
const signalLabels = tpl('signal-labels.json');
const edgeTpl = tpl('edge-sentences.json');

type State = 'ACTIVE' | 'INACTIVE' | 'UNAVAILABLE';
type States = Record<string, State>;
const WEIGHT: Record<string, number> = { 'BTC-01': 2, 'BTC-02': 2 };

/** Every combination of states; Bitcoin's own four always have data (the run stops without it). */
function combinations(group: 'btc_structure' | 'macro_environment' | 'relative_strength') {
  const states: State[] =
    group === 'btc_structure' ? ['ACTIVE', 'INACTIVE'] : ['ACTIVE', 'INACTIVE', 'UNAVAILABLE'];
  return (GROUP_SIGNALS[group] as string[]).reduce<States[]>(
    (all, id) => all.flatMap((c) => states.map((s) => ({ ...c, [id]: s }))),
    [{}]
  );
}

function sentence(group: string, states: States) {
  const points = Object.entries(states)
    .filter(([, s]) => s === 'ACTIVE')
    .reduce((n, [id]) => n + (WEIGHT[id] ?? 1), 0);
  const byId = Object.fromEntries(Object.entries(states).map(([id, state]) => [id, { id, state }]));
  const ctx = { byId, groupTotals: { [group]: points }, groupTpl, signalLabels, edgeTpl };
  return { points, text: groupSummary(ctx, group, 'en') as string };
}

const on = (s: States, id: string) => s[id] === 'ACTIVE';
const off = (s: States, id: string) => s[id] === 'INACTIVE';
const gone = (s: States) => Object.values(s).includes('UNAVAILABLE');

/** [words of the sentence, what must be so when it is shown] */
const CLAIMS: Record<string, [RegExp, (s: States, points: number) => boolean][]> = {
  btc_structure: [
    [
      /not above either of its monthly trend lines/,
      (s, p) => off(s, 'BTC-01') && off(s, 'BTC-02') && p <= 1,
    ],
    [
      /above its monthly trend lines, and its pace readings add/,
      (s) => on(s, 'BTC-01') && on(s, 'BTC-02') && (on(s, 'BTC-03') || on(s, 'BTC-04')),
    ],
    [
      /picture is split/,
      (s) => Object.values(s).includes('ACTIVE') && Object.values(s).includes('INACTIVE'),
    ],
  ],
  macro_environment: [
    [/conditions are tight/, (s) => off(s, 'MAC-01') && off(s, 'MAC-02') && off(s, 'MAC-03')],
    [
      /softer dollar, cheaper money and more money/,
      (s) => on(s, 'MAC-01') && on(s, 'MAC-02') && on(s, 'MAC-03'),
    ],
    [/is mixed/, (s, p) => !gone(s) && p > 0 && p < 3],
    [/we do not say here/, (s, p) => gone(s) && p === 0],
    [/this is helping/, (s, p) => gone(s) && p > 0],
  ],
  relative_strength: [
    [/comparisons are weak/, (s) => off(s, 'REL-01') && off(s, 'REL-02') && off(s, 'REL-03')],
    [/comparisons are strong/, (s) => on(s, 'REL-01') && on(s, 'REL-02')],
    [
      /not above its own recent trend, but the wider market itself is above/,
      (s) => off(s, 'REL-01') && off(s, 'REL-02') && on(s, 'REL-03'),
    ],
    [
      /it is above its own recent trend, but the wider market itself is not/,
      (s) => on(s, 'REL-01') && on(s, 'REL-02') && off(s, 'REL-03'),
    ],
    [
      /against gold, it is above .* against the Nasdaq, it is not/,
      (s) => on(s, 'REL-01') && off(s, 'REL-02'),
    ],
    [
      /against the Nasdaq, it is above .* against gold, it is not/,
      (s) => on(s, 'REL-02') && off(s, 'REL-01'),
    ],
    [/at least one of the others is above/, (s, p) => gone(s) && p > 0],
    [/none of the others is above/, (s, p) => gone(s) && p === 0],
  ],
};

describe('group sentences are true for every combination', () => {
  it.each(['btc_structure', 'macro_environment', 'relative_strength'] as const)('%s', (group) => {
    const used = new Set<RegExp>();
    for (const states of combinations(group)) {
      if (
        group === 'relative_strength' &&
        Object.values(states).every((x) => x === 'UNAVAILABLE')
      ) {
        // Nothing measured at all: no sentence would be true, so the weekly run stops.
        expect(() => sentence(group, states)).toThrow(/no evaluated signal/);
        continue;
      }
      const { points, text } = sentence(group, states);
      const context = `${JSON.stringify(states)}: "${text}"`;
      const claims = CLAIMS[group].filter(([words]) => words.test(text));
      expect(claims, `${context} matches one claim`).toHaveLength(1);
      expect(claims[0][1](states, points), context).toBe(true);
      expect(text).not.toMatch(/[{}]|undefined/);
      used.add(claims[0][0]);
    }
    expect(used.size, 'every claim is reached').toBe(CLAIMS[group].length);
  });

  it('should say "stays", never "did not change", when the score holds', () => {
    // Two measures can swap a point and leave the total alone, so only the total may be described.
    expect(tpl('weekly-openers.json').held.en).toBe('Our score stays at {score} of {max}.');
  });
});
