// An unfinished recording: saved, rebuilt, and joined only where it stopped.
import { expect, test, beforeEach } from 'vitest';
import { useStore, saveDraft, getDraft, clearDraft, listTrails, getTrail } from '../src/lib/trails.js';
import { draftOf, recFrom, goesOn, recSecs } from '../src/lib/draft.js';
import { Track } from '../src/lib/geo.js';
import { fakeWalk, demoLine } from '../src/lib/sim.js';

beforeEach(() => { const m = new Map(); useStore({ get: async (k, d) => (m.has(k) ? structuredClone(m.get(k)) : d), set: async (k, v) => { m.set(k, structuredClone(v)); }, del: async (k) => { m.delete(k); } }); });
const walk = fakeWalk(demoLine, { seed: 5 }), half = walk.slice(0, 60), T0 = 1_000_000;
const recOf = (raw) => { const track = new Track(); raw.forEach((f) => track.add(f)); return { id: 'draft-0001', track, raw, startedAt: T0, lastAt: T0 + 60e3, gapMs: 0, wifi: {} }; };
const names = { place: 'Green Park', gate: 'Gate 2', tower: 'Tower B' }, info = { step: 'walk', names, gateProof: null, steps: 80 };

test('a draft comes back with the same path, photos and steps', async () => {
  const r = recOf(half); await saveDraft(draftOf(r, info), { stops: [{ id: 's', at: 5, photo: 'data:image/jpeg;base64,AA' }], inside: [], rules: null });
  await saveDraft(draftOf(r, info));                                    // the light save keeps the photos
  const d = await getDraft(), b = recFrom(d, T0 + 3660e3);
  expect(d.stops.length).toBe(1); expect(d.names).toEqual(names); expect(b.stepsBefore).toBe(80);
  expect(b.track.points).toEqual(r.track.points); expect(b.track.length).toBe(r.track.length);
  expect(recSecs(b, b.lastAt)).toBe(60);                                // the hour the app was closed is not walking time
});

test('a draft is not a trail: it cannot be listed, followed, shared or checked', async () => {
  await saveDraft(draftOf(recOf(half), info), { stops: [], inside: [], rules: null });
  expect(await listTrails()).toEqual([]); expect(await getTrail('draft-0001')).toBe(null);
  await clearDraft(); expect(await getDraft()).toBe(null);
});

test('after a reopen nothing is recorded until the rider is back where it stopped', async () => {
  await saveDraft(draftOf(recOf(half), info), { stops: [], inside: [], rules: null });
  const r = recFrom(await getDraft(), T0 + 120e3), end = r.track.points.at(-1), far = { lat: end.lat + 80 / 111195, lng: end.lng, acc: 5, t: 1 };
  expect(goesOn(r, far).add).toBe(false); expect(goesOn(r, far).away).toBeCloseTo(80, 0);
  expect(goesOn(r, { ...end, acc: 60 }).add).toBe(false);               // too vague to trust
  expect(goesOn(r, { ...end, acc: 5 })).toMatchObject({ add: true, joined: true });
  expect(goesOn(r, far)).toEqual({ add: true, away: 0 });               // from here on it is a normal recording
});

test('photos of an older draft never join a new one', async () => {
  await saveDraft(draftOf(recOf(half), info), { stops: [{ id: 's' }], inside: [], rules: null });
  await saveDraft({ ...draftOf(recOf(half), info), id: 'draft-0002' });
  expect((await getDraft()).stops).toEqual([]);
});
