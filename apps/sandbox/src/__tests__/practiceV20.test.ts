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
