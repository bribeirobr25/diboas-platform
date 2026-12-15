#!/usr/bin/env node
/**
 * Converts btc-history's bundled stylesheet into the page's scoped CSS Module (plan P18, D-A6). Run once at the port;
 * diBoaS owns the module afterwards (D-A2), so later edits are made in the module, not by re-running this.
 *
 *   node apps/web/scripts/btc-history/scope-css.mjs --from <btc-history checkout> [--out <file>]
 *
 * Input: `dist/app.css` (built by btc-history's `npm run check`; one file, in the bundle's own cascade order).
 * Every selector is re-rooted under the module's `.root` and every btc-history class is named through `:global(...)`:
 *   - `:root` and `body` rules move onto `.root`; `*`, element and pseudo-element selectors are prefixed with `.root`;
 *   - a selector whose first compound names the page root (`.site`, `.timeline-only`, `.paused`) attaches to `.root`;
 *   - `html` rules are dropped (their three properties are handled in the components and D-A6b), except
 *     `html:lang(de) …`, which becomes `.root:lang(de) …`; top-level `:is(…)` lists are expanded first;
 *   - `@font-face` and `@import` are dropped (diBoaS's fonts, D-A7); font families map to diBoaS's font tokens;
 *   - a selector naming a class the page can never render is dropped (the live set comes from btc-history's
 *     components and the class names its data produces).
 * The fixed header (D-A6b) is applied by the module's hand edits, recorded in its header.
 */
import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';
import postcss from 'postcss';

const HEADER = `*
 * btc-history's styles, scoped to the /learn/bitcoin-history page (plan P18, D-A6; gate BTC-SCOPE-1).
 * Generated once by apps/web/scripts/btc-history/scope-css.mjs from btc-history's bundled stylesheet, then formatted
 * with Prettier; diBoaS owns this file from here on (D-A2). Every selector starts with the module's .root; btc-history's
 * class names are global inside it. Colours and the type scale stay as btc-history's literals: a page-only exception
 * approved by the founder (DR-2026-11-25-btc-history-port-founder-decisions, decision 7). Fonts are diBoaS's (D-A7).`;
const ROOT_CLASSES = new Set(['site', 'timeline-only', 'paused']);
const Q = `["']?`;
const FONT_MAP = [
  [new RegExp(`${Q}DM Sans${Q}(,\\s*Arial)?(,\\s*sans-serif)?`, 'g'), 'var(--font-family-primary)'],
  [new RegExp(`${Q}Manrope${Q}(,\\s*Arial)?(,\\s*sans-serif)?`, 'g'), 'var(--font-family-display)'],
  [/Arial,\s*sans-serif/g, 'var(--font-family-primary)'],
  [
    new RegExp(
      `var\\(--serif\\)(,\\s*serif)?|Georgia(,\\s*${Q}Times New Roman${Q})?(,\\s*serif)?`,
      'g'
    ),
    'var(--font-fraunces), serif',
  ],
  [/\bmonospace\b/g, 'var(--font-ibm-plex-mono), monospace'],
];

/** Index of the parenthesis closing the one at `open`. */
function closing(s, open) {
  let depth = 0;
  for (let i = open; i < s.length; i++) {
    if (s[i] === '(') depth++;
    else if (s[i] === ')' && --depth === 0) return i;
  }
  throw new Error(`unbalanced selector: ${s}`);
}

/** Split on commas outside parentheses and brackets. */
function splitTop(s, sep = ',') {
  const out = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === '(' || c === '[') depth++;
    else if (c === ')' || c === ']') depth--;
    else if (c === sep && depth === 0) {
      out.push(s.slice(start, i));
      start = i + 1;
    }
  }
  out.push(s.slice(start));
  return out.map((x) => x.trim()).filter(Boolean);
}

/** `a :is(b,c) d` → [`a b d`, `a c d`] (first top-level `:is` only, recursively). */
function expandIs(sel) {
  const at = sel.indexOf(':is(');
  if (at < 0) return [sel];
  const end = closing(sel, at + 3);
  return splitTop(sel.slice(at + 4, end)).flatMap((arg) =>
    expandIs(`${sel.slice(0, at)}${arg}${sel.slice(end + 1)}`)
  );
}

