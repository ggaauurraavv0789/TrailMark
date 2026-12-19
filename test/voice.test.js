import { expect, test } from 'vitest';
import { cue, gateBrief, briefFits, PHRASES } from '../src/lib/voice.js';

const say = (g, ctx = {}, said = new Map(), lang = 'en') => { const c = cue(g, { tower: 'Tower B', now: 0, ...ctx }, said, lang); if (c) said.set(c.key, ctx.now ?? 0); return c?.text ?? null; };

test('says the start once, then each turn once at 35 m and once at the turn', () => {
  const said = new Map();
  expect(say({ at: 0, turn: { side: 'right', in: 55 } }, {}, said)).toMatch(/Follow the yellow path/);
  expect(say({ at: 5, turn: { side: 'right', in: 50 } }, {}, said)).toBe(null);
  expect(say({ at: 22, turn: { side: 'right', in: 33 } }, {}, said)).toBe('In 30 metres, turn right');
  expect(say({ at: 25, turn: { side: 'right', in: 30 } }, {}, said)).toBe(null);
  expect(say({ at: 49, turn: { side: 'right', in: 6 } }, {}, said)).toBe('Turn right now');
  expect(say({ at: 50, turn: { side: 'right', in: 5 } }, {}, said)).toBe(null);
});

test('left the path: says which way, repeats every 20 seconds, arrival once', () => {
  const said = new Map();
  expect(say({ lost: true }, { way: 'left', now: 1000 }, said)).toBe('You have left the path. The path is on your left.');
  expect(say({ lost: true }, { way: 'around', now: 5000 }, said)).toBe(null);
  expect(say({ lost: true }, { way: 'around', now: 9500 }, said)).toBe('You have left the path. Turn around.');   // new advice comes sooner
  expect(say({ lost: true }, { way: 'around', now: 21500 }, said)).toBe(null);
  expect(say({ lost: true }, { way: 'right', now: 22000 }, said)).toMatch(/on your right/);
  expect(say({ arrived: true }, {}, said)).toBe('You have arrived at Tower B.');
  expect(say({ arrived: true }, {}, said)).toBe(null);
});

test('wrong way is said once each time, in English and Hindi, and nothing else is said over it', () => {
  for (const [lang, text] of [['en', "You're going the wrong way. Turn around."], ['hi', 'आप ग़लत दिशा में जा रहे हैं। वापस मुड़ें।']]) {
    const said = new Map([['start', 0]]), turn = { side: 'left', in: 6 };
    expect(say({ at: 30, wrong: 1, turn }, {}, said, lang)).toBe(text);
    expect(say({ at: 28, wrong: 1, turn }, {}, said, lang)).toBe(null);
    expect(say({ at: 60, wrong: 0 }, {}, said, lang)).toBe(null);
    expect(say({ at: 40, wrong: 2 }, {}, said, lang)).toBe(text);
  }
});

test('a missed turn is said once, right away, before any other turn', () => {
  const said = new Map([['start', 0]]), turn = { side: 'left', in: 6 };
  expect(say({ at: 90, missed: 1, wrong: 1, turn }, {}, said)).toBe('You missed the turn. Turn back.');
  expect(say({ at: 90, missed: 1, turn }, {}, said)).toBe(null);
  expect(say({ at: 90, missed: 2 }, {}, said, 'hi')).toBe('आप मोड़ से आगे निकल गए हैं। वापस मुड़ें।');
});

test('someone not at the gate yet is sent to the gate, not told they left the path', () => {
  expect(say({ lost: true, joined: false }, { gateFirst: true })).toBe('Go to the gate first.');
});

test('Hindi and off', () => {
  expect(say({ at: 22, turn: { side: 'left', in: 30 } }, {}, new Map([['start', 0]]), 'hi')).toBe('30 मीटर बाद बाएँ मुड़ें');
  expect(say({ arrived: true }, {}, new Map(), 'hi')).toBe('आप Tower B पहुँच गए हैं।');
  expect(cue({ arrived: true }, { tower: 'x' }, new Map(), 'off')).toBe(null);
});

test('every phrase exists in both languages', () => {
  expect(Object.keys(PHRASES.hi).sort()).toEqual(Object.keys(PHRASES.en).sort());
});

const RULES = { bikeGate: 'Gate 2 (Service)', liftRule: 'Service Lift Only', curfewHour: 22, entryCheck: 'MyGate', rawNote: null };
test('the Gate Brief says each rule once, in English and Hindi, and the night rule first when it is on', () => {
  expect(gateBrief(RULES, 'en', false)).toBe('Rules here. Bikes use gate 2, the service gate. Service lift only. Entry is through My Gate. No entry after 10 PM.');
  const night = gateBrief(RULES, 'en', true);
  expect(night).toMatch(/^Rules here\. Night rule is on\. No tower entry after 10 PM\. Drop at the gate security desk\. Bikes/); expect(night.match(/10 PM/g)).toHaveLength(1);
  for (const n of [true, false]) { const hi = gateBrief(RULES, 'hi', n); expect(hi).toMatch(/रात 10 बजे/); expect(hi).not.toMatch(/[A-Za-z]|undefined/); }
  for (const lang of ['en', 'hi']) for (const r of [{ bikeGate: 'Main Gate' }, { bikeGate: 'Park Outside' }, { bikeGate: 'Basement B1' }, { bikeGate: 'Basement' }, { bikeGate: 'Gate 1' }, { liftRule: 'Stairs Only' }, { liftRule: 'Any Lift' }, { entryCheck: 'Register' }, { curfewHour: 0 }]) expect(gateBrief(r, lang, false), JSON.stringify(r)).not.toMatch(/undefined|null/);
  expect(gateBrief({ curfewHour: 0 }, 'en', false)).toContain('12 AM');
  for (const none of [null, {}, { rawNote: 'x' }]) expect(gateBrief(none, 'en', false)).toBe(null);
  expect(gateBrief(RULES, 'off', true)).toBe(null);
});

test('the Gate Brief waits for a quiet moment, so it is never over a turn or a warning', () => {
  const turn = (m) => ({ at: 0, turn: { side: 'left', in: m } }), walking = { moving: true, secs: 10 }, still = { moving: false, secs: 10 };
  expect(briefFits(turn(60), walking, new Map())).toBe(true);
  expect(briefFits(turn(40), walking, new Map())).toBe(false);   // "In 30 metres, turn left" comes in 4 seconds
  expect(briefFits(turn(40), still, new Map())).toBe(true);
  expect(briefFits(turn(30), walking, new Map([['soon:left@30', 0]]))).toBe(true);
  expect(briefFits(turn(15), walking, new Map([['soon:left@15', 0]]))).toBe(false);
  expect(briefFits({ at: 100 }, walking, new Map())).toBe(true);
  for (const g of [null, { lost: true }, { arrived: true }, { wrong: 1 }, { missed: 2 }]) expect(briefFits(g, still, new Map())).toBe(false);
});
