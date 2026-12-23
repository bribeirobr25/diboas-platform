/**
 * week-story.mjs: the week told as a story, for `/market/bitcoin`, `/market/backdrop` and their
 * overview cards (docs #368, PR L; gate WEEK-STORY-1). The generator writes the result beside
 * today's summary; the pages show it and never cut sentences apart.
 *
 * Bitcoin: the price, what keeps price and reading apart, what moved, the score. Market conditions:
 * today's lead, then what moved, never a score or a point.
 *
 * WHEN A MOVEMENT MAY BE TOLD: only against the run the score is compared with, and only when the
 * two readings are exactly 7 days apart (weekly) or of consecutive months (monthly). The run dates
 * are not enough: two runs a week apart once used the same close. Anything else is left out, never
 * softened. A reading that was missing before, or a gap in the ETF data, is never a change.
 *
 * PURE: no network, no filesystem. Templates: `templates/week-story.json` (approved texts).
 */
import { edgeSentence } from './card-sentences.mjs';
import { addDays, isRealDay } from '../etf-daily/calendar.mjs';
import { num, readLine, scoredEdgeKey } from './line-reading.mjs';
import { ema, nextMonthYM, sma, stochRsiK } from './regime-engine.mjs';
import { renderTemplate, signalSlots } from './signal-slots.mjs';
import { STATE_BEAT_ORDER } from './state-lead.mjs';

const isRead = (s) => s?.state === 'ACTIVE' || s?.state === 'INACTIVE';
const slotText = (tpl, locale, slots, what) => {
  if (!tpl?.[locale]) throw new Error(`week story: no ${locale} text for ${what}`);
  return renderTemplate(tpl[locale], slots, `week story ${what} (${locale})`);
};

/** The weekly figures the story quotes: how many decimals, the unit, and the text's subject. */
const FIGURES = {
  'MAC-01': { value: 'close', digits: 2, unit: '', subject: 'dollar' },
  'MAC-02': { value: 'close', digits: 2, unit: '%', subject: 'money' },
  'REL-01': { value: 'ratio', digits: 2, unit: '' },
  'REL-02': { value: 'ratio', digits: 2, unit: '' },
  'REL-03': { value: 'close', digits: 0, unit: '', subject: 'market' },
};
/** The way a figure moves when its measure begins to count: the other way when it stops. */
const BEGINS_BY = {
  'MAC-01': 'down',
  'MAC-02': 'down',
  'REL-01': 'up',
  'REL-02': 'up',
  'REL-03': 'up',
  'BTC-01': 'up',
};

// ── dates and the price ─────────────────────────────────────────────────────

/** "December 11" and "18", the month named once within a month, in each language's order. */
export function weekDates(from, to, locale) {
  const parts = (day) => {
    const date = new Date(`${day}T00:00:00Z`);
    const d = date.getUTCDate();
    return {
      d: locale === 'de' ? `${d}.` : locale === 'pt-BR' && d === 1 ? '1º' : String(d),
      m: new Intl.DateTimeFormat(locale, { month: 'long', timeZone: 'UTC' }).format(date),
    };
  };
  const full = ({ d, m }) =>
    locale === 'en' ? `${m} ${d}` : locale === 'de' ? `${d} ${m}` : `${d} de ${m}`;
  const [a, b] = [parts(from), parts(to)];
  if (from.slice(0, 7) !== to.slice(0, 7)) return { fromDate: full(a), toDate: full(b) };
  return locale === 'en' ? { fromDate: full(a), toDate: b.d } : { fromDate: a.d, toDate: full(b) };
}

/** Bitcoin's week in one sentence; without a confirmed price it says so, never "steady". */
export function priceSentence(week, storyTpl, locale) {
  if (!week) return slotText(storyTpl.price.none, locale, {}, 'price.none');
  const { from, to, changePct } = week;
  const size = Math.abs(changePct);
  const slots = {
    ...weekDates(from.date, to.date, locale),
    fromPrice: num(from.usd, locale, 0),
    toPrice: num(to.usd, locale, 0),
    pct: num(size, locale, Number(size.toFixed(1)) % 1 === 0 ? 0 : 1),
  };
  const key = size < 0.05 ? 'flat' : changePct > 0 ? 'up' : 'down';
  // Both prices print the same: only one is shown.
  if (key === 'flat' && slots.fromPrice === slots.toPrice)
    return slotText(storyTpl.price.flatOne, locale, slots, 'price.flatOne');
  return slotText(storyTpl.price[key], locale, slots, `price.${key}`);
}

// ── what moved ──────────────────────────────────────────────────────────────

/** Two readings a movement may be told between: 7 days apart, or consecutive months. */
export function readingsCompare(signal, prior) {
  if (!isRead(signal) || !isRead(prior)) return false;
  const [now, before] = [signal.anchor, prior.anchor].map((a) => String(a ?? '').slice(0, 10));
  if (!isRealDay(now) || !isRealDay(before)) return false;
  return signal.anchorKind === 'monthly' ? nextMonthYM(before) === now : addDays(before, 7) === now;
}

