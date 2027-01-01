import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { isPracticeV20On, isPracticeV20Program, PRACTICE_V20_TOOLS } from '@/lib/practiceV20';
import { middleware } from '../middleware';
import { INTERNAL_WORDS } from '../test/internalNotes';

/**
 * Practice V20 at `/{locale}` (register `5.1165`): who gets it, who does not, and that the page
 * can work at all under the security policy, which refuses code inside HTML attributes.
 */
const DIR = join(__dirname, '../../public/practice-v20');
// `tools.js` is made by every build and never committed (`practiceTools.test.ts`).
const FILES = readdirSync(DIR)
  .filter((f) => f !== 'tools.js')
  .sort();
const APP = FILES.find((f) => f.startsWith('app.')) ?? '';
const PROGRAM = `/practice-v20/${APP}`;
const page = readFileSync(join(DIR, 'index.html'), 'utf8');
const program = readFileSync(join(DIR, APP), 'utf8');
/** Plan P37 step 13: each pair is [published text, V20.6 text]; undoing them gives V20.6 byte for byte. */
const P37 = JSON.parse(readFileSync(join(__dirname, 'practiceV20.p37.json'), 'utf8')) as {
  v206: { program: string; page: string };
  page: [string, string][];
  program: [string, string][];
};
/** Plan P38 step 14: each pair is [published text, V20.7 text]; undoing them gives V20.7 byte for byte. */
const P38 = JSON.parse(readFileSync(join(__dirname, 'practiceV20.p38.json'), 'utf8')) as {
  v207: { program: string; page: string };
  page: [string, string][];
  program: [string, string][];
};
/** The pairs undone without asserting (for describe-level setup); the fixture test asserts each one. */
const undoPairs = (text: string, pairs: [string, string][]) =>
  pairs.reduce(
    (p, [now, was]) => (p.split(now).length === 2 ? p.replace(now, () => was) : ''),
    text
  );
/** V20.7 as published, rebuilt from V20.8: the P37 checks below read it, so they still guard what step 14 kept. */
/** Plan P38 §24 step 15 (V20.8.1): each pair is [published text, V20.8 text]; undoing them gives the released V20.8. */
const P381 = JSON.parse(readFileSync(join(__dirname, 'practiceV20.p381.json'), 'utf8')) as {
  v208: { program: string; page: string };
  page: [string, string][];
  program: [string, string][];
};
/** Plan P39 step 16 (V20.9): each pair is [published text, V20.8.1 text]; undoing them gives the released V20.8.1. */
const P39 = JSON.parse(readFileSync(join(__dirname, 'practiceV20.p39.json'), 'utf8')) as {
  v2081: { program: string; page: string };
  page: [string, string][];
  program: [string, string][];
};
/** Plan P39 §26 step 17 (V20.9.1): each pair is [published text, V20.9 text]; undoing them gives the released V20.9. */
const P391 = JSON.parse(readFileSync(join(__dirname, 'practiceV20.p391.json'), 'utf8')) as {
  v209: { program: string; page: string };
  page: [string, string][];
  program: [string, string][];
};
/** Plan P40 step 18 (V20.10): each pair is [published text, V20.9.1 text]; undoing them gives the released V20.9.1. */
const P40 = JSON.parse(readFileSync(join(__dirname, 'practiceV20.p40.json'), 'utf8')) as {
  v2091: { program: string; page: string };
  page: [string, string][];
  program: [string, string][];
};
/** V21 step 19: each pair is [published text, V20.10 text]; undone first, so the V20.10 pairs below apply to V20.10. */
const V21 = JSON.parse(readFileSync(join(__dirname, 'practiceV20.v21.json'), 'utf8')) as {
  v2010: { program: string; page: string };
  page: [string, string][];
  program: [string, string][];
};
/** V22 step 20: each pair is [published text, V21 text]; undone first, so the V21 pairs below apply to V21. */
const V22 = JSON.parse(readFileSync(join(__dirname, 'practiceV20.v22.json'), 'utf8')) as {
  page: [string, string][];
  program: [string, string][];
};
/** V22.1 step 21: each pair is [published text, V22 text]; undone first, so the V22 pairs below apply to V22. */
const V221 = JSON.parse(readFileSync(join(__dirname, 'practiceV20.v221.json'), 'utf8')) as {
  page: [string, string][];
  program: [string, string][];
};
/** V23 step 22: each pair is [published text, V22.1 text]; undone first, so the V22.1 pairs below apply to V22.1. */
const V23 = JSON.parse(readFileSync(join(__dirname, 'practiceV20.v23.json'), 'utf8')) as {
  page: [string, string][];
  program: [string, string][];
};
/** V23.1 step 23 (plan P44): each pair is [published text, V23 text]; undone before V23's own pairs. */
const V24 = JSON.parse(readFileSync(join(__dirname, 'practiceV20.v24.json'), 'utf8')) as {
  page: [string, string][];
  program: [string, string][];
};
const V231 = JSON.parse(readFileSync(join(__dirname, 'practiceV20.v231.json'), 'utf8')) as {
  page: [string, string][];
  program: [string, string][];
};
/** The released V20.9.1 rebuilt from V20.10 (the page differs in the program's name and step 18's styles). */
const V2091 = undoPairs(program, [
  ...V24.program,
  ...V231.program,
  ...V23.program,
  ...V221.program,
  ...V22.program,
  ...V21.program,
  ...P40.program,
]);
const PAGE2091 = undoPairs(page, [
  ...V24.page,
  ...V231.page,
  ...V23.page,
  ...V221.page,
  ...P40.page,
]);
/** V20.9.1's code lines: the P38/P39 checks that step 18 changes on purpose read it (plan P40 §23). */
const CODE2091 = V2091.split('\n')
  .filter((line) => line.length < 50_000)
  .join('\n');
/** The released V20.9 rebuilt from V20.9.1 (the page differs only in the program's name). */
const V209 = undoPairs(V2091, P391.program);
const PAGE209 = undoPairs(PAGE2091, P391.page);
/** The released V20.8.1 rebuilt from V20.9 (program and page): the P38 §24 checks start from it. */
const V2081 = undoPairs(V209, P39.program);
const PAGE2081 = undoPairs(PAGE209, P39.page);
/** V20.8.1's code lines (data lines left out): the P38 checks that V20.9 changes on purpose read it (plan P39 §23). */
const CODE2081 = V2081.split('\n')
  .filter((line) => line.length < 50_000)
  .join('\n');
/** The released V20.8 rebuilt from V20.8.1 (program and page): the P38 checks of the undo chain start from it. */
const V208 = undoPairs(V2081, P381.program);
const PAGE208 = undoPairs(PAGE2081, P381.page);
const V207 = undoPairs(V208, P38.program);
const undo14 = (text: string) => {
  let p = text;
  for (const [now, was] of P38.program) {
    expect(p.split(now).length - 1, was.slice(0, 60)).toBe(1);
    p = p.replace(now, () => was);
  }
  return p;
};
const undo13 = (text: string) => {
  let p = text;
  for (const [now, was] of P37.program) {
    expect(p.split(now).length - 1, was.slice(0, 60)).toBe(1);
    p = p.replace(now, () => was);
  }
  return p;
};

const BASE = 'https://app.diboas.com';
function ask(path: string, init: { method?: string; headers?: Record<string, string> } = {}) {
  return middleware(new NextRequest(new URL(path, BASE), init));
}
const rewrite = (res: Response) => {
  const to = res.headers.get('x-middleware-rewrite');
  return to ? new URL(to).pathname : null;
};

/** The program's action list alone, with the page around it reduced to what reading needs. */
function actionReader(source: string): (action: string) => unknown {
  const scope: Record<string, unknown> = {
    document: { addEventListener: () => {} },
    context18: () => ({}),
    period: () => '2025',
    R: { uid: 'g', i: 1, s: 'home' },
  };
  runInNewContext(source, scope);
  const steps = scope.practiceActions as (a: string, el: object, e: object) => unknown;
  return (action) => steps(action, { value: 'v' }, { detail: 1 });
}

/**
 * Every action the program writes into a control, read from its source. An action is a string
 * that starts with the name of one of its functions; what is joined in (`'+id+'`, `${id}`)
 * becomes `1`. A button nobody pressed in a test is still read here.
 */
