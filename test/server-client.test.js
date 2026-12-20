// The app's server client, with a fake Supabase address, fake key and a fake client. No real account is used.
import { expect, test, vi, beforeAll } from 'vitest';

const calls = [];
let onServer = null; // what the fake server holds for a trail id
let noRulesColumn = false; // a server from before the rules were added
let mineRows = null; // what a list of my own trails answers
let duplicate = false; // the id is taken by a trail we may not see
let refuse = null;   // a server function that answers with an error
const reportRows = [{ id: 'report-c1', kind: 'closed', what: 'blocked', at_m: 30, pos: { lat: 1, lng: 2 }, by: 'u1', created_at: '2026-12-19T10:00:00Z', report_answers: [{ by: 'u2', yes: true, at: '2026-12-19T10:05:00Z' }, { by: 'u3', yes: false, at: '2026-12-19T10:06:00Z' }] }];
const result = (data) => ({ data, error: null });
const chain = (table) => {
  const q = { table, filters: [] };
  const api = {
    select: () => api, eq: (k, v) => { q.filters.push([k, v]); return api; }, order: () => api,
    maybeSingle: async () => result(table === 'trails' ? onServer : { id: 'me' }), single: async () => result({ released: 15, locked: 10 }),
    insert: (row) => { calls.push(['insert', table, row]); if (duplicate) return { then: (f) => f({ data: null, error: { code: '23505', message: 'duplicate key' } }) }; if (noRulesColumn && 'rules' in row) return { then: (f) => f({ data: null, error: { code: 'PGRST204', message: "Could not find the 'rules' column of 'trails' in the schema cache" } }) }; return { select: () => ({ single: async () => result(row) }), then: (f) => f(result(null)) }; },
    update: (row) => { calls.push(['update', table, row]); return api; },
    then: (f) => f(result(table === 'reports' ? reportRows : table === 'trails' && mineRows ? mineRows : [{ id: 'a1', state: 'open', trail: { id: 't1' } }])),
  };
  return api;
};
const fake = {
  from: chain,
  auth: { getUser: async () => result({ user: { id: 'u1', email: 'rider@example.com' } }), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }) },
  storage: { from: () => ({ upload: async (path, blob, opts) => { calls.push(['upload', path, blob.type, opts]); return result({}); } }) },
  functions: { invoke: async (name, { body }) => { calls.push(['invoke', name, body]); if (name === refuse) return { data: null, error: { message: 'Edge Function returned a non-2xx status code', context: { json: async () => ({ error: 'Go within 25 m of the place to answer' }) } } }; return result(name === 'assign-checker' ? { assigned: true } : { ok: true, cover: 0.9 }); } },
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

