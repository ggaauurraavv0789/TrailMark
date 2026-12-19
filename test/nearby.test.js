import { expect, test } from 'vitest';
import { nearPoint } from '../src/lib/nearby.js';

const now = 1_800_000_000_000, spot = { lat: 23.03, lng: 72.52 };
const off = (m) => ({ lat: spot.lat + m / 111_320, lng: spot.lng });   // m metres north of the spot
const fixes = (p, { n = 4, acc = 6, age = 0, mock = false } = {}) => Array.from({ length: n }, (_, i) => ({ ...p, acc, mock, t: now - age * 1000 - (n - i) * 1000 }));

test('recent, accurate readings near the place count', () => {
  expect(nearPoint(fixes(off(10)), spot, now)).toEqual({ ok: true, dist: 10 });
});

test('too far, too old, too few, too rough, from the future or from a fake GPS app do not count', () => {
  expect(nearPoint(fixes(off(60)), spot, now)).toMatchObject({ ok: false, error: expect.stringMatching(/within 25 m/) });
  expect(nearPoint(fixes(off(5), { age: 600 }), spot, now).ok).toBe(false);
  expect(nearPoint(fixes(off(5), { n: 2 }), spot, now).ok).toBe(false);
  expect(nearPoint(fixes(off(5), { acc: 45 }), spot, now).ok).toBe(false);
  expect(nearPoint(fixes(off(5), { age: -3600 }), spot, now).ok).toBe(false);
  expect(nearPoint(fixes(off(5), { mock: true }), spot, now)).toMatchObject({ ok: false, error: 'A fake GPS app was on' });
  expect(nearPoint(null, spot, now).ok).toBe(false);
  expect(nearPoint([{ lat: 'x' }], spot, now).ok).toBe(false);
});

test('walking away: the newest readings decide', () => {
  expect(nearPoint([...fixes(off(5)), ...fixes(off(80)).map((f) => ({ ...f, t: f.t + 5000 }))], spot, now + 5000).ok).toBe(false);
});