function writtenActions(source: string): string[] {
  const code = source
    .split('\n')
    .filter((line) => line.length < 50_000)
    .join('\n');
  const own = new Set([...code.matchAll(/function (\w+)\(/g)].map((m) => m[1]).concat('go'));

  /** The string literal opening at `i`, and where it ends. */
  const literal = (i: number): [text: string, end: number] => {
    const quote = code[i];
    let text = '';
    let j = i + 1;
    while (j < code.length && code[j] !== quote) {
      if (code[j] === '\\') {
        text += code[j + 1];
        j += 2;
      } else if (quote === '`' && code.startsWith('${', j)) {
        let depth = 1;
        for (j += 2; depth > 0; j++) depth += code[j] === '{' ? 1 : code[j] === '}' ? -1 : 0;
        text += '1';
      } else text += code[j++];
    }
    return [text, j + 1];
  };

  /** That literal plus everything added to it with `+`, up to the end of the argument. */
  const joined = (i: number): string => {
    let [text, j] = literal(i);
    while (code[j] === '+') {
      let depth = 0;
      let k = j + 1;
      let next = -1;
      for (; k < code.length; k++) {
        const c = code[k];
        if (`'"\``.includes(c)) {
          if (depth === 0 && code[k - 1] === '+') {
            next = k;
            break;
          }
          k = literal(k)[1] - 1;
        } else if ('([{'.includes(c)) depth += 1;
        else if (')]}'.includes(c) && depth-- === 0) break;
        else if (c === ',' && depth === 0) break;
      }
      if (next < 0) return `${text}1`;
      const [more, end] = literal(next);
      text += (next > j + 1 ? '1' : '') + more;
      j = end;
    }
    return text;
  };

  const found = new Set<string>();
  for (const m of code.matchAll(/['"`](\w+)\(/g)) if (own.has(m[1])) found.add(joined(m.index));
  // The checkbox action sits inside a longer piece of HTML, so its joined value is still in the text.
  return [...found]
    .map((action) => action.replace(/^mark18\((?:\$\{i\}|'\+i\+')\).*$/s, 'mark18(1)'))
    .map((action) => action.replace(/^((?:[^"]|"")*?\))">[\s\S]*$/, '$1'));
}

beforeEach(() => vi.stubEnv('SANDBOX_PUBLIC_ACCESS', 'true'));
afterEach(() => vi.unstubAllEnvs());

describe('the off switch', () => {
  it('should be on while the app is public, and off with PRACTICE_V20=off or a closed app', () => {
    expect(isPracticeV20On({ SANDBOX_PUBLIC_ACCESS: 'true' })).toBe(true);
    expect(isPracticeV20On({ SANDBOX_PUBLIC_ACCESS: 'true', PRACTICE_V20: '' })).toBe(true);
    expect(isPracticeV20On({ SANDBOX_PUBLIC_ACCESS: 'true', PRACTICE_V20: 'off' })).toBe(false);
    expect(isPracticeV20On({ SANDBOX_PUBLIC_ACCESS: 'true', PRACTICE_V20: ' OFF ' })).toBe(false);
    expect(isPracticeV20On({})).toBe(false);
  });

  it('should serve the earlier app and hide the V20 files when off', () => {
    vi.stubEnv('PRACTICE_V20', 'off');
    for (const path of ['/en', '/de/goals']) {
      const res = ask(path);
      expect(res.status, path).toBe(200);
      expect(rewrite(res), path).toBeNull();
    }
    expect(ask(PROGRAM).status).toBe(404);
    expect(ask(PRACTICE_V20_TOOLS).status).toBe(404);
    expect(ask(PROGRAM.replace('/p', '/%70')).status).toBe(404);
    expect(ask('/%70ractice-v20/index.html').status).toBe(404);
  });
});

describe('what visitors get while it is on', () => {
  it.each(['/en', '/pt-BR', '/es', '/de'])('should show V20 at %s, never stored', (path) => {
    const res = ask(path);
    expect(res.status).toBe(200);
    expect(rewrite(res)).toBe('/practice-v20/index.html');
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(res.headers.get('content-security-policy')).toContain("script-src 'self' 'nonce-");
  });

  it('should send an earlier address to V20 in the same language, temporarily', () => {
    const res = ask('/de/goals/abc?x=1');
    expect(res.status).toBe(307);
    expect(res.headers.get('location')).toBe(`${BASE}/de`);
    expect(res.headers.get('cache-control')).toBe('no-store');
  });

  it('should deliver the program file for good, and no other file of the folder', () => {
    const res = ask(PROGRAM);
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('public, max-age=31536000, immutable');
    for (const path of ['/practice-v20', '/practice-v20/', '/practice-v20/index.html']) {
      expect(ask(path).status, path).toBe(404);
    }
    expect(isPracticeV20Program('/practice-v20/app.0123456789abcdef.js/x')).toBe(false);
  });

  it('should deliver the calculators, and have the browser ask for a newer file each time', () => {
    const res = ask(PRACTICE_V20_TOOLS);
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('public, max-age=0, must-revalidate');
    for (const path of ['/practice-v20/tools.js/x', '/practice-v20/tools.jsx', '/tools.js/x'])
      expect(ask(path).headers.get('cache-control') ?? '', path).not.toContain('max-age');
    expect(ask('/practice-v20/tools.js.map').status).toBe(404);
  });

  it('should read an encoded address like the plain one', () => {
    expect(rewrite(ask('/%65n'))).toBe('/practice-v20/index.html');
    expect(ask('/%65n/goals').headers.get('location')).toBe(`${BASE}/en`);
    expect(ask('/%70ractice-v20/index.html').status).toBe(404);
    expect(ask('/en/%E0%A4%A').status).toBe(404);
  });

  it('should refuse a server action from a tab of the earlier app', () => {
    expect(ask('/en', { method: 'POST' }).status).toBe(405);
    expect(ask('/en/goals', { headers: { 'next-action': 'abc' } }).status).toBe(405);
  });

  it('should leave the API, the refusal page, the not-found page and other paths alone', () => {
    expect(ask('/api/health').status).toBe(200);
    expect(ask('/en/unavailable').status).toBe(200);
    expect(ask('/en/missing').status).toBe(404);
    expect(ask('/fr').headers.get('location')).toBeNull();
    expect(ask('/fr').status).toBe(200);
  });
});

describe('the geofence comes first', () => {
  it.each(['CN', 'RU', 'KP'])(
    'should refuse %s the page, the program and the calculators, uncached',
    (country) => {
      for (const path of ['/', '/en', '/en/goals', PROGRAM, PRACTICE_V20_TOOLS]) {
        const res = ask(path, { headers: { 'x-vercel-ip-country': country } });
        expect(res.status, path).toBe(451);
        expect(res.headers.get('cache-control') ?? '', path).not.toContain('max-age');
      }
    }
  );
});

describe('the published files', () => {
  it('should be one page and one program named by its own content', () => {
    const hash = createHash('sha256').update(program).digest('hex').slice(0, 16);
    expect(FILES).toEqual([`app.${hash}.js`, 'index.html']);
    expect(page).toContain(`<script src="${PROGRAM}"></script>`);
  });

  it('should carry no code in the HTML, which the policy would block', () => {
    expect(page.match(/<script/g)).toHaveLength(1);
    // Any handler in any spelling, one set by name, and an address that runs code.
    const inline = /[\s'"`[]on[a-z]+\s*=\s*\\?["']|["'`]on[a-z]+["'`]\s*,|javascript:/i;
    expect(inline.test(` onclick="x()"`)).toBe(true);
    for (const bad of [` onToggle="x()"`, ` onscroll='x()'`, `e.setAttribute("onkeydown",1)`]) {
      expect(inline.test(bad), bad).toBe(true);
    }
    expect(inline.test(page)).toBe(false);
    expect(program.split('\n').filter((line) => inline.test(line))).toEqual([]);
  });

  it('should be able to read every action the program writes, values included', () => {
    const start = program.lastIndexOf('// Buttons. The security policy');
    const actions = writtenActions(program.slice(0, start));
    expect(actions.length).toBeGreaterThan(60);
    const read = actionReader(program.slice(start));
    // The listed sentences do not start with a function name. Each must still be written somewhere:
    // changed on one side only, its control would stop working.
    const plain = (text: string) => text.replace(/\\/g, '');
    const sentences = [...program.slice(start).matchAll(/^ {4}(['"])(.+?)\1: /gm)].map((m) => m[2]);
    expect(sentences.length).toBeGreaterThan(11);
    const source = plain(page + program.slice(0, start)).replace(/&quot;/g, '"');
    expect(
      sentences.filter(
        (s) => !/^this\.value$|^\w+(\.\w+)?(\(\))?$/.test(s) && !source.includes(plain(s))
      )
    ).toEqual([]);
    expect(sentences).toContain('history.back()');
    const refused = actions.filter((action) => {
      try {
        read(action);
        return false;
      } catch {
        return true;
      }
    });
    expect(refused).toEqual([]);
    // The same list, read without knowing how a function is written: every "name(" that opens a
    // string is a listed action, a listed sentence, or part of a drawing.
    const code = (page + program.slice(0, start))
      .split('\n')
      .filter((line) => line.length < 50_000)
      .join('\n');
    const listed = new Set(
      [...program.slice(start).matchAll(/^ {4}(\w+): \(\.\.\.a\)/gm)].map((m) => m[1])
    );
    const unlisted = (text: string) =>
      [...text.matchAll(/["'`](\w+)\(/g)]
        .filter((m) => !listed.has(m[1]) && !['translate', 'url'].includes(m[1]))
        .map((m) => plain(text.slice(m.index + 1, m.index + 400)).replace(/&quot;/g, '"'))
        .filter((rest) => !sentences.some((s) => rest.startsWith(plain(s))));
    expect(listed.size).toBeGreaterThan(40);
    expect(unlisted(`b('x',"unknown22()")`)).toHaveLength(1);
    expect(unlisted(code)).toEqual([]);
    // The reader is a closed list: it refuses what it does not know.
    for (const action of ['alert(1)', 'go(location)', "go('a'+'b')", "L='fr';render(false)"]) {
      expect(() => read(action), action).toThrow();
    }
  });

  it('should not publish internal notes', () => {
    // Register numbers look like exchange rates, so these are read outside the data lines only.
    const numbers =
      /(?<![\d.])5\.\d{3,4}(?![\d%])|\b[CFU]-\d\d[a-z]?\b|#\d{3,4}\b(?![0-9a-f]*[;,"'}) ])|\bTODO\b|\bFIXME\b/;
    const found = (text: string) =>
      text
        .split('\n')
        .filter(
          (line) => INTERNAL_WORDS.test(line) || (line.length < 50_000 && numbers.test(line))
        );
    for (const note of [
      'from P26',
      'founder said',
      'docs #1',
      'register 5.902',
      'finding F-03',
      'U-15a',
    ]) {
      expect(found(`/* ${note} */`), note).toHaveLength(1);
    }
    expect(found(page)).toEqual([]);
    expect(found(program)).toEqual([]);
  });
});

/** A sentence of the program: `Portuguese|English|Spanish|German`, as `t()` reads it. */
describe('what the texts may say', () => {
  const code = program
    .split('\n')
    .filter((line) => line.length < 50_000)
    .join('\n');
  const sentences = [...code.matchAll(/\bt\('((?:[^'\\]|\\.)*\|(?:[^'\\]|\\.)*)'\)/g)].map((m) =>
    m[1].split('|')
  );

  it('should have every sentence in the four languages', () => {
    expect(sentences.length).toBeGreaterThan(500);
    expect(sentences.filter((s) => s.length !== 4 || s.some((x) => x === ''))).toEqual([]);
  });

  it('should call a stablecoin or price-only result a price change, never a return', () => {
    const rule = /const priceOnly21=\(x,w=period\(\)\)=>([^\n]+?),?\n/.exec(code)?.[1] ?? '';
    const priceOnly = runInNewContext(
      `(x, w) => { const inf192 = (y) => y.info, methodGroup18 = (y) => y.method; return ${rule} }`
    ) as (x: { info?: { y: string }; method: string }) => boolean;
    expect(priceOnly({ info: { y: 'stable' }, method: 'cash_distributions' })).toBe(true);
    expect(priceOnly({ method: 'price · BRL · 2025' })).toBe(true);
    expect(priceOnly({ method: 'cash_distributions · BRL · 2025' })).toBe(false);
    // Each figure's label is chosen by that rule: price change first, return second.
    const pairs = [
      ...code.matchAll(/price\?t\('[^'|]*\|([^'|]*)[^']*'\):t\('[^'|]*\|([^'|]*)\|/g),
    ].map((m) => [m[1], m[2]]);
    expect(pairs).toEqual([
      ['Historical price change', 'Historical return'],
      ['Price change in display currency', 'Return in display currency'],
      ['Price change in original currency', 'Return in original currency'],
    ]);
  });

  it('should sort by the figure alone, with a missing one last in both directions', () => {
    const own = /const (byName22=[\s\S]*?),sort22=([^\n]+)\n/.exec(code);
    const sort = runInNewContext(
      `const L='en',idOf=()=>0,${own?.[1]};(${own?.[2].replace(/,?$/, '')})`
    ) as (
      rows: object[],
      of: (x: { v: number | null }) => number | null,
      down: boolean
    ) => object[];
    const rows = Object.entries({
      e: null,
      b: 0.1,
      a: 0.1,
      zero: 0,
      minus: -0.2,
      more: 0.10001,
    }).map(([name, v]) => ({ name, v }));
    const order = (down: boolean) =>
      (sort(rows, (x) => x.v, down) as { name: string }[]).map((x) => x.name);
    expect(order(true)).toEqual(['more', 'a', 'b', 'zero', 'minus', 'e']);
    expect(order(false)).toEqual(['minus', 'zero', 'a', 'b', 'more', 'e']);
  });
});

/**
 * Plan P35 (docs #457, approved 2026-12-29, `DR-2026-12-29-webapp-p35-p36-founder-answers`): the
 * palm's crown at 80% written into the drawing, the Home paths' accents, the catalogue groups keyed
 * by id, and the state of a group with no products. Checks 1–6 and 12 of the plan's §9, plus D5.
 */
describe('P35 visuals', () => {
  const P35 = JSON.parse(readFileSync(join(__dirname, 'practiceV20.p35.json'), 'utf8')) as {
    v205: { program: string; page: string };
    page: [string, string][];
    program: [string, string][];
  };
  const sha = (text: string) => createHash('sha256').update(text).digest('hex');
  const code = program
    .split('\n')
    .filter((line) => line.length < 50_000)
    .join('\n');
  const GROUPS = [
    'sovereign',
    'bank',
    'fund_etf',
    'real_estate',
    'equity',
    'metal',
    'crypto',
    'defi',
  ];

  /** The palette block of the page: class → [icon colour, chip colour]. */
  const style = /<style id="palette35">([^<]*)<\/style>/.exec(page)?.[1] ?? '';
  const palette = new Map(
    [...style.matchAll(/\.([\w-]+)\{color:(#[0-9a-f]{6});background:(#[0-9a-f]{6})/g)].map((m) => [
      m[1],
      [m[2], m[3]] as const,
    ])
  );

  /**
   * The group cards as the program writes them, run outside the page: the lookup, `item` and the
   * catalogue's own `H.categoryOrder.map(…)` expression (audit: a harness map of its own could not
   * see the catalogue keyed back by position).
   */
  const catalogueMap =
    /H\.categoryOrder\.map\(k=>\{const n=rows\.filter[\s\S]*?,k,true\)\}\)/.exec(code)?.[0] ?? '';
  function cardWriter(source: string) {
    const lookup = /\ngroupIcon21=([\s\S]*?),\nempty35=/.exec(source)?.[1] ?? '';
    const item = /\nconst item=(\(name[\s\S]*?)\nvar home=/.exec(source)?.[1] ?? '';
    const paths = /\bpaths=(\[[^\]]*\])/.exec(program)?.[1] ?? ''; // on a data line
    const icon21 = /const icon21=(\{[^}]*\})/.exec(source)?.[1] ?? '';
    return runInNewContext(
      `const paths=${paths},icon21=${icon21},icons=['i0','i1','i2','neutral'],esc=String,
       small=(x)=>'<small>'+x+'</small>',t=(x)=>x.split('|')[1],country=()=>'BR',M={key:'BR'},
       period=()=>'2025',lab=(k)=>k,
       b=(name,act,cls)=>'<button type="button" class="'+cls+'" data-click="'+act+'">'+name+'</button>';
       var groupIcon21=${lookup};const item=${item};
       (order,counts={})=>{const H={categoryOrder:order};
         const rows=order.flatMap((k)=>Array.from({length:counts[k]??1},()=>({group:k})));
         return ${catalogueMap}}`
    ) as (order: string[], counts?: Record<string, number>) => string[];
  }
  const cards = cardWriter(code);
  /** Each group's icon, written here: V20.5's drawing for seven, the candlesticks for stocks. */
  const ICONS: Record<string, string> = {
    sovereign: 'M2 9l10-6 10 6H2m3 3v6m7-6v6m7-6v6M2 21h20',
    bank: 'M11 17h3v2a1 1 0 0 0 1 1h2a1 1 0 0 0 1-1v-3a3.16 3.16 0 0 0 2-2h1a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1h-1a5 5 0 0 0-2-4V3a4 4 0 0 0-3.2 1.6l-.3.4H11a6 6 0 0 0-6 6v1a5 5 0 0 0 2 4v3a1 1 0 0 0 1 1h2a1 1 0 0 0 1-1zM16 10h.01M2 8v1a2 2 0 0 0 2 2h1',
    fund_etf: 'M3 7l9-4 9 4-9 4zM3 12l9 4 9-4M3 17l9 4 9-4',
    real_estate: 'M3 21V4h11v17m0-12h7v13H2M7 8h3m-3 4h3m-3 4h3',
    equity: 'M9 5v4M9 15v4M15 5v3M15 16v3M7 9h4v6H7zM13 8h4v8h-4z',
    metal: 'M2 18l4-10h12l4 10zM6 8l5 4h9m-9 0-2 6',
    crypto: 'M12 2a10 10 0 1 1-.01 0M9 7h4a2.5 2.5 0 0 1 0 5H9h5a2.5 2.5 0 0 1 0 5H9zm2-2v2m0 10v2',
    defi: 'M15 5a3 3 0 1 1-6 0 3 3 0 1 1 6 0M8 18a3 3 0 1 1-6 0 3 3 0 1 1 6 0M22 18a3 3 0 1 1-6 0 3 3 0 1 1 6 0M10.6 7.7 6.5 15.4M13.4 7.7l4.1 7.7M8 18h8',
  };
  const read = (html: string) => ({
    group: /data-group="([^"]*)"/.exec(html)?.[1],
    chip: /<span class="(chip[^"]*)"/.exec(html)?.[1],
    icon: /<path d="([^"]*)"/.exec(html)?.[1] ?? /neutral/.exec(html)?.[0],
    round: /stroke-linecap="round" stroke-linejoin="round"/.test(html),
    opens: /k:'([a-z_]+)'/.exec(html)?.[1],
    small: /<small>([^<]*)<\/small>/.exec(html)?.[1],
  });

  it('check 1 · should key each group card by its id in any order, and give an unknown id the neutral chip', () => {
    expect(catalogueMap).not.toBe('');
    const byId = new Map(cards(GROUPS).map((html) => [read(html).group, read(html)]));
    expect([...byId.keys()]).toEqual(GROUPS);
    for (const k of GROUPS) {
      const card = byId.get(k);
      expect(card?.chip, k).toBe(`chip g35-${k}`);
      expect(card?.opens, k).toBe(k);
      expect(card?.icon, k).toBe(ICONS[k]);
      // Round caps and joins belong to the two drawings that had them in V20.5 (piggy, nodes).
      expect(card?.round, k).toBe(k === 'bank' || k === 'defi');
    }
    for (const order of [[...GROUPS].reverse(), GROUPS.filter((_, i) => i % 2)])
      for (const html of cards(order)) {
        const card = read(html);
        expect(card, card.group).toEqual(byId.get(card.group));
      }
    // A group with no product: the card says so, and still opens the group.
    const empty = cards(GROUPS, { metal: 0 }).map(read);
    expect(empty.find((c) => c.group === 'metal')?.small).toBe('No products yet · BR');
    expect(empty.find((c) => c.group === 'bank')?.small).toBe('1 · BR');
    expect(empty.find((c) => c.group === 'metal')?.opens).toBe('metal');
    const unknown = read(cards(['gold'])[0]);
    expect(unknown.chip).toBe('chip ');
    expect(unknown.icon).toBe('neutral');
    // Each class the program writes has its colours in the page.
    for (const k of GROUPS) expect(palette.has(`g35-${k}`), k).toBe(true);
  });

  /** WCAG relative luminance contrast and CIEDE2000, computed here rather than trusted. */
  const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const lum = (hex: string) => {
    const [r, g, b] = rgb(hex).map(lin);
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contrast = (a: string, b: string) => {
    const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
    return (x + 0.05) / (y + 0.05);
  };
  const lab = (hex: string) => {
    const [r, g, b] = rgb(hex).map(lin);
    const f = (t: number) => (t > 216 / 24389 ? Math.cbrt(t) : ((24389 / 27) * t + 16) / 116);
    const x = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047);
    const y = f(0.2126 * r + 0.7152 * g + 0.0722 * b);
    const z = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883);
    return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
  };
  const deltaE = (p: string, q: string) => {
    const [L1, a1, b1] = lab(p);
    const [L2, a2, b2] = lab(q);
    const rad = Math.PI / 180;
    const C = (Math.hypot(a1, b1) + Math.hypot(a2, b2)) / 2;
    const G = 0.5 * (1 - Math.sqrt(C ** 7 / (C ** 7 + 25 ** 7)));
    const [A1, A2] = [a1 * (1 + G), a2 * (1 + G)];
    const [C1, C2] = [Math.hypot(A1, b1), Math.hypot(A2, b2)];
    const hue = (b: number, a: number) => (((Math.atan2(b, a) / rad) % 360) + 360) % 360;
    const [h1, h2] = [hue(b1, A1), hue(b2, A2)];
    let dh = h2 - h1;
    if (C1 * C2 === 0) dh = 0;
    else if (dh > 180) dh -= 360;
    else if (dh < -180) dh += 360;
    const dH = 2 * Math.sqrt(C1 * C2) * Math.sin((dh / 2) * rad);
    const Lm = (L1 + L2) / 2;
    const Cm = (C1 + C2) / 2;
    let hm = h1 + h2;
    if (C1 * C2 !== 0)
      hm = Math.abs(h1 - h2) > 180 ? (h1 + h2 + (h1 + h2 < 360 ? 360 : -360)) / 2 : (h1 + h2) / 2;
    const T =
      1 -
      0.17 * Math.cos((hm - 30) * rad) +
      0.24 * Math.cos(2 * hm * rad) +
      0.32 * Math.cos((3 * hm + 6) * rad) -
      0.2 * Math.cos((4 * hm - 63) * rad);
    const SL = 1 + (0.015 * (Lm - 50) ** 2) / Math.sqrt(20 + (Lm - 50) ** 2);
    const SC = 1 + 0.045 * Cm;
    const SH = 1 + 0.015 * Cm * T;
    const RT =
      -2 *
      Math.sqrt(Cm ** 7 / (Cm ** 7 + 25 ** 7)) *
      Math.sin(60 * Math.exp(-(((hm - 275) / 25) ** 2)) * rad);
    const [l, c, h] = [(L2 - L1) / SL, (C2 - C1) / SC, dH / SH];
    return Math.sqrt(l * l + c * c + h * h + RT * c * h);
  };

  it('check 2 · should give every accent 4.5:1 and keep the group icon colours apart', () => {
    expect(deltaE('#000000', '#ffffff')).toBeCloseTo(100, 0);
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 5);
    expect([...palette.keys()]).toEqual([
      ...GROUPS.map((k) => `g35-${k}`),
      'p35-1',
      'p35-3',
      'p35-2',
    ]);
    for (const [k, [fg, bg]] of palette) expect(contrast(fg, bg), k).toBeGreaterThanOrEqual(4.5);
    const icons = GROUPS.map((k) => palette.get(`g35-${k}`)?.[0] ?? '');
    const closest = Math.min(
      ...icons.flatMap((a, i) => icons.slice(i + 1).map((b) => deltaE(a, b)))
    );
    expect(closest).toBeGreaterThanOrEqual(10);
    // R1-9: no group reads as V20's danger, warning or success cue (the plan's ΔE floor of 10).
    for (const k of GROUPS)
      for (const cue of ['#922c20', '#604416', '#006b60'])
        expect(
          deltaE(palette.get(`g35-${k}`)?.[0] ?? '', cue),
          `${k} vs ${cue}`
        ).toBeGreaterThanOrEqual(10);
    // The chips themselves stay apart (plan §6: the closest pair measured 6.1).
    const chipsBg = GROUPS.map((k) => palette.get(`g35-${k}`)?.[1] ?? '');
    expect(
      Math.min(...chipsBg.flatMap((a, i) => chipsBg.slice(i + 1).map((b) => deltaE(a, b))))
    ).toBeGreaterThanOrEqual(6);
    // The Explore chip keeps its ring, so it stays visible on a white card.
    expect(style).toContain(
      '.p35-2{color:#083f3d;background:#f7f8f4;box-shadow:inset 0 0 0 1.5px #b9ddd5}'
    );
  });

  it('check 3 · should keep the path accents apart from the groups and from the goals', () => {
    const paths = ['p35-1', 'p35-3', 'p35-2'].map((k) => palette.get(k));
    const groups = GROUPS.map((k) => palette.get(`g35-${k}`));
    for (const p of paths) {
      expect(
        groups.map((g) => g?.[0]),
        String(p)
      ).not.toContain(p?.[0]);
      expect(
        groups.map((g) => g?.join()),
        String(p)
      ).not.toContain(p?.join());
    }
    for (const [k, [fg]] of palette) expect(['#006b60', '#995605'], k).not.toContain(fg);
    expect(code).toContain(`b('<span class="chip p35-'+i+'" aria-hidden="true">`);
  });

  it('check 4 · should draw the crown at 80% in the path itself, with trunk and sun as before', () => {
    const scene = /<template id="scene">[\s\S]*?<\/template>/.exec(page)?.[0] ?? '';
    // No transform in the drawing; the one `scale(` is V20.5's own CSS rule for the hero on small screens.
    expect(scene).not.toMatch(/scale\(/);
    expect((page + program).match(/scale\(/g)).toEqual(['scale(']);
    expect(page).toContain('.hero svg+svg{transform:scale(.62);transform-origin:100% 0}');
    const crown =
      /translate\(553 54\)"><path d="M30 90Q31 40 0 0Q41 40 39 90"\/><path d="([^"]+)"/.exec(
        scene
      )?.[1];
    expect(sha(crown ?? '')).toBe(
      sha(
        'M0 4Q-34.4-4-44 27Q-21.6 4 0 9Q-15.2 18-16.8 44Q-7.2 22 2.4 8Q24.8 12 38.4 34Q31.2 9 8 4Q25.6-4 48 5Q33.6-13 7.2 0Q19.2-22 36.8-23Q16-31 1.6-3Q-8.8-30-30.4-27Q-16-22-4-3Q-31.2-21-48-6Q-24-11 0 4'
      )
    );
    expect(scene).toContain('<circle cx="504" cy="52" r="31" fill="#ffe4ae"/>');
    // The palm's group as a whole: colour, place and trunk as in V20.5, only the crown changed.
    expect(scene).toContain(
      `<g fill="#579f90" transform="translate(553 54)"><path d="M30 90Q31 40 0 0Q41 40 39 90"/><path d="${crown}"/></g>`
    );
    // Every x of V20.5's crown times 0.8, every y unchanged.
    const v205 = P35.page.find(([now]) => now.includes(crown ?? '?'))?.[1] ?? '';
    const numbers = (d: string) => (d.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
    const before = numbers(/<path d="(M0 4[^"]+)"/.exec(v205)?.[1] ?? '');
    const after = numbers(crown ?? '');
    expect(after).toHaveLength(before.length);
    expect(after.every((v, i) => Math.abs(v - (i % 2 ? before[i] : before[i] * 0.8)) < 1e-9)).toBe(
      true
    );
  });

  it('check 5 · should change V20.5 in the named places only', () => {
    // Step 13 (plan P37) first: undoing its pairs gives V20.6, then step 12's give V20.5.
    let p = undo13(undo14(V208));
    for (const [now, was] of P35.program) {
      expect(p.split(now).length - 1, was.slice(0, 60)).toBe(1);
      p = p.replace(now, () => was);
    }
    expect(sha(p)).toBe(P35.v205.program);
    let html = PAGE208.replace(PROGRAM, '/practice-v20/app.ae178ab17d65c56e.js');
    for (const [now, was] of P38.page) html = html.replace(now, () => was);
    for (const [now, was] of P37.page) html = html.replace(now, () => was);
    for (const [now, was] of P35.page) html = html.replace(now, () => was);
    expect(sha(html)).toBe(P35.v205.page);
    expect(P35.program.map(([now]) => /^(\w+)/.exec(now)?.[1])).toEqual(
      ['groupIcon21', 'const', 'H', 'note', '', 'const', 'if'].map((w) => w || undefined)
    );
  });

  it('check 6 · should carry the new colours only in the named style block', () => {
    const colours = [...new Set([...style.matchAll(/#[0-9a-f]{6}/g)].map((m) => m[0]))];
    expect(colours.length).toBeGreaterThan(15);
    const outside = page.replace(style, '');
    // None of them is one of V20.5's own colours, in the page or in the program.
    expect(
      colours.filter((c) => outside.toLowerCase().includes(c) || code.toLowerCase().includes(c))
    ).toEqual([]);
  });

  it('check 12 · should show five destinations now that the Challenges home exists (plan P38 §10)', () => {
    // the shared icons keep their four indices (Home's paths use them); the stairs have their own path
    expect(/const navIcon22=\[([^\]]*)\]/.exec(code)?.[1].split(',')).toHaveLength(4);
    expect(code).toContain(
      "let navNames=[home(),t('Metas|Goals|Metas|Ziele'),chT5(),catalog(),wealthLabel()],shy5="
    );
    expect(code).toContain(
      "navPaths5=[navIcon22[0],navIcon22[1],'M3 20h5v-5h5v-5h5V5h3',navIcon22[2],navIcon22[3]]"
    );
    expect(code).toContain("['home','goals','challenges','catalog','wealth'].map((s,i)=>b(");
    expect(code).toContain("chT5=()=>t('Desafios|Challenges|Retos|Challenges')");
  });

  it('D5 · should name an empty group in four languages, never as a bare 0 or as a failed search', () => {
    expect(code).toContain(
      "t('Ainda sem produtos|No products yet|Aún sin productos|Noch keine Produkte')"
    );
    expect(code).toContain(
      "t('{c}: ainda não há produtos deste grupo.|{c}: there are no products in this group yet.|{c}: aún no hay productos de este grupo.|{c}: In dieser Gruppe gibt es noch keine Produkte.').replace('{c}',()=>country(M.key))"
    );
    expect(code).not.toContain('No results in this group.');
    expect(code).not.toContain(".length+' · '+country(M.key)");
    // A search with no match keeps its own words.
    expect(code).toContain(
      "note(t('Nenhum resultado|No results|Sin resultados|Keine Treffer'))+(q?"
    );
    // The list filtered to an empty group shows the sentence alone, without "0 · … · Select 2 or 3".
    expect(code).toContain(
      "if(R.s==='catalog'&&listMode())return R.filter&&!list18().some(x=>x.group===R.filter)?columns18(rows):pickHint()"
    );
  });

  it('D5 · should know the 40 empty market/group pairs from a list written independently', () => {
    const first = program.slice(0, program.indexOf('\n'));
    const H = runInNewContext(`(${first.slice('const H='.length, first.indexOf(',FX='))})`) as {
      categoryOrder: string[];
      history: { market: string; group: string }[];
    };
    const markets = [...new Set(H.history.map((x) => x.market))].sort();
    expect(markets).toHaveLength(20);
    const empty = markets
      .flatMap((m) =>
        H.categoryOrder
          .filter((g) => !H.history.some((x) => x.market === m && x.group === g))
          .map((g) => `${m}:${g}`)
      )
      .sort();
    const pinned = JSON.parse(readFileSync(join(__dirname, 'practiceV20.p35-empty.json'), 'utf8'))
      .pairs as string[];
    expect(empty).toEqual([...pinned].sort());
  });
});

/**
 * Plan P37 v5 (increment 4; the founder agreed D1–D9 on 2026-12-29 and asked for R1–R4): new local
 * records under their own keys beside the goals, the newer-build marker, linked-operation receipts and
 * the typed browser-history list. Behaviour is proven in the browser (`e2e/practice-v20-records.spec.ts`);
 * these checks pin what the program says.
 */
describe('P37 local records (static)', () => {
  const sha = (text: string) => createHash('sha256').update(text).digest('hex');
  // V20.7 rebuilt from the published V20.8: step 14 changes only its named places (checked in 'P38 challenges')
  const code = V207.split('\n')
    .filter((line) => line.length < 50_000)
    .join('\n');

  it('should change V20.6 only in the named places', () => {
    expect(sha(undo13(undo14(V208)))).toBe(P37.v206.program);
    expect(P37.program).toHaveLength(30);
    expect(P37.page).toHaveLength(0);
  });

  it('should carry its build number and only the designed record keys', () => {
    expect(code).toContain(
      "const build7=207,need7k=space+'need7',rec7k=space+'rec7',keys7=['ch1','rc1']"
    );
    // reserved for later increments, never written now (plan 6.1)
    expect(code).not.toMatch(/'op1'|'pf1'/);
    // never an aside name of the old builds' range for new data
    expect(code).not.toMatch(/'aside:[^']*'\s*\+\s*k|put\([^)]*'x7:/);
  });

  it('should never raise the newer-build marker (R2: V20.5 and V20.6 stay rollback targets)', () => {
    expect(code).not.toMatch(/put\([^)]*,\s*'need'\)/);
    // a value this build cannot read counts as newer: fail safe (Simulation 1b)
    expect(code).toContain(
      "fine=n===undefined||!!n&&typeof n==='object'&&Number.isInteger(n.r)&&n.r>=0&&n.r<=build7"
    );
  });

  it('should bind every record to its generation and the epoch record (R1)', () => {
    expect(code).toContain('const ok=!!r.e&&r.e.cur===generation&&epoch()===generation');
    expect(code).toContain(
      "if(!ok||!v||typeof v!=='object'||v.gen!==generation){rec7.residue.push(k);continue}"
    );
    expect(code).toContain("if(!e)s.put({cur:generation,old:[]},'epoch');");
  });

  it('should pause on every difference and credit only an exact match (R3)', () => {
    for (const s of [
      "if(!hits.length)return 'orphan';if(hits.length>1)return 'conflict';",
      "if(g.rev>c.rev)return 'paused:higher';if(g.rev<c.rev)return 'paused:lower';if(whole7(g)!==c.h)return 'paused:history';",
      // the pause is written, so a later catch-up never credits it (audit A3)
      "if(/^(paused|orphan|conflict)/.test(was))return c.state==='pending'&&was!=='paused:damaged'?{...c,state:'paused'}:c;",
      // a damaged record pauses every link and refuses new receipts (audit A4, D6)
      "if(rec7.damaged.length)return 'paused:damaged'",
      "if(rec7.damaged.length&&Object.hasOwn(changes,'rc1'))return 'damaged';",
      // a receipt acknowledges the whole history at its revision (Simulation 2, seed 37013)
      'const whole7=g=>prefix7(g,(g.events||[]).length-1);',
      "if(whole7(g)!==c.h)return 'paused:history';",
      'return {...c,rev:hits[0][0].rev,h:whole7(hits[0][0])}',
      // a receipt new in this very write keeps what its writer set
      "if(was==='orphan'&&hits.length===1)return c;",
    ])
      expect(code).toContain(s);
  });

  it("should follow an older page's erase on the new store, and reload an old generation first (audit A2)", () => {
    expect(code).toContain(
      'drop194(mark193)\n r.e={cur:now,old:[...e.old,e.cur]};delete r.n;delete r.g;r.x={}'
    );
    expect(code).toContain(
      'if(now!==generation){reload193(true);return false}\n if(newer7(r))return true'
    );
  });

  it('should clear residue and the record marker on its own writes (audit A6, A9)', () => {
    expect(code).toContain(
      'saved=await (rec7.vals.rc1?.length?ack7(w.raw):rec7.residue.length?commit7(w.raw,{}):commit193(w.raw))'
    );
    expect(code).toContain(
      "if(keys7.some(k=>rec7.vals[k]!==undefined))set194(rec7k,'1');else drop194(rec7k);"
    );
  });

  it('should keep the goal validators exactly as V20.5 and V20.6 have them (audit A5)', () => {
    const v206 = undo13(undo14(V208));
    const P35 = JSON.parse(readFileSync(join(__dirname, 'practiceV20.p35.json'), 'utf8')) as {
      program: [string, string][];
    };
    const v205 = P35.program.reduce((p, [now, was]) => p.replace(now, () => was), v206);
    const fn = (src: string, name: string) => {
      const i = src.indexOf(`function ${name}(`);
      expect(i, name).toBeGreaterThan(-1);
      return src.slice(i, src.indexOf('\n}\n', i) + 2);
    };
    // persist151 calls them; their own text stays the old builds', so V20.7 reads and refuses what they do
    for (const name of ['goodGoals192', 'journal193', 'checkGoals192', 'read4', 'commit193']) {
      expect(fn(program, name), name).toBe(fn(v205, name));
      expect(fn(program, name), name).toBe(fn(v206, name));
      expect(fn(V207, name), name).toBe(fn(v206, name));
    }
  });

  it('should refuse a goals text or a record value that another tab overtook (lost update; P38 review)', () => {
    expect(code).toContain(
      "if(raw!=null){const cur=now193();if(cur!=null&&cur!==raw){let a,b;try{a=JSON.parse(raw);b=JSON.parse(cur)}catch{return 'changed'}if(!Array.isArray(a)||!Array.isArray(b)||!follows193(a,b))return 'changed'}}}"
    );
    // the value form compares each record with what the page held when it called
    expect(code).toContain(
      'held=build?null:Object.fromEntries(Object.keys(changes||{}).map(k=>[k,JSON.stringify(rec7.base[k]??null)]));'
    );
    expect(code).toContain(
      "else{for(const k in held)if(JSON.stringify(rec7.base[k]??null)!==held[k])return 'changed';"
    );
    // the builder form runs on the goals and records read under the lock
    expect(code).toContain(
      "if(build){const cur=now193(),out=build(cur==null?[]:JSON.parse(cur),JSON.parse(JSON.stringify(rec7.vals)));if(out==null)return 'already';"
    );
    expect(code).toContain("if(off193)return 'limited';");
    // a record the cleanup deleted leaves this page's base too, or its next save is refused
    expect(code).toContain('{s.delete(k);gone.push(k)}');
    expect(code).toContain('for(const k of gone)rec7.base[k]=null;');
  });

  it('should read and write a challenge run list only in its stored shape (P38 review)', () => {
    expect(code).toContain(
      "const ch7ok=d=>Array.isArray(d)&&d.every(r=>!!r&&typeof r==='object'&&!Array.isArray(r)&&typeof r.id==='string'&&r.id!=='')&&new Set(d.map(r=>r.id)).size===d.length;"
    );
    expect(code).toContain(
      "if(!(k==='rc1'?Array.isArray(d)&&d.every(link7ok):ch7ok(d))){rec7.damaged.push(k);continue}"
    );
    expect(code).toContain(
      "if(changes.ch1!=null&&!ch7ok(changes.ch1)||changes.rc1!=null&&!(Array.isArray(changes.rc1)&&changes.rc1.every(link7ok)))return 'failed';"
    );
  });

  it('should draw again when read-only starts or the goals become unusable (audit B6)', () => {
    expect(code).toContain("if(ro7!==was||blind7!==blindWas)drawn193='ro7:redraw';");
  });

  it('should keep the step 13 fixture byte for byte as make.py writes it (audit B7)', () => {
    const raw = readFileSync(join(__dirname, 'practiceV20.p37.json'), 'utf8');
    expect(raw).toBe(JSON.stringify(JSON.parse(raw), null, 2) + '\n');
  });

  it('should send every history write through the typed list, and nothing private (R4)', () => {
    // the three raw writes are inside the list itself
    expect(code.match(/history\.(?:push|replace)State\(/g)).toHaveLength(3);
    const types = /types7=\{([^\n]*)\},\n needs7/.exec(code)?.[1] ?? '';
    for (const f of ['m:', 'q:', 'rev:', 'token:', 'adjust:', 'order:', 'name:', 'label:'])
      expect(types.includes(`,${f}`) || types.startsWith(f), f).toBe(false);
    expect(code).toContain("const wire7=r=>settle7(clean7({...r,s:r.s==='monthly'?'goal':r.s}));");
    // Practice history needs no goal (audit B1)
    expect(code).toContain(
      "needs7={goal:'uid',results:'uid',guide:'uid',form:'uid',asset:'i',group:'k'}"
    );
    // the open sections only on the six screens that restore them (their titles may carry a goal's name elsewhere)
    expect(code).toContain(
      "replace7({...R,y:scrollY,...(['catalog','group','results','compare','wealth','prefs'].includes(R.s)?{open22:open22()}:{})})"
    );
    // a fractional scroll position comes back (audit B3); the goal screen's search too (B4)
    expect(code).toContain("y:v=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=1e7,");
    expect(code).toContain("['catalog','group','goal'].includes(r.s))r.q=m.q");
    // cleared on erase, on reload, and while masked
    expect(code).toContain('if(job.reset){\n mem7.clear();');
    expect(code).toContain('function reload193(erased){mem7?.clear();');
    expect(code).toContain('if(masked18)mem7.clear()');
  });

  it('should save no goals it could not read back (Simulation 1 case 7b)', () => {
    expect(code).toContain('!(x=>shape193(x)&&goodGoals192(x))(JSON.parse(JSON.stringify(v)))');
    // the record commit too (found while building: a goals record no build could read was saved)
    expect(code).toContain('if(raw!=null&&!parse193(raw))return false;');
    // every goals change through the record API re-acknowledges reconciled links (Simulation 2 finding)
    expect(code).toContain(
      "if(raw!=null){const list=Object.hasOwn(changes,'rc1')?changes.rc1:rec7.vals.rc1;if(list?.length)changes={...changes,rc1:reack7(list,raw)}}"
    );
  });

  it('should say the two notices in four languages, never offering a reset', () => {
    for (const s of [
      'A newer version of Practice saved your data, and this version cannot change them safely. Your data stay as they are. You can look around; changes are paused.',
      'Uma versão mais nova do Practice salvou seus dados, e esta versão não consegue alterá-los com segurança. Seus dados continuam como estão. Você pode navegar; as alterações estão pausadas.',
      'Una versión más reciente de Practice guardó tus datos, y esta versión no puede modificarlos de forma segura. Tus datos siguen tal como están. Puedes navegar; los cambios están en pausa.',
      'Eine neuere Version von Practice hat deine Daten gespeichert, und diese Version kann sie nicht ohne Risiko ändern. Deine Daten bleiben, wie sie sind. Du kannst dich umsehen; Änderungen sind pausiert.',
      'Some saved Practice data could not be read. Nothing was overwritten. Goals work as usual; linked steps are paused.',
      'Alguns dados salvos do Practice não puderam ser lidos. Nenhum dado foi substituído. As metas funcionam normalmente; as etapas vinculadas estão pausadas.',
      'No se pudieron leer algunos datos guardados de Practice. No se sobrescribió nada. Las metas funcionan como siempre; los pasos vinculados están en pausa.',
      'Einige gespeicherte Practice-Daten konnten nicht gelesen werden. Nichts wurde überschrieben. Deine Ziele funktionieren wie gewohnt; verknüpfte Schritte sind pausiert.',
      // one short message for each blocked action, not the whole notice again (audit B5)
      'As alterações estão pausadas.|Changes are paused.|Los cambios están en pausa.|Änderungen sind pausiert.',
    ])
      expect(code).toContain(s);
    // read-only with goals this build cannot use: the notice and Profile with its erase (audit A1, B6)
    expect(code).toContain(
      "if(ro7&&(invalidLocal||blind7)){$('app').innerHTML=R.s==='prefs'?back()+title(profileLabel())+box('<h2>'+t('Seus dados|Your data|Tus datos|Deine Daten')+'</h2>'+b(deleteLabel(),'erase18()','wide')):'';note7();return}"
    );
  });
});

/**
 * Plan P38 v2 with its §21 (increment 5): CH-01, the fifth tab, the Challenges screens, history
 * without goal ids and receipts that outlive a removed summary. Gate row `CHALLENGE-1`.
 */
describe('P38 challenges (static and pure)', () => {
  const sha = (text: string) => createHash('sha256').update(text).digest('hex');
  const code = program
    .split('\n')
    .filter((line) => line.length < 50_000)
    .join('\n');
  const between = (a: string, z: string) => {
    const i = code.indexOf(a);
    const j = code.indexOf(z, i);
    expect(i, a).toBeGreaterThan(-1);
    expect(j, z).toBeGreaterThan(i);
    return code.slice(i, j);
  };
  const fnText = (name: string) => {
    const i = code.indexOf(`function ${name}(`);
    expect(i, name).toBeGreaterThan(-1);
    return code.slice(i, code.indexOf('\n}\n', i) + 2);
  };
  const line = (re: RegExp) => re.exec(code)?.[0] ?? '';
  /** The challenge core run outside the page, with V20.7's own link helpers and plain goal stand-ins. */
  function core(extra = '', damaged: string[] = []) {
    const src = [
      line(/const hash193=s=>\{[^\n]*\};/),
      line(/const prefix7=\(g,i\)=>[^\n]*;/),
      line(/const whole7=g=>[^\n]*;/),
      fnText('link7'),
      line(/function pay5\(g,v,x(?:,now)?\)\{[^\n]*\}/),
      fnText('reached18'),
      `var rec7={damaged:${JSON.stringify(damaged)}},generation="first",masked18=false,clock=1767100000000;Date.now=()=>clock++;`,
      'const dayKey=()=>2026*12+11,expired4=g=>!!g.expired,settlement4=g=>g.pending||g.position?null:g.p;',
      'const event18=' +
        (/\nevent18=(\(g,op,value=0,x(?:,at=Date\.now\(\))?\)=>\{[^\n]*\}),\n/.exec(code)?.[1] ??
          'null') +
        ';',
      between('// ---- V20.8 challenges: CH-01 fixed steps.', '// ---- V20.8 challenge screens.'),
      extra,
    ].join('\n');
    const scope: Record<string, any> = {};
    runInNewContext(
      src +
        ';globalThis.API={steps5,run5ok,ch5ok,elig5,view5,start5,mark5,fix5,pause5,close5,pay5b,again5,check5,adjust5,finish5,unlist5,room5,free5,link7,whole7,pay5,why:()=>why5,set:(k,v)=>{if(k==="masked")masked18=v;if(k==="gen")generation=v}}',
      scope
    );
    return scope.API;
  }
  const goal = (o: object = {}) => ({
    id: 'g1',
    k: 2,
    p: 0,
    target: 100000,
    rev: 0,
    events: [{ op: 'create', value: 0, plan: null, at: 1, label: 'G' }],
    name: 'G',
    ...o,
  });

  it('should change V20.7 only in the named places, and the page only in its style', () => {
    expect(sha(undo14(V208))).toBe(P38.v207.program);
    let html = PAGE208.replace(PROGRAM, '/practice-v20/app.769d84643d8ed7cf.js');
    for (const [now, was] of P38.page) html = html.replace(now, () => was);
    expect(sha(html)).toBe(P38.v207.page);
    // the touch list (plan §13): records, the pay branch, build number, erase text, routes, masking,
    // redraw, uid on move, the nav, area21, aria-current, the measured switch, beforeunload, history
    expect(P38.program.map(([, was]) => was.trim().slice(0, 24))).toEqual([
      'const records7={status:(',
      'const ch7ok=d=>Array.isA',
      "rec7.status=volatile?'se",
      'rec7.status=!keys7.some(',
      'event18=(g,op,value=0)=>',
      'function mutate18(id,rev',
      'if(g.cycle){if(val19(g)=',
      'const build7=207,',
      'if(build){const cur=now1',
      'créditos, metas, imagens',
      'credits, goals, images, ',
      'créditos, metas, imágene',
      'Credits, Ziele, Bilder, ',
      'history18,wealth:wealth1',
      'let privateView=masked18',
      'function render(top=true',
      'shut23()\n drawn193=now19',
      'if(now193()!==drawn193){',
      "let uid=['home','goals',",
      "let navNames=[home(),t('",
      "['home','goals','catalog",
      'const area21=()=>({home:',
      "nav.querySelector('.on')",
      'const large=innerWidth<p',
      "addEventListener('before",
      'function mem7put(r){if(!',
      'const wire7=r=>settle7(c',
      'const o=clean7(st),m=o.k',
      '=true;calm();fn();\n cons',
      '', // the closed list's one new entry, ch5
    ]);
    expect(P38.page.map(([, was]) => was)).toEqual([
      '#nav.largeText button{overflow-wrap:break-word}',
    ]);
  });

  it('should keep the step 14 fixture byte for byte as make.py writes it', () => {
    const raw = readFileSync(join(__dirname, 'practiceV20.p38.json'), 'utf8');
    expect(raw).toBe(JSON.stringify(JSON.parse(raw), null, 2) + '\n');
  });

  it('should add exactly one action to the closed list, ch5', () => {
    // V20.10 adds op10 on purpose (plan P40 §13, checked in practiceV20.p40.test.ts): read V20.9.1
    const start = V2091.lastIndexOf('// Buttons. The security policy');
    const listed = [...V2091.slice(start).matchAll(/^ {4}(\w+): \(\.\.\.a\)/gm)].map((m) => m[1]);
    const v207 = [
      'accept151',
      'alerts18',
      'answer',
      'cancelMonth',
      'clear21',
      'commitBucket',
      'commitPrefs',
      'confirm18',
      'cover',
      'createWith18',
      'currency21',
      'deadline18',
      'dismiss151',
      'dropPhoto20',
      'end23',
      'enterAsset',
      'enterAssetPlan',
      'erase18',
      'go',
      'manage18',
      'mark18',
      'month',
      'mutate18',
      'openForm',
      'patch18',
      'raise18',
      'recalc',
      'remove192',
      'retry194',
      'retry23',
      'reviewExisting',
      'reviseM',
      'saveMonthly',
      'saveNick18',
      'selectGoal',
      'selectMarket',
      'selectYear18',
      'setList18',
      'setPeriod',
      'settingsOpen',
      'sortModal',
      'start19',
      'submitGoal',
      'toggleDate',
      'toggle23',
      'try18',
      'upload',
    ];
    expect(listed.filter((n) => n !== 'ch5')).toEqual(v207);
    expect(listed.filter((n) => n === 'ch5')).toHaveLength(1);
    // every challenge operation a control can carry is handled by ch5 (plan §20 N5)
    const ops = [...new Set([...code.matchAll(/ch5\(\\?'(\w+)\\?'/g)].map((m) => m[1]))].sort();
    const handled = fnText('ch5');
    expect(ops.length).toBeGreaterThan(14);
    expect(ops.filter((op) => !handled.includes(`op==='${op}'`))).toEqual([]);
  });

  it('should carry build 208 and still never raise the newer-build marker', () => {
    expect(CODE2081).toContain(
      "const build7=208,need7k=space+'need7',rec7k=space+'rec7',keys7=['ch1','rc1']"
    );
    expect(code).not.toMatch(/put\([^)]*,\s*'need'\)/);
    expect(CODE2091).not.toMatch(/'op1'|'pf1'/);
  });

  it('should keep goal ids, run ids, amounts and search text out of browser history', () => {
    const types = /types7=\{([^\n]*)\},\n needs7/.exec(code)?.[1] ?? '';
    for (const f of [
      'm:',
      'q:',
      'rev:',
      'token:',
      'adjust:',
      'run:',
      'name:',
      'label:',
      'purpose:',
    ])
      expect(types.includes(`,${f}`) || types.startsWith(f), f).toBe(false);
    // every write: the route mapped, then uid and archive removed
    expect(code).toContain(
      'const wire7=r=>{const o=settle7(clean7({...r,s:as5(r.s)}));delete o.uid;delete o.archive;return o};'
    );
    expect(code).toContain(
      "const as5=s=>({goal:'goals',results:'goals',guide:'goals',monthly:'goals',form:'goals',archive:'goals',chset:'challenges',chrun:'challenges',chsum:'challenges'})[s]||s;"
    );
    // the reload map: goal routes only, route and goal ids only, at most 50, another generation's dropped
    const rt = line(/function rt5\(k,sel\)\{[^\n]*/);
    expect(rt).toContain(
      '&&!/^ch/.test(sel.route))m[k]={route:sel.route,...(sel.uid?{uid:sel.uid}:{}),...(sel.archive?{archive:sel.archive}:{})}'
    );
    expect(rt).toContain('ks.length-50');
    expect(rt).not.toMatch(/run|\.m\b|\.q\b|token|rev/);
    expect(code).toContain('if(/^db191:v1:.*:rt7$/.test(k)&&k!==rt5k)sessionStorage.removeItem(k)');
    // masking keeps the selectors and drops the values; erase clears both and the reload map
    expect(code).toContain('if(masked18)for(const e of mem7.values())delete e.val');
    expect(code).toContain('mem7.clear();rt5(null);vol5=[];draft5=null;att5=null;');
    // the three raw writes are still only inside the typed list
    expect(code.match(/history\.(?:push|replace)State\(/g)).toHaveLength(3);
  });

  it('should give the fifth tab its area, aria-current, the measured switch, three rows and the ring', () => {
    expect(CODE2091).toContain(
      "const area21=()=>({home:0,goals:1,goal:1,monthly:1,guide:1,results:1,archive:1,form:1,challenges:2,chset:2,chrun:2,chsum:2,wealth:4})[R.s]??(['prefs','history18'].includes(R.s)?-1:R.external?4:R.uid?1:3),"
    );
    expect(code).toContain(
      "['home','goals','challenges','catalog','wealth'].includes(R.s)&&!R.uid&&!R.external?'page':'true'"
    );
    // the label's natural width, measured unwrapped whatever the mode (so the switch cannot loop), in the real font
    expect(code).toContain(
      "const ws5=l5.map(s=>{const w=s.style.whiteSpace,r=document.createRange();s.style.whiteSpace='nowrap';r.selectNodeContents(s);const n=r.getBoundingClientRect().width;s.style.whiteSpace=w;return n})"
    );
    expect(code).toContain('const large=innerWidth<fs5*14||ws5.some(n=>n>cw5-2);'); // V20.8.1 keeps the widths for its stacking key
    for (const rule of [
      '#nav .shell{grid-template-columns:repeat(5,minmax(0,1fr))!important}',
      '#nav .l5{white-space:nowrap}',
      // in two columns a label wraps rather than clip, whatever the font (CI's Chrome clipped at 32 px root)
      '#nav.largeText .l5{white-space:normal;min-width:0;overflow-wrap:normal;word-break:normal;hyphens:manual}',
      '#nav.largeText button{min-width:0;padding-inline:2px;align-self:stretch}',
      '@media(forced-colors:active){#nav .on{outline:2px solid CanvasText;outline-offset:-4px}}',
      '#nav.largeText .shell>button:last-child:nth-child(odd){grid-column:1/-1}',
      '#nav.largeText .on{box-shadow:inset 0 0 0 2px var(--sea)}',
    ])
      expect(page, rule).toContain(rule);
    // masking covers setup, detail and summary; a challenge route clears the goal id
    expect(CODE2081).toContain("R.s==='monthly'||['chset','chrun','chsum'].includes(R.s))");
    expect(CODE2091).toContain(
      "let uid=['home','goals','prefs','challenges','chset','chrun','chsum'].includes(s)"
    );
  });

  it('should name challenges in the erase text in four languages, and never promise four challenges', () => {
    for (const s of [
      'planos, desafios, histórico',
      'plans, challenges, history',
      'planes, retos, historial',
      'Pläne, Challenges, Verlauf',
    ])
      expect(CODE2091).toContain(s);
    // V20.8.1 had one template, so it never said "four"; V20.9 says it only when all four run (P39 test below)
    expect(CODE2081).not.toMatch(
      /quatro desafios|all four challenges|cuatro retos|alle vier Challenges/
    );
  });

  it('should pay through one pay5 for both callers: an ordinary contribution writes what V20.7 wrote', () => {
    expect(code).toContain(
      ' if(g.cycle&&(val19(g)==null||g.cycle.n>=12))return conflict()\n pay5(g,v)\n'
    );
    // V20.7's lines and pay5, each on a copy of the same goal at the same clock: the same JSON
    const old =
      /\n if\(g\.cycle\)\{if\(val19\(g\)==null\|\|g\.cycle\.n>=12\)return conflict\(\);(g\.cycle\.lots\.push\(\[g\.cycle\.n,v\]\))\}\n (g\.p\+=v;[^\n]*)\n/.exec(
        V207
      );
    const oldEvent = /\nevent18=(\(g,op,value=0\)=>\{[^\n]*\}),\n/.exec(V207)?.[1];
    expect(old && oldEvent).toBeTruthy();
    const api = core();
    for (const g0 of [
      goal({ p: 300, paid: 2026 * 12 + 11, monthlyPaid: 50 }),
      goal({ cycle: { n: 2, lots: [[0, 5]] } }),
    ]) {
      const a = JSON.parse(JSON.stringify(g0));
      const b = JSON.parse(JSON.stringify(g0));
      runInNewContext(
        `Date.now=()=>7;const v=1234,dayKey=()=>2026*12+11,event18=${oldEvent},op='pay';(g=>{if(g.cycle){${old![1]}};${old![2]}})(a)`,
        { a }
      );
      runInNewContext(`Date.now=()=>7;API.pay5(b,1234)`, { b, API: api, Date });
      // the event time is each context's clock; everything else is the same JSON
      const plain = (g: object) => JSON.stringify(g).replace(/"at":\d+/g, '"at":0');
      expect(plain(b)).toBe(plain(a));
    }
    // a linked step adds x to the pay event only, never to "reached"
    const g = goal({ target: 1000 });
    api.pay5(g, 1000, 'x-1');
    expect(g.events.at(-1)).toMatchObject({ op: 'pay', value: 1000, x: 'x-1' });
  });

  it('should split amounts exactly (the §6 table and properties)', () => {
    const { steps5 } = core();
    const cases: [number, number | null, number | null, string | [number, number, number]][] = [
      [30000, 2000, null, [15, 2000, 2000]],
      [60000, 10000, null, [6, 10000, 10000]],
      [60000, 7500, null, [8, 7500, 7500]],
      [100000, 2000, null, [50, 2000, 2000]],
      [100000, 3000, null, [34, 3000, 1000]],
      [10000000, 100000, null, [100, 100000, 100000]],
      [10000000, 99999, null, 'many'],
      [3, 2, null, [2, 2, 1]],
      [10, null, 6, [5, 2, 2]],
      [10000001, 100, null, 'total'],
      [500, 600, null, 'big'],
      [1000, null, 101, 'many'],
    ];
    for (const [T, s, n, want] of cases) {
      const r = steps5(T, s, n);
      if (typeof want === 'string') expect(r.err, `${T} ${s} ${n}`).toBe(want);
      else {
        expect([r.n, r.s, r.last], `${T} ${s} ${n}`).toEqual(want);
        expect(r.grid.reduce((a: number, b: number) => a + b, 0)).toBe(T);
      }
    }
    // properties on a seeded sample: the sum is exact, the last step is in (0, s], never more than 100 steps
    let seed = 38001;
    const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
    for (let k = 0; k < 3000; k++) {
      const T = 1 + Math.floor(rnd() * 10000000);
      const s = 1 + Math.floor(rnd() * T);
      const r = steps5(T, s, null);
      if (r.err) expect(Math.ceil(T / s)).toBeGreaterThan(100);
      else {
        expect(r.grid.reduce((a: number, b: number) => a + b, 0)).toBe(T);
        expect(r.last > 0 && r.last <= r.s && r.n <= 100).toBe(true);
      }
    }
  });

  it('should read 0.01 credits in four languages and under any market (credits never use the market currency)', () => {
    const parse = /\nfunction parse18\(s,C\)\{[\s\S]*?\n\}\n/.exec(code)?.[0] ?? '';
    expect(code).toContain('function cents(s){return parse18(s,C)}');
    expect(code).toMatch(/,C='BRL',/);
    for (const [L, one, cap] of [
      ['pt-BR', '0,01', '100.000'],
      ['en', '0.01', '100,000'],
      ['es', '0,01', '100.000'],
      ['de', '0,01', '100.000'],
    ]) {
      const out = runInNewContext(
        `var L=${JSON.stringify(L)};${parse};[parse18(${JSON.stringify(one)},'BRL'),parse18(${JSON.stringify(cap)},'BRL')]`,
        {}
      );
      expect(out, L).toEqual([1, 10000000]);
    }
  });

  it("should bound an adjust by C <= T' <= cap and R' <= room (#463 example: 150 allowed, 151 refused)", () => {
    const api = core();
    const run = (C: number, room: number, cap: number, R2: number) => {
      const g = goal();
      api.pay5(g, C, 'x-1');
      g.rev++;
      const rc = [
        { goal: 'g1', x: 'x-1', run: 'r1', state: 'pending', rev: g.rev, h: api.whole7(g) },
      ];
      g.target = g.p + room;
      const r = {
        id: 'r1',
        t: 'ch01',
        tv: 1,
        seq: 1,
        st: 'active',
        rev: 3,
        mode: 'l',
        goal: 'g1',
        cap,
        target: cap,
        step: cap - C,
        grid: [
          { a: C, d: 1, x: 'x-1', at: 1 },
          { a: cap - C, d: 0 },
        ],
        revs: [{ at: 1, target: cap }],
        at0: 1,
      };
      const out = api.adjust5('r1', 3, R2)([g], { ch1: [{ id: 'made', ch01: 1 }, r], rc1: rc });
      return out ? out.changes.ch1[1].target : api.why();
    };
    expect(run(10000, 5000, 20000, 5000)).toBe(15000);
    expect(run(10000, 5000, 20000, 5100)).toBe('room');
    expect(run(10000, 50000, 12000, 2100)).toBe('cap');
    expect(run(10000, 50000, 12000, 2000)).toBe(12000);
  });

  it('should link only goals the plan allows (the eligibility table)', () => {
    const { elig5 } = core();
    const open = [
      { id: 'made', ch01: 1 },
      {
        id: 'r0',
        t: 'ch01',
        tv: 1,
        seq: 1,
        st: 'active',
        rev: 0,
        mode: 'l',
        goal: 'g1',
        cap: 1,
        target: 1,
        step: 1,
        grid: [{ a: 1, d: 0 }],
        revs: [{ at: 1, target: 1 }],
        at0: 1,
      },
    ];
    const table: [object, string, object[] | null][] = [
      [{}, '', null],
      [{ k: 0 }, 'kind', null],
      [{ k: 1 }, 'kind', null],
      [{ plan: { key: 'x' } }, 'plan', null],
      [{ cycle: { n: 1, lots: [] } }, 'cycle', null],
      [{ pending: true }, 'pending', null],
      [{ position: {} }, 'pending', null],
      [{ closed: 'close' }, 'closed', null],
      [{ expired: true }, 'expired', null],
      [{ p: 100000 }, 'room', null],
      [{}, 'taken', open],
    ];
    for (const [o, want, d] of table) expect(elig5(goal(o), d), JSON.stringify(o)).toBe(want);
  });

  it('should check the challenge list strictly, in the shape V20.7 accepts', () => {
    const { ch5ok } = core();
    const run = (o: object = {}) => ({
      id: 'r1',
      t: 'ch01',
      tv: 1,
      seq: 1,
      st: 'active',
      rev: 0,
      mode: 's',
      goal: null,
      cap: 300,
      target: 300,
      step: 200,
      grid: [
        { a: 200, d: 0 },
        { a: 100, d: 0 },
      ],
      revs: [{ at: 1, target: 300 }],
      at0: 1,
      ...o,
    });
    expect(ch5ok([{ id: 'made', ch01: 1 }, run()])).toBe(true);
    expect(ch5ok({ made: { ch01: 1 }, runs: [run()] })).toBe(false); // §21 S2a: an object is damaged in V20.7
    expect(ch5ok([{ id: 'made', ch01: 1 }, run({ grid: [{ a: 200, d: 0 }] })])).toBe(false); // sum differs
    expect(ch5ok([{ id: 'made', ch01: 0 }, run()])).toBe(false); // seq above the count
    expect(ch5ok([{ id: 'made', ch01: 2 }, run(), run({ id: 'r2', seq: 2 })])).toBe(false); // two unfinished
    expect(ch5ok([{ id: 'made', ch01: 1 }, run({ purpose: 'x'.repeat(41) })])).toBe(false);
    const xs = {
      mode: 'l',
      goal: 'g1',
      grid: [
        { a: 200, d: 1, x: 'x-1' },
        { a: 100, d: 1, x: 'x-1' },
      ],
      st: 'completed',
      at1: 2,
    };
    expect(ch5ok([{ id: 'made', ch01: 1 }, run(xs)])).toBe(false); // the same x twice
  });

  it('should credit one linked step once, with x on the pay event, its exact receipt and the square, in one write', () => {
    const api = core();
    const g = goal();
    const d = [
      { id: 'made', ch01: 1 },
      {
        id: 'r1',
        t: 'ch01',
        tv: 1,
        seq: 1,
        st: 'active',
        rev: 0,
        mode: 'l',
        goal: 'g1',
        cap: 4000,
        target: 4000,
        step: 2000,
        grid: [
          { a: 2000, d: 0 },
          { a: 2000, d: 0 },
        ],
        revs: [{ at: 1, target: 4000 }],
        at0: 1,
      },
    ];
    const at = {
      x: 'x-1',
      run: 'r1',
      runRev: 0,
      goal: 'g1',
      goalRev: 0,
      i: 0,
      a: 2000,
      gen: 'first',
    };
    const out = api.pay5b(at)([g], { ch1: d });
    const goals = JSON.parse(out.raw);
    expect(goals[0].events.filter((e: any) => e.x)).toEqual([
      expect.objectContaining({ op: 'pay', value: 2000, x: 'x-1' }),
    ]);
    expect(out.changes.rc1).toEqual([
      { goal: 'g1', x: 'x-1', run: 'r1', state: 'pending', rev: 1, h: api.whole7(goals[0]) },
    ]);
    expect(out.changes.ch1[1].grid[0]).toMatchObject({ d: 1, x: 'x-1' });
    // the same x again, aimed at the other square: refused by the builder itself (the replay guard)
    const again = api.pay5b({ ...at, i: 1, runRev: 1, goalRev: 1 })(goals, {
      ch1: out.changes.ch1,
      rc1: out.changes.rc1,
    });
    expect([again, api.why()]).toEqual([null, 'used']);
    // a paused link never writes the goal
    const old = JSON.parse(out.raw);
    old[0].rev++;
    const paused = api.pay5b({ ...at, x: 'x-2', i: 1, runRev: 1, goalRev: 2 })(old, {
      ch1: out.changes.ch1,
      rc1: out.changes.rc1,
    });
    expect([paused, api.why()]).toEqual([null, 'goal']);
    // hidden amounts refuse the write
    api.set('masked', true);
    expect(
      api.pay5b({ ...at, x: 'x-3', i: 1, runRev: 1, goalRev: 1 })(goals, {
        ch1: out.changes.ch1,
        rc1: out.changes.rc1,
      })
    ).toBe(null);
    api.set('masked', false);
    // the last step completes the run and closes its receipts in the same write
    const last = api.pay5b({ ...at, x: 'x-4', i: 1, runRev: 1, goalRev: 1 })(goals, {
      ch1: out.changes.ch1,
      rc1: out.changes.rc1,
    });
    expect(last.changes.ch1[1].st).toBe('completed');
    expect(last.changes.rc1.map((c: any) => c.state)).toEqual(['closed', 'closed']);
    // removing the summary leaves tombstones only
    const gone = api.unlist5('r1')(JSON.parse(last.raw), {
      ch1: last.changes.ch1,
      rc1: last.changes.rc1,
    });
    expect(gone.changes.ch1).toEqual([{ id: 'made', ch01: 1 }]);
    expect(gone.changes.rc1).toEqual([
      { goal: '', x: 'x-1', run: '', state: 'gone', rev: 0, h: '' },
      { goal: '', x: 'x-4', run: '', state: 'gone', rev: 0, h: '' },
    ]);
    // after "unknown": found with its receipt → done, never pay again
    expect([
      api.again5({ ...at, x: 'x-4' })(JSON.parse(last.raw), { rc1: last.changes.rc1 }),
      api.why(),
    ]).toEqual([null, 'done']);
  });

  it('should put x on the pay event even when the step reaches the goal, never on "reached"', () => {
    const api = core();
    const g = goal({ target: 2000 });
    const d = [
      { id: 'made', ch01: 1 },
      {
        id: 'r1',
        t: 'ch01',
        tv: 1,
        seq: 1,
        st: 'active',
        rev: 0,
        mode: 'l',
        goal: 'g1',
        cap: 2000,
        target: 2000,
        step: 2000,
        grid: [{ a: 2000, d: 0 }],
        revs: [{ at: 1, target: 2000 }],
        at0: 1,
      },
    ];
    const out = api.pay5b({
      x: 'x-9',
      run: 'r1',
      runRev: 0,
      goal: 'g1',
      goalRev: 0,
      i: 0,
      a: 2000,
      gen: 'first',
    })([g], { ch1: d });
    const ev = JSON.parse(out.raw)[0].events.slice(-2);
    expect(ev.map((e: any) => [e.op, e.x ?? null])).toEqual([
      ['pay', 'x-9'],
      ['reached', null],
    ]);
  });

  it('should allow a correction at completion only through the one-time permission, and never after a later run', () => {
    const api = core();
    const r = {
      id: 'r1',
      t: 'ch01',
      tv: 1,
      seq: 1,
      st: 'completed',
      rev: 2,
      mode: 's',
      goal: null,
      cap: 200,
      target: 200,
      step: 100,
      grid: [
        { a: 100, d: 1 },
        { a: 100, d: 1 },
      ],
      revs: [{ at: 1, target: 200 }],
      at0: 1,
      at1: 2,
    };
    const once = { run: 'r1', rev: 2, gen: 'first' };
    expect(
      api.fix5('r1', 2, 1, once)([], { ch1: [{ id: 'made', ch01: 1 }, r] })?.changes.ch1[1].st
    ).toBe('active');
    expect([
      api.fix5('r1', 2, 1, null)([], { ch1: [{ id: 'made', ch01: 1 }, r] }),
      api.why(),
    ]).toEqual([null, 'late']);
    expect([
      api.fix5('r1', 2, 1, once)([], { ch1: [{ id: 'made', ch01: 2 }, r] }),
      api.why(),
    ]).toEqual([null, 'late']);
    // a standalone adjust above the first target raises its cap (§21 S2b)
    const a = {
      ...r,
      st: 'active',
      at1: undefined,
      rev: 0,
      grid: [
        { a: 100, d: 1 },
        { a: 100, d: 0 },
      ],
    };
    delete (a as any).at1;
    const out = api.adjust5('r1', 0, 500)([], { ch1: [{ id: 'made', ch01: 1 }, a] });
    expect(out.changes.ch1[1]).toMatchObject({ target: 600, cap: 600 });
    expect(api.ch5ok(out.changes.ch1)).toBe(true);
    // one unfinished CH-01 at a time
    expect([
      api.start5({ id: 'r2', mode: 's', target: 300, step: 100 })([], {
        ch1: [{ id: 'made', ch01: 1 }, a],
      }),
      api.why(),
    ]).toEqual([null, 'exists']);
  });

  // ---- audit round (#1199 f6324730): every finding a test that failed before its fix ----
  const linkedEnded = (o: object = {}) => ({
    id: 'r1',
    t: 'ch01',
    tv: 1,
    seq: 1,
    st: 'completed',
    rev: 2,
    mode: 'l',
    goal: 'g1',
    cap: 200,
    target: 200,
    step: 100,
    grid: [
      { a: 100, d: 1, x: 'x-1', at: 1 },
      { a: 100, d: 1, x: 'x-2', at: 2 },
    ],
    revs: [{ at: 1, target: 200 }],
    at0: 1,
    at1: 3,
    ...o,
  });

  it('audit A1/C1 · should refuse to remove a linked summary while a record is damaged, and say why on the summary', () => {
    const api = core('', ['rc1']);
    expect([
      api.unlist5('r1')([], { ch1: [{ id: 'made', ch01: 1 }, linkedEnded()] }),
      api.why(),
    ]).toEqual([null, 'damaged']);
    // a standalone summary has no receipts: it can still go
    const s = linkedEnded({
      mode: 's',
      goal: null,
      grid: [
        { a: 100, d: 1 },
        { a: 100, d: 1 },
      ],
    });
    expect(
      core('', ['rc1']).unlist5('r1')([], { ch1: [{ id: 'made', ch01: 1 }, s] })?.changes.ch1
    ).toEqual([{ id: 'made', ch01: 1 }]);
    expect(fnText('chSum5')).toContain(
      "if(r.mode==='l'&&rec7.damaged.length)s+=note(noRemove5());"
    );
    // save7 refuses any change whose builder read a record this build cannot read
    expect(code).toContain("if(rec7.damaged.some(k=>used.has(k)))return 'damaged';");
  });

  it('audit A2 · should leave a step that does not count out of a closed summary, as ending does', () => {
    const api = core();
    const g = goal();
    api.pay5(g, 5000, 'x-1');
    g.rev++;
    // the receipt names another goal: a conflict, so the step does not count
    const rc = [
      { goal: 'other', x: 'x-1', run: 'r1', state: 'pending', rev: g.rev, h: api.whole7(g) },
    ];
    const r = {
      id: 'r1',
      t: 'ch01',
      tv: 1,
      seq: 1,
      st: 'active',
      rev: 1,
      mode: 'l',
      goal: 'g1',
      cap: 10000,
      target: 10000,
      step: 5000,
      grid: [
        { a: 5000, d: 1, x: 'x-1', at: 1 },
        { a: 5000, d: 0 },
      ],
      revs: [{ at: 1, target: 10000 }],
      at0: 1,
    };
    const out = api.close5('r1', 1)([g], { ch1: [{ id: 'made', ch01: 1 }, r], rc1: rc });
    const closed = out.changes.ch1[1];
    expect(closed.grid[0]).toMatchObject({ d: 1, u: 1 });
    expect(api.view5(closed, [g], out.changes.rc1).C).toBe(0);
    expect(api.ch5ok(out.changes.ch1)).toBe(true);
  });

  it('audit A7 · should refuse an adjust at 100 revisions with a reason, and still end at the cap', () => {
    const api = core();
    const revs = Array.from({ length: 100 }, (_, i) => ({ at: i + 1, target: 300 }));
    const r = {
      id: 'r1',
      t: 'ch01',
      tv: 1,
      seq: 1,
      st: 'active',
      rev: 0,
      mode: 's',
      goal: null,
      cap: 300,
      target: 300,
      step: 100,
      grid: [
        { a: 100, d: 1 },
        { a: 200, d: 0 },
      ],
      revs,
      at0: 1,
    };
    expect([
      api.adjust5('r1', 0, 500)([], { ch1: [{ id: 'made', ch01: 1 }, r] }),
      api.why(),
    ]).toEqual([null, 'revs']);
    const end = api.finish5('r1', 0)([], { ch1: [{ id: 'made', ch01: 1 }, r] });
    expect(end.changes.ch1[1]).toMatchObject({ st: 'completed', target: 100 });
    expect(end.changes.ch1[1].revs).toHaveLength(100);
    expect(api.ch5ok(end.changes.ch1)).toBe(true);
    expect(fnText('tell5')).toContain('revs:revs5t()');
  });

  it("audit 5 · should keep a newer build's challenge entries untouched on every write, and tolerate new keys on the count", () => {
    const api = core();
    const future = {
      id: 'f1',
      t: 'ch09',
      tv: 1,
      seq: 9,
      st: 'active',
      grid: [{ any: 'shape' }],
      extra: { z: [1, 2] },
    };
    const meta = { id: 'made', ch01: 1, ch09: 4 };
    const mine = {
      id: 'r1',
      t: 'ch01',
      tv: 1,
      seq: 1,
      st: 'active',
      rev: 0,
      mode: 's',
      goal: null,
      cap: 300,
      target: 300,
      step: 100,
      grid: [
        { a: 100, d: 0 },
        { a: 200, d: 0 },
      ],
      revs: [{ at: 1, target: 300 }],
      at0: 1,
    };
    const d = [meta, future, mine];
    expect(api.ch5ok(d)).toBe(true);
    expect(api.ch5ok([meta, { ...future, t: 'ch01', tv: 2 }, mine])).toBe(true);
    // a mark on the known run keeps the future entry and the count's extra key byte for byte
    const marked = api.mark5('r1', 0, 0)([], { ch1: d }).changes.ch1;
    expect(JSON.stringify(marked.find((x: any) => x.id === 'f1'))).toBe(JSON.stringify(future));
    expect(marked.find((x: any) => x.id === 'made')).toEqual(meta);
    // a new run after the known one ended: the future entry and ch02 stay
    const ended = api.close5('r1', 1)([], { ch1: marked }).changes.ch1;
    const started = api.start5({ id: 'r2', mode: 's', target: 300, step: 100 })([], { ch1: ended })
      .changes.ch1;
    expect(started.find((x: any) => x.id === 'made')).toEqual({ id: 'made', ch01: 2, ch09: 4 });
    expect(JSON.stringify(started.find((x: any) => x.id === 'f1'))).toBe(JSON.stringify(future));
    expect(api.ch5ok(started)).toBe(true);
    // never edited or removed by this build
    expect([api.unlist5('f1')([], { ch1: started }), api.why()]).toEqual([null, 'gone']);
    expect([api.pause5('f1', 0, true)([], { ch1: started }), api.why()]).toEqual([null, 'gone']);
  });

  it('audit A6 / B H1 · should say something for every result, after the screen is drawn again', () => {
    const tell = fnText('tell5');
    expect(tell).toContain(
      "if(res==='gone'||res==='gate'||res==='changed')return warn161(changed5());"
    );
    expect(tell).not.toMatch(/return;\n/);
    const ch = fnText('ch5');
    // no message is shown before a render that would wipe it
    expect(ch).not.toMatch(/tell5\(res\);\s*(return )?render\(false\)/);
    expect(
      ch.match(/render\(false\);(if\(res!=='saved'\)return )?tell5\(res\)/g)?.length
    ).toBeGreaterThan(3);
  });

  it('audit B M4 · should keep the nav text at the V20.7 floor (0.76 rem); a label that does not fit goes to two columns', () => {
    expect(page).not.toMatch(/nav button\{font-size:\.(7[0-5]|6\d)rem\}/);
    expect(page).toContain('@media(max-width:500px){nav button{font-size:.76rem}');
  });

  it('audit B copy · should use context-right wording (pt hidden amounts, de "Höchstens das", the challenge-changed message, no quota hint)', () => {
    const ui = between('// ---- V20.8 challenge screens.', '\n// ---- browser history');
    expect(ui).toContain(
      "hidden5=()=>t('Mostre os valores primeiro.|Show amounts first.|Muestra los importes primero.|Beträge zuerst einblenden.')"
    );
    expect(ui).toContain('Höchstens das, was noch fehlt: {v}.');
    expect(ui).not.toContain('Höchstens was noch fehlt');
    expect(ui).not.toContain('Open the goal');
    expect(ui).not.toContain('remove an old summary');
    expect(ui).toContain(
      'This challenge changed in another tab. Nothing was saved. Check it and try again.'
    );
    // the room message only in the blocked state; refusals say "more than the goal still needs"
    expect(fnText('tell5')).toContain('room:more5t()');
  });

  it('audit C2 · should keep amounts, search text, order and ids out of the published history allow-list', () => {
    const types = /types7=\{([^\n]*)\},\n needs7/.exec(code)?.[1] ?? '';
    expect(types.length).toBeGreaterThan(100);
    for (const f of [
      'order:',
      'm:',
      'q:',
      'rev:',
      'token:',
      'adjust:',
      'run:',
      'name:',
      'label:',
      'purpose:',
      'x:',
    ])
      expect(types.includes(`,${f}`) || types.startsWith(f), f).toBe(false);
    // the P37 guarantees still read on the published V20.8 program itself, not only on V20.7 rebuilt
    for (const line of [
      'const ok=!!r.e&&r.e.cur===generation&&epoch()===generation',
      "if(!ok||!v||typeof v!=='object'||v.gen!==generation){rec7.residue.push(k);continue}",
      "if(g.rev>c.rev)return 'paused:higher';if(g.rev<c.rev)return 'paused:lower';if(whole7(g)!==c.h)return 'paused:history';",
      'if(raw!=null&&!parse193(raw))return false;',
      "fine=n===undefined||!!n&&typeof n==='object'&&Number.isInteger(n.r)&&n.r>=0&&n.r<=build7",
    ])
      expect(code, line).toContain(line);
    expect(code).not.toMatch(/put\([^)]*,\s*'need'\)/);
  });

  it("audit C3 · should carry no funding incentive in any Practice V20 sentence (CI-N2's own patterns)", () => {
    const ts = readFileSync(join(__dirname, 'ciN2NoFundingIncentive.test.ts'), 'utf8');
    const block = ts
      .slice(ts.indexOf('const YOU_EARNED'), ts.indexOf('const RULES'))
      .replace(/const CATALOGUE[\s\S]*?\}\)\);/, '')
      .replace(/: ReadonlyArray<[^=]*=/, ' =');
    const mod = runInNewContext(`${block};({YOU_EARNED,INCENTIVE_FRAMING})`, {}) as {
      YOU_EARNED: RegExp;
      INCENTIVE_FRAMING: [string, RegExp, string][];
    };
    expect(mod.INCENTIVE_FRAMING.length).toBeGreaterThanOrEqual(3);
    const sentences = [...code.matchAll(/\bt\('((?:[^'\\]|\\.)*\|(?:[^'\\]|\\.)*)'\)/g)].map(
      (m) => m[1]
    );
    expect(sentences.length).toBeGreaterThan(600);
    // reviewed: "série" here is a price history (a data series), never a streak
    const REVIEWED = [/^Série completa não verificada\./, /^Fim da série de 2025\./];
    const scan = (list: string[]) =>
      list.flatMap((s) =>
        [
          ['earned', mod.YOU_EARNED] as const,
          ...mod.INCENTIVE_FRAMING.map(([n, rx]) => [n, rx] as const),
        ]
          .filter(([, rx]) => new RegExp(rx.source, 'i').test(s))
          .filter(() => !REVIEWED.some((r) => r.test(s)))
          .map(([n]) => `${n}: ${s.slice(0, 120)}`)
      );
    expect(scan(sentences)).toEqual([]);
    // both ways: the reviewed lines exist and are caught without their exception; a planted incentive is caught
    expect(sentences.filter((s) => REVIEWED.some((r) => r.test(s)))).toHaveLength(2);
    expect(
      sentences
        .filter((s) => REVIEWED.some((r) => r.test(s)))
        .filter((s) => mod.INCENTIVE_FRAMING.some(([, rx]) => new RegExp(rx.source, 'i').test(s)))
    ).toHaveLength(2);
    expect(
      scan([
        'Você ganhou um bônus!|You earned a bonus!|¡Ganaste un bono!|Du hast einen Bonus verdient!',
      ])
    ).not.toEqual([]);
  });

  it('should have every new sentence in four languages and mark no amount as money', () => {
    const ui = between('// ---- V20.8 challenge screens.', '\n// ---- browser history');
    const s = [...ui.matchAll(/\bt\('((?:[^'\\]|\\.)*\|(?:[^'\\]|\\.)*)'\)/g)].map((m) =>
      m[1].split('|')
    );
    expect(s.length).toBeGreaterThan(80);
    expect(s.filter((x) => x.length !== 4 || x.some((y) => !y.trim()))).toEqual([]);
    expect(ui).not.toMatch(/money\(|R\$|€|\$\{/);
  });
});

/**
 * Plan P38 §24 (V20.8.1, step 15): a tab label never breaks inside a word without a drawn hyphen. The released V20.8
 * wrapped with overflow-wrap:break-word and hyphens:auto, so English at 320 px and 32 px root showed "Challenge / s".
 */
describe('P381 nav hyphens (step 15)', () => {
  const sha = (text: string) => createHash('sha256').update(text).digest('hex');
  const code = program
    .split('\n')
    .filter((line) => line.length < 50_000)
    .join('\n');
  const shy = runInNewContext(
    '(' + (/,shy5=(s=>\(\{[^}]*\}\)\[s\]\|\|s),/.exec(code)?.[1] ?? 'null') + ')',
    {}
  ) as (s: string) => string;
  const NAV = {
    'pt-BR': ['Início', 'Metas', 'Desafios', 'Catálogo', 'Patrimônio'],
    en: ['Home', 'Goals', 'Challenges', 'Catalogue', 'Assets'],
    es: ['Inicio', 'Metas', 'Retos', 'Catálogo', 'Patrimonio'],
    de: ['Start', 'Ziele', 'Challenges', 'Katalog', 'Vermögen'],
  };

  it('should change the released V20.8 only in the named places', () => {
    expect(sha(V208)).toBe(P381.v208.program);
    expect(sha(PAGE208.replace(PROGRAM, '/practice-v20/app.ddc98d81a4bc05de.js'))).toBe(
      P381.v208.page
    );
    expect(P381.program.map(([, was]) => was.trim().slice(0, 24))).toEqual([
      "let navNames=[home(),t('",
      '<span class="l5">`+navNa',
      ",i===area21()?'on':'').r",
      'function newerCard5(){',
      "head=t('Confirmar aporte",
      'pop151.showModal();pop15',
      "if(op==='remove')return ",
      "t('Excluir resumo|Remove",
      'const large=innerWidth<p',
      "if(res==='unknown')retur",
    ]);
    expect(P381.page.map(([, was]) => was)).toEqual([
      '#nav.largeText .l5{white-space:normal;min-width:0;overflow-wrap:break-word;hyphens:auto}',
    ]);
    expect(readFileSync(join(__dirname, 'practiceV20.p381.json'), 'utf8')).toBe(
      JSON.stringify(P381, null, 2) + '\n'
    );
  });

  it('should give every nav label of six letters or more a soft hyphen at a fixed syllable point, and change nothing else', () => {
    const want: Record<string, string> = {
      Challenges: 'Chal·lenges',
      Catalogue: 'Cata·logue',
      Catálogo: 'Catá·logo',
      Katalog: 'Kata·log',
      Patrimônio: 'Patri·mônio',
      Patrimonio: 'Patri·monio',
      Vermögen: 'Ver·mögen',
      Desafios: 'Desa·fios',
    };
    for (const [lang, labels] of Object.entries(NAV))
      for (const l of labels) {
        const out = shy(l);
        expect(out.replace(/\u00ad/g, ''), `${lang} ${l}`).toBe(l);
        if (l.length > 6) expect(out.replace(/\u00ad/g, '·'), `${lang} ${l}`).toBe(want[l]);
        else expect(out, `${lang} ${l}`).toBe(l);
      }
    // only the nav uses it: headings and every other text keep their words
    expect(code.match(/shy5\(/g)).toHaveLength(1);
    expect(/shy5=s=>\(\{[^}]*\}\)/.exec(code)?.[0].match(/\\u00ad/g)).toHaveLength(8);
  });

  // Dot (docs #515): the German pay dialog title broke "Übungscredit / s" at 320 px and 32 px root text
  const dlg = runInNewContext(
    '(document=>{' + (/const hy5=[^\n]*?\};/.exec(code)?.[0] ?? '') + 'return {hy5,ax5}})',
    {}
  ) as (doc: unknown) => { hy5: (s: string) => string; ax5: () => void };
  const PAY =
    'Confirmar aporte em créditos|Confirm credit contribution|Confirmar aportación en créditos|Einzahlung in Übungscredits bestätigen';
  const REMOVE =
    'Excluir este resumo|Remove this summary|Eliminar este resumen|Diese Zusammenfassung entfernen';
  const REMOVE_YES = 'Excluir resumo|Remove summary|Eliminar resumen|Zusammenfassung entfernen';

  it('should give only the dialog words that broke a soft hyphen at fixed points, with the same amount and meaning', () => {
    const { hy5 } = dlg({ querySelectorAll: () => [] });
    const want: Record<string, string> = {
      'Einzahlung in Übungscredits bestätigen': 'Einzahlung in Übungs·credits bestätigen',
      'Diese Zusammenfassung entfernen': 'Diese Zusam·men·fassung entfernen',
      'Zusammenfassung entfernen': 'Zusam·men·fassung entfernen',
      'Confirm credit contribution': 'Confirm credit contri·bution',
    };
    for (const text of [PAY, REMOVE, REMOVE_YES].flatMap((x) => x.split('|'))) {
      const out = hy5(text);
      expect(out.replace(/\u00ad/g, ''), text).toBe(text);
      expect(out.replace(/\u00ad/g, '·'), text).toBe(want[text] ?? text);
    }
    // the pay title (also its confirm button) and the remove title and button, nothing else
    expect(code).toContain("head=hy5(t('" + PAY + "'));");
    expect(code).toContain("return modal151(hy5(t('" + REMOVE + "')),");
    expect(code).toContain(
      "hy5(t('" + REMOVE_YES + "')),async()=>{const res=await save5(unlist5(r.id));"
    );
    expect(CODE2081.match(/\bhy5\(/g)).toHaveLength(3);
    // V20.9 (audit C3): the two pay dialog titles (CH-01, CH-03), the remove title and button, the linked record button
    expect(code.match(/\bhy5\(/g)).toHaveLength(5);
    expect(code.match(/hy5\(/g)).toHaveLength(6); // with the nav's one shy5( call
    expect(page).toContain('#dialog151 h2,#dialog151 button{hyphens:manual}');
  });

  it('should keep the plain word as the accessible name of every text that carries a soft hyphen', () => {
    // the nav buttons: named with the label as written, before shy5
    expect(code).toContain(
      ".replace('<button','<button id=\"nav22-'+s+'\" aria-label=\"'+esc(navNames[i])+'\"')"
    );
    // every dialog is named before it opens
    expect(code).toContain("ax5();pop151.showModal();pop151.querySelector('button').focus()");
    const el = (text: string) => {
      const attrs: Record<string, string> = {};
      return { textContent: text, attrs, setAttribute: (k: string, v: string) => (attrs[k] = v) };
    };
    const { hy5, ax5 } = dlg({ querySelectorAll: () => items });
    const items = [
      el(hy5('Einzahlung in Übungscredits bestätigen')),
      el(hy5('Zusammenfassung entfernen')),
      el('Abbrechen'),
    ];
    ax5();
    expect(items.map((i) => i.attrs['aria-label'])).toEqual([
      'Einzahlung in Übungscredits bestätigen',
      'Zusammenfassung entfernen',
      undefined,
    ]);
  });

  it('should wrap a nav label only at those points, never inside a word, and stack the icon if a piece still does not fit', () => {
    expect(page).toContain(
      '#nav.largeText .l5{white-space:normal;min-width:0;overflow-wrap:normal;word-break:normal;hyphens:manual}'
    );
    expect(page).toContain('#nav.largeText.stack5 button{flex-direction:column;gap:2px}');
    expect(page).not.toMatch(
      /#nav[^{]*\.l5[^{]*\{[^}]*(overflow-wrap:(break-word|anywhere)|hyphens:auto)/
    );
    // measured again only when the layout changes (audit 3: a stable stacked layout removed and re-added the class each time)
    expect(code).toContain(
      "k=[large,innerWidth,fs5,Math.round(cw5),...ws5.map(Math.round)].join('|');if(k!==clearance151.k5){clearance151.k5=k;const had=n.classList.contains('stack5');let need=false;if(large){if(had)n.classList.remove('stack5');need=[...n.querySelectorAll('button')].some(b=>b.scrollWidth>b.clientWidth+1)}n.classList.toggle('stack5',need)}"
    );
    expect(code).not.toContain("if(had)n.classList.remove('stack5');if(large&&");
  });

  it('should say an unknown linked save once: the live region only while the inline note is on screen, an alert anywhere else', () => {
    // audit 2: att5 alone meant "some attempt exists"; the note shows only on that attempt's run screen
    expect(code).toContain(
      "if(res==='unknown')return att5&&R.s==='chrun'&&R.run===att5.run?resay5(unknown5()):warn161(unknown5());"
    );
    expect(code).not.toContain('att5?say192(unknown5())');
  });

  it('should change the live region again when the same unknown result comes twice, so it is announced again', () => {
    // audit 4: the same text written twice into #say192 is no change at all
    const live = { textContent: '' };
    const resay = runInNewContext(
      '(' +
        (/resay5=(m=>say192\(\$\('say192'\)\.textContent===m\?m\+'\\u200b':m\)),/.exec(code)?.[1] ??
          'null') +
        ')',
      { say192: (m: string) => (live.textContent = m), $: () => live }
    ) as (m: string) => void;
    const seen: string[] = [];
    for (let i = 0; i < 3; i++) {
      resay("We couldn't confirm the change.");
      seen.push(live.textContent);
    }
    expect(seen.map((x) => x.replace(/\u200b/g, ''))).toEqual(
      Array(3).fill("We couldn't confirm the change.")
    );
    expect(seen[1]).not.toBe(seen[0]);
    expect(seen[2]).not.toBe(seen[1]);
  });
});

describe('P39 challenge family (step 16, V20.9)', () => {
  const sha = (text: string) => createHash('sha256').update(text).digest('hex');
  const code = program
    .split('\n')
    .filter((line) => line.length < 50_000)
    .join('\n');
  const between = (a: string, z: string) => {
    const i = code.indexOf(a);
    const j = code.indexOf(z, i);
    expect(i, a).toBeGreaterThan(-1);
    expect(j, z).toBeGreaterThan(i);
    return code.slice(i, j);
  };
  const fnText = (name: string) => {
    const i = code.indexOf(`function ${name}(`);
    expect(i, name).toBeGreaterThan(-1);
    return code.slice(i, code.indexOf('\n}\n', i) + 2);
  };
  const line = (re: RegExp) => re.exec(code)?.[0] ?? '';
  /** The V20.9 challenge core run outside the page: the real link helpers, pay5 and dayKey; a clock the test sets. */
  function core(o: { damaged?: string[]; now?: number; tick?: number } = {}) {
    const src = [
      line(/const hash193=s=>\{[^\n]*\};/),
      line(/const prefix7=\(g,i\)=>[^\n]*;/),
      line(/const whole7=g=>[^\n]*;/),
      fnText('link7'),
      line(/function pay5\(g,v,x,now\)\{[^\n]*\}/),
      fnText('reached18'),
      `var rec7={damaged:${JSON.stringify(o.damaged ?? [])}},generation="first",masked18=false,clock=${o.now ?? Date.UTC(2027, 0, 15, 12)};Date.now=()=>{const t=clock;clock+=${o.tick ?? 1};return t};`,
      'const dayKey=(d=new Date(Date.now()))=>d.getFullYear()*12+d.getMonth(),expired4=g=>!!g.expired,settlement4=g=>g.pending||g.position?null:g.p;',
      'const event18=' +
        (/\nevent18=(\(g,op,value=0,x(?:,at=Date\.now\(\))?\)=>\{[^\n]*\}),\n/.exec(code)?.[1] ??
          'null') +
        ';',
      between('// ---- V20.8 challenges: CH-01 fixed steps.', '// ---- V20.8 challenge screens.'),
    ].join('\n');
    const scope: Record<string, any> = {};
    runInNewContext(
      src +
        ';globalThis.API={vary6,win6,periods6,alloc6,end6d,last6g,day6,dN6,run5ok,ch5ok,elig5,view5,start5,mark5,fix5,close5,pay5b,pay6b,again5,check5,adjust5,finish5,rec6,drop6,review6,mark6,unlist5,runs5,why:()=>why5,setClock:t=>{clock=t},clock:()=>clock}',
      scope
    );
    return scope.API;
  }
  const goal = (o: object = {}) => ({
    id: 'g1',
    k: 2,
    p: 0,
    target: 100000,
    rev: 0,
    events: [{ op: 'create', value: 0, plan: null, at: 1, label: 'G' }],
    name: 'G',
    ...o,
  });
  const rng = (seed: number) => {
    let s = seed >>> 0;
    return () => (s = (Math.imul(s, 1103515245) + 12345) >>> 0) / 4294967296;
  };
  const ch3 = (o: object = {}) => ({
    id: 'r3',
    t: 'ch03',
    tv: 1,
    seq: 1,
    st: 'active',
    rev: 0,
    mode: 's',
    goal: null,
    cap: 100000,
    target: 100000,
    plans: [{ at: 10, from: '2027-01-15', to: '2027-12-31', r: 'm', same: 0, T: 100000 }],
    got: [],
    revs: [{ at: 10, target: 100000 }],
    at0: 10,
    ...o,
  });

  it('should undo to the released V20.8.1 byte for byte, changing only the named places', () => {
    expect(sha(V2081)).toBe(P39.v2081.program);
    expect(sha(PAGE2081.replace(PROGRAM, '/practice-v20/app.2eb85b1a0bfc2d21.js'))).toBe(
      P39.v2081.page
    );
    // the touch list (plan P39 §13): the core block, the screen block, build, pay5, masking, history selector (two), erase;
    // since the audit fixes (§25) also the page-wide accessible names after a draw and the review fold dropped on leaving
    expect(P39.program.map(([, was]) => was.trim().slice(0, 24))).toEqual([
      '// a run of this build (',
      'let ch5busy=false,draft5',
      'const build7=208,',
      'function pay5(g,v,x){if(',
      'let privateView=masked18',
      'const sel=as5(r.s)!==r.s',
      'if(id5(sel.run))r.run=se',
      "document.querySelectorAll('#app details')".slice(0, 24),
      "if(once5&&(R.s!=='chrun'",
      'mem7.clear();rt5(null);v',
    ]);
    expect(P39.page.map(([, was]) => was)).toEqual([
      '#dialog151 h2,#dialog151 button{hyphens:manual}',
    ]);
    expect(readFileSync(join(__dirname, 'practiceV20.p39.json'), 'utf8')).toBe(
      JSON.stringify(P39, null, 2) + '\n'
    );
  });

  it('should add no action to the closed list and carry build 209 without raising the newer-build marker', () => {
    const listed = (src: string) => {
      const start = src.lastIndexOf('// Buttons. The security policy');
      return [...src.slice(start).matchAll(/^ {4}(\w+): \(\.\.\.a\)/gm)].map((m) => m[1]);
    };
    expect(listed(V2091)).toEqual(listed(V2081));
    expect(CODE2091).toContain(
      "const build7=209,need7k=space+'need7',rec7k=space+'rec7',keys7=['ch1','rc1']"
    );
    expect(code).not.toMatch(/put\([^)]*,\s*'need'\)/);
    expect(CODE2091).not.toMatch(/'op1'|'pf1'/);
  });

  it('should keep the setup template, run ids and amounts out of browser history (the selector is memory only)', () => {
    const types = /types7=\{([^\n]*)\},\n needs7/.exec(code)?.[1] ?? '';
    for (const f of ['ty:', 'run:', 'm:', 'q:', 'purpose:'])
      expect(types.includes(`,${f}`) || types.startsWith(f), f).toBe(false);
    expect(code).toContain('...(T6.includes(r.ty)?{ty:r.ty}:{})');
    expect(code).toContain('if(T6.includes(sel.ty))r.ty=sel.ty}');
    // erase clears what this increment keeps in memory: drafts, the correction, Continue, the open review
    expect(code).toContain(
      "mem7.clear();rt5(null);vol5=[];draft5=null;att5=null;dr6={};once5=null;cont6.clear();rv6='';"
    );
  });

  it('should propose a varied CH-02 grid for every feasible input (plan P39 §6.1, §22 S1-a/b/c; independent oracle)', () => {
    const api = core();
    expect(api.vary6(50000, 3000).grid).toEqual([
      ...Array(5).fill(1000),
      ...Array(5).fill(1500),
      ...Array(5).fill(2000),
      ...Array(5).fill(2500),
      ...Array(5).fill(3000),
    ]);
    expect(api.vary6(50000, 50000).grid).toEqual([5000, 7500, 10000, 12500, 15000]); // no limit: one per level
    expect(api.vary6(50000, 10000001).err).toBe('max'); // above the 100,000-credit cap
    expect(api.vary6(2500, 3000, null, false).grid).toEqual([2500]); // replan: one square
    expect(api.vary6(50000, 3000, 24).grid).toHaveLength(24);
    // the bound is checked on the largest level actually used (3 steps use levels 2/6..4/6 of b): five levels, not the ramp
    expect(api.vary6(100000, 50000, 3).grid).toEqual([20000, 35000, 45000]);
    const ok = (g: number[], T: number, M: number, n: number | null, initial: boolean) =>
      Array.isArray(g) &&
      g.reduce((a, x) => a + x, 0) === T &&
      g.every((a) => Number.isSafeInteger(a) && a >= 1 && a <= M) &&
      g.length <= 100 &&
      (n == null || g.length === n) &&
      g.every((a, i) => !i || g[i - 1] <= a) &&
      (!initial || g.length < 2 || new Set(g).size >= 2);
    const r = rng(39003);
    let feasible = 0;
    for (let i = 0; i < 4000; i++) {
      const T = Math.round(Math.exp(Math.log(3) + r() * Math.log(1e7 / 3)));
      const M = Math.max(
        1,
        Math.round(
          Math.exp(
            Math.log(Math.max(1, T / 300)) +
              r() * (Math.log(T * 1.2) - Math.log(Math.max(1, T / 300)))
          )
        )
      );
      if (M > 1e7) continue;
      const Me = M >= T ? T - 1 : M;
      const feas =
        Me >= 2 &&
        Array.from({ length: 99 }, (_, k) => k + 2).some((n) => n + 1 <= T && T <= n * Me - 1);
      const a = api.vary6(T, M);
      if (feas) {
        feasible++;
        expect(ok(a.grid, T, Me, null, true), JSON.stringify([T, M, a.err])).toBe(true);
      } else expect(a.err, JSON.stringify([T, M])).toBeTruthy();
      const n = 2 + Math.floor(r() * 99);
      const g = api.vary6(T, M, n);
      if (Me >= 2 && n + 1 <= T && T <= n * Me - 1)
        expect(ok(g.grid, T, Me, n, true), JSON.stringify([T, M, n])).toBe(true);
      else expect(g.err, JSON.stringify([T, M, n])).toBeTruthy();
    }
    expect(feasible).toBeGreaterThan(3000);
  }, 180_000); // heavy property test: a generous explicit timeout, the iteration counts unchanged (audit A4/C4)

  it('should plan CH-03 periods on local calendar dates against a day-by-day oracle, and amounts exactly (§6.2, §6.3)', () => {
    const api = core();
    const pad = (n: number) => String(n).padStart(2, '0');
    const str = (d: Date) =>
      `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
    const last = (d: Date, r: string) => {
      if (r === 'w') return d.getUTCDay() === 0;
      const n = new Date(d);
      n.setUTCDate(n.getUTCDate() + 1);
      return n.getUTCMonth() !== d.getUTCMonth();
    };
    const oracle = (today: string, end: string, r: string, same: boolean) => {
      if (end < today) return 'past';
      const t = new Date(today + 'T00:00:00Z');
      const d = new Date(t);
      if ((last(t, r) || today === end) && !same) {
        if (today === end) return 'none';
        d.setUTCDate(d.getUTCDate() + 1);
      }
      const ps: string[][] = [];
      let cur: string[] | null = null;
      while (str(d) <= end) {
        if (!cur) cur = [str(d)];
        if (last(d, r) || str(d) === end) {
          cur.push(str(d));
          ps.push(cur);
          cur = null;
          if (ps.length > 100) return 'many';
        }
        d.setUTCDate(d.getUTCDate() + 1);
      }
      return ps.length ? JSON.stringify(ps) : 'none';
    };
    let cases = 0;
    for (let t = Date.UTC(2027, 0, 1); t <= Date.UTC(2028, 11, 31); t += 864e5 * 3) {
      const today = str(new Date(t));
      for (const off of [0, 1, 6, 7, 29, 30, 31, 59, 365, 366, 700, 731, 800])
        for (const r of ['m', 'w'])
          for (const same of [false, true]) {
            const end = str(new Date(t + off * 864e5));
            const w = api.win6(today, end, r, same);
            expect(w.err ?? JSON.stringify(w.periods), `${today} ${end} ${r} ${same}`).toBe(
              oracle(today, end, r, same)
            );
            if (!w.err)
              expect(JSON.stringify(api.periods6(w.from, end, r))).toBe(JSON.stringify(w.periods));
            cases++;
          }
    }
    expect(cases).toBeGreaterThan(10000);
    // #463 §5's exact examples
    expect(api.alloc6(100000, 12).list).toEqual([...Array(11).fill(8333), 8337]);
    expect(api.alloc6(1000000, 12).list).toEqual([...Array(11).fill(83333), 83337]);
    expect(api.alloc6(2000000, 12).list).toEqual([...Array(11).fill(166667), 166663]);
    expect(api.alloc6(60000, 12).list).toEqual(Array(12).fill(5000));
    expect(api.alloc6(100000, 52).list).toEqual([...Array(51).fill(1923), 1927]);
    // §22 S1-d: never a period of 0.00; the spread when the last would be <= 0
    expect(api.alloc6(1, 3).err).toBe('small');
    expect(api.alloc6(150, 100).list.every((a: number) => a >= 1)).toBe(true);
    for (let T = 1; T <= 400; T++)
      for (let n = 1; n <= 100; n++) {
        const a = api.alloc6(T, n);
        if (T < n) expect(a.err).toBe('small');
        else
          expect(
            a.list.length === n &&
              a.list.reduce((s: number, x: number) => s + x, 0) === T &&
              a.list.every((x: number) => x >= 1)
          ).toBe(true);
      }
    // the default end and a goal's last day
    expect(api.end6d('2026-12-30')).toBe('2027-12-31');
    expect(api.end6d('2027-09-30')).toBe('2027-12-31');
    expect(api.end6d('2027-10-01')).toBe('2028-12-31');
    expect(api.last6g({ n: 3 })).toBe('2027-03-31');
    expect(api.last6g({ n: 14 })).toBe('2028-02-29');
    expect(api.last6g({})).toBe(null);
  }, 180_000); // heavy property test: a generous explicit timeout, the iteration counts unchanged (audit A4/C4)

  it('should check every type strictly, keep newer entries, and count corrections per type (§5)', () => {
    const api = core();
    const made = { id: 'made', ch01: 0, ch02: 1, ch03: 1, ch04: 1 };
    const c2 = {
      id: 'r2',
      t: 'ch02',
      tv: 1,
      seq: 1,
      st: 'active',
      rev: 0,
      mode: 's',
      goal: null,
      cap: 4500,
      target: 4500,
      max: 3000,
      grid: [
        { a: 1500, d: 0 },
        { a: 3000, d: 1, at: 5 },
      ],
      revs: [{ at: 1, target: 4500 }],
      at0: 1,
    };
    const c4 = {
      id: 'r4',
      t: 'ch04',
      tv: 1,
      seq: 1,
      st: 'completed',
      rev: 4,
      mode: 's',
      goal: null,
      p: [1, 2, 2, 1],
      at0: 1,
      at1: 9,
    };
    const good = [made, c2, ch3(), c4, { id: 'n9', t: 'ch02', tv: 2, seq: 9, anything: 1 }];
    expect(api.ch5ok(good)).toBe(true);
    const bad: [string, (d: any[]) => void][] = [
      ['made without ch01', (d) => delete d[0].ch01],
      ['ch02 square above its max', (d) => (d[1].grid[0].a = 3001)],
      [
        'two unfinished CH-04',
        (d) => {
          const { at1: _gone, ...open } = c4;
          d.push(
            { ...open, id: 'r5', seq: 2, st: 'active', p: [1, 0, 0, 0] },
            { ...open, id: 'r6', seq: 3, st: 'paused', p: [0, 0, 0, 0] }
          );
          d[0].ch04 = 3;
        },
      ],
      ['a CH-03 date that does not exist', (d) => (d[2].plans[0].to = '2027-02-30')],
      ['a short date', (d) => (d[2].plans[0].from = '2027-1-5')],
      [
        '101 plans',
        (d) =>
          (d[2].plans = Array.from({ length: 101 }, (_, i) => ({ ...d[2].plans[0], at: 10 + i }))),
      ],
      [
        'an entry on a plan time',
        (d) => (d[2].got = [{ e: 'e1', a: 5, at: 10, day: '2027-01-15' }]),
      ],
      [
        'entries not later than each other',
        (d) =>
          (d[2].got = [
            { e: 'e1', a: 5, at: 20, day: '2027-01-15' },
            { e: 'e2', a: 5, at: 20, day: '2027-01-15' },
          ]),
      ],
      [
        '201 entries',
        (d) =>
          (d[2].got = Array.from({ length: 201 }, (_, i) => ({
            e: 'e' + i,
            a: 1,
            at: 20 + i,
            day: '2027-01-15',
          }))),
      ],
      [
        'entries above the target',
        (d) => (d[2].got = [{ e: 'e1', a: 100001, at: 20, day: '2027-01-15' }]),
      ],
      ['CH-04 completed with a prompt open', (d) => (d[3].p = [1, 0, 2, 1])],
      ['seq above the count', (d) => (d[0].ch03 = 0)],
      [
        'the same x on two types',
        (d) => {
          d[1].mode = 'l';
          d[1].goal = 'g1';
          d[1].grid[1].x = 'x1';
          d[2].mode = 'l';
          d[2].goal = 'g2';
          d[2].got = [{ e: 'e1', a: 5, at: 20, day: '2027-01-15', x: 'x1' }];
        },
      ],
    ];
    for (const [name, harm] of bad) {
      const d = JSON.parse(JSON.stringify(good));
      harm(d);
      expect(api.ch5ok(d), name).toBe(false);
    }
    // the known type at an unknown version: kept untouched by a write, never edited
    const out = api.start5({ id: 'r6', t: 'ch01', mode: 's', target: 300, step: 100 })([], {
      ch1: JSON.parse(JSON.stringify(good)),
    });
    expect(out.changes.ch1.find((r: any) => r.id === 'n9')).toEqual(good[4]);
    expect(out.changes.ch1[0]).toEqual({ id: 'made', ch01: 1, ch02: 1, ch03: 1, ch04: 1 });
    expect(api.mark6('n9', 0, 0, 1)([], { ch1: good })).toBe(null);
    // the count keeps keys a later build may add, and ch01 is always written
    const first = api.start5({ id: 'r7', t: 'ch04', mode: 's' })([], {
      ch1: [{ id: 'made', ch01: 0, zz: 7 }],
    });
    expect(first.changes.ch1[0]).toEqual({ id: 'made', ch01: 0, zz: 7, ch04: 1 });
    const fresh = api.start5({ id: 'r8', t: 'ch02', mode: 's', target: 500, max: 30 })([], {
      ch1: [],
    });
    expect(fresh.changes.ch1[0]).toEqual({ id: 'made', ch01: 0, ch02: 1 });
  });

  it("should keep one unfinished run per type and one linked run per goal; an older build's second link waits (§5.5)", () => {
    const api = core();
    const g = goal();
    const s1 = api.start5({ id: 'a', t: 'ch02', mode: 'l', goal: 'g1', target: 500, max: 30 })(
      [g],
      { ch1: [] }
    );
    const d1 = s1.changes.ch1;
    expect(
      api.start5({ id: 'b', t: 'ch02', mode: 's', target: 500, max: 30 })([g], { ch1: d1 })
    ).toBe(null);
    expect(api.why()).toBe('exists');
    expect(
      api.start5({
        id: 'c',
        t: 'ch03',
        mode: 'l',
        goal: 'g1',
        target: 500,
        end: '2027-06-30',
        r: 'm',
        same: false,
      })([g], { ch1: d1 })
    ).toBe(null);
    expect(api.why()).toBe('goal'); // taken by the CH-02 link, across types
    expect(api.elig5(g, d1)).toBe('taken');
    // a linked CH-03 ends no later than the goal's last month, and never today
    const dated = goal({ id: 'g2', n: 3 });
    expect(
      api.start5({
        id: 'd',
        t: 'ch03',
        mode: 'l',
        goal: 'g2',
        target: 500,
        end: '2027-04-30',
        r: 'm',
        same: false,
      })([dated], { ch1: [] })
    ).toBe(null);
    expect(api.why()).toBe('date');
    expect(
      api.start5({
        id: 'd',
        t: 'ch03',
        mode: 'l',
        goal: 'g2',
        target: 500,
        end: '2027-03-31',
        r: 'm',
        same: false,
      })([dated], { ch1: [] })
    ).toBeTruthy();
    // a rolled-back V20.8 added a CH-01 link on the same goal, later: only the later run is blocked
    const later = {
      id: 'z',
      t: 'ch01',
      tv: 1,
      seq: 1,
      st: 'active',
      rev: 0,
      mode: 'l',
      goal: 'g1',
      cap: 300,
      target: 300,
      step: 100,
      grid: [
        { a: 100, d: 0 },
        { a: 100, d: 0 },
        { a: 100, d: 0 },
      ],
      revs: [{ at: 1, target: 300 }],
      at0: d1[1].at0 + 50,
    };
    const d2 = [{ ...d1[0], ch01: 1 }, d1[1], later];
    expect(api.ch5ok(d2)).toBe(true); // never damaged
    expect(api.view5(later, [g], [], 'durable', d2).block).toBe('taken');
    expect(api.view5(d2[1], [g], [], 'durable', d2).block).toBe('');
    // every call site passes the run list (sabotage P33: a missing d hides the tie-break)
    const calls = [...code.matchAll(/\bview5\(([^()]*(?:\([^()]*\)[^()]*)*)\)/g)]
      .map((m) => m[1])
      .filter((a) => !a.startsWith('r,goals,rc,status'));
    expect(calls.length).toBeGreaterThan(5);
    for (const a of calls) expect(a.split(',').length, a).toBeGreaterThanOrEqual(5);
    expect(code).not.toMatch(/elig5\(g,null/);
  });

  it('should pay a CH-03 amount once: one pay event with x, one receipt, one entry, the commit day (§7; §20 I7 b, c)', () => {
    // the builder's one read lands on 23:59:59.999 (view5 reads once before it); a second read would fall on 1 February
    const api = core({ now: new Date(2027, 0, 31, 23, 59, 59, 998).getTime() });
    const g = goal({ rev: 3 });
    const run = ch3({
      mode: 'l',
      goal: 'g1',
      cap: 50000,
      target: 50000,
      revs: [{ at: 10, target: 50000 }],
    });
    const d = [{ id: 'made', ch01: 0, ch03: 1 }, run];
    const at = {
      kind: '3',
      x: 'x1',
      e: 'e1',
      run: 'r3',
      runRev: 0,
      goal: 'g1',
      goalRev: 3,
      a: 2000,
      gen: 'first',
    };
    const fresh = () => [JSON.parse(JSON.stringify(g))];
    const out = api.pay6b(at)(fresh(), { ch1: d, rc1: [] });
    const goals = JSON.parse(out.raw);
    expect(goals[0].events.filter((e: any) => e.x)).toEqual([
      expect.objectContaining({ op: 'pay', value: 2000, x: 'x1' }),
    ]);
    expect(out.changes.rc1).toEqual([
      expect.objectContaining({ goal: 'g1', x: 'x1', run: 'r3', state: 'pending', rev: 4 }),
    ]);
    const entry = out.changes.ch1[1].got[0];
    expect(entry).toMatchObject({ e: 'e1', a: 2000, x: 'x1' });
    // one clock read: the entry's day and the monthly accounting are the same moment
    expect(entry.day).toBe('2027-01-31');
    expect(goals[0].paid).toBe(2027 * 12 + 0);
    // more than what is left, the room or the free credits: refused
    expect(api.pay6b({ ...at, x: 'x2', e: 'e2', a: 50001 })(fresh(), { ch1: d, rc1: [] })).toBe(
      null
    );
    expect(api.why()).toBe('credits');
    expect(
      api.pay6b({ ...at, x: 'x3', e: 'e3', a: 50000 })(fresh(), { ch1: d, rc1: [] })
    ).toBeTruthy();
    // retry after unknown: x on both sides = saved; on one side only = never pays
    expect(api.again5(at)(goals, { ch1: out.changes.ch1, rc1: out.changes.rc1 })).toBe(null);
    expect(api.why()).toBe('done');
    expect(api.again5(at)(goals, { ch1: out.changes.ch1, rc1: [] })).toBe(null);
    expect(api.why()).toBe('odd');
    // "Check this entry" refuses an x paid with another amount (§20 I7 b) and accepts the same amount
    const g2 = JSON.parse(JSON.stringify(goals));
    g2[0].rev++;
    expect(api.check5('r3')(g2, { ch1: out.changes.ch1, rc1: out.changes.rc1 })).toBeTruthy();
    const g3 = JSON.parse(JSON.stringify(g2));
    g3[0].events.find((e: any) => e.x === 'x1').value = 1999;
    expect(api.check5('r3')(g3, { ch1: out.changes.ch1, rc1: out.changes.rc1 })).toBe(null);
  });

  it('should record and remove standalone CH-03 entries, replan from what is left, and cap the plans at 100 (§8, §22 S1-e)', () => {
    const api = core();
    let d: any[] = [
      { id: 'made', ch01: 0, ch03: 1 },
      ch3({
        target: 3000,
        cap: 3000,
        revs: [{ at: 10, target: 3000 }],
        plans: [{ at: 10, from: '2027-01-15', to: '2027-03-31', r: 'm', same: 0, T: 3000 }],
      }),
    ];
    const step = (b: any) => {
      const o = b([], { ch1: d });
      expect(o, api.why()).toBeTruthy();
      d = o.changes.ch1;
      return d[1];
    };
    step(api.rec6('r3', 0, 'e1', 1000));
    expect(api.rec6('r3', 1, 'e2', 2001)([], { ch1: d })).toBe(null);
    expect(api.why()).toBe('more');
    step(api.drop6('r3', 1, 'e1', null));
    expect(d[1].got).toEqual([]);
    const r = step(api.review6('r3', 2, { R2: 2500, end: '2027-06-30', r: 'w', same: false }));
    expect(r.target).toBe(2500);
    expect(r.plans[1].at).toBeGreaterThan(r.plans[0].at);
    const done = step(api.rec6('r3', 3, 'e3', 2500));
    expect(done.st).toBe('completed');
    // the completing entry can be removed only with that action's one-time permission, and only while no later CH-03 exists
    expect(api.drop6('r3', 4, 'e3', null)([], { ch1: d })).toBe(null);
    expect(
      api.drop6('r3', 4, 'e3', { run: 'r3', rev: 4, e: 'e3', gen: 'first' })([], { ch1: d })
    ).toBeTruthy();
    expect(
      api.drop6('r3', 4, 'e3', { run: 'r3', rev: 4, e: 'e3', gen: 'first' })([], {
        ch1: [{ ...d[0], ch03: 2 }, d[1]],
      })
    ).toBe(null);
    // 100 plans: refused with a reason
    let big: any[] = [{ id: 'made', ch01: 0, ch03: 1 }, ch3()];
    for (let i = 0; i < 99; i++)
      big = api.review6('r3', i, { R2: 90000, end: '2027-12-31', r: 'm', same: false })([], {
        ch1: big,
      }).changes.ch1;
    expect(big[1].plans).toHaveLength(100);
    expect(
      api.review6('r3', 99, { R2: 90000, end: '2027-12-31', r: 'm', same: false })([], { ch1: big })
    ).toBe(null);
    expect(api.why()).toBe('revs');
  });

  it('should complete CH-04 when all four prompts have an answer, honest at 0 explored, with no goal write (§3, §8)', () => {
    const api = core();
    let d: any[] = [{ id: 'made', ch01: 0 }];
    d = api.start5({ id: 'r4', t: 'ch04', mode: 's' })([], { ch1: d }).changes.ch1;
    for (let i = 0; i < 4; i++) {
      const o = api.mark6('r4', i, i, 2)([], { ch1: d });
      expect(o.raw).toBeUndefined();
      expect(o.changes.rc1).toBeUndefined();
      d = o.changes.ch1;
    }
    expect(d[1]).toMatchObject({ st: 'completed', p: [2, 2, 2, 2] });
    expect(api.mark6('r4', 4, 0, 1)([], { ch1: d })).toBe(null);
    expect(api.start5({ id: 'x', t: 'ch04', mode: 'l', goal: 'g1' })([goal()], { ch1: [] })).toBe(
      null
    );
  });

  it('should replace only pending CH-02 squares, within its maximum, and allow one residual square (§3, §6.1)', () => {
    const api = core();
    const r = {
      id: 'r2',
      t: 'ch02',
      tv: 1,
      seq: 1,
      st: 'active',
      rev: 0,
      mode: 's',
      goal: null,
      cap: 50000,
      target: 50000,
      max: 3000,
      grid: api.vary6(50000, 3000).grid.map((a: number, i: number) => ({
        a,
        d: i === 24 ? 1 : 0,
        ...(i === 24 ? { at: 5 } : {}),
      })),
      revs: [{ at: 1, target: 50000 }],
      at0: 1,
    };
    const out = api.adjust5('r2', 0, 2500)([], { ch1: [{ id: 'made', ch01: 0, ch02: 1 }, r] });
    const g = out.changes.ch1[1].grid;
    expect(g[0]).toEqual({ a: 3000, d: 1, at: 5 });
    expect(g.slice(1)).toEqual([{ a: 2500, d: 0 }]);
    expect(out.changes.ch1[1].target).toBe(5500);
  });

  it('should say the "four challenges" line only when all four run, and give CH-04 its masking exception (§10, §12)', () => {
    expect(fnText('chHome5')).toMatch(
      /\(free\.length\?[\s\S]*:note\(t\('Você já começou os quatro desafios/
    );
    expect(CODE2091).toContain("['chset','chrun','chsum'].includes(R.s)&&!four5())");
    expect(code).toContain("['chset','chrun','chsum'].includes(R.s)&&!four5()||R.s==='opps'");
    expect(code).toContain(
      "const four5=()=>R.s==='chset'?R.ty==='ch04':['chrun','chsum'].includes(R.s)&&runOf5(R.run)?.t==='ch04';"
    );
  });

  it('should take CH-04 prompts word for word from the approved PDF editions', () => {
    for (const s of [
      'Shall we look at the money coming in and going out? Think about one everyday expense. What did you notice?',
      'Vamos olhar um pouquinho para o dinheiro que entra e sai? Pense em um gasto do dia a dia. O que você percebeu?',
      '¿Miramos un poquito el dinero que entra y sale? Piensa en un gasto del día a día. ¿Qué has notado?',
      'Schauen wir ein bisschen darauf, welches Geld reinkommt und rausgeht? Denk an eine alltägliche Ausgabe. Was fällt dir auf?',
      'What worked for you? What would you like to keep doing, change or leave for another time?',
      'Rever|Reflect|Revisar|Zurückblicken',
      'Olhar|Look|Observar|Hinschauen',
    ])
      expect(code).toContain(s);
  });

  it('audit C1 · should keep CH-04 prompts 2 and 3 word for word in all four languages', () => {
    for (const s of [
      "['Escolher|Choose|Elegir|Auswählen','Tem alguma coisa que você poderia fazer um pouco diferente? Escolha uma pequena mudança que faça sentido, sem abrir mão do necessário.|Is there something you could do a little differently? Choose one small change that makes sense, without giving up the essentials.|¿Hay algo que podrías hacer de forma un poco distinta? Elige un pequeño cambio que tenga sentido, sin renunciar a lo necesario.|Könntest du etwas ein bisschen anders machen? Wähle eine kleine, sinnvolle Veränderung, ohne auf das Nötige zu verzichten.']",
      "['Experimentar|Try|Probar|Ausprobieren','Se sobrar um pouquinho, quer tentar guardar? Se não sobrar, pode só observar. O que você experimentou?|If you have a little left, would you like to try saving it? If not, just observe. What did you try?|Si te sobra un poquito, ¿quieres intentar guardarlo? Si no sobra nada, basta con observar. ¿Qué probaste?|Wenn ein bisschen übrig bleibt, möchtest du versuchen, es zu sparen? Wenn nicht, kannst du einfach beobachten. Was hast du ausprobiert?']",
    ])
      expect(code).toContain(s);
  });

  it("audit C1 · should carry no funding incentive in ANY four-locale literal of the challenge screens (arrays and t((c?a:b)) included; CI-N2's own patterns)", () => {
    const ts = readFileSync(join(__dirname, 'ciN2NoFundingIncentive.test.ts'), 'utf8');
    const block = ts
      .slice(ts.indexOf('const YOU_EARNED'), ts.indexOf('const RULES'))
      .replace(/const CATALOGUE[\s\S]*?\}\)\);/, '')
      .replace(/: ReadonlyArray<[^=]*=/, ' =');
    const mod = runInNewContext(`${block};({YOU_EARNED,INCENTIVE_FRAMING})`, {}) as {
      YOU_EARNED: RegExp;
      INCENTIVE_FRAMING: [string, RegExp, string][];
    };
    const pats = [
      ['earned', mod.YOU_EARNED] as const,
      ...mod.INCENTIVE_FRAMING.map(([n, rx]) => [n, rx] as const),
    ];
    // the challenge family: the V20.8 screens to the end of ch5 (catalogue product names stay out)
    const part = (c: string) =>
      c.slice(c.indexOf('// ---- V20.8 challenge screens'), c.indexOf('// ---- browser history'));
    const literals = (c: string) => [
      ...new Set(
        [...part(c).matchAll(/'((?:[^'\\\n]|\\.)*)'/g)]
          .map((m) => m[1])
          .filter((x) => x.split('|').length === 4 && /[a-z]{3}/i.test(x))
      ),
    ];
    const scan = (list: string[]) =>
      list.flatMap((x) =>
        pats
          .filter(([, rx]) => new RegExp(rx.source, 'i').test(x))
          .map(([n]) => `${n}: ${x.slice(0, 90)}`)
      );
    const lits = literals(code);
    expect(lits.length).toBeGreaterThan(150);
    // the sentences the t('a|b|c|d') scan above cannot see are in: array prompts, t((cond?..:..)) lines
    for (const en of [
      'If you have a little left, would you like to try saving it?',
      'periods of {a} or {b}',
    ])
      expect(
        lits.some((x) => x.includes(en)),
        en
      ).toBe(true);
    expect(scan(lits)).toEqual([]);
    // both ways: an incentive planted in a CH-04 prompt (an array literal) is caught
    const planted = code.replace(
      'If you have a little left, would you like to try saving it?',
      'You earned a bonus! Keep your streak going, save it now?'
    );
    expect(planted).not.toBe(code);
    expect(scan(literals(planted)).map((h) => h.split(':')[0])).toEqual(
      expect.arrayContaining([
        'earned',
        'reward / bonus / prize framing',
        'streak / multiplier framing',
      ])
    );
  });

  it('audit · should name every control drawn with a soft hyphen with its plain words, on the page as in the dialog', () => {
    expect(code).toContain(
      "ax5=()=>{for(const e of document.querySelectorAll('#dialog151 h2,#dialog151 button,#app button,#app summary'))if(e.textContent.includes('\\u00ad'))e.setAttribute('aria-label',e.textContent.replace(/\\u00ad/g,''))};"
    );
    expect(code).toContain(
      "document.querySelectorAll('#app details').forEach(d=>{if(keep.includes(fold22(d)))d.open=true})\n ax5()\n"
    );
    expect(CODE2081).not.toContain('#app button,#app summary');
  });

  // P39-L1 (Dot, docs #515): a linked pay across local midnight dated the goal's history event on the next day
  it('P39-L1 · step 17 (V20.9.1) undoes to the released V20.9 byte for byte, changing only the named places', () => {
    expect(sha(V209)).toBe(P391.v209.program);
    expect(sha(PAGE209.replace(PROGRAM, '/practice-v20/app.72035f294712ae56.js'))).toBe(
      P391.v209.page
    );
    expect(P391.page).toEqual([]);
    expect(P391.program.map(([, was]) => was.trim().slice(0, 24))).toEqual([
      'event18=(g,op,value=0,x)',
      "g.paid=k;event18(g,'pay'",
      'function reached18(g){\n ',
      'const end5=(r,rc,how)=>{',
      'pay5(g,q.a,at.x);reached',
      'const now=stamp5(),t=at6',
      'r.got.push({e:at.e,a:at.',
    ]);
    expect(readFileSync(join(__dirname, 'practiceV20.p391.json'), 'utf8')).toBe(
      JSON.stringify(P391, null, 2) + '\n'
    );
    // ordinary goal pays and every other goal event still read the clock themselves
    expect(code).toContain(" else if(op==='pay'){");
    expect(code.match(/\bpay5\(g,v\)\n/g)).toHaveLength(1);
    expect(code.match(/event18\(g,op,v\)/g)?.length).toBeGreaterThan(2);
  });

  it("P39-L1 · a linked CH-01, CH-02 and CH-03 pay that fills its goal and completes its run reads the clock once: pay event = goal reached = entry or square = month = the run's end, across local midnight (Berlin, Sao Paulo)", () => {
    const TZ0 = process.env.TZ;
    try {
      for (const tz of ['Europe/Berlin', 'America/Sao_Paulo']) {
        process.env.TZ = tz;
        const midnight = new Date(2027, 1, 1, 0, 0, 0, 0).getTime();
        const noon = new Date(2027, 0, 31, 12).getTime();
        const local = (ms: number) => {
          const d = new Date(ms);
          return [d.getFullYear() * 12 + d.getMonth(), d.toDateString()];
        };
        let inside = 0;
        // the clock moves 1 minute on every read; the last pay starts 0–12 minutes before midnight, so in some starts its
        // moment is the last minute of 31 January (counted below)
        for (let k = 0; k <= 12; k++) {
          for (const ty of ['ch01', 'ch02', 'ch03'] as const) {
            const api = core({ now: noon, tick: 60_000 });
            let goals: any[];
            let d: any[];
            let rc: any[] = [];
            let at: any;
            if (ty === 'ch03') {
              // the goal is exactly this pay away from its target; the pay also completes the run
              goals = [goal({ p: 90000, target: 100000, rev: 2 })];
              d = [
                { id: 'made', ch01: 0, ch03: 1 },
                ch3({
                  mode: 'l',
                  goal: 'g1',
                  cap: 10000,
                  target: 10000,
                  revs: [{ at: 10, target: 10000 }],
                }),
              ];
              at = {
                kind: '3',
                x: 'xF',
                e: 'e1',
                run: 'r3',
                runRev: 0,
                goal: 'g1',
                goalRev: 2,
                a: 10000,
                gen: 'first',
              };
            } else {
              const dr =
                ty === 'ch01'
                  ? { id: 'r1', t: 'ch01', mode: 'l', goal: 'g1', target: 100, step: 100 }
                  : { id: 'r1', t: 'ch02', mode: 'l', goal: 'g1', target: 100, max: 60 };
              goals = [goal({ p: 0, target: 100000, rev: 2 })];
              const s0 = api.start5(dr)(goals, { ch1: [] });
              expect(s0, `${tz} ${ty} start`).toBeTruthy();
              d = s0.changes.ch1;
              if (s0.raw) goals = JSON.parse(s0.raw);
              let r = d.find((x: any) => x.id === 'r1');
              // the goal is exactly the run's total away from its target: the run's last square fills it
              goals[0].p = goals[0].target - r.target;
              // every other square first (CH-02 has several); square 0 is the pay under test
              for (let i = 1; i < r.grid.length; i++) {
                const o = api.pay5b({
                  kind: '1',
                  x: `x${i}`,
                  run: 'r1',
                  runRev: r.rev,
                  goal: 'g1',
                  goalRev: goals[0].rev,
                  i,
                  a: r.grid[i].a,
                  gen: 'first',
                })(goals, { ch1: d, rc1: rc });
                expect(o, `${tz} ${ty} square ${i} ${api.why()}`).toBeTruthy();
                goals = JSON.parse(o.raw);
                d = o.changes.ch1;
                rc = o.changes.rc1;
                r = d.find((x: any) => x.id === 'r1');
              }
              at = {
                kind: '1',
                x: 'xF',
                run: 'r1',
                runRev: r.rev,
                goal: 'g1',
                goalRev: goals[0].rev,
                i: 0,
                a: r.grid[0].a,
                gen: 'first',
              };
            }
            api.setClock(midnight - k * 60_000);
            const out = (ty === 'ch03' ? api.pay6b(at) : api.pay5b(at))(goals, { ch1: d, rc1: rc });
            expect(out, `${tz} ${ty} k=${k} ${api.why()}`).toBeTruthy();
            const g = JSON.parse(out.raw)[0];
            const pay = g.events.filter((e: any) => e.op === 'pay' && e.x === 'xF');
            expect(pay, `${tz} ${ty}`).toHaveLength(1);
            const P = pay[0];
            const [payMonth, payDay] = local(P.at);
            // the pay's moment is the last minute before midnight: any later read in the same pay is on the next day
            if (P.at < midnight && midnight - P.at <= 60_000) inside++;
            const run = out.changes.ch1.find((x: any) => x.id === (ty === 'ch03' ? 'r3' : 'r1'));
            const entryAt = ty === 'ch03' ? run.got[0].at : run.grid[0].at;
            const entryDay = ty === 'ch03' ? run.got[0].day : api.day6(entryAt);
            // the goal is filled by this pay: one "goal reached", at the pay's moment
            expect(g.p, `${tz} ${ty} filled`).toBe(g.target);
            const reached = g.events.filter((e: any) => e.op === 'reached');
            expect(
              reached.map((e: any) => e.at),
              `${tz} ${ty} k=${k} goal reached`
            ).toEqual([P.at]);
            // the run is completed by this pay: its end is the pay's moment (the summary's "Ended" day)
            expect([run.st, run.at1], `${tz} ${ty} k=${k} the run's end`).toEqual([
              'completed',
              P.at,
            ]);
            expect([api.day6(P.at), payMonth], `${tz} ${ty} k=${k}`).toEqual([entryDay, g.paid]);
            if (ty !== 'ch03')
              expect(entryAt, `${tz} ${ty} k=${k}: the square's time is the pay's`).toBe(P.at);
            // the receipt as before: one for this pay, closed with the run it completes
            expect(out.changes.rc1.filter((c: any) => c.x === 'xF')).toEqual([
              expect.objectContaining({
                goal: 'g1',
                x: 'xF',
                state: 'closed',
                rev: g.rev,
                h: expect.any(String),
              }),
            ]);
          }
        }
        // in some starts a second read would have crossed midnight (the checks above are not vacuous)
        expect(inside, tz).toBeGreaterThan(0);
      }
    } finally {
      process.env.TZ = TZ0;
    }
  });

  it('P39-L1 · a run that ends any other way still reads the clock itself (end5 without a moment)', () => {
    const src = /\nconst end5=(\(r,rc,how(?:,now=stamp5\(\))?\)=>\{[^\n]*\});\n/.exec(code)?.[1];
    expect(src).toBeTruthy();
    const out = runInNewContext(
      `let c=5;const stamp5=()=>c++;const end5=${src};const a={id:'r'},b={id:'r'},rc=[{run:'r',state:'pending'}];end5(a,rc,'closed');end5(b,[],'completed',99);[a,b,rc]`,
      {}
    ) as any[];
    expect(out).toEqual([
      { id: 'r', st: 'closed', at1: 5 },
      { id: 'r', st: 'completed', at1: 99 },
      [{ run: 'r', state: 'closed' }],
    ]);
    // the only callers that pass a moment are the two linked pays
    expect(code.match(/end5\(r,rc,'completed',now\)/g)).toHaveLength(2);
  });

  it('P39-L1 · an ordinary goal event still reads the clock itself (event18 without a moment)', () => {
    const ev = runInNewContext(
      `let c=5;Date.now=()=>c++;const event18=${/\nevent18=(\(g,op,value=0,x(?:,at=Date\.now\(\))?\)=>\{[^\n]*\}),\n/.exec(code)?.[1]};const g={name:'G'};event18(g,'pay',7);event18(g,'pay',8,'x',99);g.events`,
      {}
    ) as any[];
    expect(ev).toEqual([
      { op: 'pay', value: 7, plan: null, at: 5, label: 'G' },
      { op: 'pay', value: 8, plan: null, at: 99, label: 'G', x: 'x' },
    ]);
  });
});
