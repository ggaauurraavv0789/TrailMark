import { expect, test, beforeEach } from 'vitest';
import { secondPersonCheck, addCheck, mergeChecks, fromGate } from '../src/lib/checks.js';
import { isChecked } from '../src/lib/format.js';
import { fakeWalk, demoLine } from '../src/lib/sim.js';
import { useStore, me, account, setAccount, withMaker, saveTrail, getTrail, saveMedia, getMedia, listTrails } from '../src/lib/trails.js';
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

test('rules travel in the file, the walking time stays on the phone', async () => {
  const rules = { bikeGate: 'Gate 2 (Service)', liftRule: 'Stairs Only', curfewHour: 23, entryCheck: 'MyGate', rawNote: 'Stairs only' };
  useStore(memory()); await saveTrail({ ...trail, rules, lastDurationSec: 99, lastDurationDone: true });
  const file = JSON.parse(JSON.stringify(await exportTrail('t'))); expect(file.trail.rules).toEqual(rules); expect(file.trail).not.toHaveProperty('lastDurationSec');
  useStore(memory()); await importTrail(file); expect((await getTrail('t')).rules).toEqual(rules);
  // A file without rules keeps the ones here, a made-up value is dropped, and the time here is kept.
  await saveTrail({ ...(await getTrail('t')), lastDurationSec: 50 });
  await importTrail({ ...file, trail: { ...file.trail, rules: undefined, lastDurationSec: 1 } }); expect(await getTrail('t')).toMatchObject({ rules, lastDurationSec: 50 });
  await importTrail({ ...file, trail: { ...file.trail, rules: { liftRule: 'Jump', curfewHour: 0 } } }); expect((await getTrail('t')).rules).toMatchObject({ liftRule: null, curfewHour: 0 });
});

test('refuses files that are not trails', async () => {
  await expect(importTrail({ hello: 1 })).rejects.toThrow(/not a TRAILMARK/);
});

test('the maker is recognised by phone id or by account, also on a second phone', () => {
  const mine = { ...trail, makerAccount: 'acc-1' }, go = (t, by, account) => secondPersonCheck(t, by, walk, steps, 1, { account });
  expect(go(mine, 'new-phone', 'acc-1')).toEqual({ counted: false, reason: 'own' });
  expect(go(mine, 'maker', 'acc-2').counted).toBe(false);                       // same phone, another account
  expect(go({ ...trail, createdBy: 'acc-1' }, 'new-phone', 'acc-1').counted).toBe(false);   // a downloaded trail names the account
  const other = go(mine, 'rider2', 'acc-2'); expect(other.check).toMatchObject({ ok: true, account: 'acc-2' });
  expect(isChecked(addCheck(mine, other.check))).toBe(true);
  // Walked on a second phone before the maker's account was in the file: not counted once the copies meet.
  const c = go(trail, 'new-phone', 'acc-1').check;
  expect(isChecked({ ...mine, checks: mergeChecks([], [c]) })).toBe(false); expect(addCheck(mine, c).checks).toEqual([]);
  expect(isChecked({ ...trail, serverStatus: 'checked' })).toBe(true); expect(isChecked({ ...trail, serverStatus: 'checking' })).toBe(false);
});

test('a shared file carries the maker account, so their other phone cannot check it', async () => {
  const m = new Map(), kv = { get: async (k, d) => (m.has(k) ? m.get(k) : d), set: async (k, v) => { m.set(k, v); }, del: async (k) => { m.delete(k); } }; useStore(kv);
  await setAccount('acc-1'); await saveTrail({ ...trail, createdBy: await me() });
  const file = await exportTrail('t'); expect(file.trail.makerAccount).toBe('acc-1');
  m.clear(); const t = await importTrail(file); await setAccount('acc-1');
  expect(secondPersonCheck(t, await me(), walk, steps, 1, { account: await account() })).toEqual({ counted: false, reason: 'own' });
  expect((await withMaker({ ...trail, createdBy: 'someone' })).makerAccount).toBeUndefined();      // never put your account on another person's trail
});
