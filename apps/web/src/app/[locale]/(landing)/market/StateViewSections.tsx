/**
 * State-grammar middle sections (M3 — plan v3 D-M3-2), restructured by the
 * view-voice wave (2026-08-14, founder feedback): the cross-view standard is
 * now "plain lead → diBoaS explanation → expandable depth" —
 *
 * the week as a story (what happened, why it matters, what we are watching, what it has to do with
 * your life; docs #368, PR L), then the three conditions with their state and key figure visible and
 * the evidence behind a native fold, then all the figures behind one more.
 *
 * NO score, NO band words, NO gauge (MM-2: those belong to scored views).
 * Hero/outage/data-status/CTA/methodology/footer stay shared shell chrome.
 *
 * Anti-slop note (plan §7): the sentences also appear inside the Bitcoin
 * view as inputs to its score — justified duplication (macro-as-input vs
 * macro-as-subject); the educational explainers are this page's EARNED
 * differentiator, not a re-arrangement.
 */

import { MARKET_EVENTS } from '@/lib/market/constants';
import { SectionErrorBoundary } from '@/lib/errors/SectionErrorBoundary';
import type { SignalGroup } from '@/lib/analytics-sdk/types';
import { ConditionExample } from './Examples';
import { TextSection } from './TextSection';
import styles from './page.module.css';
import { BACKDROP_CONDITIONS, conditionWordSuffix } from '@/lib/market/presentationState';
import { MM2_SCORE_FRAGMENT } from '@/lib/market/viewRegistry';

const COMPONENTS = BACKDROP_CONDITIONS;

/** EN literal fallbacks (M3a) — the market-backdrop namespace lands in M3b. */
const FALLBACKS: Record<
  string,
  { title: string; active: string; inactive: string; explainer: string }
> = {
  dollar: {
    title: 'The dollar',
    active: 'Softening',
    inactive: 'Firm',
    explainer:
      "This measure follows the US dollar against the world's main currencies (the broad dollar index). When the dollar softens, money around the world tends to get easier to come by; when it stays firm, money stays tight.",
  },
  rates: {
    title: 'Rates',
    active: 'Easing',
    inactive: 'Firm',
    explainer:
      'This is the rate the US government pays on money it borrows for 10 years (the 10-year Treasury yield): the base price of money. When it eases, other investments have a lower bar to clear; when it holds firm, the bar goes up.',
  },
  liquidity: {
    title: 'Liquidity',
    active: 'Expanding',
    inactive: 'Not growing',
    explainer:
      'This is the total amount of money circulating in the US economy (M2). When it grows, the markets have a supportive backdrop; when it shrinks, that support is withdrawn.',
  },
};

interface StateViewSectionsProps {
  viewSlug: string;
  signalGroups: SignalGroup[];
  t: (key: string, fallback: string) => string;
}

export function StateViewSections({ viewSlug, signalGroups, t }: StateViewSectionsProps) {
  const macro = signalGroups.find((g) => g.id === 'macro_environment');
  if (!macro || !macro.signals || macro.signals.length === 0) return null;

  // 5.140 + 5.141: prefer the state-grammar lead, which carries a beat per
  // condition and, unlike `summary`, no "(2 of 3 points)" — a score fragment
  // does not belong on a view whose grammar carries no score. Falls back to
  // `summary` so a dataset generated before this field existed still renders.
  // The `summary` fallback is the scored grammar's text and can carry
  // "(2 of 3 points)"; a state view shows no score (MM-2), so a summary with a
  // score fragment is not used at all, the same rule as the umbrella card's
  // `stateCardLine` (2026-10-18 compliance pass).
  const fallback = macro.summary && !MM2_SCORE_FRAGMENT.test(macro.summary) ? macro.summary : '';
  const story = macro.state_view?.story;
  const happened = story?.happened.length ? story.happened : [macro.state_view?.lead ?? fallback];
  const depth = macro.state_view?.depth;

  return (
    <SectionErrorBoundary
      sectionId="market-backdrop-conditions"
      sectionType="dashboard"
      enableReporting
      context={{ page: 'market', section: 'conditions', view: viewSlug }}
    >
      <TextSection
        step="happened"
        title={t('steps.happened', 'What happened')}
        paragraphs={happened}
      />
      <TextSection
        step="why"
        title={t('steps.why', 'Why it matters')}
        paragraphs={[
          t(
            'conditions.sectionExplainer',
            'Three things shape the climate every market lives in: what the dollar is doing, what money costs, and how much of it is moving around. One week on its own settles nothing; what we watch is the direction.'
          ),
        ]}
      />
      <TextSection
        step="watching"
        title={t('steps.watching', 'What we are watching')}
        paragraphs={[story?.watching]}
      />
      <TextSection
        step="life"
        title={t('steps.life', 'What it has to do with your life')}
        paragraphs={[
          t(
            'life',
            'A trip paid in another currency can end up costing more or less when exchange rates move, and the terms of a new loan can change when the cost of money does. The figures here come from the US and from a broad average of currencies: they are not the exchange rate for your trip, nor the rate your bank offers you.'
          ),
        ]}
      />

      <section className={styles.section}>
        <div className={styles.secHead}>
          <h2 className={styles.h2}>{t('conditions.title', 'The three conditions')}</h2>
        </div>
        <div className={styles.conditionTable} data-backdrop-conditions>
          {COMPONENTS.map(({ id, key }) => {
            const sig = macro.signals?.find((s) => s.id === id);
            if (!sig) return null;
            const fb = FALLBACKS[key];
            // 2026-10-18: UNAVAILABLE has its own word, never the restrictive
            // one (lib/market/presentationState.ts).
            const suffix = conditionWordSuffix(sig.state);
            const stateWord =
              suffix === 'unavailable'
                ? t('conditions.unavailable', 'Not available')
                : t(`conditions.${key}.${suffix}`, fb[suffix]);
            return (
              <details
                key={id}
                className={styles.conditionRow}
                data-market-event={MARKET_EVENTS.BACKDROP_EXPLAINER_OPENED}
                data-market-value={id}
              >
                <summary className={styles.conditionSummary}>
                  <h3 className={styles.conditionTitle}>
                    {t(`conditions.${key}.title`, fb.title)}
                  </h3>
                  <span className={styles.conditionState}>{stateWord}</span>
                  {sig.state_view?.figure ? (
                    <span className={styles.conditionFigure}>{sig.state_view.figure}</span>
                  ) : null}
                  <span className={styles.chevron} aria-hidden="true" />
                </summary>
                <div className={styles.conditionBody}>
                  {/* The weekly generated sentence without its score clause: `summary`
                      is the scored view's text and names points (MM-2). */}
                  {sig.state_view?.read ? (
                    <p className={styles.conditionRead}>{sig.state_view.read}</p>
                  ) : null}
                  {/* The static educational explainer — this page's earned
                      differentiator (plan §7 anti-slop resolution). */}
                  <p className={styles.conditionExplainer}>
                    {t(`explainers.${key}`, fb.explainer)}
                  </p>
                  <ConditionExample id={key} name={t(`conditions.${key}.title`, fb.title)} t={t} />
                </div>
              </details>
            );
          })}
        </div>
        {/* All the numbers behind the three conditions, one step down. */}
        {depth ? (
          <details className={styles.memoFold} data-market-event={MARKET_EVENTS.MEMO_OPENED}>
            <summary className={styles.memoToggle}>
              {t('conditions.depthToggle', 'What is behind the three conditions')}
            </summary>
            <p className={styles.stateDepthBody}>{depth}</p>
          </details>
        ) : null}
      </section>
    </SectionErrorBoundary>
  );
}
