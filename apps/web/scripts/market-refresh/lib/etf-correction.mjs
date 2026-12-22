/**
 * etf-correction.mjs: re-score ETF-01 on the run already published, and nothing else (plan MP-12
 * §5; `run.mjs --correct-etf`).
 *
 * A correction keeps the run's own instant, so it stays one point on the chart and one row of the
 * week. It uses only an ETF record that already existed when the run computed, and every other
 * signal is carried over as it was, byte for byte.
 *
 * PURE.
 */
import { archiveSignals } from './archive.mjs';
import { resolveEtfSignals } from './market-sources.mjs';
import { anchorCoherence, scoreSignals } from './regime-engine.mjs';

const GROUP_PREFIX = Object.freeze({ btc: 'BTC-', macro: 'MAC-', etf: 'ETF-', rel: 'REL-' });

/**
 * @param {object} computed — the committed computed.json
 * @param {object|null} etfWeekly
 * @returns {object} the corrected computed.json
 */
export function correctEtf(computed, etfWeekly) {
  const at = new Date(computed.computed_at);
  const [etf] = archiveSignals(resolveEtfSignals(etfWeekly, at));
  if (etf.state === 'UNAVAILABLE')
    throw new Error(`--correct-etf: no ETF reading for the run of ${computed.computed_at}`);
  const signals = computed.signals.map((s) => (s.id === 'ETF-01' ? etf : s));
  const groups = Object.fromEntries(
    Object.entries(GROUP_PREFIX).map(([k, p]) => [k, signals.filter((s) => s.id.startsWith(p))])
  );
  const { groupTotals, score, band } = scoreSignals(groups);
  // The other groups must score exactly as published, or this is not an ETF correction.
  for (const [group, points] of Object.entries(computed.group_totals))
    if (group !== 'institutional_demand' && groupTotals[group] !== points)
      throw new Error(
        `--correct-etf: ${group} would change from ${points} to ${groupTotals[group]}`
      );
  const { spreadDays, warning } = anchorCoherence(signals);
  return {
    ...computed,
    score,
    regime_code: band.code,
    group_totals: groupTotals,
    anchor_spread_days: Number(spreadDays.toFixed(2)),
    anchor_warning: warning,
    signals,
  };
}
