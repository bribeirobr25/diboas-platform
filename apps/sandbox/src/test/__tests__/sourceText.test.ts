import { createContext, runInNewContext, Script } from 'node:vm';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { decodeEntities, jsxTexts, sourceLiterals } from '@diboas/test-support';

/**
 * `5.1056` · The text readers behind the GENIUS wall. Whatever they fail to read, the covenant guard
 * can never see, so they are tested here directly and not only through the wall's planted breaches.
 *
 * ⛑ FOR WHAT AN ELEMENT SHOWS, THE REFERENCE IS THE COMPILER. Each case is compiled by TypeScript and
 * run, and what it really renders must be one of the readings (`5.1060`: the first reader glued
 * words at a line break, and never read a sentence through a `? :`). Attributes, literals and numeric
 * entities are checked against expectations written by hand.
 */

const texts = (source: string, kind?: string) =>
  jsxTexts(source, 'x.tsx')
    .filter((t) => !kind || t.kind === kind)
    .map((t) => t.text);
const literals = (source: string) => sourceLiterals(source, 'x.ts').map((t) => t.text);
const tidy = (s: string) => s.replace(/\s+/g, ' ').trim();

/** The tags a browser shows inline; every other element stands on its own. */
const INLINE = new Set(['a', 'b', 'i', 'u', 'em', 'strong', 'span', 'sup', 'fragment']);

const show = (v: unknown): string =>
  Array.isArray(v) ? v.map(show).join('') : v == null || typeof v === 'boolean' ? '' : String(v);
const React = {
  Fragment: 'fragment',
  createElement: (type: unknown, _props: unknown, ...children: unknown[]) =>
    INLINE.has(String(type)) ? show(children) : ` ${show(children)} `,
};

/** One JSX expression, compiled; run with an environment it gives what is shown. */
function compiled(jsx: string): (env?: Record<string, unknown>) => string {
  const { outputText } = ts.transpileModule(`result = (${jsx});`, {
    compilerOptions: { jsx: ts.JsxEmit.React, target: ts.ScriptTarget.ES2022 },
  });
  const script = new Script(outputText);
  const context: Record<string, unknown> = createContext({ React });
  return (env = {}) => {
    Object.assign(context, env);
    script.runInContext(context);
    return tidy(show(context.result));
  };
}

/** What one JSX expression shows, with a space around every block. */
const rendered = (jsx: string, env: Record<string, unknown> = {}): string => compiled(jsx)(env);

/* The 253 names JSX knows. Values come from the compiler, never from a second table. */
const JSX_ENTITY_NAMES = `
  quot amp apos lt gt nbsp iexcl cent pound curren yen brvbar sect uml copy ordf laquo not shy reg
  macr deg plusmn sup2 sup3 acute micro para middot cedil sup1 ordm raquo frac14 frac12 frac34
  iquest Agrave Aacute Acirc Atilde Auml Aring AElig Ccedil Egrave Eacute Ecirc Euml Igrave Iacute
  Icirc Iuml ETH Ntilde Ograve Oacute Ocirc Otilde Ouml times Oslash Ugrave Uacute Ucirc Uuml
  Yacute THORN szlig agrave aacute acirc atilde auml aring aelig ccedil egrave eacute ecirc euml
  igrave iacute icirc iuml eth ntilde ograve oacute ocirc otilde ouml divide oslash ugrave uacute
  ucirc uuml yacute thorn yuml OElig oelig Scaron scaron Yuml fnof circ tilde Alpha Beta Gamma
  Delta Epsilon Zeta Eta Theta Iota Kappa Lambda Mu Nu Xi Omicron Pi Rho Sigma Tau Upsilon Phi Chi
  Psi Omega alpha beta gamma delta epsilon zeta eta theta iota kappa lambda mu nu xi omicron pi rho
  sigmaf sigma tau upsilon phi chi psi omega thetasym upsih piv ensp emsp thinsp zwnj zwj lrm rlm
  ndash mdash lsquo rsquo sbquo ldquo rdquo bdquo dagger Dagger bull hellip permil prime Prime
  lsaquo rsaquo oline frasl euro image weierp real trade alefsym larr uarr rarr darr harr crarr
  lArr uArr rArr dArr hArr forall part exist empty nabla isin notin ni prod sum minus lowast radic
  prop infin ang and or cap cup int there4 sim cong asymp ne equiv le ge sub sup nsub sube supe
  oplus otimes perp sdot lceil rceil lfloor rfloor lang rang loz spades clubs hearts diams
`
  .trim()
  .split(/\s+/);

