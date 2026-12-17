import { expect, test } from 'vitest';
import { accState, walkStats, testResult, reportText } from '../src/lib/gpstest.js';
import { fakeWalk, demoLine } from '../src/lib/sim.js';

const walk = (seed, noise = 3) => ({ raw: fakeWalk(demoLine, { noise, seed }), steps: 250 });

test('accuracy states', () => {
  expect([null, 5, 12, 20, 45].map(accState)).toEqual(['none', 'ready', 'ready', 'wait', 'weak']);
});

test('a normal walk is measured and counted', () => {
  const s = walkStats(walk(5));
  expect(s.problem).toBe(null);
  expect(Math.abs(s.length - 194)).toBeLessThan(30);
  expect(s.acc).toBe(6);
});

test('short, empty and fake GPS walks are not counted', () => {
  expect(walkStats({ raw: fakeWalk(demoLine).slice(0, 8) }).problem).toBeTruthy();
  expect(walkStats({ raw: [] }).problem).toBeTruthy();
  expect(walkStats({ raw: fakeWalk(demoLine).map((f) => ({ ...f, mock: true })) }).problem).toMatch(/fake/i);
});

test('result needs two usable walks and skips empty slots', () => {
  expect(testResult([walk(1), null, null, null, null]).result).toBe(null);
  const r = testResult([walk(1), null, walk(2), walk(3), null]);
  expect(r.used).toEqual([0, 2, 3]);
  expect([0, 2, 3]).toContain(r.result.ref);
  expect(r.result.verdict).toBe('good');
});

test('shared text has the numbers but no coordinates', () => {
  const walks = [1, 2, 3, 4, 5].map((s) => walk(s * 11));
  const text = reportText({ walks, device: { label: 'Test phone', os: 'Android 15' }, source: 'phone', date: new Date(2026, 11, 17) });
  expect(text).toMatch(/Result: GOOD/);
  expect(text).toMatch(/Test phone \(Android 15\)/);
  expect(text).toMatch(/17 Dec 2026/);
  expect(text).not.toMatch(/\d+\.\d{3,}/);           // nothing that looks like a coordinate
  expect(text).not.toMatch(/23\.0|72\.5/);            // the demo route's own position
});

test('shared text names the location provider', () => {
  const walks = [walk(1), walk(2)].map((w) => ({ ...w, provider: 'fused' }));
  expect(reportText({ walks, source: 'phone' })).toMatch(/Source: phone GPS, fused provider/);
  expect(reportText({ walks: [walk(1), walk(2)], source: 'phone' })).toMatch(/provider not recorded/);
});

test('demo results are labelled', () => {
  expect(reportText({ walks: [walk(1), walk(2)], source: 'demo' })).toMatch(/DEMO ONLY/);
});
