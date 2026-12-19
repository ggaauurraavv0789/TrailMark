import { expect, test } from 'vitest';
import { findRoute, buildGraph } from '../src/lib/route.js';
import { makeReport } from '../src/lib/reports.js';
import { metres, Line } from '../src/lib/geo.js';

const o = { lat: 23.03, lng: 72.52 }, m = (x, y) => ({ lat: o.lat + y / 111195, lng: o.lng + x / (111195 * Math.cos(o.lat * Math.PI / 180)) });
const trail = (id, line, extra = {}) => ({ id, place: 'Green Park', gate: 'Gate 2', tower: 'Tower B', line, reports: [], ...extra });
// A: straight north from the gate to the tower. B: around the side, sharing the gate and the tower door.
const A = trail('A', [m(0, 0), m(0, 120)]);
const B = trail('B', [m(0, 0), m(40, 0), m(40, 120), m(0, 120)]);
const straight = (r) => r.points.every((p) => Math.abs((p.lng - o.lng) * 111195 * Math.cos(o.lat * Math.PI / 180)) < 5);   // stays on A's line
const closedAt = (t, x, y, extra = {}) => ({ ...t, reports: [makeReport({ kind: 'closed', what: 'construction', at: 60, pos: m(x, y), by: 'z', now: 0, ...extra })] });

test('with nothing closed, the straight trail is shortest', () => {
  const r = findRoute([A, B], { from: m(0, 10), place: 'Green Park', tower: 'Tower B', now: 1 });
  expect(r.length).toBeCloseTo(110, -1); expect(straight(r)).toBe(true);
});

test('a closed part sends the rider back to the gate and round the other recorded path', () => {
  const r = findRoute([closedAt(A, 0, 60), B], { from: m(0, 20), place: 'Green Park', tower: 'Tower B', now: 1 });
  expect(r).not.toBe(null);
  expect(r.trails.sort()).toEqual(['A', 'B']);
  const L = new Line(r.points);
  for (let s = 0; s < L.len; s += 2) expect(metres(L.at(s), m(0, 60))).toBeGreaterThan(12);   // never through the closed part
  expect(metres(r.points.at(-1), m(0, 120))).toBeLessThan(6);                                // ends at the tower
});

test('if every recorded way is closed, it says so instead of inventing one', () => {
  expect(findRoute([closedAt(A, 0, 60), closedAt(B, 40, 60)], { from: m(0, 20), place: 'Green Park', tower: 'Tower B', now: 1 })).toBe(null);
});

test('paths that never meet are not joined, even if they are close-ish', () => {
  const far = trail('C', [m(20, 10), m(20, 120)]);             // 20 m to the side, never touches A
  expect(buildGraph([A, far]).edges.get(0).every((e) => e.to < 26)).toBe(true);
  expect(findRoute([closedAt(A, 0, 60), far], { from: m(0, 20), place: 'Green Park', tower: 'Tower B', now: 1 })).toBe(null);
});

test('other societies, expired closures and demo reports are handled', () => {
  const other = { ...B, place: 'Elsewhere' };
  expect(findRoute([closedAt(A, 0, 60), other], { from: m(0, 20), place: 'Green Park', tower: 'Tower B', now: 1 })).toBe(null);
  const expired = findRoute([closedAt(A, 0, 60), B], { from: m(0, 20), place: 'Green Park', tower: 'Tower B', now: 25 * 3600e3 });
  expect(straight(expired)).toBe(true);
  const demo = closedAt(A, 0, 60, { pretend: true });
  expect(straight(findRoute([demo, B], { from: m(0, 20), place: 'Green Park', tower: 'Tower B', now: 1 }))).toBe(true);
  expect(straight(findRoute([demo, B], { from: m(0, 20), place: 'Green Park', tower: 'Tower B', now: 1, pretendMode: true }))).toBe(false);
});

test('a rider far from every recorded path gets no route', () => {
  expect(findRoute([A, B], { from: m(200, 200), place: 'Green Park', tower: 'Tower B', now: 1 })).toBe(null);
});
