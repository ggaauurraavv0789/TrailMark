// Server functions run against the real migration (in PGlite) through a store with the same shape as _shared/store.js.
import { expect, test, beforeAll } from 'vitest';
import fs from 'node:fs';
import { startDb, U } from './helpers/pg.js';
import { SHARED } from '../scripts/sync-server.mjs';
import { serve } from '../supabase/functions/_shared/http.js';
import { handler as assign } from '../supabase/functions/assign-checker/handler.js';
import { handler as submit } from '../supabase/functions/submit-check/handler.js';
import { handler as registerGate } from '../supabase/functions/gate-register/handler.js';
import { handler as verifyGate } from '../supabase/functions/gate-verify/handler.js';
import { codeAt } from '../src/lib/gatecode.js';
import { fakeWalk, demoLine } from '../src/lib/sim.js';

let as;
const store = () => ({
  trail: async (id) => (await as('server', 'select * from trails where id = $1', [id]))[0] ?? null,
  assignment: async (id) => (await as('server', 'select * from check_assignments where id = $1', [id]))[0] ?? null,
  pickChecker: async (id) => (await as('server', 'select pick_checker($1) as who', [id]))[0].who,
  recordCheck: async (id, ok, result) => (await as('server', 'select record_check($1, $2, $3) as r', [id, ok, JSON.stringify(result)]))[0].r,
  expireChecks: async () => (await as('server', 'select expire_checks() as n'))[0].n,
  gatesFor: (place, gate) => as('server', 'select id, owner, place, gate, secret from gates where place ilike $1 and gate ilike $2', [place, gate]),
  insertGate: async (g) => (await as('server', 'insert into gates (owner, place, gate, secret) values ($1, $2, $3, $4) returning id', [g.owner, g.place, g.gate, g.secret]))[0],
  setGateResult: (id, ok) => as('server', 'select set_gate_result($1, $2)', [id, ok]),
});
const deps = (who) => ({ userId: U[who], store: store() });
const shareTrail = (id, extra = {}) => as('maker', 'insert into trails (id, place, gate, tower, line, proof) values ($1, $2, $3, $4, $5, $6)', [id, 'Green Park', extra.gate ?? 'Gate 2', 'Tower B', JSON.stringify(demoLine), JSON.stringify(extra.proof ?? null)]);
const openAssignment = async (trail) => (await as('server', "select * from check_assignments where trail_id = $1 and state = 'open'", [trail]))[0];
const walk = (seed) => { const w = fakeWalk(demoLine, { seed }); return { raw: w, steps: Math.round(w.length * 1.8) }; };

beforeAll(async () => { ({ as } = await startDb()); await as('server', 'update profiles set can_check = (id <> $1)', [U.rider3]); }, 60000);

test('the server copies of shared code match the app', () => {
  for (const f of SHARED) {
    const app = fs.readFileSync(new URL('../src/lib/' + f, import.meta.url), 'utf8');
    const server = fs.readFileSync(new URL('../supabase/functions/_shared/' + f, import.meta.url), 'utf8');
    expect(server.endsWith(app), `${f} is out of date: run npm run sync:server`).toBe(true);
  }
});

test('assign-checker: only the maker can ask, and is never told who was picked', async () => {
  await shareTrail('trail-f001');
  expect((await assign({ trail_id: 'trail-f001' }, deps('rider2'))).status).toBe(403);
  const r = await assign({ trail_id: 'trail-f001' }, deps('maker'));
  expect(r).toEqual({ status: 200, body: { assigned: true } });
  expect((await assign({ trail_id: 'trail-f001' }, deps('maker'))).body.reason).toMatch(/already waiting/);
  expect((await assign({ trail_id: 'nope-nope' }, deps('maker'))).status).toBe(404);
});

test('submit-check: only the chosen person, with a real-looking walk; the server decides the result', async () => {
  const a = await openAssignment('trail-f001');
  expect(a.checker).toBe(U.rider2);
  expect((await submit({ assignment_id: a.id, ...walk(3) }, deps('maker'))).status).toBe(403);
  expect((await submit({ assignment_id: a.id, raw: [{ lat: 'x' }], steps: 1 }, deps('rider2'))).status).toBe(400);
  const r = await submit({ assignment_id: a.id, ...walk(3) }, deps('rider2'));
  expect(r.status).toBe(200); expect(r.body.ok).toBe(true);
  expect((await as('maker', 'select * from my_points'))[0].released).toBe(10);
  expect((await submit({ assignment_id: a.id, ...walk(4) }, deps('rider2'))).status).toBe(409);   // only once
});

test('submit-check: a walk somewhere else fails and the maker gets no points', async () => {
  await shareTrail('trail-f002');
  await assign({ trail_id: 'trail-f002' }, deps('maker'));
  const a = await openAssignment('trail-f002');
  const elsewhere = fakeWalk([demoLine[0], demoLine.at(-1)], { seed: 2 });
  const r = await submit({ assignment_id: a.id, raw: elsewhere, steps: Math.round(elsewhere.length * 1.8) }, deps(a.checker === U.rider2 ? 'rider2' : 'maker'));
  expect(r.body.ok).toBe(false);
  expect((await as('maker', "select state from points_ledger where trail_id = 'trail-f002' and reason = 'trail_checked'"))[0].state).toBe('cancelled');
});

