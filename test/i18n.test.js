import fs from 'node:fs';
import path from 'node:path';
import { afterEach, expect, test } from 'vitest';
import { HI, HI_MADE } from '../src/lib/hindi.js';
import { T, Tn, Tmade, setLang } from '../src/lib/i18n.js';
import { CHOICES } from '../src/lib/reports.js';
import { FEEDBACK } from '../src/lib/feedback.js';
import { sideWords } from '../src/lib/radar.js';
import { confirms, realWalk } from '../src/lib/geo.js';
import { instruction } from '../src/lib/instruction.js';

afterEach(() => setLang('en'));
const files = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? files(path.join(dir, f.name)) : /\.(jsx?|ts)$/.test(f.name) ? [path.join(dir, f.name)] : []));
const read = (f) => fs.readFileSync(f, 'utf8');
const STR = /'((?:[^'\\\n]|\\.)*)'|"([^"\n]*)"/g;
const strings = (code) => [...code.matchAll(STR)].map((m) => (m[1] ?? m[2]).replace(/\\'/g, "'"));
/** The inside of every T(...) and Tn(...) call. */
function calls(code) {
  const out = [];
  for (const m of code.matchAll(/(?<![\w.])Tn?\(/g)) { let depth = 1, i = m.index + m[0].length; const from = i; for (; depth && i < code.length; i++) depth += code[i] === '(' ? 1 : code[i] === ')' ? -1 : 0; out.push(code.slice(from, i - 1)); }
  return out;
}
const holes = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

test('every text marked for translation on a screen has Hindi', () => {
  const src = files('src').filter((f) => !/i18n|hindi/.test(f)), missing = new Set(); let n = 0;
  for (const f of src) for (const c of calls(read(f))) {
    // The text is the first argument, or the choices before the {values}. Strings inside { } are values, or comparisons.
    const head = c.replace(/(?<=, )\{[\s\S]*$/, '').replace(/[=!]== ?'[^']*'/g, '');
    for (const s of strings(head)) { n++; if (!HI[s]) missing.add(`${f}: ${s}`); }
  }
  expect([...missing]).toEqual([]); expect(n).toBeGreaterThan(250);
});

test('texts kept in lists, and messages from shared code and the server, have Hindi', () => {
  const list = [...Object.values(CHOICES).flat().map((x) => x[1]), ...FEEDBACK.map((x) => x[1]), ...[0, 40, 90, 170, -40, -90].map(sideWords)];
  const instr = read('src/lib/instruction.js').split('\n').filter((l) => /^const (WAY|TURN)/.test(l)).flatMap(strings);
  const inside = read('src/screens/Inside.jsx').match(/const REASON = \{[\s\S]*?\n\};/)[0], gps = read('src/screens/GpsTest.jsx').match(/const say = \{[\s\S]*?\n {2}\}/)[0];
  const server = files('supabase/functions').filter((f) => !f.includes('_shared')).flatMap((f) => [...read(f).matchAll(/(?:error|reason): '([^']+)'/g)].map((m) => m[1]));
  const lib = files('src/lib').filter((f) => !/hindi|i18n/.test(f)).flatMap((f) => [...read(f).matchAll(/(?:new Error\(|error: )'([^']+)'/g)].map((m) => m[1]));
  const all = [...list, ...instr, ...strings(inside), ...strings(gps), ...server, ...lib];
  setLang('hi');
  // The last five are only for developers and never reach a screen.
  expect([...new Set(all.filter((s) => /[A-Za-z]/.test(s) && Tmade(s) === s))].filter((s) => !/^(assignment_id|trail_id) missing$|^Bad report id$|^(no route|bad answer|stopped)$/.test(s))).toEqual([]);
  expect(all.length).toBeGreaterThan(60);
});

test('Hindi keeps every number and name, and leaves no English behind', () => {
  for (const [en, hi] of [...Object.entries(HI), ...Object.entries(HI_MADE)]) { expect(holes(hi), en).toEqual(holes(en)); expect(hi, en).toMatch(/[ऀ-ॿ]/); }
});

test('switching the language changes texts, counts and instructions', () => {
  const g = { left: 120, turn: { side: 'left', in: 30 } };
  expect(instruction({ g, tower: 'Tower B' }).say).toBe('In 30 m, turn left');
  setLang('hi');
  expect(T('Go to {gate} first', { gate: 'Gate 2' })).toBe('पहले Gate 2 पर जाएँ');
  expect(Tn(1, '{n} photo', '{n} photos')).toBe('1 फ़ोटो');
  expect(instruction({ g, tower: 'Tower B' })).toMatchObject({ say: '30 m बाद बाएँ मुड़ें', detail: 'Tower B तक 120 m' });
  setLang('xx'); expect(T('Back')).toBe('Back');
});

test('check results are shown in Hindi, and a note someone typed is left alone', () => {
  setLang('hi');
  const line = Array.from({ length: 40 }, (_, i) => ({ lat: 28.6 + i * 0.00003, lng: 77.2 })), raw = line.map((p, i) => ({ ...p, acc: 5, t: i * 2600 }));
  for (const c of [...confirms(line, raw, 170).checks, ...realWalk(raw.slice(0, 3), 4), ...realWalk(raw.map((p, i) => ({ ...p, t: p.t + (i > 20 ? 90e3 : 0) })), null)]) expect(Tmade(c.text), c.text).toMatch(/[ऀ-ॿ]/);
  expect(Tmade('Go within 25 m of the place to answer')).toBe('जवाब देने के लिए उस जगह के 25 m के अंदर जाएँ');
  expect(Tmade('Blue door on the left')).toBe('Blue door on the left');
});
