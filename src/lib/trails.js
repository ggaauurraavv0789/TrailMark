// Saved trails, photos and clips on this phone. Nothing leaves the phone unless it is shared as a file.
import * as db from './db.js';
import { privacyProblem } from './privacy.js';
export { privacyProblem };

let kv = db;
/** Tests pass an in-memory store with get, set and del. */
export const useStore = (s) => { kv = s; };

/** A random id for this phone. It marks trails made here, so a maker can never check their own trail. */
export async function me() {
  let id = await kv.get('me', null);
  if (!id) { id = db.uid(); await kv.set('me', id); }
  return id;
}

/** The account signed in on this phone, kept so it is also known without internet. */
export const account = () => kv.get('account', null);
export const setAccount = (id) => (id ? kv.set('account', id) : kv.del('account'));
/** Writes the maker's account into a trail made on this phone, so their other phones are recognised too. */
export async function withMaker(t) {
  if (!t || t.makerAccount || t.demo || t.createdBy !== await me()) return t;
  const a = await account(); return a ? { ...t, makerAccount: a } : t;
}

// An unfinished recording. It is not in the trail list, so it cannot be followed, shared, uploaded or checked.
// Photos are kept apart from the path, so saving every few seconds stays small.
export const saveDraft = (walk, media) => Promise.all([kv.set('draft', walk), ...(media ? [kv.set('draft:media', { ...media, id: walk.id })] : [])]);
export async function getDraft() {
  const [d, m] = await Promise.all([kv.get('draft', null), kv.get('draft:media', null)]);
  return d && { stops: [], inside: [], rules: null, ...(m?.id === d.id ? m : {}), ...d };
}
export const clearDraft = () => Promise.all([kv.del('draft'), kv.del('draft:media')]);

export async function listTrails() {
  const ids = await kv.get('trails', []);
  const all = await Promise.all(ids.map((id) => kv.get('trail:' + id, null)));
  return all.filter(Boolean).sort((a, b) => b.createdAt - a.createdAt);
}
export const getTrail = (id) => kv.get('trail:' + id, null);

export async function saveTrail(t) {
  for (const f of ['place', 'gate', 'tower']) {
    if (!t[f]?.trim()) throw new Error(`Missing ${f}`);
    const p = privacyProblem(t[f]); if (p) throw new Error(p);
  }
  for (const s of [...(t.stops || []), ...(t.inside || [])]) { const p = privacyProblem(s.note); if (p) throw new Error(p); }
  if (t.rules?.rawNote) { const p = privacyProblem(t.rules.rawNote); if (p) throw new Error(p); }
  if (!Array.isArray(t.line) || t.line.length < 2) throw new Error('The path is empty');
  const ids = await kv.get('trails', []);
  if (!ids.includes(t.id)) await kv.set('trails', [...ids, t.id]);
  await kv.set('trail:' + t.id, t);
  return t;
}

export async function deleteTrail(id) {
  const t = await getTrail(id);
  for (const m of mediaIds(t)) await kv.del('media:' + m);
  await kv.set('trails', (await kv.get('trails', [])).filter((x) => x !== id));
  await kv.del('trail:' + id);
}

/** Photos are data URLs, clips are Blobs. Returns the id to keep in the trail. */
export async function saveMedia(data) { const id = db.uid(); await kv.set('media:' + id, data); return id; }
/** Stores media under a known id (used when a shared trail arrives). */
export const putMedia = (id, data) => kv.set('media:' + id, data);
export const getMedia = (id) => (id ? kv.get('media:' + id, null) : Promise.resolve(null));
export const mediaIds = (t) => (t ? [...(t.stops || []).map((s) => s.photo), ...(t.inside || []).map((s) => s.media)].filter(Boolean) : []);

/** Gates set up on this phone for the guard screen: { id, place, gate, secret, createdAt }. */
export const listGates = () => kv.get('gates', []);
export async function saveGate(g) {
  for (const f of ['place', 'gate']) { if (!g[f]?.trim()) throw new Error(`Missing ${f}`); const p = privacyProblem(g[f]); if (p) throw new Error(p); }
  const all = (await listGates()).filter((x) => x.id !== g.id); await kv.set('gates', [...all, g]); return g;
}
export const deleteGate = async (id) => kv.set('gates', (await listGates()).filter((x) => x.id !== id));
