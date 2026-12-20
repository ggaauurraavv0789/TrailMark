// A walk by another rider, seen from the app: the chip, the server's answers and the walks that wait for the internet. No real server.
import { beforeEach, expect, test, vi } from 'vitest';
import { fakeWalk, demoLine as real } from '../src/lib/sim.js';

const stepsFor = (w) => Math.round(w.length * 1.8);

let answer, sent;
vi.mock('../src/lib/server.js', () => ({ serverReady: true, verifyWalk: async (id) => { sent.push(id); return answer; } }));
const { stillCounts, applyAnswer, sendWalk, sendWaiting, useQueue } = await import('../src/lib/verify.js');
const trails = await import('../src/lib/trails.js');
const m = new Map(), store = { get: async (k, d) => structuredClone(m.has(k) ? m.get(k) : d), set: async (k, v) => { m.set(k, structuredClone(v)); }, del: async (k) => { m.delete(k); } };
trails.useStore(store); useQueue(store);
const trail = () => ({ id: 'v1', place: 'Green Park', gate: 'Gate 2', tower: 'Tower B', line: real, stops: [], inside: [], createdBy: 'maker', createdAt: 1, onServer: true, checks: [{ by: 'walker', ok: true, at: 1 }] });
const raw = fakeWalk(real), steps = stepsFor(raw), walk = { raw, steps, wifi: null };
beforeEach(async () => { m.clear(); sent = []; await trails.setAccount('acc-w'); await trails.saveTrail(trail()); });

test('the chip shows only while the walk can really count', () => {
  const t = trail(), half = raw.slice(0, raw.length >> 1);
  expect(stillCounts(t, half, 60)).toBe(true); expect(stillCounts(t, raw, steps, { arrived: true })).toBe(true);
  expect(stillCounts(t, half, null)).toBe(false); expect(stillCounts(t, half, 0)).toBe(false);            // no steps counted
  expect(stillCounts(t, half.map((f, i) => (i === 5 ? { ...f, mock: true } : f)), 60)).toBe(false);        // fake GPS
  expect(stillCounts(t, half.map((f, i) => (i > 9 ? { ...f, t: f.t + 90e3 } : f)), 60)).toBe(false);       // GPS stopped
  expect(stillCounts(t, raw.slice(raw.length >> 1), 60)).toBe(false);                                     // joined in the middle
  const cut = fakeWalk([real[0], real.at(-1)]); expect(stillCounts(t, cut, stepsFor(cut), { arrived: true })).toBe(false);
});

test('the server decides: passed, refused, or not its trail', () => {
  expect(applyAnswer(trail(), 'walker', { ok: true, points: true })).toMatchObject({ serverStatus: 'checked', serverCheck: { ok: true, points: true } });
  const no = applyAnswer(trail(), 'walker', { reason: 'pair_limit', error: 'why' }); expect(no.checks).toEqual([]); expect(no.serverStatus).toBeUndefined(); expect(no.serverCheck.refused).toBe('why');
  const file = applyAnswer(trail(), 'walker', { reason: 'missing' }); expect(file.checks.length).toBe(1); expect(file.serverCheck).toBeUndefined();
  expect(applyAnswer(trail(), 'walker', { reason: 'checked' }).serverStatus).toBe('checked');
});

test('without internet the walk waits and is sent once, by the same person', async () => {
  answer = { offline: true };
  const t = await sendWalk(trail(), 'walker', walk); await trails.saveTrail(t);
  expect(t.serverCheck.pending).toBe(true); expect(m.get('pendingVerify').length).toBe(1);
  expect((await sendWalk({ ...trail(), onServer: false }, 'walker', walk)).serverCheck).toBeUndefined();   // promises nothing
  await sendWaiting(); expect(m.get('pendingVerify').length).toBe(1);                                      // still offline
  answer = { ok: true, points: true }; sent = [];
  await trails.setAccount('someone-else'); await sendWaiting(); expect(sent).toEqual([]);
  await trails.setAccount('acc-w'); await Promise.all([sendWaiting(), sendWaiting()]);
  expect(sent).toEqual(['v1']); expect(m.get('pendingVerify')).toEqual([]);
  expect(await trails.getTrail('v1')).toMatchObject({ serverStatus: 'checked', serverCheck: { ok: true } });
});

test('a walk that waited more than 7 days is not sent', async () => {
  m.set('pendingVerify', [{ id: 'v1', by: 'walker', walk, account: 'acc-w', at: Date.now() - 8 * 864e5 }]);
  await sendWaiting(); expect(sent).toEqual([]); expect(m.get('pendingVerify')).toEqual([]);
  expect((await trails.getTrail('v1')).serverCheck.refused).toMatch(/too old/);
});
