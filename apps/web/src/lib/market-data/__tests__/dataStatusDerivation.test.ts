/**
 * data_status derivation (B3, 2026-08-11 — closes Follow-up L) — the pure
 * module behind the automated panel writer in generate.mjs.
 *
 * The golden test locks every rule to reality: deriving from the committed
 * computed.json must reproduce the committed
 * data-status.json exactly (annotations aside). The unit matrix locks each
 * cadence-class rule at its boundaries — including the F-M3 laggard rule
 * (a publication-lagged FRED series inside its window is FRESH, not
 * DELAYED).
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it, expect } from 'vitest';
import {
  deriveDataStatus,
  SOURCE_REGISTRY,
} from '../../../../scripts/market-refresh/lib/data-status.mjs';
import { applyReadTimeFreshness } from '../../analytics-sdk/freshness';
import type { DataStatus } from '../../analytics-sdk/types';

const MARKET_DIR = join(__dirname, '../../../../data/market/shared');
const readJson = (f: string) => JSON.parse(readFileSync(join(MARKET_DIR, f), 'utf8'));

const stripAnnotations = (obj: Record<string, unknown>) =>
  Object.fromEntries(Object.entries(obj).filter(([k]) => !k.startsWith('_')));

/** Minimal computed.json shape: every registry signal gets an anchor. */
function mkComputed(
  computedAt: string,
  anchors: Partial<Record<string, string>>,
  etf?: Record<string, unknown>
) {
  const defaults: Record<string, string> = {
    'BTC-01': '2026-07-01',
    'MAC-01': '2026-08-07',
    'MAC-02': '2026-08-07',
    'MAC-03': '2026-06-01',
    'REL-01': '2026-08-07',
    'REL-03': '2026-08-07',
  };
  const merged = { ...defaults, ...anchors };
  return {
    computed_at: computedAt,
    signals: [
      ...Object.entries(merged).map(([id, anchor]) => ({ id, anchor })),
      etf ?? { id: 'ETF-01', state: 'INACTIVE', anchor: merged['MAC-01'], values: {} },
    ],
  };
}
/** The label off the registry, never retyped: a guessed one would find nothing. */
const ETF_SOURCE = SOURCE_REGISTRY.find((r) => r.signal === 'ETF-01')!.source;
const bySource = (ds: ReturnType<typeof deriveDataStatus>, name: string) =>
  ds.sources.find((s: { source: string }) => s.source.includes(name));

describe('data_status golden reconstruction (Follow-up L closed)', () => {
  it('should reproduce the committed data-status.json exactly from computed.json', () => {
    const derived = deriveDataStatus(readJson('computed.json'));
    expect(derived).toEqual(stripAnnotations(readJson('data-status.json')));
  });

  it('should reproduce the committed regime.json#data_status identically (F-M6 by construction)', () => {
    const derived = deriveDataStatus(readJson('computed.json'));
    expect(derived).toEqual(stripAnnotations(readJson('regime.json').data_status));
  });

  it('should keep the registry aligned with the committed source set and order', () => {
    const committed = readJson('data-status.json').sources.map((s: { source: string }) => s.source);
    expect(SOURCE_REGISTRY.map((r) => r.source)).toEqual(committed);
  });
});

describe('weekly-friday sources (F-M3 laggard rule)', () => {
  it('should stay FRESH when the anchor lags within the 14-day publication window', () => {
    const ds = deriveDataStatus(mkComputed('2026-08-10T07:55:30.136Z', { 'MAC-02': '2026-07-31' }));
    const dgs = bySource(ds, 'DGS10')!;
    expect(dgs.status).toBe('FRESH');
    expect(dgs.expected_next_update_at).toBe('2026-08-14T20:00:00Z');
    expect(dgs.stale_after).toBe('2026-08-21T20:00:00Z');
  });

  it('should flip DELAYED when the anchor lags beyond 14 days', () => {
    const ds = deriveDataStatus(mkComputed('2026-08-10T07:55:30.136Z', { 'MAC-02': '2026-07-24' }));
    expect(bySource(ds, 'DGS10')!.status).toBe('DELAYED');
    expect(ds.delayed_sources).toContain('FRED:DGS10');
  });
});