describe('5.1056 · decodeEntities', () => {
  it('should decode every named reference JSX knows, as the compiler does', () => {
    expect(JSX_ENTITY_NAMES.length).toBe(253);
    const source = `<p>${JSX_ENTITY_NAMES.map((n) => `[&${n};]`).join('')}</p>`;
    const { outputText } = ts.transpileModule(`result = ${source};`, {
      compilerOptions: { jsx: ts.JsxEmit.React, target: ts.ScriptTarget.ES2022 },
    });
    const context: { result?: string } = {};
    runInNewContext(outputText, {
      React: { createElement: (_t: unknown, _p: unknown, c: string) => (context.result = c) },
    });
    const byCompiler = [...(context.result ?? '').matchAll(/\[(.+?)\](?=\[|$)/gsu)].map(
      (m) => m[1]
    );
    expect(byCompiler, 'the compiler decoded every name').toHaveLength(253);
    expect(byCompiler.filter((c) => c.startsWith('&') && c.length > 1)).toEqual([]);
    expect(JSX_ENTITY_NAMES.map((n) => decodeEntities(`&${n};`))).toEqual(byCompiler);
  });

  it.each([
    ['decimal', '&#8209;', '‑'],
    ['hexadecimal', '&#x2011;', '‑'],
    ['upper-case hexadecimal', '&#X2011;', '‑'],
    ['beyond the basic plane', '&#128512;', '\u{1F600}'],
    ['the last code point', '&#x10FFFF;', '\u{10FFFF}'],
    ['the last code point in decimal', '&#1114111;', '\u{10FFFF}'],
    ['the first code point', '&#0;', '\u0000'],
    ['a name in the wrong case', '&NBSP;', ' '],
    ['two names that differ only by case', '&Auml;&auml;', 'Ää'],
    ['a name ending in a digit', '&frac12;', '½'],
    ['a zero-width space by its nickname', '&zwsp;', '​'],
    ['a no-break hyphen by its nickname', '&nbhy;', '‑'],
    ['a pair of surrogates, as JSX does', '&#xD83D;&#xDE00;', '\u{1F600}'],
    ['a word with an accent', 'd&oacute;lar w&auml;chst', 'dólar wächst'],
  ])('should decode %s', (_name, encoded, expected) => {
    expect(decodeEntities(encoded)).toBe(expected);
  });

  it.each([
    ['an unknown name', '&nosuch;'],
    ['a reference without its semicolon', '&nbsp x'],
    ['a bare ampersand', 'A & B; C'],
    ['a number outside Unicode', '&#1114112;'],
    ['an absurd number', '&#99999999999999999999;'],
    ['a name every object inherits', '&constructor;'],
  ])('should keep %s as written', (_name, text) => {
    expect(decodeEntities(text)).toBe(text);
  });

  it('should decode once: an escaped reference stays a reference', () => {
    expect(decodeEntities('&amp;nbsp;')).toBe('&nbsp;');
    expect(decodeEntities('&amp;amp;lt;')).toBe('&amp;lt;');
  });
});

describe('5.1056 · jsxTexts reads what the compiler renders', () => {
  const CASES: Array<[string, string, Record<string, unknown>?]> = [
    ['one line', '<p>Your USDC earns 5%</p>'],
    ['text on its own lines', '<p>\n  Your USDC\n  earns 5%\n</p>'],
    ['Windows line ends', '<p>\r\n  Your USDC\r\n  earns\r\n</p>'],
    ['two literals around a lone carriage return', "<p>Your {'US'}\r  {'DC'} earns</p>"],
    ['a keyed fragment', '<p>Your US<React.Fragment key="a">DC</React.Fragment> earns</p>'],
    [
      'a named fragment',
      '<p>Your US<Fragment key="a">DC</Fragment> earns</p>',
      { Fragment: 'fragment' },
    ],
    ['a membership test shown as nothing', "<p>Your US{'a' in o}DC earns</p>", { o: {} }],
    [
      'an instance test shown as nothing',
      '<p>Your US{o instanceof F}DC earns</p>',
      { o: {}, F: class {} },
    ],
    ['a deletion shown as nothing', '<p>Your US{delete o.a}DC earns</p>', { o: { a: 1 } }],
    ['an array spread into a joined one', "<p>{['Your USDC', ...['earns', 'more']].join(' ')}</p>"],
    ['a lone carriage return', '<p>Your USDC\r  earns</p>'],
    ['blank lines between', '<p>\n  Your USDC\n\n\n  earns\n</p>'],
    ["Prettier's {' '} wrap", "<p>\n  Your USDC{' '}\n  <b>earns</b>\n</p>"],
    ['an inline tag', '<p>Your USDC <b>earns</b> 5%</p>'],
    ['a word split by a tag', '<p>Your US<b>DC</b> earns</p>'],
    ['three levels of tags', '<p>Your <b>U<i>S<u>D</u></i>C</b> earns</p>'],
    ['a line break tag', '<p>Your USDC<br />earns</p>'],
    ['a fragment', '<>Your USDC <b>earns</b></>'],
    ['a fragment inside', '<p>Your <>USDC</> earns</p>'],
    ['a literal then text that wraps', "<p>{'USDC'} earns\n  5% a year</p>"],
    ['text that wraps then a literal', "<p>\n  Your\n  digital {'dollar'} earns</p>"],
    ['a literal between wrapped texts', "<p>\n  Your {'USDC'} earns\n  5% {'now'}\n</p>"],
    ['two literals on two lines', "<p>Your {'US'}\n  {'DC'} earns</p>"],
    ['two literals, a space before the line break', "<p>Your {'US'}   \n{'DC'} earns</p>"],
    ['a template literal', '<p>Your {`USDC`} earns</p>'],
    ['a template with a literal inside', "<p>{`Your ${'USDC'} earns`}</p>"],
    ['an addition', "<p>{'Your USDC ' + 'earns ' + '5%'}</p>"],
    ['an addition in parentheses', "<p>{'Your ' + ('USDC ' + 'earns')}</p>"],
    ['a cast', "<p>Your {'USDC' as string} earns</p>"],
    ['satisfies', "<p>Your {'USDC' satisfies string} earns</p>"],
    ['a non-null mark', "<p>Your {'USDC'!} earns</p>"],
    ['an array', "<p>{['Your USDC ', 'earns']}</p>"],
    ['an array with an element', "<p>{['Your USDC ', <b>earns</b>]}</p>"],
    ['an array spread into children', "<p>Your {...['USDC ', 'earns']}</p>"],
    ['an array spread into an array', "<p>{['Your ', ...['USDC ', 'earns']]}</p>"],
    ['a joined array', "<p>{['Your USDC', 'earns'].join(' ')}</p>"],
    ['a joined array with no joint', "<p>{['Your USDC', 'earns'].join()}</p>"],
    ['a joined array in parentheses', "<p>{(['Your USDC', 'earns'] as string[]).join(' ')}</p>"],
    ['a number', '<p>Your USDC pays {5}% now</p>'],
    ['a comma', "<p>Your {(0, 'USDC')} earns</p>"],
    ['a tagged template', '<p>Your {String.raw`USDC`} earns</p>', { String }],
    ['a comparison shown as nothing', '<p>Your US{n === 1}DC earns</p>', { n: 2 }],
    [
      'every comparison shown as nothing',
      '<p>US{n == 1}D{n != 1}C{n !== 1} e{n < 1}a{n <= 1}r{n > 1}n{n >= 1}s</p>',
      { n: 2 },
    ],
    ['a negation shown as nothing', '<p>Your US{!n}DC earns</p>', { n: 2 }],
    ['void shown as nothing', '<p>Your US{void 0}DC earns</p>'],
    ['a word split by a tag, then a block', '<p>Your US<b>DC</b><br />earns</p>'],
    ['a word split by a span with classes', '<p>Your US<span className="x">DC</span> earns</p>'],
    ['a block inside a choice', '<div>USDC{up && <p>earns</p>}</div>', { up: true }],
    ['a fragment inside a choice', '<p>US{up && <>DC</>} earns</p>', { up: true }],
    ['a break inside a choice', '<p>USDC{up && <br />}earns</p>', { up: true }],
    [
      'a fallback that shows its left side, ||',
      "<p>Your {name || 'x'} earns</p>".replace('name', "'USDC'"),
    ],
    ['a fallback that shows its left side, ??', "<p>Your {'USDC' ?? 'x'} earns</p>"],
    ['a comment between spaces', '<p>Your USDC {/* note */} earns</p>'],
    ['a comment that joins', '<p>Your US{/* note */}DC earns</p>'],
    ['nothing values', '<p>Your USDC{null}{false}{undefined}{true} earns</p>'],
    ['entities', '<p>Your digital&nbsp;dollar earns&#8209;more</p>'],
    ['an escaped entity', '<p><b>&amp;nbsp;</b> stays text</p>'],
    ['an element in an expression', '<p>Your USDC {<b>earns</b>} 5%</p>'],
    ['a choice, first side', "<p>Your USDC {up ? 'earns' : 'pays'} 5%</p>", { up: true }],
    ['a choice, second side', "<p>Your USDC {up ? 'earns' : 'pays'} 5%</p>", { up: false }],
    [
      'a choice of elements',
      '<p>Your USDC {up ? <b>earns</b> : <i>rests</i>} on</p>',
      { up: true },
    ],
    ['a nested choice', "<p>USDC {a ? 'x' : b ? 'y' : 'earns'}</p>", { a: false, b: false }],
    ['a condition that shows', "<p>Your USDC {up && 'earns'} 5%</p>", { up: true }],
    ['a condition that does not', "<p>Your USDC {up && 'never'} earns</p>", { up: false }],
    ['a condition on an element', '<p>Your USDC {up && <b>earns</b>} 5%</p>', { up: true }],
    ['a fallback by ||', "<p>Your USDC {no || 'earns'} 5%</p>", { no: '' }],
    ['a fallback by ??', "<p>Your USDC {no ?? 'earns'} 5%</p>", { no: null }],
    ['a choice in a template', "<p>{`Your USDC ${up ? 'earns' : 'pays'} 5%`}</p>", { up: true }],
    ['a choice in an addition', "<p>{'Your USDC ' + (up ? 'earns' : 'pays')}</p>", { up: true }],
    [
      'two choices that only breach together',
      "<p>Your {a ? 'USDC' : 'money'} {b ? 'rests' : 'earns'}</p>",
      { a: true, b: false },
    ],
  ];

  it.each(CASES)('should read %s', (_name, jsx, env) => {
    const shown = rendered(jsx, env);
    expect(shown.length, 'the case renders text').toBeGreaterThan(4);
    expect(texts(`const a = ${jsx};`, 'jsx')).toContain(shown);
  });

  it('should also read sibling blocks with a space between them', () => {
    const jsx = 'const a = <dl><dt>USDC balance</dt><dd>earns 5%</dd></dl>;';
    expect(texts(jsx)).toContain('USDC balance earns 5%');
    expect(texts('const a = <p>USDC<br />earns</p>;')).toContain('USDC earns');
    expect(texts('const a = <dl><dt>USDC</dt>{up && <dd>earns</dd>}</dl>;')).toContain(
      'USDC earns'
    );
  });

  it('should decode references in a literal or template shown in JSX (an HTML string)', () => {
    expect(texts("const a = <p>{'digital&nbsp;dollar'} earns</p>;")).toContain(
      'digital dollar earns'
    );
    expect(texts('const a = <p>{`digital&nbsp;dollar ${n} earns&#8209;more`}</p>;')).toContain(
      'digital dollar {x} earns\u2011more'
    );
  });

  it('should read an unknown value as a short gap, and keep its words within reach', () => {
    expect(texts('const a = <p>Your USDC {amount} earns</p>;')).toEqual(['Your USDC {x} earns']);
    expect(texts('const a = <p>Your USDC {f("long text")} earns</p>;')).toContain(
      'Your USDC {x} earns'
    );
    expect(texts('const a = <p>{...many} earns</p>;')).toContain('{x} earns');
  });

  it('should keep the short-gap reading when a long choice sits between two words', () => {
    const long = 'x'.repeat(400);
    const jsx = `const a = <p>Your USDC {up ? '${long}' : '${long}y'} earns</p>;`;
    expect(texts(jsx)).toContain('Your USDC {x} earns');
    expect(literals(`const c = \`Your USDC \${'${long}'} earns\`;`)).toContain(
      'Your USDC {x} earns'
    );
    expect(literals(`const b = \`Your USDC \${up ? '${long}' : '${long}y'} earns\`;`)).toContain(
      'Your USDC {x} earns'
    );
  });

  it('should read exactly the readings there are, no more', () => {
    const jsx = (inner: string) => texts(`const a = <p>${inner}</p>;`);
    expect(jsx("USDC {up ? 'earns' : 'pays'}")).toEqual(['USDC {x}', 'USDC earns', 'USDC pays']);
    expect(jsx("USDC {up && 'earns'}")).toEqual(['USDC {x}', 'USDC earns', 'USDC']);
    expect(jsx("USDC {n || 'earns'}")).toEqual(['USDC {x}', 'USDC earns']);
    expect(jsx("USDC {n ?? 'earns'}")).toEqual(['USDC {x}', 'USDC earns']);
    expect(jsx("USDC {n - 'earns'}")).toEqual(['USDC {x}']);
    expect(jsx("{'USDC ' + n}")).toEqual(['USDC {x}']);
    expect(jsx("{['USDC', 'a'].map(f)}")).toEqual([]);
    expect(jsx("{['USDC', 'a'].join(j)}")).toEqual([]);
    expect(jsx('{n.join("x")}')).toEqual([]);
    expect(jsx("USDC {['a', 'b'].concat('earns')}")).toEqual(['USDC {x}']);
    expect(jsx("USDC {'rests' && 'earns'}")).toEqual(['USDC {x}', 'USDC earns', 'USDC']);
  });

  const CAP = 16;
  const choicesOf = (n: number) =>
    Array.from({ length: n }, (_, i) => `{c${i} ? 'a${i}' : 'b${i}'}`).join(' ');

  it('should read every combination when there are up to 16', () => {
    const read = texts(`const a = <p>${choicesOf(4)}</p>;`, 'jsx');
    const all = read.filter((t) => /^[ab]0 [ab]1 [ab]2 [ab]3$/.test(t));
    expect(all).toHaveLength(CAP);
  });

  it('should not read every combination of 32', () => {
    const read = texts(`const a = <p>${choicesOf(5)}</p>;`, 'jsx');
    expect(read).toContain('a0 a1 a2 a3 a4');
    expect(read).toContain('b0 b1 b2 b3 b4');
    expect(read.filter((t) => /^([ab]\d ?){5}$/.test(t)).length).toBeLessThan(32);
  });

  it('should read every alternative of choices too far apart to pair', () => {
    const far = 'word '.repeat(40);
    const jsx = Array.from({ length: 5 }, (_, i) => `{c${i} ? 'a${i}' : 'b${i}'}`).join(` ${far} `);
    const read = texts(`const a = <p>${jsx}</p>;`, 'jsx').join('\n');
    for (let i = 0; i < 5; i += 1) {
      expect(read).toContain(`a${i}`);
      expect(read).toContain(`b${i}`);
    }
  });

  it('should keep all the text between two choices that pair', () => {
    const jsx = `<p>{a ? 'digital dollar' : 'cash'} one {b ? 'two' : 'three'} four {c ? 'rests' : 'earns'} ${choicesOf(3)}</p>`;
    expect(
      texts(`const x = ${jsx};`).some((t) => t.includes('digital dollar one two four earns'))
    ).toBe(true);
  });

  it('should read inline neighbours with a space too (a style may set one between them)', () => {
    expect(texts('const x = <p><b>USDC</b><i>earns</i></p>;')).toContain('USDC earns');
    expect(texts('const x = <p><b>USDC</b>{up && <i>earns</i>}</p>;')).toContain('USDC earns');
    expect(texts('const x = <p><b>USDC</b>{up && <i>which earns five percent</i>}</p>;')).toContain(
      'USDC which earns five percent'
    );
    const long = (c: string) => c.repeat(60);
    expect(
      texts(`const x = <p><b>USDC</b> {up ? '${long('x')}' : '${long('y')}'} <i>earns</i></p>;`)
    ).toContain('USDC {x} earns');
  });

  it('should read the third sides of three-way choices together', () => {
    const three = Array.from(
      { length: 3 },
      (_, i) => `{a${i} ? 'p${i}' : b${i} ? 'q${i}' : 'r${i}'}`
    );
    expect(texts(`const a = <p>${three.join(' ')}</p>;`)).toContain('r0 r1 r2');
  });

  it('should skip a long choice between a choice and a child element', () => {
    const long = (c: string) => c.repeat(60);
    expect(
      texts(
        `const x = <p>{a ? 'USDC' : 'money'} {b ? '${long('x')}' : '${long('y')}'} <i>earns</i></p>;`
      )
    ).toContain('USDC {x} earns');
  });

  it('should read every two nearby choices together when there are more', () => {
    const read = texts(`const a = <p>${choicesOf(7)}</p>;`, 'jsx');
    for (let i = 0; i < 7; i += 1)
      for (let j = i + 1; j < 7; j += 1)
        for (const a of [`a${i}`, `b${i}`])
          for (const b of [`a${j}`, `b${j}`])
            expect(
              read.some((t) => t.includes(a) && t.includes(b)),
              `${a} with ${b}`
            ).toBe(true);
    expect(read.length, 'far fewer than the 128 combinations').toBeLessThan(100);
  });

  it('should find a pairing past the cap, in JSX, a template, an addition and an attribute', () => {
    const tail = "{c && '.'}{d && '!'}{e && '?'}{f && ','}";
    const jsx = `<p>Your digital {a ? 'dollar' : 'money'} {b ? 'rests' : 'earns'} ${tail}</p>`;
    expect(texts(`const x = ${jsx};`).some((t) => t.includes('digital dollar earns'))).toBe(true);
    const spans = "${c ? '.' : ','}${d ? '!' : '-'}${e ? '?' : ':'}";
    const template = "`digital ${a ? 'dollar' : 'money'} ${b ? 'rests' : 'earns'}" + spans + '`';
    expect(literals(`const x = ${template};`).some((t) => t.includes('digital dollar earns'))).toBe(
      true
    );
    const plus =
      "(a ? 'USDC ' : 'money ') + (b ? 'rests' : 'earns') + (c ? '.' : ',') + (d ? 1 : 2) + (e ? 3 : 4)";
    expect(literals(`const x = ${plus};`).some((t) => t.includes('USDC earns'))).toBe(true);
    const hint = jsxTexts(`const x = <i title={${template}} />;`, 'x.tsx');
    expect(
      hint.some((t) => t.kind === 'attribute' && t.text.includes('digital dollar earns'))
    ).toBe(true);
  });

  it('should keep the words before and after choices past the cap', () => {
    const between = 'm'.repeat(34);
    const long = 'x'.repeat(60);
    const tail = "{c && '1'}{d && '2'}{e && '3'}";
    const choice = `{z && '${long}'}{b ? 'earns' : 'rests'}`;
    expect(
      texts(`const x = <p>Your digital dollar ${between} ${choice} ${tail}</p>;`).some((t) =>
        t.includes(`digital dollar ${between} earns`)
      )
    ).toBe(true);
    expect(
      texts(`const x = <p>Your USDC <span>${choice}${tail}</span></p>;`).some((t) =>
        t.includes('USDC earns')
      )
    ).toBe(true);
    expect(
      texts(`const x = <p><span>${choice}${tail}</span> on USDC</p>;`).some((t) =>
        t.includes('earns on USDC')
      )
    ).toBe(true);
  });

  it('should find a pairing past the cap when the choices sit in different elements', () => {
    const inner = `<b>{a ? 'USDC' : 'money'}</b> <i>{b ? 'rests' : 'earns'}</i>`;
    expect(
      texts(`const x = <p>${inner} ${choicesOf(5)}</p>;`).some((t) => t.includes('USDC earns'))
    ).toBe(true);
  });

  it('should pair every two sides of near choices, and not of choices a page apart', () => {
    const sides = (between: string) =>
      texts(
        `const x = <p>{a ? 'USDC' : b ? 'money' : 'silver'} ${between} {c ? 'rests' : d ? 'earns' : 'yields'} ${choicesOf(4)}</p>;`,
        'jsx'
      ).some((t) => t.includes('money') && t.includes('yields'));
    expect(sides('that')).toBe(true);
    expect(sides('word '.repeat(40))).toBe(false);
  });

  it('should skip a long choice that stands between two words of other choices', () => {
    const long = (c: string) => c.repeat(60);
    const jsx = `<p>{a ? 'USDC' : 'money'} {b ? '${long('x')}' : '${long('y')}'} {c ? 'earns' : 'rests'}</p>`;
    expect(texts(`const x = ${jsx};`)).toContain('USDC {x} earns');
  });

  it('should skip a long child element that stands between two words', () => {
    const note = 'as of the last price we could read, in the afternoon';
    expect(texts(`const x = <p>Your USDC <sup>${note}</sup> earns</p>;`)).toContain(
      'Your USDC {x} earns'
    );
    expect(texts(`const x = <p>Your USDC {up && <sup>${note}</sup>} earns</p>;`)).toContain(
      'Your USDC {x} earns'
    );
  });

  it('should keep a no-break space at the edge of a line, as the shipped compiler does', () => {
    expect(texts("const x = <p>{'USDC'}\n\u00a0\n{'earns'}</p>;")).toContain('USDC earns');
  });

  it('should keep the gap reading of a long cast value between two words', () => {
    const long = 'x'.repeat(60);
    expect(texts(`const x = <p>USDC {'${long}' as string} earns</p>;`)).toContain('USDC {x} earns');
  });

  it('should read a table cell and the next as two, never as one word', () => {
    const read = texts('const x = <tr><td>Fee per year</td><td>None on USDC</td></tr>;');
    expect(read.join('|')).not.toContain('yearNone');
  });

  it('should read many nested elements with choices without slowing down', () => {
    const open = Array.from({ length: 150 }, (_, i) => `<b>{c${i} ? 'a' : 'b'}`).join('');
    const started = performance.now();
    texts(`const x = <p>${open}${'</b>'.repeat(150)}</p>;`);
    expect(performance.now() - started).toBeLessThan(4_000);
  });

  it('should read every string attribute, however it is written, and report its line', () => {
    const jsx = [
      'const a = (',
      '  <Foo',
      '    title="USDC&nbsp;earns"',
      "    label={'USDC rests'}",
      '    hint={`USDC ${x} pays`}',
      "    alt={up ? 'USDC grows' : 'USDC waits'}",
      "    note={'USDC ' + 'yields'}",
      '    icon={<b>USDC inside</b>}',
      '    tip={(<b>USDC within</b>)}',
      '    count={5}',
      '    value={amount}',
      '    bare',
      '  />',
      ');',
    ].join('\n');
    const read = jsxTexts(jsx, 'x.tsx').map((t) => `${t.kind}@${t.line}: ${t.text}`);
    expect(read).toEqual([
      'attribute@3: USDC earns',
      'attribute@4: USDC rests',
      'attribute@5: USDC {x} pays',
      'attribute@6: USDC grows',
      'attribute@6: USDC waits',
      'attribute@7: USDC yields',
      'jsx@8: USDC inside',
      'jsx@9: USDC within',
    ]);
  });

  it('should drop runs with no words of their own, a lone gap included', () => {
    expect(texts('const a = <p>{amount}</p>;')).toEqual([]);
    expect(texts('const a = <p> · 5% · {amount} </p>;')).toEqual([]);
    expect(texts('const a = <hr />;')).toEqual([]);
  });

  it('should give the line the element starts on', () => {
    expect(jsxTexts('\n\nconst a = (\n  <p>\n    Words\n  </p>\n);', 'x.tsx')).toEqual([
      { text: 'Words', line: 4, kind: 'jsx' },
    ]);
  });
});

/**
 * Every combination of random JSX, rendered by the compiler's output, must be among the readings.
 * Hand-written cases share their author's habits (the review: `earns` was nearly always the first
 * alternative, so a reader that dropped the second passed); a generator has none.
 */
describe('5.1056 · jsxTexts against random JSX (seeded)', () => {
  function generator(seed: number) {
    let state = seed;
    const next = () => {
      state = (state + 0x6d2b79f5) | 0;
      let t = Math.imul(state ^ (state >>> 15), 1 | state);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const pick = <T>(items: readonly T[]): T => items[Math.floor(next() * items.length)];
    let words = 0;
    let choices = 0;
    const word = () => `w${(words += 1)}`;
    /** At most four choices (`||` and `??` are choices too), so every combination is read in full. */
    const choice = () => (choices < 4 ? `c${(choices += 1) - 1}` : undefined);
    const text = (depth: number): string => {
      const kind =
        depth <= 0
          ? 'word'
          : pick(['word', 'template', 'plus', 'cond', 'or', 'nullish', 'cast', 'join']);
      if (kind === 'template') return `\`${word()} \${${text(depth - 1)}}${word()}\``;
      if (kind === 'plus') return `(${text(depth - 1)} + ${text(depth - 1)})`;
      if (kind === 'or' && choice()) return `(empty || ${text(depth - 1)})`;
      if (kind === 'nullish' && choice()) return `(nothing ?? ${text(depth - 1)})`;
      if (kind === 'cast') return `(${text(depth - 1)} as string)`;
      if (kind === 'join') return `[${text(depth - 1)}, ${text(depth - 1)}].join(' ')`;
      const c = kind === 'cond' ? choice() : undefined;
      return c
        ? `(${c} ? ${text(depth - 1)} : ${text(depth - 1)})`
        : `'${word()}${pick(['', ' '])}'`;
    };
    const child = (depth: number): string => {
      const kind = pick([
        'words',
        'lines',
        'text',
        'cond',
        'and',
        'array',
        'element',
        'element',
        'void',
        'space',
      ]);
      if (kind === 'lines') return `\n  ${word()}\n  ${word()}${pick(['', '\n'])}`;
      if (kind === 'text') return `{${text(2)}}`;
      if (kind === 'space') return "{' '}";
      if (kind === 'void') return pick(['{null}', '<br />', '{/* note */}', '{!empty}']);
      if (kind === 'array') return `{[${text(1)}, ${depth > 0 ? element(depth - 1) : text(1)}]}`;
      if (kind === 'element' && depth > 0) return element(depth - 1);
      const c = kind === 'cond' || kind === 'and' ? choice() : undefined;
      if (c && kind === 'and') return `{${c} && ${depth > 0 ? element(depth - 1) : text(1)}}`;
      if (c) return `{${c} ? ${text(1)} : ${depth > 0 ? element(depth - 1) : text(1)}}`;
      return pick([word(), ` ${word()} `, `${word()} `, ` ${word()}`]);
    };
    const element = (depth: number): string => {
      const tag = pick(['b', 'p', 'span', 'div', '', 'i']);
      const inner = Array.from({ length: 1 + Math.floor(next() * 3) }, () => child(depth)).join('');
      return `<${tag}>${inner}</${tag}>`;
    };
    return () => {
      words = 0;
      choices = 0;
      return { jsx: element(3), choices: () => choices };
    };
  }

  it('should read what every combination renders, in 400 random elements', () => {
    const next = generator(5_1056);
    const missed: string[] = [];
    let combinations = 0;
    let withChoices = 0;
    for (let n = 0; n < 400; n += 1) {
      const { jsx, choices } = next();
      const read = new Set(texts(`const a = ${jsx};`, 'jsx'));
      const render = compiled(jsx);
      if (choices() > 1) withChoices += 1;
      for (let bits = 0; bits < 2 ** choices(); bits += 1) {
        const env: Record<string, unknown> = { empty: '', nothing: null };
        for (let c = 0; c < choices(); c += 1) env[`c${c}`] = Boolean(bits & (1 << c));
        const shown = render(env);
        if (!/\p{L}/u.test(shown)) continue;
        combinations += 1;
        if (!read.has(shown)) missed.push(`${jsx} with ${bits.toString(2)} shows "${shown}"`);
      }
    }
    expect(missed.slice(0, 3)).toEqual([]);
    expect(combinations, 'combinations rendered and compared').toBeGreaterThan(1_000);
    expect(withChoices, 'elements with two choices or more').toBeGreaterThan(50);
  }, 60_000);
});

describe('5.1056 · text is found wherever it is written', () => {
  const E = '<li>USDC earns</li>';
  it.each([
    ['a map callback', `const a = <ul>{xs.map((x) => ${E})}</ul>;`],
    ['a call argument', `const a = f(${E});`],
    ['a call argument inside JSX', `const a = <p>{f(${E})}</p>;`],
    ['an object', `const a = { row: ${E} };`],
    ['an array', `const a = [${E}];`],
    ['a conditional', `const a = up ? null : ${E};`],
    ['the right of &&', `const a = up && ${E};`],
    ['a component', `function A() { return ${E}; }`],
    ['a class method', `class A { render() { return ${E}; } }`],
    ['an attribute', `const a = <Foo row={${E}} />;`],
    ['an attribute callback', `const a = <Foo row={() => ${E}} />;`],
    ['a spread of attributes', `const a = <Foo {...{ row: ${E} }} />;`],
    ['an attribute of an element with children', `const a = <Foo row={${E}}>x</Foo>;`],
  ])('should read an element in %s', (_name, source) => {
    expect(texts(source, 'jsx')).toContain('USDC earns');
  });

  it.each([
    ['a dashed name', '<i aria-label="USDC earns" />'],
    ['an element with children', '<i title="USDC earns">x</i>'],
    ['the right of &&', "<i title={up && 'USDC earns'} />"],
    ['the right of ||', "<i title={up || 'USDC earns'} />"],
    ['the right of ??', "<i title={up ?? 'USDC earns'} />"],
    ['the second side of a choice', "<i title={up ? 'x' : 'USDC earns'} />"],
    ['an array joined', "<i title={['USDC', 'earns'].join(' ')} />"],
  ])('should read an attribute with %s', (_name, jsx) => {
    expect(texts(`const a = ${jsx};`, 'attribute')).toContain('USDC earns');
  });

  it('should read every line of an attribute, and words in capitals or with accents only', () => {
    expect(texts('const a = <i title="USDC\nearns" />;')[0]).toMatch(/USDC\s+earns/);
    expect(texts('const a = <p>USDC APY</p>;')).toEqual(['USDC APY']);
    expect(texts('const a = <p>é</p>;')).toEqual(['é']);
  });

  it('should keep the gap reading of an attribute', () => {
    const long = 'x'.repeat(60);
    const jsx = `const a = <i title={\`USDC \${up ? '${long}' : '${long}y'} earns\`} />;`;
    expect(texts(jsx, 'attribute')).toContain('USDC {x} earns');
  });

  const PLUS = "'USDC ' + 'earns'";
  it.each([
    ['a call argument', `f(${PLUS});`],
    ['an assignment', `s = ${PLUS};`],
    ['an added assignment', `s += ${PLUS};`],
    ['a property', `const o = { a: ${PLUS} };`],
    ['an array', `const o = [${PLUS}];`],
    ['a choice', `const o = up ? 'x' : ${PLUS};`],
    ['the right of &&', `const o = up && ${PLUS};`],
    ['a template', `const o = \`\${f(${PLUS})}\`;`],
    ['a class field', `class A { a = ${PLUS}; }`],
    ['a method', `class A { m() { return ${PLUS}; } }`],
    ['a function', `function f() { return ${PLUS}; }`],
    ['a default parameter', `function f(a = ${PLUS}) {}`],
    ['an arrow', `const f = () => ${PLUS};`],
  ])('should read an addition in %s', (_name, source) => {
    expect(literals(source)).toContain('USDC earns');
  });

  it.each([
    ['a JSX attribute', '<i title="USDC earns" />'],
    ['a JSX expression', "<p>{'USDC earns'}</p>"],
    ['a JSX attribute expression', "<i title={f('USDC earns')} />"],
    ['a spread of attributes', "<i {...{ title: 'USDC earns' }} />"],
    ['a map callback', "<p>{xs.map(() => 'USDC earns')}</p>"],
  ])('should read a literal in %s', (_name, jsx) => {
    expect(sourceLiterals(`const a = ${jsx};`, 'x.tsx').map((t) => t.text)).toContain('USDC earns');
  });

  it('should read an enum value, a literal type and an import path', () => {
    expect(literals("enum E { A = 'USDC earns' }")).toContain('USDC earns');
    expect(literals("type T = 'USDC earns';")).toContain('USDC earns');
    expect(literals("import x from 'usdc-earns';")).toContain('usdc-earns');
  });

  it('should read escapes in a template with a value in it', () => {
    expect(literals('const s = `USDC\\u0020earns ${n} more\\u0020now`;')).toContain(
      'USDC earns {x} more now'
    );
  });

  it('should read every reading of a template and an addition, the last side included', () => {
    expect(literals("const s = `USDC ${a ? 'x' : b ? 'y' : 'earns'}`;")).toContain('USDC earns');
    expect(literals("const s = 'USDC ' + (a ? 'x' : b ? 'y' : 'earns');")).toContain('USDC earns');
  });

  it('should read the third side of choices too far apart to pair', () => {
    const far = 'word '.repeat(40);
    const jsx = Array.from(
      { length: 3 },
      (_, i) => `{a${i} ? 'p${i}' : b${i} ? 'q${i}' : 'r${i}'}`
    );
    expect(texts(`const a = <p>${jsx.join(` ${far} `)}</p>;`, 'jsx').join()).toContain('r2');
  });
});

describe('5.1056 · sourceLiterals', () => {
  it.each([
    ['a string', "const s = 'USDC earns';", 'USDC earns'],
    ['a plain template', 'const s = `USDC earns`;', 'USDC earns'],
    ['a template with an unknown', 'const s = `USDC ${n} earns`;', 'USDC {x} earns'],
    ['a template with a literal', "const s = `USDC ${'now'} earns`;", 'USDC now earns'],
    ['a template inside a template', 'const s = `a ${c ? `USDC earns` : ""} b`;', 'USDC earns'],
    ['a choice in a template', "const s = `USDC ${c ? 'earns' : ''} 5%`;", 'USDC earns 5%'],
    ['a tagged template', 'const s = html`USDC ${n} earns`;', 'USDC {x} earns'],
    ['an escape in a template', 'const s = `USDC\\u0020earns`;', 'USDC earns'],
    ['an addition', "const s = 'USDC ' + 'earns';", 'USDC earns'],
    ['an addition across lines', "const s =\n  'USDC ' +\n  'earns ' +\n  '5%';", 'USDC earns 5%'],
    ['an addition with an unknown', "const s = 'USDC ' + n + ' earns';", 'USDC {x} earns'],
    ['an addition in parentheses', "const s = 'a ' + ('USDC ' + 'earns');", 'a USDC earns'],
    [
      'entities in an HTML template',
      'const s = `digital&nbsp;dollar ${n} earns&#8209;more`;',
      'digital\u00a0dollar {x} earns\u2011more',
    ],
    ['a cast in an addition', "const s = 'USDC ' + ('earns' as string);", 'USDC earns'],
    ['an old-style cast in an addition', "const s = 'USDC ' + <string>'earns';", 'USDC earns'],
    [
      'an entity in an HTML string',
      "const s = '<p>digital&nbsp;dollar</p>';",
      '<p>digital dollar</p>',
    ],
    ['a property name', "const o = { 'USDC earns': 1 };", 'USDC earns'],
    ['a joined array', "const s = ['USDC', 'earns'].join(' ');", 'USDC earns'],
    ['after a lone backtick in a comment', "// a ` here\nconst s = 'USDC earns';", 'USDC earns'],
    ['after a lone backtick in a block comment', "/* ` */ const s = 'USDC earns';", 'USDC earns'],
    ['after a backtick in a regex', "const r = /`/; const s = 'USDC earns';", 'USDC earns'],
    ['after a quote in a comment', "// don't\nconst s = 'USDC earns';", 'USDC earns'],
  ])('should read %s', (_name, source, expected) => {
    expect(literals(source)).toContain(expected);
  });

  it('should read a string after an apostrophe or a backtick in JSX text', () => {
    const read = sourceLiterals("const a = <p>it's `</p>; const s = 'USDC earns';", 'x.tsx');
    expect(read).toEqual([{ text: 'USDC earns', line: 1, kind: 'literal' }]);
  });

  it('should never read a comment or code as a literal', () => {
    expect(literals("// 'USDC earns'\n/* `USDC earns` */\nconst usdcEarns = 1 + n;")).toEqual([]);
  });

  it('should read an addition once as a whole, with its pieces', () => {
    expect(literals("const s = 'a ' + 'b ' + 'c';")).toEqual(['a b c', 'a ', 'b ', 'c']);
    expect(literals("const s = 'a ' + ('b ' + 'c');")).toEqual(['a b c', 'a ', 'b ', 'c']);
    expect(literals("const s = ('a ' + 'b ') + 'c';")).toEqual(['a b c', 'a ', 'b ', 'c']);
  });

  it('should decode once and give the line', () => {
    expect(sourceLiterals("\nconst s = '&amp;nbsp;';", 'x.ts')).toEqual([
      { text: '&nbsp;', line: 2, kind: 'literal' },
    ]);
  });

  it('should read an addition of 1,500 pieces', () => {
    const many = Array.from({ length: 1500 }, (_, i) => `'p${i} '`).join(' + ');
    expect(literals(`const s = ${many};`)[0]).toContain('p0 p1 p2');
  });

  it('should parse a generic arrow in a .ts file, where TSX would misread it', () => {
    expect(literals("const f = <T>(x: T) => 'USDC earns';")).toEqual(['USDC earns']);
  });
});
