import { expect, test, beforeEach } from 'vitest';
import { secondPersonCheck, addCheck, mergeChecks, fromGate } from '../src/lib/checks.js';
import { isChecked } from '../src/lib/format.js';
import { fakeWalk, demoLine } from '../src/lib/sim.js';
import { useStore, saveTrail, getTrail, saveMedia, getMedia, listTrails } from '../src/lib/trails.js';
import { exportTrail, importTrail } from '../src/lib/share.js';

const trail = { id: 't', place: 'Green Park', gate: 'Gate 2', tower: 'Tower B', line: demoLine, stops: [], inside: [], createdBy: 'maker', createdAt: 1, checks: [] };
const walk = fakeWalk(demoLine, { seed: 5 }), steps = Math.round(walk.length * 1.8);

test('following your own trail never counts', () => {
  expect(secondPersonCheck(trail, 'maker', walk, steps)).toEqual({ counted: false, reason: 'own' });
  const forced = addCheck(trail, { by: 'maker', at: 1, ok: true });
  expect(forced.checks).toEqual([]);
  expect(isChecked({ ...trail, checks: [{ by: 'maker', ok: true }] })).toBe(false);
});

test('the demo trail and demo GPS never count', () => {
  expect(secondPersonCheck(trail, 'other', walk, steps, 1, { pretend: true })).toEqual({ counted: false, reason: 'pretend' });
  expect(secondPersonCheck({ ...trail, demo: true }, 'other', walk, steps).counted).toBe(false);
});

test('another person who walks it checks it', () => {
  const r = secondPersonCheck(trail, 'rider2', walk, steps, 10);
  expect(r.counted).toBe(true); expect(r.check.ok).toBe(true);
  const t = addCheck(trail, r.check);
  expect(isChecked(t)).toBe(true);
});

test('a walk to somewhere else does not check it', () => {
  const other = fakeWalk([demoLine[0], demoLine.at(-1)], { seed: 3 });
  const r = secondPersonCheck(trail, 'rider2', other, Math.round(other.length * 1.8));
  expect(r.check.ok).toBe(false); expect(isChecked(addCheck(trail, r.check))).toBe(false);
});

test('riding to the gate first does not spoil the check', () => {
  const approach = fakeWalk([{ lat: demoLine[0].lat - 0.002, lng: demoLine[0].lng }, demoLine[0]], { seed: 9, speed: 5 });
  const raw = [...approach, ...walk.map((f, i) => ({ ...f, t: approach.at(-1).t + 1000 * (i + 1) }))];   // GPS keeps running from the road into the gate
  expect(fromGate(raw, demoLine[0]).length).toBeLessThan(raw.length);
  expect(secondPersonCheck(trail, 'rider2', raw, steps).check.ok).toBe(true);
});

test('checks merge by person, latest wins', () => {
  expect(mergeChecks([{ by: 'a', at: 1, ok: false }], [{ by: 'a', at: 2, ok: true }, { by: 'b', at: 1, ok: true }])).toEqual([{ by: 'a', at: 2, ok: true }, { by: 'b', at: 1, ok: true }]);
});

const memory = () => { const m = new Map(); return { get: async (k, d) => (m.has(k) ? m.get(k) : d), set: async (k, v) => { m.set(k, v); }, del: async (k) => { m.delete(k); } }; };
beforeEach(() => useStore(memory()));

test('share as a file and open it on another phone, with photo, clip and checks', async () => {
  const photo = await saveMedia('data:image/jpeg;base64,AAAA');
  const clip = await saveMedia(new Blob([new Uint8Array([1, 2, 3, 250])], { type: 'video/webm' }));
  await saveTrail({ ...trail, stops: [{ id: 's', at: 10, photo }], inside: [{ id: 'c', kind: 'clip', media: clip }], proof: { steps: 1, secs: 2, checks: [], raw: walk } });
  const file = JSON.parse(JSON.stringify(await exportTrail('t')));
  expect(file.trail.proof.raw).toBeUndefined();               // the maker's raw GPS is not shared

  useStore(memory());                                           // the second phone
  await importTrail(file);
  const got = await getTrail('t');
  expect(got.createdBy).toBe('maker');
  expect(await getMedia(photo)).toBe('data:image/jpeg;base64,AAAA');
  const b = await getMedia(clip); expect(b.type).toBe('video/webm'); expect([...new Uint8Array(await b.arrayBuffer())]).toEqual([1, 2, 3, 250]);

  // The second person checks it and sends it back; the maker's copy keeps both.
  const checked = addCheck(got, { by: 'rider2', at: 5, ok: true });
  await saveTrail(checked);
  const back = JSON.parse(JSON.stringify(await exportTrail('t')));
  useStore(memory()); await saveTrail({ ...trail, checks: [{ by: 'rider3', at: 1, ok: true }] });
  await importTrail(back);
  expect((await getTrail('t')).checks.map((c) => c.by).sort()).toEqual(['rider2', 'rider3']);
  expect((await listTrails()).length).toBe(1);
});

test('refuses files that are not trails', async () => {
  await expect(importTrail({ hello: 1 })).rejects.toThrow(/not a TRAILMARK/);
});
