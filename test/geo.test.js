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

test('second person: a walk 15 m to one side passes, skipping the middle fails', () => {
  for (const side of ['left', 'right']) {
    let pass = 0; for (let s = 1; s <= 40; s++) { const w = fakeWalk(beside[side], { seed: s * 53 }); if (confirms(road, w, steps(w)).ok) pass++; }
    expect(pass, side).toBeGreaterThanOrEqual(38);
  }
  const loop = [M(0, 0), M(0, 30), M(-60, 30), M(-60, 90), M(0, 90), M(0, 120)];
  for (let s = 1; s <= 40; s++) {                          // gate to tower, but straight past the loop
    const w = fakeWalk([loop[0], loop.at(-1)], { seed: s * 53 }), r = confirms(loop, w, steps(w));
    expect(r.ok).toBe(false);
    expect(r.checks.filter((c) => c.state === 'fail').map((c) => c.id)).toEqual(['cover', 'turns']);
  }
});

test('second person: must make each turn; cutting across corners fails', () => {
  const passes = (trail, path) => { let n = 0; for (let s = 1; s <= 100; s++) { const w = fakeWalk(path, { seed: s * 53 }); if (confirms(trail, w, steps(w)).ok) n++; } return n; };
  const cut = (m) => [road[0], M(0, 60 - m), M(60, 60 + m), road[3]];
  const straight = [M(0, 0), M(0, 120)], straightSide = [M(15, 0), M(15, 120)], got = {
    onPath: passes(road, road), left: passes(road, beside.left), right: passes(road, beside.right), demo: passes(demoLine, demoLine),
    noTurns: passes(straight, straightSide), bigCut: passes(road, cut(40)), smallerCut: passes(road, cut(30)), cornerCut: passes(road, cut(20)),
  };
  console.log('second person, of 100', got);
  expect(got.onPath).toBe(100); expect(got.demo).toBe(100); expect(got.noTurns).toBe(100);
  expect(got.left).toBeGreaterThanOrEqual(97); expect(got.right).toBeGreaterThanOrEqual(97);
  expect(got.bigCut).toBe(0); expect(got.smallerCut).toBeLessThanOrEqual(5);
  const w = fakeWalk(cut(40)), failed = confirms(road, w, steps(w)).checks.filter((c) => c.state === 'fail');
  expect(failed.map((c) => c.id)).toEqual(['turns']);                                // caught by the turn rule alone
  const s = fakeWalk(straightSide);
  expect(confirms(straight, s, steps(s)).checks.some((c) => c.id === 'turns')).toBe(false);   // no turns, no turn check
});

const north = (p, m) => ({ ...p, lat: p.lat + m / 111195 }), at = (p) => ({ ...p, acc: 5 });
test('guide: on the path you are drawn on the route; off it, where you really are', () => {
  const l = new Line(road);
  for (const side of ['left', 'right']) for (const x of follow(road, fakeWalk(beside[side], { noise: 1 }))) expect(l.near(x.shown).off).toBeLessThan(0.01);
  const g = new Guide(road), p = at(M(-45, 30));
  g.update(at(M(0, 30)));
  expect([1, 2, 3, 4, 5].map(() => g.update(p).lost)).toEqual([false, false, false, false, true]);
  const r = g.update(p);
  expect(metres(r.shown, p)).toBe(0);
  expect(metres(p, r.back)).toBeCloseTo(45, 0);            // the nearest place on the path, not the last one
});
test('guide: someone who has not reached the path yet has not joined it', () => {
  const g = new Guide(road), p = at(north(road[0], -80)); let r;
  for (let i = 0; i < 8; i++) r = g.update(p);
  expect(r.joined).toBe(false); expect(metres(r.shown, p)).toBe(0);
  expect(g.update(at(road[0])).joined).toBe(true);
});
test('guide: near a later part of the path is not lost', () => {
  const g = new Guide(road); g.update(at(road[0]));
  for (let i = 0; i < 10; i++) expect(g.update(at(M(75, 110))).lost).toBe(false);   // a short cut, 15 m from the last leg
});
test('guide: walking backwards warns once per stretch, and turning round clears it', () => {
  for (let seed = 1; seed <= 20; seed++) {
    const r = follow(road, fakeWalk([M(0, 0), M(0, 60), M(40, 60), M(0, 60), M(0, 20), M(0, 60), M(60, 60), M(60, 120)], { noise: 2, seed: seed * 41 }));
    expect(new Set(r.map((x) => x.wrong)), `seed ${seed}`).toEqual(new Set([0, 1]));
    expect(r.at(-1)).toMatchObject({ wrong: 0, arrived: true });
    const top = Math.max(...r.slice(0, r.findIndex((x) => x.wrong)).map((x) => x.at)), first = r.find((x) => x.wrong);
    expect(top - first.at).toBeGreaterThanOrEqual(15); expect(top - first.at).toBeLessThan(25);   // no direction known: distance alone
  }
});
test('guide: walking the right way never says wrong way, also to one side or with poorer GPS', () => {
  for (let seed = 1; seed <= 40; seed++) {
    for (const [pts, noise] of [[road, 3], [road, 6], [beside.left, 1], [beside.right, 1]]) expect(follow(road, fakeWalk(pts, { noise, seed: seed * 17 })).some((x) => x.wrong), `${noise} ${seed}`).toBe(false);
    expect(follow(demoLine, fakeWalk(demoLine, { noise: 3, seed: seed * 17 })).some((x) => x.wrong)).toBe(false);
  }
});
