import { expect, test } from 'vitest';
import { project, turnTo, sideWords, wayWord } from '../src/lib/radar.js';

const me = { lat: 23.03, lng: 72.52 };
const north = { lat: 23.03 + 20 / 111195, lng: 72.52 };   // 20 m north
const east = { lat: 23.03, lng: 72.52 + 20 / (111195 * Math.cos(23.03 * Math.PI / 180)) };

test('facing north: north is ahead, east is right', () => {
  const [n, e] = project([north, east], me, 0);
  expect(n.y).toBeCloseTo(20, 0); expect(Math.abs(n.x)).toBeLessThan(0.5);
  expect(e.x).toBeCloseTo(20, 0); expect(Math.abs(e.y)).toBeLessThan(0.5);
});

test('facing east: north is on the left, east is ahead', () => {
  const [n, e] = project([north, east], me, 90);
  expect(n.x).toBeCloseTo(-20, 0); expect(e.y).toBeCloseTo(20, 0);
});

test('facing south: north is behind', () => {
  expect(project([north], me, 180)[0].y).toBeCloseTo(-20, 0);
});

test('turn words', () => {
  expect(turnTo(me, north, 0)).toBeCloseTo(0, 0);
  expect(turnTo(me, east, 0)).toBeCloseTo(90, 0);
  expect(turnTo(me, north, 90)).toBeCloseTo(-90, 0);
  expect([0, 40, -40, 100, -100, 170].map(sideWords)).toEqual(['straight ahead', 'slightly right', 'slightly left', 'on your right', 'on your left', 'behind you']);
});

test('the way back is told from the walking direction', () => {
  expect([0, -20, 60, -90, 119, 130, 180, -150].map(wayWord)).toEqual(['ahead', 'ahead', 'right', 'left', 'right', 'around', 'around', 'around']);
});