/** The two figures as printed, and which way they went as printed. */
function weekMove(signal, prior, locale) {
  const f = FIGURES[signal.id];
  const [now, before] = [signal.values?.[f?.value], prior?.values?.[f?.value]];
  if (!f || !Number.isFinite(now) || !Number.isFinite(before)) return null;
  const line = readLine(signal);
  const digits = line?.kind === 'apart' ? Math.max(f.digits, line.digits) : f.digits;
  const text = (v) => `${num(v, locale, digits)}${f.unit}`;
  const slots = { now: text(now), prior: text(before) };
  const way = slots.now === slots.prior ? 'flat' : now > before ? 'up' : 'down';
  return { way, slots, subject: f.subject };
}

/** "The cost of money rose from … to … in a week.", or null when it may not be told. */
export function movedSentence(signal, prior, storyTpl, locale) {
  if (!readingsCompare(signal, prior)) return null;
  const move = weekMove(signal, prior, locale);
  if (!move?.subject) return null;
  return slotText(
    storyTpl.moved[move.subject][move.way],
    locale,
    move.slots,
    `moved.${move.subject}.${move.way}`
  );
}

/**
 * The monthly Bitcoin figures one month earlier, from the same series as this month's (the history
 * is sometimes revised, so the archive could mix two versions). Null when the series does not end
 * where this edition's reading does.
 */
export function monthBefore(btcMonths, signal) {
  const last = btcMonths.findIndex((m) => m.ym === signal?.anchor);
  if (last < 1 || btcMonths[last].close !== signal.values?.close) return null;
  const closes = btcMonths.slice(0, last).map((m) => m.close);
  const close = closes.at(-1);
  return {
    'BTC-01': { close, ema20: ema(closes, 20) },
    'BTC-02': { close, sma50: sma(closes, 50) },
    'BTC-04': { stochK: stochRsiK(closes) },
  };
}

/** One measure that began or stopped adding points, or null when its sentence may not be used. */
function pointsSentence(signal, prior, ctx, locale, also) {
  const begins = signal.state === 'ACTIVE';
  const key = `${begins ? 'begins' : 'stops'}${also ? 'Also' : ''}`;
  const tpl = ctx.storyTpl.points[signal.id]?.[key];
  if (!tpl) return null;
  const slots = { ...signalSlots(signal, locale) };
  const expected = BEGINS_BY[signal.id] && (begins ? BEGINS_BY[signal.id] : opposite(signal.id));
  let way = null;
  if (FIGURES[signal.id]) {
    const move = weekMove(signal, prior, locale);
    if (!move) return null;
    way = move.way;
    slots.change = slotText(ctx.storyTpl.change[way], locale, move.slots, `change.${way}`);
  } else if (signal.id === 'BTC-01' || signal.id === 'BTC-02') {
    const before = ctx.monthBefore?.[signal.id]?.close;
    if (!Number.isFinite(before)) return null;
    slots.priorClose = num(before, locale, 0);
    way = signal.values.close > before ? 'up' : 'down';
  } else if (signal.id === 'BTC-04') {
    const before = ctx.monthBefore?.['BTC-04']?.stochK;
    if (!Number.isFinite(before)) return null;
    const line = readLine(signal);
    slots.priorStochK = num(before, locale, line?.kind === 'apart' ? line.digits : 0);
    if (slots.priorStochK === slots.stochK) return edgeOf(signal, locale, ctx);
  } else if (signal.id === 'ETF-01') {
    if (!Number.isFinite(prior.values?.positives)) return null;
    slots.priorPositives = String(prior.values.positives);
  }
  // A figure crosses its average by moving that way itself. If it did the opposite, its earlier
  // data changed, and the sentence would tell a move that did not make the difference.
  if (expected && way !== 'flat' && way !== expected) return null;
  // "Is now above its average" beside two equal figures: the approved "only just" sentence.
  return (
    (needsEdge(signal, begins) ? edgeOf(signal, locale, ctx) : null) ??
    slotText(tpl, locale, slots, `points.${signal.id}.${key}`)
  );
}
const opposite = (id) => (BEGINS_BY[id] === 'up' ? 'down' : 'up');
const edgeOf = (signal, locale, ctx) => {
  const key = scoredEdgeKey(signal);
  return key ? edgeSentence(signal, key, locale, ctx.edgeTpl) : null;
};
// "No longer above" stays true on the line itself; the monthly pace compares two printed figures.
const needsEdge = (signal, begins) => {
  const kind = readLine(signal)?.kind;
  return signal.id === 'BTC-03' ? kind !== 'apart' : begins && kind === 'close';
};

