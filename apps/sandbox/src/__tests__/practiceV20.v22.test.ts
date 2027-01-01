import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * V22 (step 20, plan P41 v3, increment 8, #468): Profile as a hub, the unsaved-changes guard (SO4) and masked names.
 * The program text is checked here; the behaviour (dialog, Back, Discard continuation, focus, masking, layout) is in
 * e2e/practice-v22.spec.ts. Every older-build suite undoes this step first.
 */
const DIR = join(__dirname, '../../public/practice-v20');
const APP = readdirSync(DIR).find((f) => /^app\.[0-9a-f]{16}\.js$/.test(f)) ?? '';
const program = readFileSync(join(DIR, APP), 'utf8');
const page = readFileSync(join(DIR, 'index.html'), 'utf8');
const V22 = JSON.parse(readFileSync(join(__dirname, 'practiceV20.v22.json'), 'utf8')) as {
  v21: { program: string; page: string };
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
const sha = (t: string) => createHash('sha256').update(t).digest('hex');
const undo = (text: string, pairs: [string, string][]) =>
  pairs.reduce((p, [now, was]) => {
    expect(p.split(now).length - 1, was.slice(0, 60)).toBe(1);
    return p.replace(now, () => was);
  }, text);
const lines = (p: string) =>
  p
    .split('\n')
    .filter((l) => l.length < 50_000)
    .join('\n');
/** V22.1's own code (V23 undone): V22's pins hold for the program V22 and V22.1 published. */
const code = lines(undo(program, [...V24.program, ...V231.program, ...V23.program]));
const v21 = undo(program, [
  ...V24.program,
  ...V231.program,
  ...V23.program,
  ...V221.program,
  ...V22.program,
]);
const code21 = lines(v21);
const fnOf = (c: string, name: string) => {
  const i = c.indexOf(`function ${name}(`);
  expect(i, name).toBeGreaterThan(-1);
  const line = c.slice(i, c.indexOf('\n', i));
  return line.split('{').length === line.split('}').length
    ? line
    : c.slice(i, c.indexOf('\n}\n', i) + 2);
};

describe('V22 (step 20) on V21', () => {
  it('step 20 undoes to the released V21 byte for byte (program and page)', () => {
    expect(sha(v21)).toBe(V22.v21.program);
    expect(
      sha(
        undo(page, [...V24.page, ...V231.page, ...V23.page, ...V221.page, ...V22.page]).replace(
          `/practice-v20/${APP}`,
          '/practice-v20/app.f22425a2d39bb71a.js'
        )
      )
    ).toBe(V22.v21.page);
    expect(V22.page).toEqual([]);
    expect(readFileSync(join(__dirname, 'practiceV20.v22.json'), 'utf8')).toBe(
      JSON.stringify(V22, null, 2) + '\n'
    );
  });

  it('should carry build 212, never raise the newer-build marker and add exactly one action: read20', () => {
    const p221 = undo(program, [...V24.program, ...V231.program, ...V23.program]);
    expect(code).toContain("const build7=212,need7k=space+'need7'");
    expect(code).not.toMatch(/put\([^)]*,\s*'need'\)/);
    const listed = (src: string) => {
      const start = src.lastIndexOf('// Buttons. The security policy');
      return [...src.slice(start).matchAll(/^ {4}(\w+): \(\.\.\.a\)/gm)].map((m) => m[1]);
    };
    expect(listed(p221).filter((n) => !listed(v21).includes(n))).toEqual(['read20']);
    expect(listed(v21).filter((n) => !listed(p221).includes(n))).toEqual([]);
  });

  it('should leave the untouched functions exactly as V21 has them', () => {
    for (const name of [
      'picker',
      'prefs21',
      'commitPrefs',
      'erase18',
      'mutate18',
      'pop10',
      'recalc',
    ])
      expect(fnOf(code, name), name).toBe(fnOf(code21, name));
    expect(code).toContain(
      code21.slice(code21.indexOf('day21=n=>'), code21.indexOf('\n', code21.indexOf('day21=n=>')))
    );
    // the read-only Profile renderer is byte for byte V21's
    const ro =
      "if(ro7&&(invalidLocal||blind7)){$('app').innerHTML=R.s==='prefs'?back()+title(profileLabel())+box('<h2>'+t('Seus dados|Your data|Tus datos|Deine Daten')+'</h2>'+b(deleteLabel(),'erase18()','wide')):'';note7()";
    expect(code21).toContain(ro);
    expect(code).toContain(ro);
  });

  it('should build the hub in the plan order with every existing id kept', () => {
    const p = fnOf(code, 'profile18');
    const at = (s: string) => {
      const i = p.indexOf(s);
      expect(i, s).toBeGreaterThan(-1);
      return i;
    };
    const order = [
      "small(t('Seus dados de prática ficam neste navegador. Não há conta.",
      "t('Seu perfil|Your profile|Tu perfil|Dein Profil')",
      "t('Meus atalhos|My shortcuts|Mis accesos|Meine Bereiche')",
      'picker()',
      "t('Lembretes de aporte|Contribution reminders|Recordatorios de aportación|Erinnerungen an Einzahlungen')",
      "t('Dados e privacidade|Data and privacy|Datos y privacidad|Daten und Datenschutz')",
    ].map(at);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    for (const s of [
      '"go(\'goals\',{global:true})"',
      '"go(\'challenges\',{global:true})"',
      '"go(\'wealth\',{global:true})"',
      `"op10('home')").replace('<button','<button id="o10-home"')`,
      `.replace('<details','<details id="reminders21"')`,
      "field('nickname',nickL,(discard20?null:$('nickname')?.value)??get(space+'nick',''),'maxlength=\"40\" aria-describedby=\"nick20\"')",
      "b(deleteLabel(),'erase18()','text')",
    ])
      at(s);
    expect(p).toContain("t('Meus desafios|My challenges|Mis retos|Meine Challenges')");
    expect(p).toContain(
      "t('Ver minhas metas|View my goals|Ver mis metas|Meine Ziele ansehen'),\"go('goals',{global:true})\""
    );
    expect(p).not.toMatch(/Seus dados\|Your data/);
  });

  it('should hide names while masked in the header, Profile, reminder rows and dialog, the bell list and the history', () => {
    expect(fnOf(code, 'who21')).toContain("const n=masked18?'':esc(nick21()),hi=");
    expect(fnOf(code, 'profile18')).toContain(
      "const me=masked18?pair(nickL,t('Apelido oculto|Nickname hidden|Apodo oculto|Spitzname ausgeblendet'))+b(t('Mostrar valores e nomes|Show amounts and names|Mostrar importes y nombres|Beträge und Namen zeigen'),'masked18=false;render()','text')"
    );
    expect(fnOf(code, 'profile18')).toContain('(masked18?hidden20():esc(nameOf(g)))');
    expect(fnOf(code, 'manage18')).toContain(
      "modal151(remLabel()+' · '+(masked18?hidden20():esc(nameOf(g))),"
    );
    expect(fnOf(code, 'alerts18')).toContain(
      "' · '+(masked18?hidden20():esc(nameOf(g)))+' · '+(masked18?'••••':cash(amountLeft(g)))"
    );
    expect(fnOf(code, 'eventRow21')).toContain(
      "'<li><b>'+(masked18?hidden20():esc(e.name))+'</b>'"
    );
    expect(fnOf(code, 'eventList21')).toContain(
      "fold((masked18?hidden20():esc(rows[i].name))+' · '"
    );
    expect(code).toContain(
      "const hidden20=()=>t('Meta oculta|Goal hidden|Meta oculta|Ziel ausgeblendet')"
    );
  });

  it('should run the guard first in move17, after pop10 in onpopstate, at the start of reminders21 and read20', () => {
    expect(code).toContain(
      "function move17(s,o={}){if(s!==R.s&&guard20(()=>move17(s,o)))return;own10='';"
    );
    expect(code).toContain('push7(R);render();discard20=false\n}');
    expect(code).toContain(
      "onpopstate=e=>{if(back20&&e.state?.k7===R.k7&&pop20(e))return;if(pop10(e))return;if(pop20(e))return;discard20=false;own10='';"
    );
    expect(code).toContain('function reminders21(){if(guard20(reminders21))return;settingsOpen();');
    expect(code).toContain(
      "function read20(id,rev){if(guard20(()=>read20(id,rev)))return;mutate18(id,rev,'read')}"
    );
    expect(fnOf(code, 'alerts18')).toContain(`"dismiss151();read20('"+g.id+"',"+g.rev+")"`);
    expect(code).toContain(
      'recalc();if(!form.seen){form.seen=seen20();discard20=false}\n}\nfunction setup(){'
    );
    expect(code).toContain('()=>{form.done=true;selectGoal(g.id)})');
  });

  it('should keep the history label, use the #468 delete label and toasts, and mask the closed-goals screen', () => {
    // implementation audit B1: "Goal history" already names the closed-goals screen, so the event history keeps its name
    expect(code).toContain(
      "histLabel=()=>t('Histórico de prática|Practice history|Historial de práctica|Übungsverlauf')"
    );
    expect(code).toContain(
      "deleteLabel=()=>t('Apagar dados desta prática|Delete this practice\\'s data|Borrar los datos de esta práctica|Daten dieser Übung löschen')"
    );
    expect(fnOf(code, 'saveNick18')).toContain(
      "t('Apelido salvo.|Nickname saved.|Apodo guardado.|Spitzname gespeichert.')"
    );
    expect(fnOf(code, 'saveNick18')).toContain(
      "t('Apelido removido.|Nickname removed.|Apodo eliminado.|Spitzname entfernt.')"
    );
    const arch = fnOf(code, 'archive4');
    expect(arch).toContain('items.map(x=>item(masked18?hidden20():esc(nameOf(x)),ended22(x),');
    expect(arch).toContain(
      "box('<h2>'+(masked18?hidden20():esc(nameOf(g)))+'</h2>'+small(ended22(g))"
    );
  });

  it('should apply the implementation audit B fixes', () => {
    expect(code).toContain('<span class="arrow" aria-hidden="true">›</span>`,act,\'item\')');
    expect(code).toContain(
      "function settingsOpen(){if(R.s==='prefs'&&guard20(settingsOpen))return;if(adopt21())L=pref.l;"
    );
    expect(code).toContain('function conflict(){discard20=false;resetRoute();');
    expect(code).toContain("addEventListener('input',()=>{discard20=false},true)");
    expect(fnOf(code, 'guard20')).toContain(
      "if(!esc20){esc20=true;pop151.addEventListener('cancel',e=>{if(pop151.querySelector('h2')?.textContent===t10('dirty')){e.preventDefault();dismiss151()}})}"
    );
    expect(code).toContain(
      "addEventListener('click',e=>{if(!e.target?.closest?.('dialog'))discard20=false},true)"
    );
    expect(fnOf(code, 'profile18')).toContain("(volatile?'':small(t('Seus dados de prática");
    expect(fnOf(code, 'profile18')).toContain(
      "t('Mostrar valores e nomes|Show amounts and names|Mostrar importes y nombres|Beträge und Namen zeigen')"
    );
  });
});