describe('BTC monthly-close source (doc 02 §5.1 expected confirmed month)', () => {
  it('should be FRESH when the anchor is the expected confirmed month', () => {
    const ds = deriveDataStatus(mkComputed('2026-08-10T07:55:30.136Z', { 'BTC-01': '2026-07-01' }));
    const btc = bySource(ds, 'monthlyPrices')!;
    expect(btc.status).toBe('FRESH');
    expect(btc.last_updated_at).toBe('2026-07-31T00:00:00Z');
    expect(btc.expected_next_update_at).toBe('2026-08-31T23:59:59Z');
    expect(btc.stale_after).toBe('2026-10-01T00:00:00Z');
  });

  it('should be DELAYED when a confirmable close has not been appended (the v4 2026-08-03 state)', () => {
    const ds = deriveDataStatus(mkComputed('2026-08-10T07:55:30.136Z', { 'BTC-01': '2026-06-01' }));
    const btc = bySource(ds, 'monthlyPrices')!;
    expect(btc.status).toBe('DELAYED');
    expect(btc.message).toContain('--append-btc due');
  });
});

describe('M2 monthly-print source', () => {
  it('should stay FRESH until the next print is overdue', () => {
    const ds = deriveDataStatus(mkComputed('2026-08-10T07:55:30.136Z', { 'MAC-03': '2026-06-01' }));
    const m2 = bySource(ds, 'M2SL')!;
    expect(m2.status).toBe('FRESH');
    expect(m2.expected_next_update_at).toBe('2026-08-25T20:00:00Z');
  });

  it('should flip DELAYED once the expected print date has passed', () => {
    const ds = deriveDataStatus(mkComputed('2026-08-26T07:55:30.000Z', { 'MAC-03': '2026-06-01' }));
    const m2 = bySource(ds, 'M2SL')!;
    expect(m2.status).toBe('DELAYED');
    expect(m2.message).toContain('overdue');
  });
});

describe('overall_confidence derivation', () => {
  it('should be HIGH when every source is FRESH', () => {
    const ds = deriveDataStatus(mkComputed('2026-08-10T07:55:30.136Z', {}));
    expect(ds.delayed_sources).toEqual([]);
    expect(ds.unavailable_sources).toEqual([]);
    expect(ds.overall_confidence).toBe('HIGH');
  });

  it('should be MODERATE when any source is UNAVAILABLE or DELAYED', () => {
    const etf = { id: 'ETF-01', state: 'UNAVAILABLE', anchor: null, values: {} };
    const ds = deriveDataStatus(mkComputed('2026-08-10T07:55:30.136Z', {}, etf));
    expect(ds.overall_confidence).toBe('MODERATE');
  });

  it('should be LOW when a source is already past its stale_after at run time', () => {
    // BTC anchor 3 months stale → stale_after (anchor+2 month-ends +1d) is behind the run date.
    const ds = deriveDataStatus(mkComputed('2026-08-10T07:55:30.136Z', { 'BTC-01': '2026-04-01' }));
    // past its stale_after: STALE (the twin's word for it; plan MP-3b)
    expect(bySource(ds, 'monthlyPrices')!.status).toBe('STALE');
    expect(ds.overall_confidence).toBe('LOW');
  });

  // Plan MP-3b (found by the week simulator): in a LOW week the pipeline must write the same
  // causes the page's read-time rule derives, or the panel and its own read at computed_at
  // differ and the weekly equivalence guard stops a run on a correct state.
  it('should name the causes of a LOW, exactly as the read-time rule does at the run instant', () => {
    const at = '2026-08-10T07:55:30.136Z';
    const ds = deriveDataStatus(mkComputed(at, { 'BTC-01': '2026-04-01' }));
    expect(ds.low_confidence_causes).toEqual({
      past_stale: [bySource(ds, 'monthlyPrices')!.source],
      unavailable: [],
      insufficient: [],
    });
    // the pipeline is untyped JavaScript; the twin takes the site's DataStatus type
    const panel = ds as unknown as DataStatus;
    expect(applyReadTimeFreshness(panel, new Date(at))).toEqual(panel);
  });

  it('should write no causes when the confidence is not LOW', () => {
    const ds = deriveDataStatus(mkComputed('2026-08-10T07:55:30.136Z', {}));
    expect(ds.overall_confidence).not.toBe('LOW');
    expect(ds).not.toHaveProperty('low_confidence_causes');
  });
});

describe('the ETF panel row and the ETF signal must never contradict (5.301)', () => {
  it('should read the committed ETF row consistently with the committed signal', () => {
    // A consistency rule, not a state: what must hold every week, whatever the week's data.
    const computed = readJson('computed.json');
    const signal = computed.signals.find((x: { id: string }) => x.id === 'ETF-01');
    const row = bySource(deriveDataStatus(computed), ETF_SOURCE) as Record<string, unknown>;
    const scored = signal.state !== 'UNAVAILABLE';
    expect(row.status).toBe(scored ? 'FRESH' : 'UNAVAILABLE');
    expect(row.reference_week_end).toBe(scored ? signal.anchor : null);
  });
});