/** The first compound of a selector and the rest (with its leading combinator). */
function firstCompound(sel) {
  let depth = 0;
  for (let i = 0; i < sel.length; i++) {
    const c = sel[i];
    if (c === '(' || c === '[') depth++;
    else if (c === ')' || c === ']') depth--;
    else if (depth === 0 && (c === ' ' || c === '>' || c === '+' || c === '~'))
      return [sel.slice(0, i), sel.slice(i)];
  }
  return [sel, ''];
}

const classTokens = (sel) => [...sel.matchAll(/\.(-?[_a-zA-Z][\w-]*)/g)].map((m) => m[1]);
const wrapClasses = (s) =>
  s.replace(/\.(-?[_a-zA-Z][\w-]*)/g, (m, name) => (name === 'root' ? m : `:global(.${name})`));

/** Re-root one selector under `.root`; `null` drops it. */
export function scopeSelector(sel, live) {
  const s = sel.trim();
  if (classTokens(s).some((c) => !live.has(c) && !ROOT_CLASSES.has(c))) return null;
  const [first, rest] = firstCompound(s);
  if (/^:root\b/.test(first)) return `.root${first.slice(5)}${wrapClasses(rest)}`;
  if (/^body\b/.test(first)) return `.root${wrapClasses(first.slice(4))}${wrapClasses(rest)}`;
  if (/^html\b/.test(first)) {
    const lang = first.match(/^html(:lang\([^)]*\))$/);
    return lang ? `.root${lang[1]}${wrapClasses(rest)}` : null;
  }
  const firstClasses = classTokens(first);
  if (firstClasses.length && firstClasses.every((c) => ROOT_CLASSES.has(c)) && /^\./.test(first))
    return `.root${wrapClasses(first)}${wrapClasses(rest)}`;
  return `.root ${wrapClasses(s)}`;
}

/**
 * The contents of every string and template literal in a source file (template expressions are scanned for their own
 * literals). Class names only ever come from literals, so this is the widest set the components can render.
 */
export function stringLiterals(src) {
  const out = [];
  let i = 0;
  const readQuoted = (q) => {
    let text = '';
    for (i++; i < src.length && src[i] !== q; i++) text += src[i] === '\\' ? src[++i] : src[i];
    i++;
    out.push(text);
  };
  const readTemplate = () => {
    let text = '';
    for (i++; i < src.length && src[i] !== '`'; i++) {
      if (src[i] === '\\') text += src[++i];
      else if (src[i] === '$' && src[i + 1] === '{') {
        text += ' ';
        let depth = 1;
        for (i += 2; i < src.length && depth; i++) {
          if (src[i] === '{') depth++;
          else if (src[i] === '}') depth--;
          else if (src[i] === '"' || src[i] === "'") {
            readQuoted(src[i]);
            i--;
          } else if (src[i] === '`') {
            readTemplate();
            i--;
          }
        }
        i--;
      } else text += src[i];
    }
    i++;
    out.push(text);
  };
  while (i < src.length) {
    const c = src[i];
    if (c === '/' && src[i + 1] === '/')
      i = src.indexOf('\n', i) < 0 ? src.length : src.indexOf('\n', i);
    else if (c === '/' && src[i + 1] === '*') i = src.indexOf('*/', i) + 2;
    else if (c === '"' || c === "'") readQuoted(c);
    else if (c === '`') readTemplate();
    else i++;
  }
  return out;
}

/** Class names the page can render: every token in btc-history's component literals plus the data-made names. */
export function liveClasses(from) {
  const live = new Set();
  const add = (token) => /^-?[_a-zA-Z][\w-]*$/.test(token) && live.add(token);
  for (const file of fs.readdirSync(path.join(from, 'app')).filter((f) => f.endsWith('.tsx')))
    for (const literal of stringLiterals(fs.readFileSync(path.join(from, 'app', file), 'utf8')))
      for (const token of literal.split(/\s+/)) add(token);
  const read = (f) => JSON.parse(fs.readFileSync(path.join(from, 'app', f), 'utf8'));
  const data = read('timeline-data.json');
  for (const e of data.events) {
    add(`era-${e.theme}`);
    add(`room-${e.theme}`);
    add(`record-${e.kind}`);
  }
  for (const d of Object.values(read('complete-images.json'))) {
    add(`image-${d.id}`);
    add(`complete-${d.type}`);
  }
  for (const d of Object.values(read('documentary-images.json'))) add(`documentary-${d.kind}`);
  return live;
}

