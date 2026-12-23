/**
 * The doc 02 §8.3 rule for ETF-01, ONE definition: ACTIVE when at least `minPositive` of the last
 * `weeks` full weeks are positive, and a week is positive when its net flow is strictly above zero.
 * Shared by the store's collection (`etf-daily/window.mjs`), the published reading
 * (`etf-weekly.mjs`) and the simulator, so no two of them can score the same weeks differently.
 * Changing it is a methodology change.
 */
export const ETF01_RULE = Object.freeze({ weeks: 4, minPositive: 3 });
export const isPositiveWeek = (netFlowUsd) => netFlowUsd > 0;
