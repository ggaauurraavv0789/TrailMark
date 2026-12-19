// Search on Home. Trails on this phone are matched here, without internet. Places come from Photon, a free OpenStreetMap search
// made for typing. It is asked only after a pause in typing, one question at a time, and the same question is not sent twice.
import { metres } from './geo.js';
import { isChecked } from './format.js';
import * as db from './db.js';

export const PHOTON = 'https://photon.komoot.io/api/';
export const SEARCH = { pause: 300, letters: 3, trails: 3, places: 6, recent: 8, wait: 6000, kept: 30, trailNear: 150 };

const tidy = (s) => String(s ?? '').normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim();
const wordsOf = (q) => tidy(q).split(' ').filter(Boolean);
const end = (t) => t.line.at(-1);
/** Metres between two places, or null when one is not known. */
export const away = (a, b) => (Number.isFinite(a?.lat) && Number.isFinite(b?.lat) ? metres(a, b) : null);

/** Cuts text into [{ t, hit }], so the letters that were typed can be shown in bold. A Hindi vowel sign stays with its letter. */
export function marks(text, q) {
  const s = String(text ?? '').normalize('NFC'), words = wordsOf(q).sort((a, b) => b.length - a.length);
  if (!words.length) return [{ t: s, hit: false }];
  const re = new RegExp(`((?:${words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})\\p{M}*)`, 'giu');
  return s.split(re).map((t, i) => ({ t, hit: i % 2 === 1 })).filter((x) => x.t);
}

/** Saved trails whose society, gate, tower or stop notes have every typed word. Names count before notes, then the nearest comes first. */
export function searchTrails(trails, q, me = null) {
  const words = wordsOf(q); if (!words.length) return [];
  return trails.map((t) => {
    const name = tidy(`${t.tower} ${t.place} ${t.gate}`), notes = tidy((t.stops || []).map((s) => `${s.sign || ''} ${s.note || ''}`).join(' '));
    if (!words.every((w) => name.includes(w) || notes.includes(w))) return null;
    const rank = words.every((w) => name.includes(w)) ? (` ${name}`.includes(` ${words[0]}`) ? 0 : 1) : 2;
    return { trail: t, rank, far: away(me, t.line[0]) };
  }).filter(Boolean).sort((a, b) => a.rank - b.rank || (a.far ?? Infinity) - (b.far ?? Infinity)).slice(0, SEARCH.trails);
}

/** Reads Photon's answer into [{ id, name, address, lat, lng }]. Broken entries are left out; a broken answer throws. */
export function readPlaces(d) {
  if (!Array.isArray(d?.features)) throw new Error('bad answer');
  const out = [], seen = new Set();
  for (const f of d.features) {
    const p = f?.properties || {}, [lng, lat] = f?.geometry?.coordinates || [];
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) continue;
    const street = [p.housenumber, p.street].filter(Boolean).join(' '), name = String(p.name || street || p.city || '').slice(0, 80); if (!name) continue;
    const address = [...new Set([street, p.locality, p.district, p.city, p.state].filter((x) => x && x !== name))].slice(0, 3).join(', ').slice(0, 120);
    const key = `${name}|${address}`; if (seen.has(key)) continue;
    seen.add(key); out.push({ id: `${p.osm_type || ''}${p.osm_id || key}`, name, address, lat, lng });
  }
  return out.slice(0, SEARCH.places);
}

/** Asks Photon once. near: results around here come first. It is rounded to about 1 km, which is enough for that. */
export async function askPlaces(q, { near, lang = 'en', fetchFn = fetch, signal } = {}) {
  const u = new URL(PHOTON); u.searchParams.set('q', q.trim()); u.searchParams.set('limit', SEARCH.places + 2);
  if (lang === 'en') u.searchParams.set('lang', 'en');                      // without it, names come in the local script
  if (near) { u.searchParams.set('lat', near.lat.toFixed(2)); u.searchParams.set('lon', near.lng.toFixed(2)); }
  const res = await fetchFn(u.toString(), { signal });
  if (!res.ok) throw new Error(`search ${res.status}`);
  return readPlaces(await res.json());
}

/**
 * The place search while typing. on({ state, list, q }) is called with each change:
 * 'idle' (too few letters), 'loading', 'ok', 'empty', 'offline' or 'error'. An answer to older letters is never shown.
 */
export class PlaceSearch {
  constructor({ on, fetchFn, online = () => navigator.onLine !== false }) { this.on = on; this.fetchFn = fetchFn; this.online = online; this.kept = new Map(); this.q = ''; this.opts = {}; }
  tell(state, list = []) { this.on({ state, list, q: this.q }); }
  stop() { clearTimeout(this.timer); clearTimeout(this.limit); this.call?.abort(); this.call = null; }
  type(q, opts = {}) {
    this.stop(); this.q = q.trim(); this.opts = opts;
    if ([...this.q].length < SEARCH.letters) { this.tell('idle'); return; }
    const old = this.kept.get(this.key()); if (old) { this.tell(old.length ? 'ok' : 'empty', old); return; }
    if (!this.online()) { this.tell('offline'); return; }
    this.tell('loading'); this.timer = setTimeout(() => this.ask(), SEARCH.pause);
  }
  key() { const n = this.opts.near; return `${tidy(this.q)}|${this.opts.lang || ''}|${n ? `${n.lat.toFixed(2)},${n.lng.toFixed(2)}` : ''}`; }
  /** Try again, or search at once when Enter is pressed. */
  again() { this.stop(); if ([...this.q].length < SEARCH.letters) return; if (!this.online()) { this.tell('offline'); return; } this.tell('loading'); this.ask(); }
  async ask() {
    const c = this.call = new AbortController(), key = this.key(); this.limit = setTimeout(() => c.abort(), SEARCH.wait);
    let list = null;
    try {
      const gone = new Promise((_, no) => { c.signal.addEventListener('abort', () => no(new Error('stopped'))); });
      list = await Promise.race([askPlaces(this.q, { ...this.opts, ...(this.fetchFn && { fetchFn: this.fetchFn }), signal: c.signal }), gone]);
    } catch { /* told below */ }
    if (this.call !== c) return;
    clearTimeout(this.limit); this.call = null;
    if (!list) { this.tell(this.online() ? 'error' : 'offline'); return; }
    if (this.kept.size >= SEARCH.kept) this.kept.delete(this.kept.keys().next().value);
    this.kept.set(key, list); this.tell(list.length ? 'ok' : 'empty', list);
  }
}

/** The saved trail that ends nearest to a place, within 150 m. A checked trail goes before a new one. The sample trail is never offered. */
export function trailTo(place, trails) {
  return trails.filter((t) => !t.demo && t.line?.length > 1).map((t) => ({ t, m: metres(end(t), place) })).filter((x) => x.m <= SEARCH.trailNear)
    .sort((a, b) => isChecked(b.t) - isChecked(a.t) || a.m - b.m)[0]?.t ?? null;
}

// Recent picks stay on this phone.
const same = (a, b) => a.kind === b.kind && a.id === b.id;
export const addRecent = (list, x) => [x, ...list.filter((y) => !same(x, y))].slice(0, SEARCH.recent);
export const dropRecent = (list, x) => list.filter((y) => !same(x, y));
export const getRecent = () => db.get('recentSearch', []);
export const setRecent = (list) => db.set('recentSearch', list);
