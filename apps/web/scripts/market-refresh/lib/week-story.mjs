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
import {
  digitsApart,
  isYearInWords,
  num,
  readLine,
  scoredEdgeKey,
  stateDepthEdgeKey,
} from './line-reading.mjs';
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
    // The month before must stand, and print, on the other side of the floor; a revised history can
    // put it on this month's side.
    const digits = Number.isFinite(before) ? digitsApart(before, STOCH_FLOOR, 0) : null;
    if (digits === null || before > STOCH_FLOOR === begins) return null;
    slots.priorStochK = num(before, locale, digits);
  } else if (signal.id === 'MAC-03') {
    if (!moneyPrints(signal)) return null;
  } else if (signal.id === 'ETF-01') {
    if (!Number.isFinite(prior.values?.positives)) return null;
    slots.priorPositives = String(prior.values.positives);
  }
  // A figure crosses its average by moving that way itself. If it did the opposite, its earlier
  // data changed, and the sentence would tell a move that did not make the difference.
  if (expected && way !== 'flat' && way !== expected) return null;
  if (needsEdge(signal, begins)) return edgeOf(signal, locale, ctx);
  return slotText(tpl, locale, slots, `points.${signal.id}.${key}`);
}
/** The floor of the fastest monthly gauge, as its sentences write it. */
const STOCH_FLOOR = 10;
/** Whether the changes in the money in circulation print as more than zero. */
const moneyPrints = (signal) =>
  !isYearInWords(signal) &&
  (signal.state === 'ACTIVE' || stateDepthEdgeKey(signal) !== 'close.MAC-03.state');
const opposite = (id) => (BEGINS_BY[id] === 'up' ? 'down' : 'up');
/**
 * "Is now above its average" beside two equal figures would read as false. The approved "only just"
 * sentence is used where it names its measure; the general one says "this measure", which only its
 * own titled row makes clear, so here that change is left to the row.
 */
const edgeOf = (signal, locale, ctx) => {
  const key = scoredEdgeKey(signal);
  return key?.includes(signal.id) ? edgeSentence(signal, key, locale, ctx.edgeTpl) : null;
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
      signal.id === 'BTC-02' && told.some((t) => t.id === 'BTC-01' && t.state === signal.state);
    const text = pointsSentence(signal, prior, ctx, locale, also);
    if (text) told.push({ id: signal.id, state: signal.state, text });
  }
  // Nothing to name: always the same two figures, never the most striking ones.
  const byId = Object.fromEntries(ctx.signals.map((s) => [s.id, s]));
  if (!told.length)
    for (const id of ['REL-03', 'MAC-02']) {
      const text = movedSentence(byId[id], ctx.priorById?.[id], ctx.storyTpl, locale);
      if (text) told.push({ id, text });
    }
  if (told.length && changes.some(({ signal }) => !told.some((t) => t.id === signal.id)))
    told.push({ text: slotText(ctx.storyTpl.join.others, locale, {}, 'join.others') });
  return told.map((t) => t.text).join(' ');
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
// The page and its card watch together, or neither does.
const cardWatching = ([phrase, second], storyTpl, locale) =>
  phrase && second ? slotText(storyTpl.card.watching, locale, { phrase }, 'card.watching') : null;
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
  if (!isRead(signal) || (signal.id === 'MAC-03' && !moneyPrints(signal))) return null;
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

const isText = (v) => typeof v === 'string' && v.trim() !== '';
const isTexts = (v) => Array.isArray(v) && v.length > 0 && v.every(isText);
const isStory = (v) =>
  isTexts(v?.happened) && isTexts(v.card) && (v.watching === null || isText(v.watching));

/**
 * Hand-written corrections: a story must be whole, and correcting the text a story is made from
 * without correcting the story would leave the old sentence on the page. Stops the generator.
 */
export function checkStoryOverrides(overrides) {
  for (const [key, value] of Object.entries(overrides)) {
    if (/^(stateView\.)?story\./.test(key) && !isStory(value))
      throw new Error(`override ${key}: needs happened and card (lists of texts) and watching`);
    // Without it the page would tell a price and not name its source.
    if (key.startsWith('story.') && value.price_day === undefined)
      throw new Error(
        `override ${key}: needs price_day, the Friday of the price it tells, or null`
      );
    const source = key.match(/^(summary\.plain|stateView\.lead)\.(.+)$/);
    if (!source) continue;
    const story = `${source[1] === 'summary.plain' ? 'story' : 'stateView.story'}.${source[2]}`;
    if (!(story in overrides))
      throw new Error(`override ${key}: the page shows ${story}, so correct that one too`);
  }
}
