import { expect, test } from 'vitest';
import { Track, Line, Guide, simplify, spread, realWalk, confirms, metres, samePath } from '../src/lib/geo.js';
import { fakeWalk, demoLine } from '../src/lib/sim.js';
const line = (raw) => { const t = new Track(); raw.forEach((p) => t.add(p)); return t.points; };
const steps = (raw) => Math.round(raw.length * 1.8);
test('length and turns of a known path', () => { const l = new Line(demoLine); expect(l.len).toBeCloseTo(194, 0); expect(l.turns().map((t) => t.side)).toEqual(['right', 'left', 'left', 'right']); });
test('a recorded noisy walk keeps its length and turns', () => { for (let s = 1; s < 41; s++) { const p = simplify(line(fakeWalk(demoLine, { noise: 3, seed: s * 99 }))); const l = new Line(p); expect(Math.abs(l.len - 194)).toBeLessThan(30); } });
test('smoothing removes a sudden jump', () => { const w = fakeWalk(demoLine); w[60] = { ...w[60], lat: w[60].lat + 0.003 }; const max = Math.max(...line(w).map((p) => new Line(demoLine).near(p).off)); expect(max).toBeLessThan(15); });
test('spread separates good GPS from poor GPS', () => { const f = (n) => spread([1, 2, 3, 4, 5].map((s) => line(fakeWalk(demoLine, { noise: n, seed: s * 1234 })))); expect(f(2.5).verdict).toBe('good'); expect(f(16).verdict).toBe('poor'); expect(f(2.5).worst).toBeLessThan(f(8).worst); });
const follow = (pts, walk) => { const g = new Guide(pts), t = new Track(); return walk.map((p) => { const n = t.add(p); return n && g.update(n); }).filter(Boolean); };
test('guide: 40 noisy walks arrive, and false "left the path" is rare', () => { let lost = 0, n = 0; for (let s = 1; s <= 40; s++) { const trail = simplify(line(fakeWalk(demoLine, { noise: 3, seed: s * 77 }))); const r = follow(trail, fakeWalk(demoLine, { noise: 3, seed: s * 991 })); expect(r.at(-1).arrived).toBe(true); expect(r.slice(0, 100).some((x) => x.arrived)).toBe(false); n += r.length; lost += r.filter((x) => x.lost).length; } console.log('false alarms', lost, 'of', n); expect(lost / n).toBeLessThan(0.01); });
test('guide: says so when the rider takes a wrong turn', () => { const off = [...demoLine.slice(0, 2), { lat: demoLine[1].lat, lng: demoLine[1].lng - 0.0006 }]; const r = follow(demoLine, fakeWalk(off)); expect(r.at(-1).lost).toBe(true); expect(r.at(-1).arrived).toBe(false); });
test('a real walk passes, tricks fail', () => {
  const w = fakeWalk(demoLine); const st = (raw, s) => Object.fromEntries(realWalk(raw, s).map((c) => [c.id, c.state]));
  expect(Object.values(st(w, steps(w)))).toEqual(['pass', 'pass', 'pass', 'pass']);
  expect(st(w.map((p) => ({ ...p, mock: true })), steps(w)).mock).toBe('fail');
  expect(st(w, 0).steps).toBe('fail');                                   // sitting at home with fake movement
  expect(st(fakeWalk(demoLine, { speed: 20 }), 5).speed).toBe('fail');
  expect(st(fakeWalk(demoLine, { speed: 5 }), 3).steps).toBe('skip');    // on a bike
});
test('second person: real confirms pass; short, reversed and other paths fail', () => {
  let pass = 0; for (let s = 1; s <= 40; s++) { const w = fakeWalk(demoLine, { seed: s * 31 }); if (confirms(demoLine, w, steps(w)).ok) pass++; } console.log('confirmed', pass, 'of 40'); expect(pass).toBeGreaterThanOrEqual(38);
  const half = fakeWalk(demoLine).slice(0, 80), back = fakeWalk([...demoLine].reverse()), cut = fakeWalk([demoLine[0], demoLine.at(-1)]);
  for (const w of [half, back, cut]) expect(confirms(demoLine, w, steps(w)).ok).toBe(false);
});

test('samePath: a re-walk of the same path matches; another way or another tower does not', () => {
  const again = simplify(line(fakeWalk(demoLine, { seed: 11 })));
  expect(samePath(demoLine, again)).toBe(true);
  const short = demoLine.slice(0, -2);                           // stops before the tower
  expect(samePath(demoLine, short)).toBe(false);
  const [g, t] = [demoLine[0], demoLine.at(-1)];
  const straight = [g, { lat: g.lat, lng: t.lng }, t], otherWay = [g, { lat: t.lat, lng: g.lng }, t]; // two sides of a block
  expect(samePath(straight, otherWay)).toBe(false);
  expect(samePath(demoLine, [demoLine[0]])).toBe(false);
});

// A trail with 60 m legs, and the same walk 15 m to its left or right, like the far edge of a wide road.
// Outer corners are rounded, so the walker is never more than 15 m from the path.
const M = (x, y) => ({ lat: 23.03 + y / 111195, lng: 72.52 + x / (111195 * Math.cos(23.03 * Math.PI / 180)) });
const road = [M(0, 0), M(0, 60), M(60, 60), M(60, 120)];
const beside = {
  left: [M(-15, 0), M(-15, 60), M(-10.6, 70.6), M(0, 75), M(45, 75), M(45, 120)],
  right: [M(15, 0), M(15, 45), M(60, 45), M(70.6, 49.4), M(75, 60), M(75, 120)],
};
test('guide: a walk 15 m to one side stays on the path and arrives', () => {
  for (const side of ['left', 'right']) for (let seed = 1; seed <= 10; seed++) {
    const r = follow(road, fakeWalk(beside[side], { noise: 1, seed: seed * 53 }));
    expect(r.some((x) => x.lost), `${side} ${seed}`).toBe(false);
    expect(r.at(-1).arrived, `${side} ${seed}`).toBe(true);
    expect(r.findIndex((x) => x.arrived), `${side} ${seed}`).toBeGreaterThan(r.length * 0.8);   // not early
  }
});
