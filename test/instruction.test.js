import { expect, test } from 'vitest';
import { instruction } from '../src/lib/instruction.js';

const base = { tower: 'Tower B' }, g = { at: 20, left: 200, joined: true, wrong: 0 };
const say = (x) => { const r = instruction({ ...base, ...x }); return [r.say, r.tone]; };

test('route turns are told along the path', () => {
  expect(say({ g: { ...g, turn: { side: 'left', in: 30 } } })).toEqual(['In 30 m, turn left', '']);
  expect(say({ g: { ...g, turn: { side: 'left', in: 5 } } })).toEqual(['Turn left now', '']);
  expect(say({ g: { ...g, turn: { side: 'right', in: 90 } } })).toEqual(['Go straight to Tower B', '']);
});

test('off the path or the wrong way: an amber warning that says what to do', () => {
  expect(say({ g: { ...g, lost: true }, way: { word: 'left', far: 40 } })).toEqual(['Path is on your left', 'warn']);
  expect(say({ g: { ...g, lost: true }, way: { word: 'around', far: 40 } })).toEqual(['Turn around', 'warn']);
  expect(say({ g: { ...g, missed: 1, turn: { side: 'left', in: 5 } } })).toEqual(['Turn back', 'warn']);
  expect(say({ g: { ...g, wrong: 1, turn: { side: 'left', in: 5 } } })).toEqual(['Turn around', 'warn']);
});

test('before the gate, after arriving, and with no GPS yet', () => {
  expect(say({ g: null })[0]).toBe('Waiting for GPS…');
  expect(say({ g, gate: { name: 'Gate 2', far: 50, side: 'straight ahead' } })).toEqual(['Go to Gate 2 first', '']);
  expect(say({ g: { ...g, arrived: true, lost: true }, way: { word: 'left', far: 40 } })).toEqual(['You have arrived at Tower B', 'done']);
});