/** The measures that began or stopped adding points since the compared run, heaviest first. */
export function pointChanges(ctx) {
  const { signals, priorById, etfDataChange } = ctx;
  return signals
    .map((signal, order) => ({ signal, order, prior: priorById?.[signal.id] }))
    .filter(({ signal, prior }) => readingsCompare(signal, prior) && signal.state !== prior.state)
    .filter(({ signal }) => !(signal.id === 'ETF-01' && etfDataChange))
    .sort((a, b) => b.signal.weight - a.signal.weight || a.order - b.order);
}

function whatMoved(ctx, locale) {
  const told = [];
  const changes = pointChanges(ctx);
  for (const { signal, prior } of changes) {
    if (told.length === 2) break;
    const also =
      signal.id === 'BTC-02' &&
      told.some((t) => t.id === 'BTC-01' && t.state === signal.state && !t.edge);
    const text = pointsSentence(signal, prior, ctx, locale, also);
    if (text) told.push({ id: signal.id, state: signal.state, text });
  }
  if (told.length) {
    const sentences = told.map((t) => t.text);
    if (changes.length > told.length)
      sentences.push(slotText(ctx.storyTpl.join.others, locale, {}, 'join.others'));
    return sentences.join(' ');
  }
  // Nothing to name: always the same two figures, never the most striking ones.
  const byId = Object.fromEntries(ctx.signals.map((s) => [s.id, s]));
  return ['REL-03', 'MAC-02']
    .map((id) => movedSentence(byId[id], ctx.priorById?.[id], ctx.storyTpl, locale))
    .filter(Boolean)
    .join(' ');
}

// ── the two stories ─────────────────────────────────────────────────────────

function watching(phrases, storyTpl, locale) {
  const [a, b] = phrases;
  if (!a || !b) return null;
  return [
    slotText(storyTpl.join.watch, locale, { a, b }, 'join.watch'),
    slotText(storyTpl.join.unknown, locale, {}, 'join.unknown'),
  ].join(' ');
}
const cardWatching = ([phrase], storyTpl, locale) =>
  phrase ? slotText(storyTpl.card.watching, locale, { phrase }, 'card.watching') : null;
const present = (parts) => parts.filter(Boolean);

/**
 * @param {object} ctx signals (this run, page order), priorById (the run the score is compared with,
 *   or null), storyTpl, edgeTpl, weekPrice (`weekPriceFor`), monthBefore, etfDataChange
 *   ('pause' | 'return' | 'gap' | 'back' | null)
 * @param {{opener: string, standing: string, phrases: string[]}} read this week's score sentences
 */
export function bitcoinStory(ctx, read, locale) {
  const { storyTpl } = ctx;
  const price = priceSentence(ctx.weekPrice, storyTpl, locale);
  return {
    happened: present([
      price,
      slotText(storyTpl.price.apart, locale, {}, 'price.apart'),
      whatMoved(ctx, locale),
      present([read.opener, read.standing]).join(' '),
    ]),
    watching: watching(read.phrases, storyTpl, locale),
    card: present([
      price,
      read.standing,
      ctx.etfDataChange
        ? slotText(storyTpl.card[ctx.etfDataChange], locale, {}, `card.${ctx.etfDataChange}`)
        : null,
      cardWatching(read.phrases, storyTpl, locale),
    ]),
    // The Friday the price is of: the page names its source only when a price is told.
    price_day: ctx.weekPrice?.to.date ?? null,
  };
}

/**
 * @param {object} ctx as above
 * @param {{lead: string, opening: string, phrases: string[], depth: (id: string) => string|null}} read
 *   `lead` and `opening` as today; `depth` renders the approved sentence of money in circulation
 */
export function conditionsStory(ctx, read, locale) {
  const { signals, priorById, storyTpl } = ctx;
  const byId = Object.fromEntries(signals.map((s) => [s.id, s]));
  const tell = (id) =>
    id === 'MAC-03' ? read.depth(id) : movedSentence(byId[id], priorById?.[id], storyTpl, locale);
  const changed = STATE_BEAT_ORDER.filter(
    (id) => readingsCompare(byId[id], priorById?.[id]) && byId[id].state !== priorById[id].state
  )
    .map(tell)
    .filter(Boolean);
  const moved = changed.length ? changed : ['MAC-01', 'MAC-02'].map(tell).filter(Boolean);
  return {
    happened: present([read.lead, moved.join(' ')]),
    watching: watching(read.phrases, storyTpl, locale),
    card: present([read.opening, changed[0], cardWatching(read.phrases, storyTpl, locale)]),
  };
}

/** The key figure beside a condition's state word, or null without a reading. */
export function conditionFigure(signal, storyTpl, locale) {
  if (!isRead(signal)) return null;
  const slots = signalSlots(signal, locale);
  if (signal.id === 'MAC-03')
    return slotText(
      storyTpl.figure[signal.state === 'ACTIVE' ? 'year' : 'yearNot'],
      locale,
      slots,
      'figure.year'
    );
  const { unit } = FIGURES[signal.id];
  return slotText(
    storyTpl.figure.average,
    locale,
    { now: `${slots.closePrecise}${unit}`, average: `${slots.ema20Precise}${unit}` },
    'figure.average'
  );
}
