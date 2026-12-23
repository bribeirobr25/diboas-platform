/**
 * plain-summary.mjs: how `summary.plain` is put together (the weekly opener,
 * the monthly standing sentence rotated by ISO week, the two watching phrases).
 * Moved out of generate.mjs unchanged (5.1133 build, refactor step) so the
 * composed paragraph can be tested with an in-test context, as stateLead and
 * weeklyWording already are; generate.mjs supplies this cycle's inputs.
 *
 * PURE: no network, no filesystem.
 */
import { LOCALE_AND, fill } from './group-summaries.mjs';
import { renderTemplate } from './signal-slots.mjs';

/** The weekly opener's parts (lib/weekly-opener.mjs planWeeklyOpener) rendered in one locale. */
export function renderWeeklyOpener(parts, weeklyTpl, locale, max) {
  return parts
    .map(({ key, slots }) => {
      const template = weeklyTpl[key]?.[locale];
      if (!template) throw new Error(`weekly opener '${key}' has no ${locale} template`);
      return renderTemplate(
        template,
        {
          ...Object.fromEntries(Object.entries(slots).map(([k, v]) => [k, String(v)])),
          max: String(max),
        },
        `weekly opener ${key} (${locale})`
      );
    })
    .join(' ');
}

/** ISO week number for deterministic variant rotation (no Date.now — passed in). */
export function isoWeek(dateStr) {
  const d = new Date(`${dateStr}T00:00:00Z`);
  const day = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - day + 3);
  const firstThu = new Date(Date.UTC(d.getUTCFullYear(), 0, 4));
  const firstDay = (firstThu.getUTCDay() + 6) % 7;
  firstThu.setUTCDate(firstThu.getUTCDate() - firstDay + 3);
  return 1 + Math.round((d - firstThu) / (7 * 86400000));
}

/** The two signals nearest to flipping — the {watching} slot. */
function watchingIds(signals, phrases) {
  const flippable = signals
    .filter((s) => (s.state === 'INACTIVE' || s.state === 'ACTIVE') && s.values?.gapPct != null)
    .map((s) => ({ id: s.id, state: s.state, dist: Math.abs(s.values.gapPct) }))
    .sort((a, b) => a.dist - b.dist);
  const two = flippable.slice(0, 2);
  // Deterministic fallback so the slot is never empty. 5.192: it must also be
  // STATE-AWARE — `phrases.watching[id]` is now keyed by state, so a signal in
  // any other state (ETF-01 while the ledger warms up, anything UNAVAILABLE)
  // has no phrase to emit and must not be chosen.
  if (two.length < 2) {
    for (const s of signals) {
      if (two.some((x) => x.id === s.id)) continue;
      if (phrases.watching[s.id]?.[s.state]) two.push({ id: s.id, state: s.state });
    }
    return two.slice(0, 2);
  }
  return two;
}

/** The parts of the plain read: the score sentence, the standing read, the phrases to watch. */
export function plainParts(ctx, locale) {
  const { plainTpl, phrases, regimeCode, computedAt, signals, opener } = ctx;
  // Monthly "standing" read (transition-agnostic: state + why), rotated weekly.
  const variants = plainTpl[regimeCode].standing;
  const week = isoWeek(computedAt.slice(0, 10));
  const template = variants[week % variants.length][locale];
  // 5.192: the phrase must match the state the signal is ACTUALLY in. Keying by
  // id alone emitted a phrase written for the opposite state: production read
  // "nearly all of what we track is aligned toward the price. What we're
  // watching: whether the price can climb back above its long middle line"
  // while BTC-01 was ACTIVE and already above that line.
  return {
    opener,
    template,
    // With nothing left to watch, its sentence goes too, instead of ending in an empty gap.
    standing: template.replace(/[^.]*\{watching\}\.$/, '').trim(),
    phrases: watchingIds(signals, phrases)
      .map((p) => phrases.watching[p.id]?.[p.state]?.[locale])
      .filter(Boolean),
  };
}

export function composePlainSummary(ctx, locale) {
  const { opener, template, standing, phrases } = plainParts(ctx, locale);
  // Localize the joining conjunction (F-2, 2026-07-12). German joins two
  // "ob"-clauses without a comma ("ob A und ob B"); es/pt keep the comma.
  const sep =
    locale === 'de' ? ` ${LOCALE_AND[locale]} ` : `, ${LOCALE_AND[locale] ?? LOCALE_AND.en} `;
  const watching = phrases.length === 2 ? `${phrases[0]}${sep}${phrases[1]}` : (phrases[0] ?? '');
  const body = watching ? fill(template, { watching }) : standing;
  // Prepend the week-over-week lead-in (empty while the ledger is seed-only).
  return opener ? `${opener} ${body}` : body;
}
