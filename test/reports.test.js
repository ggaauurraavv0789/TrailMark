import { expect, test } from 'vitest';
import { makeReport, answer, status, expiresAt, mergeReports, ahead, label } from '../src/lib/reports.js';
import { demoLine } from '../src/lib/sim.js';

const H = 3600e3, here = demoLine[1], far = demoLine.at(-1);
const r0 = () => makeReport({ kind: 'closed', what: 'gate-locked', at: 55, pos: here, by: 'a', now: 0 });

test('only fixed choices, and a position is needed', () => {
  expect(() => makeReport({ kind: 'hazard', what: 'Mr Sharma flat', at: 1, pos: here, by: 'a' })).toThrow(/choices/);
  expect(() => makeReport({ kind: 'hazard', what: 'dog', at: 1, by: 'a' })).toThrow(/position/);
  expect(label(makeReport({ kind: 'hazard', what: 'dog', at: 1, pos: here, by: 'a' }))).toBe('Dog');
});

test('a second person nearby confirms; the reporter, demo GPS and far away do not', () => {
  const r = r0();
  expect(status(r, 1)).toBe('reported');
  expect(answer(r, { by: 'a', pos: here, yes: true, now: 1 }).error).toMatch(/someone else/);
  expect(answer(r, { by: 'b', pos: here, yes: true, now: 1, pretend: true }).error).toMatch(/Demo/);
  expect(answer(r, { by: 'b', pos: far, yes: true, now: 1 }).error).toMatch(/within/);
  const ok = answer(r, { by: 'b', pos: here, yes: true, now: 2 * H });
  expect(status(ok, 2 * H + 1)).toBe('confirmed');
});

test('reports expire: closed after 24 hours, hazards after 72, confirming renews', () => {
  const r = r0();
  expect(status(r, 23 * H)).toBe('reported'); expect(status(r, 25 * H)).toBe('expired');
  const h = makeReport({ kind: 'hazard', what: 'dog', at: 5, pos: here, by: 'a', now: 0 });
  expect(status(h, 71 * H)).toBe('reported'); expect(status(h, 73 * H)).toBe('expired');
  const c = answer(r, { by: 'b', pos: here, yes: true, now: 20 * H });
  expect(expiresAt(c)).toBe(44 * H); expect(status(c, 30 * H)).toBe('confirmed');
  expect(answer(r, { by: 'b', pos: here, yes: true, now: 30 * H }).error).toMatch(/ended/);
});

test('someone nearby can say it is gone', () => {
  const gone = answer(r0(), { by: 'b', pos: here, yes: false, now: H });
  expect(status(gone, 2 * H)).toBe('cleared');
  expect(ahead([gone], 0, 2 * H)).toEqual([]);
});

test('reports from two phones join', () => {
  const r = r0(), b = answer(r, { by: 'b', pos: here, yes: true, now: H }), c = answer(r, { by: 'c', pos: here, yes: true, now: 2 * H });
  const m = mergeReports([b], [c, makeReport({ kind: 'hazard', what: 'dark', at: 100, pos: far, by: 'c', now: 0 })]);
  expect(m.length).toBe(2); expect(m[0].confirms.map((x) => x.by).sort()).toEqual(['b', 'c']);
  expect(ahead(m, 40, 3 * H, 50).map((x) => x.what)).toEqual(['gate-locked']);
  expect(ahead(m, 40, 3 * H).map((x) => x.what)).toEqual(['gate-locked', 'dark']);
});
