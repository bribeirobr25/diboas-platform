import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';
import { describe, expect, it } from 'vitest';

/**
 * V23.1 (step 23, plan P44 v3), a fix-forward on V23 for Dot's #629 findings. Build stays 213.
 * F-LA-01: the catalogue search wrote an IDENTICAL history entry on every keystroke (the query lives in the memory copy;
 * wire7 drops it). WebKit refuses more than 100 writes in 10 s and the throw left the list stale. replace7 now skips a
 * write whose state equals the entry's; a genuinely different state is still written, and a refusal of it still throws.
 * F-V23-03: "not saved" after an unknown new save that another tab deleted went only to the hidden #say192; it is now
 * shown in the visible #o10-m without moving focus. The browser behaviour is in e2e/practice-v231.spec.ts.
 */
const DIR = join(__dirname, '../../public/practice-v20');
const APP = readdirSync(DIR).find((f) => /^app\.[0-9a-f]{16}\.js$/.test(f)) ?? '';
const program = readFileSync(join(DIR, APP), 'utf8');
const page = readFileSync(join(DIR, 'index.html'), 'utf8');
const V231 = JSON.parse(readFileSync(join(__dirname, 'practiceV20.v231.json'), 'utf8')) as {
  v23: { program: string; page: string };
  page: [string, string][];
  program: [string, string][];
};
const sha = (t: string) => createHash('sha256').update(t).digest('hex');
const undo = (text: string, pairs: [string, string][]) =>
  pairs.reduce((p, [now, was]) => {
    expect(p.split(now).length - 1, was.slice(0, 60)).toBe(1);
    return p.replace(now, () => was);
  }, text);
const V23_PROGRAM = undo(program, V231.program);

/** replace7 of a program, run outside the page against a stub history (the browser's refusal can be switched on). */
function harness(code: string) {
  const start = code.indexOf('const push7=');
  const end = code.indexOf('};', start) + 2;
  const decl = code.slice(start, end);
  const h = {
    writes: 0,
    mem: 0,
    refuse: false,
    state: null as unknown,
  };
  const ctx = vm.createContext({
    key7: () => 'k1',
    mem7put: () => {
      h.mem++;
    },
    // like the page's: typed fields only, the query is not one of them
    wire7: (r: { s: string; k7: string }) => ({ s: r.s, k7: r.k7 }),
    history: {
      get state() {
        return h.state;
      },
      replaceState(st: unknown) {
        if (h.refuse)
          throw Object.assign(
            new Error('Attempt to use history.replaceState() more than 100 times per 10 seconds'),
            { name: 'SecurityError' }
          );
        h.writes++;
        h.state = JSON.parse(JSON.stringify(st));
      },
      pushState() {},
    },
  });
  vm.runInContext(decl + '\nglobalThis.replace7=replace7;', ctx);
  return { h, replace7: (ctx as unknown as { replace7: (r: object) => void }).replace7 };
}

describe('V23.1 (step 23) on V23', () => {
  it('step 23 undoes to the released V23 byte for byte (program and page); build stays 213', () => {
    expect(sha(V23_PROGRAM)).toBe(V231.v23.program);
    expect(
      sha(
        undo(page, V231.page).replace(
          `/practice-v20/${APP}`,
          '/practice-v20/app.c327e57820319eb1.js'
        )
      )
    ).toBe(V231.v23.page);
    expect(V231.page).toEqual([]);
    expect(program).toContain('const build7=213,');
    expect(readFileSync(join(__dirname, 'practiceV20.v231.json'), 'utf8')).toBe(
      JSON.stringify(V231, null, 2) + '\n'
    );
  });

  it('F-LA-01 witness: V23 wrote an identical history entry on every keystroke (kept, so the defect stays visible)', () => {
    const { h, replace7 } = harness(V23_PROGRAM);
    const R = { s: 'catalog', q: '' };
    for (let i = 1; i <= 120; i++) replace7({ ...R, q: 'a'.repeat(i) });
    expect(h.writes).toBe(120);
  });

  it('F-LA-01: 120 keystrokes on one entry write history once; the memory copy every time (the real wire7 is checked in e2e)', () => {
    const { h, replace7 } = harness(program);
    const R = { s: 'catalog', q: '' };
    for (let i = 1; i <= 120; i++) replace7({ ...R, q: 'a'.repeat(i) });
    expect(h.writes).toBe(1);
    expect(h.mem).toBe(120);
    expect(JSON.stringify(h.state)).not.toContain('"q"');
  });

  it('F-LA-01: a genuinely different state is still written, and the browser refusing it still throws (never swallowed)', () => {
    const { h, replace7 } = harness(program);
    replace7({ s: 'catalog', q: 'x' });
    replace7({ s: 'group', q: 'x' });
    expect(h.writes).toBe(2);
    h.refuse = true;
    // identical: skipped, so nothing to refuse
    expect(() => replace7({ s: 'group', q: 'xy' })).not.toThrow();
    // different: written, and the refusal surfaces exactly as before
    expect(() => replace7({ s: 'asset', q: 'xy' })).toThrow(/100 times per 10 seconds/);
    expect(h.writes).toBe(2);
  });

  it('F-LA-01: push7 and the cleanup write in unwire7 are unchanged from V23', () => {
    const pushOf = (c: string) =>
      c.slice(c.indexOf('const push7='), c.indexOf(',replace7=', c.indexOf('const push7=')));
    expect(pushOf(program)).toBe(pushOf(V23_PROGRAM));
    expect(program).toContain(
      "if(JSON.stringify(w)!==JSON.stringify(st))history.replaceState(w,'')"
    );
  });

  it('F-V23-03: "not saved" goes to the visible #o10-m without focus when it exists, else to #say192 as before', () => {
    expect(program).toContain("else if($('o10-m'))show10(t10('notsv'));else say192(t10('notsv'))}");
    // shown first, filled 20 ms later; focus only goes back to it when it has already fallen to the page
    expect(program).toContain(
      "function show10(msg){const m=$('o10-m');m.hidden=false;m.textContent='';if(document.activeElement===document.body)m.focus({preventScroll:true});setTimeout(()=>{if(!m.hidden&&m.isConnected)m.textContent=msg},20)}"
    );
    // the words are the existing four, unchanged from V23 (no new string), taken from the source
    const words = (c: string) => /notsv:'((?:[^'\\]|\\.)*)'/.exec(c)?.[1] ?? '';
    expect(words(program)).toBe(words(V23_PROGRAM));
    expect(
      words(program)
        .split('|')
        .filter((w) => w.trim().length > 0)
    ).toHaveLength(4);
    expect(program.split("t10('notsv')").length - 1).toBe(
      V23_PROGRAM.split("t10('notsv')").length - 1 + 1
    );
  });
});