test('submit-check: different Wi-Fi is noted but never fails an honest walk', async () => {
  const h = (n) => Array.from({ length: 4 }, (_, i) => (n * 10 + i).toString(16).padStart(12, '0'));
  await shareTrail('trail-f003', { proof: { wifi: { gate: h(1), tower: h(2) } } });
  await assign({ trail_id: 'trail-f003' }, deps('maker'));
  const a = await openAssignment('trail-f003');
  const r = await submit({ assignment_id: a.id, ...walk(5), wifi: { gate: h(7), tower: [...h(8), 'not a hash'] } }, deps(a.checker === U.rider2 ? 'rider2' : 'maker'));
  expect(r.body.ok).toBe(true);
  const saved = (await as('server', 'select result from check_assignments where id = $1', [a.id]))[0].result;
  expect(JSON.stringify(saved)).toMatch(/does not count against you/);
});

test('gate-register refuses private details and returns a secret once', async () => {
  expect((await registerGate({ place: 'Green Park', gate: 'Flat 402' }, deps('rider3'))).status).toBe(400);
  const r = await registerGate({ place: 'Green Park', gate: 'Gate 2' }, deps('rider3'));
  expect(r.body.secret).toMatch(/^[A-Z2-7]{32}$/);
  globalThis.gateSecret = r.body.secret;
});

test('gate-verify: the code typed at the start of recording is checked against the gate secret', async () => {
  const at = Date.now() - 120e3, rec = { startedAt: at + 2e3, endedAt: at + 90e3 };
  await shareTrail('trail-g001', { proof: { gate: { code: await codeAt(globalThis.gateSecret, at / 1000), at }, ...rec } });
  await shareTrail('trail-g002', { proof: { gate: { code: '000000', at }, ...rec } });
  await shareTrail('trail-g003', { proof: { gate: { code: null, at }, ...rec } });
  expect((await verifyGate({ trail_id: 'trail-g001' }, deps('maker'))).body.result).toBe('ok');
  expect((await as('maker', "select gate_code_ok from trails where id = 'trail-g001'"))[0].gate_code_ok).toBe(true);
  expect((await verifyGate({ trail_id: 'trail-g002' }, deps('maker'))).body.result).toBe((await codeAt(globalThis.gateSecret, at / 1000)) === '000000' ? 'ok' : 'wrong');
  expect((await verifyGate({ trail_id: 'trail-g003' }, deps('maker'))).body.result).toBe('none');
});

test("gate-verify: a code does not count from the maker's own gate, outside the recording, or from the future", async () => {
  const own = await registerGate({ place: 'Green Park', gate: 'Gate 5' }, deps('maker'));
  const now = Date.now(), code = (s, t) => codeAt(s, t / 1000);
  const cases = [
    ['trail-g010', 'own_gate', { gate: 'Gate 5', proof: { gate: { code: await code(own.body.secret, now - 60e3), at: now - 60e3 }, startedAt: now - 59e3, endedAt: now - 10e3 } }],
    ['trail-g011', 'outside_recording', { proof: { gate: { code: await code(globalThis.gateSecret, now - 600e3), at: now - 600e3 }, startedAt: now - 120e3, endedAt: now - 10e3 } }],
    ['trail-g012', 'outside_recording', { proof: { gate: { code: await code(globalThis.gateSecret, now - 5e3), at: now - 5e3 }, startedAt: now - 120e3, endedAt: now - 10e3 } }],
    ['trail-g013', 'future', { proof: { gate: { code: await code(globalThis.gateSecret, now + 600e3), at: now + 600e3 }, startedAt: now + 599e3, endedAt: now + 700e3 } }],
    ['trail-g014', 'no_time', { proof: { gate: { code: await code(globalThis.gateSecret, now - 60e3), at: now - 60e3 } } }],
  ];
  for (const [id, result, extra] of cases) {
    await shareTrail(id, extra);
    expect((await verifyGate({ trail_id: id }, deps('maker'))).body.result, id).toBe(result);
    expect((await as('maker', 'select gate_code_ok from trails where id = $1', [id]))[0].gate_code_ok, id).toBe(false);
  }
});

test('serve(): signed-out callers and bad requests are turned away', async () => {
  const h = serve(async () => ({ status: 200, body: { ok: true } }), async () => null);
  expect((await h(new Request('http://x', { method: 'POST', body: '{}' }))).status).toBe(401);
  expect((await h(new Request('http://x', { method: 'GET' }))).status).toBe(405);
  expect((await h(new Request('http://x', { method: 'OPTIONS' }))).status).toBe(200);
  const ok = serve(async () => ({ status: 200, body: { ok: true } }), async () => ({ userId: 'u' }));
  expect((await ok(new Request('http://x', { method: 'POST', body: 'not json' }))).status).toBe(400);
  expect(await (await ok(new Request('http://x', { method: 'POST', body: '{}' }))).json()).toEqual({ ok: true });
});