/**
 * Element selectors the port renders differently (D-A16): the archive row's title is a `<span class="archive-row-title">`
 * inside its `<button>` (a heading is not phrasing content), so btc-history's `.archive-row h3` styles that span, the
 * row's `span` rules stop matching it, and it keeps the block display the heading had. Each rewrite must apply at
 * least once, or scoping stops: a rule btc-history renamed would otherwise go unstyled.
 */
export const SELECTOR_REWRITES = [
  [/(\.archive-row) h3\b/g, '$1 .archive-row-title'],
  [/(\.archive-row) span\b(?!:not\(\.archive-row-title\))/g, '$1 span:not(.archive-row-title)'],
];
const ADDED_RULES = '.archive-row-title{display:block}';
/** Classes only the port renders (rendered by diBoaS's components, not btc-history's): live for scoping. */
const PORT_CLASSES = ['archive-row-title'];

export function scopeCss(css, btcLive) {
  const live = new Set([...btcLive, ...PORT_CLASSES]);
  const root = postcss.parse(css);
  let dropped = 0;
  const applied = SELECTOR_REWRITES.map(() => 0);
  root.walkRules((rule) => {
    rule.selectors = rule.selectors.map((sel) =>
      SELECTOR_REWRITES.reduce((out, [re, to], i) => {
        const next = out.replace(re, to);
        if (next !== out) applied[i] += 1;
        return next;
      }, sel)
    );
  });
  applied.forEach((n, i) => {
    if (!n) throw new Error(`selector rewrite ${SELECTOR_REWRITES[i][0]} matched nothing`);
  });
  root.prepend(postcss.parse(ADDED_RULES));
  root.walkAtRules((at) => {
    if (['font-face', 'import', 'charset'].includes(at.name)) at.remove();
  });
  root.walkRules((rule) => {
    if (rule.parent?.type === 'atrule' && /keyframes$/.test(rule.parent.name)) return;
    const selectors = rule.selectors.flatMap(expandIs);
    const scoped = [...new Set(selectors.map((s) => scopeSelector(s, live)).filter(Boolean))];
    dropped += selectors.length - scoped.length;
    if (!scoped.length) rule.remove();
    else rule.selectors = scoped;
  });
  root.walkDecls((decl) => {
    if (/^font(-family)?$|^--(sans|serif)$/.test(decl.prop))
      for (const [re, to] of FONT_MAP) decl.value = decl.value.replace(re, to);
  });
  // D-A6b: diBoaS's fixed header (`--nav-height`) sits above the page: the stage loses its height, scroll targets stop
  // below it, and the page starts below it.
  root.walkDecls((decl) => {
    if (decl.prop === 'min-height' && decl.value === '100svh')
      decl.value = 'calc(100svh - var(--nav-height))';
    if (decl.prop === 'scroll-margin-top' && decl.value === '0') decl.value = 'var(--nav-height)';
  });
  root.append(postcss.parse('.root{padding-top:var(--nav-height)}'));
  root.walkAtRules((at) => {
    if (at.nodes && at.nodes.length === 0) at.remove();
  });
  root.prepend(postcss.comment({ text: HEADER, raws: { left: '', right: '\n ' } }));
  return { css: root.toString(), dropped };
}

function main(argv) {
  const arg = (n) => (argv.includes(n) ? argv[argv.indexOf(n) + 1] : undefined);
  const from = arg('--from');
  if (!from) throw new Error('usage: scope-css.mjs --from <btc-history checkout> [--out <file>]');
  const css = fs.readFileSync(path.join(from, 'dist/app.css'), 'utf8');
  const { css: out, dropped } = scopeCss(css, liveClasses(from));
  const target = arg('--out') ?? 'BtcHistory.scoped.css';
  fs.writeFileSync(target, out);
  console.log(`✓ wrote ${target} (${out.length} bytes; ${dropped} selectors dropped)`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === url.fileURLToPath(import.meta.url))
  main(process.argv.slice(2));