test('callers at the same moment share one sign-in client', async () => {
  const [a, b] = await Promise.all([server.sb(), server.sb(), server.user(), server.onUser(() => {})]);
  expect(a).toBe(b); expect(calls.filter((c) => c[0] === 'createClient').length).toBe(1);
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

test('society rules are uploaded, and a server that cannot hold them still gets the trail', async () => {
  const rules = { bikeGate: 'Main Gate', liftRule: null, curfewHour: 22, entryCheck: null, rawNote: null }, t = { id: 'trail-c009', place: 'Green Park', gate: 'Gate 2', tower: 'Tower B', line: [{ lat: 1, lng: 2 }, { lat: 1, lng: 3 }] };
  const last = () => calls.filter((c) => c[0] === 'insert' && c[1] === 'trails').at(-1)[2];
  expect(await server.uploadTrail({ ...t, rules: { ...rules, extra: 'x' } })).toEqual({ assigned: true }); expect(last().rules).toEqual(rules);
  noRulesColumn = true;
  expect(await server.uploadTrail({ ...t, rules })).toEqual({ assigned: true, rulesLeft: true }); expect(last()).not.toHaveProperty('rules');
  expect(await server.uploadTrail(t)).toEqual({ assigned: true });
  noRulesColumn = false;
  expect((await server.downloadTrail({ ...t, stops: [], inside: [], owner: 'u2', created_at: '2026-12-20T10:00:00Z', rules: { curfewHour: 23, liftRule: 'Fly' } })).rules).toMatchObject({ curfewHour: 23, liftRule: null });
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

test('reports and answers go to the server with only the last GPS readings', async () => {
  const fixes = Array.from({ length: 30 }, (_, i) => ({ lat: 1, lng: 2, acc: 5, t: i, speed: 1, extra: 'x' }));
  await server.sendReport('trail-c001', { id: 'report-c2', kind: 'hazard', what: 'dog', at: 12, pos: { lat: 9, lng: 9 } }, fixes);
  const [, name, body] = calls.at(-1);
  expect(name).toBe('report-add');
  expect(body).toMatchObject({ trail_id: 'trail-c001', id: 'report-c2', kind: 'hazard', what: 'dog', at_m: 12 });
  expect(body.pos).toBeUndefined();                                              // the server works out the place
  expect(body.fixes.length).toBe(20);
  expect(body.fixes[0]).toEqual({ lat: 1, lng: 2, acc: 5, t: 10, mock: false });
  refuse = 'report-answer';
  await expect(server.sendAnswer('report-c1', true, fixes)).rejects.toThrow('Go within 25 m of the place to answer');
  refuse = null;
});

test('server reports join the trail on the phone; your own carry this phone\'s id', async () => {
  const mine = await trails.me();
  await trails.saveTrail({ id: 'trail-c003', place: 'Green Park', gate: 'Gate 2', tower: 'Tower B', line: [{ lat: 1, lng: 2 }, { lat: 1, lng: 3 }], reports: [], fromServer: true });
  const t = await server.pullReports(await trails.getTrail('trail-c003'));
  expect(t.reports).toEqual([{ id: 'report-c1', kind: 'closed', what: 'blocked', at: 30, pos: { lat: 1, lng: 2 }, by: mine, createdAt: Date.parse('2026-12-19T10:00:00Z'), confirms: [{ by: 'u2', at: Date.parse('2026-12-19T10:05:00Z') }], clears: [{ by: 'u3', at: Date.parse('2026-12-19T10:06:00Z') }], pretend: false, server: true }]);
  expect((await trails.getTrail('trail-c003')).reports.length).toBe(1);            // saved for offline use and file sharing
  expect(await server.reportsOnline(t)).toBe(true);
  expect(await server.reportsOnline({ ...t, fromServer: false })).toBe(false);     // a trail only on this phone keeps reports local
});

test('points come from the server view', async () => { expect(await server.points()).toEqual({ released: 15, locked: 10 }); });

test('the clip check is a server call; the app never holds the AI key', async () => {
  await server.clipCheck('trail-c001');
  expect(calls.at(-1)).toEqual(['invoke', 'clip-check', { trail_id: 'trail-c001' }]);
  const fs = await import('node:fs');
  const app = ['server.js', 'trails.js', 'share.js'].map((f) => fs.readFileSync(new URL('../src/lib/' + f, import.meta.url), 'utf8')).join('');
  expect(app).not.toMatch(/GEMINI_API_KEY|generativelanguage/);
});

test('how a check stands: waiting, done, or free to ask again', async () => {
  const late = new Date(Date.now() - 1000).toISOString(), soon = new Date(Date.now() + 1e6).toISOString(), at = async (status, a = []) => { onServer = { owner: 'u1', status, check_assignments: a }; return (await server.trailStatus('trail-c001')).status; };
  expect(await at('new')).toBe('new'); expect(await at('checked')).toBe('checked');
  expect(await at('checking', [{ state: 'open', expires_at: soon }])).toBe('checking');
  expect(await at('checking', [{ state: 'open', expires_at: late }])).toBe('new');      // ran out of time
  onServer = { owner: 'u1', status: 'new', gate_code_ok: true }; expect((await server.trailStatus('trail-c001')).gateOk).toBe(true);
  onServer = null; expect(await server.trailStatus('trail-c001')).toBe(null);
  await server.askChecker('trail-c001'); expect(calls.at(-1)).toEqual(['invoke', 'assign-checker', { trail_id: 'trail-c001' }]);
});

test('your own uploaded trail comes back as yours, and never over a copy already on the phone', async () => {
  const row = { id: 'trail-c020', owner: 'u1', place: 'Green Park', gate: 'Gate 2', tower: 'Tower B', line: [{ lat: 1, lng: 2 }, { lat: 1, lng: 3 }], stops: [], inside: [], status: 'checked', created_at: '2026-12-20T10:00:00Z' };
  mineRows = [{ id: row.id }]; expect(await server.myTrails()).toEqual([{ id: row.id }]); mineRows = null;
  onServer = row; const t = await server.downloadMine(row.id);
  expect(t).toMatchObject({ createdBy: await trails.me(), makerAccount: 'u1', onServer: true, serverStatus: 'checked' });
  await trails.saveTrail({ ...t, tower: 'Tower B, my note' }); expect((await server.downloadMine(row.id)).tower).toBe('Tower B, my note');
  onServer = null; await expect(server.downloadMine('trail-none')).rejects.toThrow('Trail not found');
});

test('an id taken by a trail we cannot see gives a clear message', async () => {
  duplicate = true; await expect(server.uploadTrail({ id: 'trail-c030', place: 'a', gate: 'b', tower: 'c', line: [{ lat: 1, lng: 2 }, { lat: 1, lng: 3 }] })).rejects.toThrow('Someone else already shared this trail'); duplicate = false;
});

test('an upload says how it was recorded, with a mark of the phone that is not its id', async () => {
  const t = { id: 'trail-c9', place: 'Green Park', gate: 'Gate 2', tower: 'Tower B', line: [{ lat: 1, lng: 2 }, { lat: 1, lng: 3 }], stops: [], inside: [] };
  await server.uploadTrail({ ...t, sourceTag: 'guard-pinned' });
  const row = calls.filter((c) => c[0] === 'insert' && c[1] === 'trails').at(-1)[2], mark = await server.phoneMark('trail-c9');
  expect(row).toMatchObject({ source_tag: 'guard-pinned', maker_phone: mark }); expect(mark).toMatch(/^[0-9a-f]{16}$/);
  expect(await server.phoneMark('another')).not.toBe(mark); expect(mark).not.toContain((await trails.me()).slice(0, 8));
});

test('a walk of a new trail: the answer, a refusal with its reason, and no internet', async () => {
  const walk = { raw: [], steps: 5, wifi: null };
  expect(await server.verifyWalk('t1', walk)).toMatchObject({ ok: true });
  expect(calls.at(-1)[2]).toMatchObject({ trail_id: 't1', steps: 5, phone: await server.phoneMark('t1') });
  const real = fake.functions.invoke, says = (status, body) => { fake.functions.invoke = async () => ({ data: null, error: { message: 'x', context: status && { status, json: async () => body } } }); };
  try {
    says(409, { error: 'You can check at most 3 trails a day', reason: 'day_limit' }); expect(await server.verifyWalk('t1', walk)).toEqual({ reason: 'day_limit', error: 'You can check at most 3 trails a day' });
    says(404, {}); expect((await server.verifyWalk('t1', walk)).reason).toBe('missing');
    says(503, {}); expect(await server.verifyWalk('t1', walk)).toEqual({ offline: true });
    says(null); expect(await server.verifyWalk('t1', walk)).toEqual({ offline: true });
    fake.functions.invoke = () => new Promise(() => {}); expect(await server.verifyWalk('t1', walk, 20)).toEqual({ offline: true });
  } finally { fake.functions.invoke = real; }
});
