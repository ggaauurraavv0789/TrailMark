import { expect, test } from 'vitest';
import { camera, scene, block } from '../src/lib/view3d.js';
import { demoLine } from '../src/lib/sim.js';

const cam = (o = {}) => camera({ width: 400, height: 400, span: 100, ...o });

test('flat view: the centre is in the middle, north is up and east is right', () => {
  const p = cam({ tilt: 0 });
  expect(p({ x: 0, y: 0 })).toMatchObject({ x: 200, y: 200 });
  expect(p({ x: 0, y: 40 }).y).toBeLessThan(200);
  expect(p({ x: 40, y: 0 }).x).toBeGreaterThan(200);
});

test('turning 90 degrees puts east at the top', () => {
  const p = cam({ tilt: 0, turn: 90 });
  const e = p({ x: 40, y: 0 });
  expect(e.y).toBeLessThan(200);
  expect(Math.abs(e.x - 200)).toBeLessThan(1e-9);
});

test('tilted: far things look smaller and tall things rise on the screen', () => {
  const p = cam({ tilt: 55 });
  const nearW = p({ x: 10, y: -40 }).x - p({ x: -10, y: -40 }).x, farW = p({ x: 10, y: 40 }).x - p({ x: -10, y: 40 }).x;
  expect(farW).toBeLessThan(nearW);
  expect(p({ x: 0, y: 0, z: 30 }).y).toBeLessThan(p({ x: 0, y: 0, z: 0 }).y);
});

test('scene: paths of one place, one block per tower and one marker per gate', () => {
  const a = { id: 'a', gate: 'Gate 2', tower: 'Tower A', line: demoLine };
  const b = { id: 'b', gate: 'gate 2', tower: 'tower a', line: demoLine.slice(0, 5) };
  const c = { id: 'c', gate: 'Gate 2', tower: 'Tower C', line: [demoLine[0], { lat: demoLine[0].lat + 0.0005, lng: demoLine[0].lng }] };
  const s = scene([a, b, c], 'a');
  expect(s.paths.filter((p) => p.chosen).map((p) => p.id)).toEqual(['a']);
  expect(s.towers.map((t) => t.name)).toEqual(['Tower A', 'Tower C']);
  expect(s.gates.length).toBe(1);
  expect(s.paths[0].pts[0]).toEqual({ x: 0, y: 0 });
  expect(s.span).toBeGreaterThan(50);
  expect(scene([], 'a')).toBe(null);
});

test('a block has 8 corners and 6 faces', () => {
  const b = block({ x: 0, y: 0 }, 10, 20);
  expect(b.corners.length).toBe(8);
  expect(b.faces.length).toBe(6);
  expect(Math.max(...b.corners.map((c) => c.z))).toBe(20);
});
