import { expect, test } from 'vitest';
import { cue, PHRASES } from '../src/lib/voice.js';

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
  for (const [lang, text] of [['en', "You're going the wrong way. Turn around."], ['hi', 'आप गलत दिशा में जा रहे हैं। वापस मुड़ें।']]) {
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
