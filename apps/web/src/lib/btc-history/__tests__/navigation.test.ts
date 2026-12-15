/** Fragment routing (port of btc-history tests/navigation-check.mjs; plan P18, BTC-INVARIANTS-1). */
import { describe, expect, it } from 'vitest';
import { eventIds as ids } from '../data';
import { fragmentFor, moveKind, parseHash, routeFrom } from '../navigation';

describe('parseHash', () => {
  it('should read empty, event and story fragments', () => {
    expect(parseHash('', ids)).toEqual({ empty: true });
    expect(parseHash('#', ids)).toEqual({ empty: true });
    expect(parseHash(undefined, ids)).toEqual({ empty: true });
    expect(parseHash('#event-psbt', ids)).toEqual({ id: 'psbt', open: false });
    expect(parseHash('#story-psbt', ids)).toEqual({ id: 'psbt', open: true });
    expect(parseHash('story-psbt', ids)).toEqual({ id: 'psbt', open: true });
  });

  it.each([
    '#event-nope',
    '#story-nope',
    '#history',
    '#event-',
    '#story-',
    '#evt-psbt',
    '#story-%E0%A4%A',
    '#story-psbt-x',
  ])('should reject %s', (bad) => {
    expect(parseHash(bad, ids)).toBeNull();
  });
});

describe('routeFrom', () => {
  it('should follow every row of the history table', () => {
    expect(routeFrom('#event-psbt', null, ids)).toEqual({
      selectedId: 'psbt',
      overlay: null,
      known: true,
    });
    expect(routeFrom('#story-psbt', { overlay: 'story' }, ids)).toEqual({
      selectedId: 'psbt',
      overlay: 'story',
      known: true,
    });
    expect(routeFrom('#story-psbt', null, ids)).toEqual({
      selectedId: 'psbt',
      overlay: 'story',
      known: true,
    });
    expect(routeFrom('#event-psbt', { overlay: 'archive' }, ids)).toEqual({
      selectedId: 'psbt',
      overlay: 'archive',
      known: true,
    });
    expect(routeFrom('#event-psbt', { overlay: 'story' }, ids)).toEqual({
      selectedId: 'psbt',
      overlay: null,
      known: true,
    });
    expect(routeFrom('', null, ids)).toEqual({ selectedId: ids[0], overlay: null, known: true });
    expect(routeFrom('#nope', { overlay: 'archive' }, ids)).toEqual({
      selectedId: null,
      overlay: null,
      known: false,
    });
  });

  it('should build the fragment for a selection', () => {
    expect(fragmentFor('psbt', 'story')).toBe('#story-psbt');
    expect(fragmentFor('psbt', 'archive')).toBe('#event-psbt');
    expect(fragmentFor('psbt', null)).toBe('#event-psbt');
  });
});

describe('moveKind', () => {
  it('should replace for steps and adjacent ruler tabs and push for jumps', () => {
    expect(['jump', 'ruler', 'step'].map((s) => moveKind(5, 5, s as 'jump'))).toEqual([
      'none',
      'none',
      'none',
    ]);
    expect(moveKind(5, 6, 'step')).toBe('step');
    expect(moveKind(5, 90, 'step')).toBe('step');
    expect(moveKind(5, 6, 'ruler')).toBe('step');
    expect(moveKind(5, 4, 'ruler')).toBe('step');
    expect(moveKind(5, 7, 'ruler')).toBe('jump');
    expect(moveKind(5, 0, 'ruler')).toBe('jump');
    expect(moveKind(5, 40, 'jump')).toBe('jump');
    expect(moveKind(5, 6, 'jump')).toBe('jump');
  });
});
