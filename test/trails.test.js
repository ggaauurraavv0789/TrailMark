import { expect, test, beforeEach } from 'vitest';
import { useStore, me, listTrails, getTrail, saveTrail, deleteTrail, saveMedia, getMedia, privacyProblem } from '../src/lib/trails.js';
import { demoLine } from '../src/lib/sim.js';
import { cleanRules } from '../src/lib/rules.js';
import { LIMITS } from '../src/lib/limits.js';

const memory = () => { const m = new Map(); return { get: async (k, d) => (m.has(k) ? m.get(k) : d), set: async (k, v) => { m.set(k, v); }, del: async (k) => { m.delete(k); }, m }; };
let store; beforeEach(() => { store = memory(); useStore(store); });
const trail = (over = {}) => ({ id: 't1', place: 'Green Park Society', gate: 'Gate 2', tower: 'Tower B', line: demoLine, stops: [], inside: [], createdAt: 1, ...over });

test('every limit is a number', () => {
  for (const [k, v] of Object.entries(LIMITS)) expect(typeof v, k).toBe('number');
});

test('this phone keeps one id', async () => {
  const a = await me(); expect(a).toBeTruthy(); expect(await me()).toBe(a);
});

test('save, list, read and delete a trail with its photo', async () => {
  const photo = await saveMedia('data:image/jpeg;base64,AAAA');
  await saveTrail(trail({ stops: [{ id: 's1', at: 40, photo }] }));
  await saveTrail(trail({ id: 't2', createdAt: 2 }));
  expect((await listTrails()).map((t) => t.id)).toEqual(['t2', 't1']);
  expect((await getTrail('t1')).stops[0].photo).toBe(photo);
  expect(await getMedia(photo)).toMatch(/^data:image/);
  await deleteTrail('t1');
  expect((await listTrails()).map((t) => t.id)).toEqual(['t2']);
  expect(await getMedia(photo)).toBe(null);
});

test('saving again does not duplicate', async () => {
  await saveTrail(trail()); await saveTrail(trail({ tower: 'Tower C' }));
  const all = await listTrails(); expect(all.length).toBe(1); expect(all[0].tower).toBe('Tower C');
});

test('refuses missing fields, an empty path and private details', async () => {
  await expect(saveTrail(trail({ gate: ' ' }))).rejects.toThrow(/gate/);
  await expect(saveTrail(trail({ line: [] }))).rejects.toThrow(/empty/);
  await expect(saveTrail(trail({ tower: 'Tower B flat 402' }))).rejects.toThrow(/flat/i);
  await expect(saveTrail(trail({ stops: [{ id: 's', at: 1, note: 'call 98765 43210' }] }))).rejects.toThrow(/phone/);
});

test('privacy check allows normal names', () => {
  for (const ok of ['Tower B', 'Gate 2', 'Block C-4', 'Lift lobby near the temple']) expect(privacyProblem(ok), ok).toBe(null);
  for (const bad of ['Flat 1203', 'flat no. 4', '+91 9876543210', '9876543210']) expect(privacyProblem(bad), bad).toBeTruthy();
});

test('the sample trail has rules, also when an older version saved it without them', async () => {
  const m = new Map(); useStore({ get: async (k, d) => (m.has(k) ? m.get(k) : d), set: async (k, v) => { m.set(k, v); }, del: async (k) => { m.delete(k); } });
  const { ensureDemoTrail, DEMO_RULES } = await import('../src/lib/demo.js');
  const id = await ensureDemoTrail(), t = await getTrail(id);
  expect(t.rules).toEqual(DEMO_RULES); expect(cleanRules(DEMO_RULES)).toEqual(DEMO_RULES);
  const { rules, ...older } = t; await saveTrail({ ...older, lastDurationSec: 40 });
  await ensureDemoTrail(); expect(await getTrail(id)).toMatchObject({ rules: DEMO_RULES, lastDurationSec: 40 });
});

test('a notice with a phone number is never saved', async () => {
  await expect(saveTrail(trail({ rules: { liftRule: 'Any Lift', rawNote: 'call 9876543210' } }))).rejects.toThrow(/phone number/);
});

test('who recorded a trail is only a label, and a file cannot claim a verified gate', async () => {
  const { sourceText, isChecked } = await import('../src/lib/format.js'), { importTrail, exportTrail } = await import('../src/lib/share.js');
  const t = { id: 'src-1', place: 'Green Park', gate: 'Gate 2', tower: 'Tower B', line: [{ lat: 1, lng: 2 }, { lat: 1, lng: 2.001 }], stops: [], inside: [], createdBy: 'someone', createdAt: 1, checks: [] };
  const open = (more) => importTrail({ format: 'trailmark-trail', version: 1, trail: { ...t, ...more }, media: {} });
  const seeded = await open({ sourceTag: 'store-seeded', gateOk: true });
  expect(sourceText(seeded)).toBe('Recorded by a store'); expect(seeded.gateOk).toBeUndefined(); expect(isChecked(seeded)).toBe(false);
  expect(sourceText(await open({ id: 'src-2', sourceTag: 'police' }))).toBe(null); expect(sourceText(t)).toBe(null); expect(sourceText({ demo: true, sourceTag: 'rider' })).toBe(null);
  await saveTrail({ ...seeded, gateOk: true }); expect((await exportTrail('src-1')).trail.gateOk).toBeUndefined();
  expect((await open({})).gateOk).toBe(true);                       // what the server said earlier stays
});
