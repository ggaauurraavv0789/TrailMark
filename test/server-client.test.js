// The app's server client, with a fake Supabase address, fake key and a fake client. No real account is used.
import { expect, test, vi, beforeAll } from 'vitest';

const calls = [];
let onServer = null; // what the fake server holds for a trail id
const result = (data) => ({ data, error: null });
const chain = (table) => {
  const q = { table, filters: [] };
  const api = {
    select: () => api, eq: (k, v) => { q.filters.push([k, v]); return api; },
    maybeSingle: async () => result(table === 'trails' ? onServer : { id: 'me' }), single: async () => result({ released: 15, locked: 10 }),
    insert: (row) => { calls.push(['insert', table, row]); return { select: () => ({ single: async () => result(row) }), then: (f) => f(result(null)) }; },
    update: (row) => { calls.push(['update', table, row]); return api; },
    then: (f) => f(result([{ id: 'a1', state: 'open', trail: { id: 't1' } }])),
  };
  return api;
};
const fake = {
  from: chain,
  auth: { getUser: async () => result({ user: { id: 'u1', email: 'rider@example.com' } }), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }) },
  storage: { from: () => ({ upload: async (path, blob, opts) => { calls.push(['upload', path, blob.type, opts]); return result({}); } }) },
  functions: { invoke: async (name, { body }) => { calls.push(['invoke', name, body]); return result(name === 'assign-checker' ? { assigned: true } : { ok: true, cover: 0.9 }); } },
};
vi.mock('@supabase/supabase-js', () => ({ createClient: (url, key) => { calls.push(['createClient', url, key]); return fake; } }));

let server, trails;
beforeAll(async () => {
  vi.stubEnv('VITE_SUPABASE_URL', 'https://fake-project.supabase.co');
  vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'fake-anon-key-for-tests');
  trails = await import('../src/lib/trails.js');
  const m = new Map(); trails.useStore({ get: async (k, d) => (m.has(k) ? m.get(k) : d), set: async (k, v) => { m.set(k, v); }, del: async (k) => { m.delete(k); } });
  server = await import('../src/lib/server.js');
});

test('turns on only with an address and a key', () => {
  expect(server.serverReady).toBe(true);
});

test('upload sends the trail without the raw GPS, uploads each photo, checks the gate code, then asks for a checker', async () => {
  const photo = await trails.saveMedia('data:image/jpeg;base64,AAAA');
  const r = await server.uploadTrail({ id: 'trail-c001', place: 'Green Park', gate: 'Gate 2', tower: 'Tower B', line: [{ lat: 1, lng: 2 }, { lat: 1, lng: 3 }], stops: [{ id: 's', at: 1, photo }], inside: [], proof: { gate: { code: '123456', at: 5 }, steps: 9, secs: 60, checks: [], raw: [{ lat: 1 }] } });
  expect(r).toEqual({ assigned: true });
  const ins = calls.find((c) => c[0] === 'insert' && c[1] === 'trails')[2];
  expect(ins.proof.raw).toBeUndefined(); expect(ins.proof.gate.code).toBe('123456');
  expect(calls.find((c) => c[0] === 'upload')[1]).toBe(`trail-c001/${photo}`);
  expect(calls.filter((c) => c[0] === 'invoke').map((c) => c[1])).toEqual(['gate-verify', 'assign-checker']);
  expect(calls.find((c) => c[0] === 'createClient').slice(1)).toEqual(['https://fake-project.supabase.co', 'fake-anon-key-for-tests']);
});

test('a check walk goes to the server, which decides', async () => {
  expect(await server.submitCheck('a1', [{ lat: 1, lng: 2, acc: 5, t: 1 }], 10)).toEqual({ ok: true, cover: 0.9 });
  expect(calls.at(-1)).toEqual(['invoke', 'submit-check', { assignment_id: 'a1', raw: [{ lat: 1, lng: 2, acc: 5, t: 1 }], steps: 10, wifi: null }]);
});

test('a trail that is being checked or is checked is not changed again', async () => {
  const t = { id: 'trail-c002', place: 'Green Park', gate: 'Gate 2', tower: 'Tower B', line: [{ lat: 1, lng: 2 }, { lat: 1, lng: 3 }], stops: [], inside: [] };
  for (const status of ['checking', 'checked']) {
    onServer = { id: t.id, owner: 'u1', status }; const n = calls.length;
    await expect(server.uploadTrail(t)).rejects.toThrow(/share a new trail/);
    expect(calls.slice(n).some((c) => c[0] === 'update' || c[0] === 'upload')).toBe(false);
  }
  onServer = null;
});

test('points come from the server view', async () => { expect(await server.points()).toEqual({ released: 15, locked: 10 }); });

test('the clip check is a server call; the app never holds a Gemini key', async () => {
  await server.clipCheck('trail-c001');
  expect(calls.at(-1)).toEqual(['invoke', 'clip-check', { trail_id: 'trail-c001' }]);
  const fs = await import('node:fs');
  const app = ['server.js', 'trails.js', 'share.js'].map((f) => fs.readFileSync(new URL('../src/lib/' + f, import.meta.url), 'utf8')).join('');
  expect(app).not.toMatch(/GEMINI_API_KEY|generativelanguage/);
});
