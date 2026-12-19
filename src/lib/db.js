// Everything lives on the phone. 'strict' puts each write on the disk at once: without it a sudden power loss can damage the
// end of the database, and then every later write is lost too (seen on an emulator).
const SAFE = { durability: 'strict' };
const open = () => new Promise((ok, no) => { const r = indexedDB.open('trailmark', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
let h; const db = () => (h ||= open());
export const get = async (k, d) => { const o = await db(); return new Promise((ok, no) => { const r = o.transaction('kv').objectStore('kv').get(k); r.onsuccess = () => ok(r.result ?? d); r.onerror = () => no(r.error); }); };
export const set = async (k, v) => { const o = await db(); return new Promise((ok, no) => { const t = o.transaction('kv', 'readwrite', SAFE); t.objectStore('kv').put(v, k); t.oncomplete = ok; t.onerror = () => no(t.error); }); };
export const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
export const del = async (k) => { const o = await db(); return new Promise((ok, no) => { const t = o.transaction('kv', 'readwrite', SAFE); t.objectStore('kv').delete(k); t.oncomplete = ok; t.onerror = () => no(t.error); }); };
