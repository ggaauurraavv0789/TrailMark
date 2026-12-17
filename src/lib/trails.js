// Saved trails, photos and clips on this phone. Nothing leaves the phone unless it is shared as a file.
import * as db from './db.js';

let kv = db;
/** Tests pass an in-memory store with get, set and del. */
export const useStore = (s) => { kv = s; };

/** A random id for this phone. It marks trails made here, so a maker can never check their own trail. */
export async function me() {
  let id = await kv.get('me', null);
  if (!id) { id = db.uid(); await kv.set('me', id); }
  return id;
}

/** Text that looks like a phone number or a flat number. Trails must not hold either. */
export function privacyProblem(text = '') {
  if (/(\+?91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}\b/.test(text)) return 'Remove the phone number';
  if (/\b(flat|apt|apartment|room|house|door)\s*(no\.?|number|#)?\s*[a-z]?-?\d+/i.test(text)) return 'Remove the flat or house number. Trails end at the tower';
  return null;
}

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
