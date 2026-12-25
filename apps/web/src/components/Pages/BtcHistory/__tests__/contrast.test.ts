/**
 * Text (WCAG 1.4.3, 4.5:1) and focus-ring (1.4.11, 3:1) contrast in btc-history's eight colour themes, computed from
 * the tokens in the scoped stylesheet on the backgrounds it builds from them (port of btc-history
 * tests/contrast-check.mjs; plan P18, BTC-INVARIANTS-1). The stylesheet is normalised first: the `.root` scope and
 * `:global()` wrappers are removed and spacing collapsed, so btc-history's own rules are read as written there.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const raw = readFileSync(path.resolve(__dirname, '../BtcHistory.module.css'), 'utf8');

function normaliseScopedCss(css: string): string {
  let s = css.replace(/\/\*[\s\S]*?\*\//g, '');
  // unwrap :global(...) (balanced parentheses, so :global(.a:not(.b,.c)) unwraps whole)
  for (let i = s.indexOf(':global('); i >= 0; i = s.indexOf(':global(')) {
    let depth = 0;
    let j = i + ':global'.length;
    for (; j < s.length; j++) {
      if (s[j] === '(') depth++;
      else if (s[j] === ')' && --depth === 0) break;
    }
    s = s.slice(0, i) + s.slice(i + ':global('.length, j) + s.slice(j + 1);
  }
  return s
    .replace(/\.root\s+/g, '')
    .replace(/\.root(?=[.:[])/g, '')
    .replace(/\s+/g, ' ')
    .replace(/\s*([{};:,>])\s*/g, '$1')
    .replace(/\(\s+/g, '(')
    .replace(/\s+\)/g, ')')
    .replace(/\[([a-z-]+)=(['"])([^'"]*)\2\]/g, '[$1=$3]')
    .replace(/:(-?)0\./g, ':$1.')
    .replace(/,0\./g, ',.')
    .replace(/;}/g, '}');
}

const all = normaliseScopedCss(raw);
const HEX = '#[0-9a-f]{6}';

const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const hex = (c: number[]) =>
  `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
const mix = (a: string, b: string, p: number) => {
  const x = rgb(a);
  const y = rgb(b);
  return hex(x.map((v, i) => v * p + y[i] * (1 - p)));
};
const lum = (h: string) => {
  const [r, g, b] = rgb(h).map((v) => {
    v /= 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a: string, b: string) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

describe('btc-history theme contrast', () => {
  const decl = /(\.history-cinema(?:\.era-([a-z]+))?)\{([^}]*)\}/gi;
  const tokenRe = new RegExp(`--(surface|ink|muted|accent):(${HEX})`, 'gi');
  const base: Record<string, string> = {};
  const overrides: Record<string, Record<string, string>> = {};
  let declared = 0;
  for (const [, , era, body] of all.matchAll(decl)) {
    const target = era ? (overrides[era.toLowerCase()] ||= {}) : base;
    for (const [, k, v] of body.matchAll(tokenRe)) {
      target[k.toLowerCase()] = v.toLowerCase();
      declared++;
    }
  }
  const themes: Record<string, Record<string, string>> = {
    paper: base,
    ...Object.fromEntries(Object.entries(overrides).map(([k, v]) => [k, { ...base, ...v }])),
  };
  const pct = (re: RegExp, what: string) => {
    const m = all.match(re);
    if (!m) throw new Error(`${what} rule not found`);
    return Number(m[1]) / 100;
  };

  it('should parse every theme token as a six-digit hex value, in all eight themes', () => {
    const anyToken = [...all.matchAll(decl)].reduce(
      (n, m) => n + [...m[3].matchAll(/--(surface|ink|muted|accent):/gi)].length,
      0
    );
    expect(declared).toBeGreaterThan(0);
    expect(declared).toBe(anyToken);
    expect(Object.keys(base).sort()).toEqual(['accent', 'ink', 'muted', 'surface']);
    expect(Object.keys(themes).sort()).toEqual([
      'country',
      'energy',
      'future',
      'institution',
      'network',
      'paper',
      'pizza',
      'trace',
    ]);
  });

  it('should reach 4.5:1 for text and 3:1 for focus rings on every background the CSS builds', () => {
    const bar = pct(
      /\.history-cinema \.room-bar\{background:color-mix\(in srgb,var\(--ink\) (\d+)%,var\(--surface\)\)/,
      'dialog bar'
    );
    const row = pct(
      /\.archive-row:hover,\.archive-row\[aria-current=true\]\{background:color-mix\(in srgb,var\(--accent\) (\d+)%,transparent\)/,
      'archive row'
    );
    const tab = pct(
      /\.journey-ruler button\[aria-selected=true\]\{color:var\(--ink\);background:color-mix\(in srgb,var\(--accent\) (\d+)%,transparent\)/,
      'selected tab'
    );
    const note = pct(
      /\.developing-note\{[^}]*background:color-mix\(in srgb,var\(--accent\) (\d+)%,transparent\)/,
      'developing note'
    );
    // scope-css expands btc-history's top-level :is(.era-network,…,.era-future) into a selector list, whose last entry
    // is the future theme; the build writes the pill's white as rgba(255,255,255,a) or, minified, as #ffffffAA.
    const pillMatch = all.match(
      /\.history-cinema\.era-energy \.period-navigation,\.history-cinema\.era-future \.period-navigation\{background:(?:rgba\(255,255,255,(\.\d+)\)|#ffffff([0-9a-f]{2}))\}/
    );
    const futureMatch = all.match(/\.era-future\{background:(#[0-9a-f]{6}) ?!important/);
    expect(pillMatch, 'period pill rule').toBeTruthy();
    expect(futureMatch, 'future section rule').toBeTruthy();
    const pm = pillMatch as RegExpMatchArray;
    const pillAlpha = pm[1] ? Number(pm[1]) : parseInt(pm[2], 16) / 255;
    const futureSection = (futureMatch as RegExpMatchArray)[1];
    const dark = ['network', 'trace', 'energy', 'future'];
    const failures: string[] = [];
    let pairs = 0;
    const check = (
      theme: string,
      fg: string,
      fgName: string,
      bg: string,
      bgName: string,
      min = 4.5
    ) => {
      pairs++;
      const r = ratio(fg, bg);
      if (r < min)
        failures.push(
          `${theme}: ${fgName} ${fg} on ${bgName} ${bg} is ${r.toFixed(2)}:1 (needs ${min}:1)`
        );
    };
    for (const [name, t] of Object.entries(themes)) {
      const page = name === 'future' ? futureSection : t.surface;
      const backgrounds: Record<string, string> = {
        surface: t.surface,
        'dialog bar': mix(t.ink, t.surface, bar),
        'archive row hover/current': mix(t.accent, t.surface, row),
        'selected ruler tab': mix(t.accent, page, tab),
        'developing note': mix(t.accent, t.surface, note),
      };
      if (name === 'future') backgrounds['section background'] = futureSection;
      for (const [bgName, bg] of Object.entries(backgrounds))
        for (const role of ['ink', 'muted', 'accent'])
          check(name, t[role], `--${role}`, bg, bgName);
      if (dark.includes(name)) {
        const pill = mix('#ffffff', page, pillAlpha);
        check(name, t.ink, '--ink', pill, 'period pill');
        check(name, t.ink, 'focus ring --ink', pill, 'period pill', 3);
      }
    }
    expect(pairs).toBeGreaterThan(100);
    expect(failures).toEqual([]);
  });

  it('should keep the accessibility rules axe cannot see, in the form they were measured in', () => {
    const LIGHT =
      '\\.history-cinema:not\\(\\.era-network,\\.era-trace,\\.era-energy,\\.era-future\\) ';
    for (const re of [
      new RegExp(`${LIGHT}\\.issuance-explorer \\.eyebrow\\{color:var\\(--accent\\)\\}`),
      new RegExp(`${LIGHT}\\.supply-track\\{border-color:var\\(--accent\\)\\}`),
      new RegExp(`${LIGHT}\\.supply-track i\\{background:var\\(--accent\\)\\}`),
      /\.history-cinema \.kind-filters button\[aria-pressed=true\]\{background:var\(--ink\);color:var\(--surface\)\}/,
      /::-webkit-slider-runnable-track\{[^}]*border:1px solid var\(--accent\)/,
      /::-webkit-slider-thumb\{[^}]*background:var\(--accent\)/,
      /::-moz-range-track\{[^}]*border:1px solid var\(--accent\)/,
      /::-moz-range-thumb\{[^}]*background:var\(--accent\)/,
      /\.archive-filters input::placeholder\{color:var\(--muted\);opacity:1;text-overflow:ellipsis\}/,
      /@media \(forced-colors:active\)\{[^@]*\[aria-selected=true\]/,
      /\.history-cinema\.era-future \.period-navigation button\[aria-current=true\]\{box-shadow:inset 0 0 0 1px var\(--ink\)\}/,
    ])
      expect(all, String(re)).toMatch(re);
  });
});
