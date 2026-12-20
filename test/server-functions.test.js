// Server functions run against the real migration (in PGlite) through a store with the same shape as _shared/store.js.
import { expect, test, beforeAll } from 'vitest';
import fs from 'node:fs';
import { startDb, U } from './helpers/pg.js';
import { SHARED } from '../scripts/sync-server.mjs';
import { serve } from '../supabase/functions/_shared/http.js';
import { handler as assign } from '../supabase/functions/assign-checker/handler.js';
import { handler as verify } from '../supabase/functions/verify-walk/handler.js';
import { handler as submit } from '../supabase/functions/submit-check/handler.js';
import { handler as registerGate } from '../supabase/functions/gate-register/handler.js';
import { handler as verifyGate } from '../supabase/functions/gate-verify/handler.js';
import { handler as addReport } from '../supabase/functions/report-add/handler.js';
import { handler as answerReport } from '../supabase/functions/report-answer/handler.js';
import { Line } from '../src/lib/geo.js';
import { codeAt } from '../src/lib/gatecode.js';
import { fakeWalk, demoLine } from '../src/lib/sim.js';

let as, db;
const store = () => ({
  trail: async (id) => (await as('server', 'select * from trails where id = $1', [id]))[0] ?? null,
  assignment: async (id) => (await as('server', 'select * from check_assignments where id = $1', [id]))[0] ?? null,
  pickChecker: async (id, pay = true) => (await as('server', 'select pick_checker($1, $2) as who', [id, pay]))[0].who,
  pathsNear: async (t, box = 0.002) => [
    ...(await as('server', 'select id, line from trails where id <> $1 and created_at < $2 and start_lat between $3 and $4 and start_lng between $5 and $6', [t.id, t.created_at, t.start_lat - box, t.start_lat + box, t.start_lng - box, t.start_lng + box])),
    ...(await as('server', 'select trail_id, line from checked_paths where start_lat between $1 and $2 and start_lng between $3 and $4', [t.start_lat - box, t.start_lat + box, t.start_lng - box, t.start_lng + box])),
  ],
  recordCheck: async (id, ok, result) => (await as('server', 'select record_check($1, $2, $3) as r', [id, ok, JSON.stringify(result)]))[0].r,
  verifyState: async (id, u, phone) => (await as('server', 'select verify_state($1, $2, $3) as s', [id, u, phone]))[0].s,
  recordVerification: async (id, u, phone, pay, result) => (await as('server', 'select record_verification($1, $2, $3, $4, $5) as s', [id, u, phone, pay, JSON.stringify(result)]))[0].s,
  expireChecks: async () => (await as('server', 'select expire_checks() as n'))[0].n,
  gatesFor: (place, gate) => as('server', 'select id, owner, place, gate, secret from gates where place ilike $1 and gate ilike $2', [place, gate]),
  insertGate: async (g) => (await as('server', 'insert into gates (owner, place, gate, secret) values ($1, $2, $3, $4) returning id', [g.owner, g.place, g.gate, g.secret]))[0],
  setGateResult: (id, ok) => as('server', 'select set_gate_result($1, $2)', [id, ok]),
  report: async (id) => (await as('server', 'select * from reports where id = $1', [id]))[0] ?? null,
  countReports: async (u, since) => (await as('server', 'select count(*)::int as n from reports where by = $1 and created_at >= $2', [u, new Date(since).toISOString()]))[0].n,
  insertReport: async (r) => (await as('server', 'insert into reports (id, trail_id, kind, what, at_m, pos, by) values ($1, $2, $3, $4, $5, $6, $7) returning id', [r.id, r.trail_id, r.kind, r.what, r.at_m, JSON.stringify(r.pos), r.by]))[0],
  answersFor: (id) => as('server', 'select by, yes, at from report_answers where report_id = $1', [id]),
  saveAnswer: async (a) => (await as('server', 'insert into report_answers (report_id, by, yes, at, dist_m) values ($1, $2, $3, $4, $5) on conflict (report_id, by) do update set yes = excluded.yes, at = excluded.at, dist_m = excluded.dist_m returning report_id', [a.report_id, a.by, a.yes, a.at, a.dist_m]))[0],
});
const deps = (who) => ({ userId: U[who], store: store() });
const moved = (dLat, line = demoLine) => line.map((p) => ({ lat: p.lat + dLat, lng: p.lng }));   // the same shape somewhere else
const shareTrail = (id, extra = {}) => as('maker', 'insert into trails (id, place, gate, tower, line, proof) values ($1, $2, $3, $4, $5, $6)', [id, 'Green Park', extra.gate ?? 'Gate 2', 'Tower B', JSON.stringify(extra.line ?? demoLine), JSON.stringify(extra.proof ?? null)]);
const openAssignment = async (trail) => (await as('server', "select * from check_assignments where trail_id = $1 and state = 'open'", [trail]))[0];
const walk = (seed) => { const w = fakeWalk(demoLine, { seed }); return { raw: w, steps: Math.round(w.length * 1.8) }; };

beforeAll(async () => { ({ as, db } = await startDb()); await as('server', 'update profiles set can_check = (id <> $1)', [U.rider3]); }, 60000);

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
  expect(r).toEqual({ status: 200, body: { assigned: true, points: true } });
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
  const line = moved(0.01);
  await shareTrail('trail-f002', { line });
  await assign({ trail_id: 'trail-f002' }, deps('maker'));
  const a = await openAssignment('trail-f002');
  const elsewhere = fakeWalk([line[0], line.at(-1)], { seed: 2 });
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

test('no points for a near-copy of a shared path, or for deleting and sharing a checked path again', async () => {
  const released = async () => (await as('maker', 'select * from my_points'))[0];
  const passCheck = async (id, line) => {
    const a = await openAssignment(id), w = fakeWalk(line, { seed: 7 });
    expect((await submit({ assignment_id: a.id, raw: w, steps: Math.round(w.length * 1.8) }, deps('rider2'))).body.ok).toBe(true);
  };
  // A near-copy (about 3 m off) of trail-f001, which is already checked: the check goes ahead, but without points.
  const copy = moved(0.00003);
  await shareTrail('trail-f020', { line: copy });
  expect((await assign({ trail_id: 'trail-f020' }, deps('maker'))).body).toMatchObject({ assigned: true, points: false });
  const before = await released();
  await passCheck('trail-f020', copy);
  expect(await released()).toEqual(before);

  // A new path earns 10 once. Deleting it and sharing it again, under the same or a new id, earns nothing more.
  const fresh = moved(0.02);
  await shareTrail('trail-f021', { line: fresh });
  expect((await assign({ trail_id: 'trail-f021' }, deps('maker'))).body.points).toBe(true);
  await passCheck('trail-f021', fresh);
  const earned = await released();
  expect(earned.released).toBe(before.released + 10);
  await as('maker', "delete from trails where id = 'trail-f021'");
  for (const id of ['trail-f021', 'trail-f022']) {
    await shareTrail(id, { line: fresh });
    expect((await assign({ trail_id: id }, deps('maker'))).body.points, id).toBe(false);
    await passCheck(id, fresh);
  }
  expect((await released()).released).toBe(earned.released);
  expect((await as('maker', 'select count(*)::int as n from points_ledger where trail_id in ($1, $2)', ['trail-f021', 'trail-f022']))[0].n).toBe(0);

  // Deleting a trail while it waits for a check cancels the points waiting on it.
  await shareTrail('trail-f023', { line: moved(0.03) });
  await assign({ trail_id: 'trail-f023' }, deps('maker'));
  expect((await released()).locked).toBe(10);
  await as('maker', "delete from trails where id = 'trail-f023'");
  expect((await released()).locked).toBe(0);
  await as('server', "update check_assignments set state = 'expired'");   // nothing left open for later tests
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

const at = (p, { n = 4, age = 0, mock = false } = {}) => Array.from({ length: n }, (_, i) => ({ lat: p.lat, lng: p.lng, acc: 6, mock, t: Date.now() - age * 1000 - (n - i) * 1000 }));
const north = (p, m) => ({ lat: p.lat + m / 111_320, lng: p.lng });

test('report-add: fixed choices, sent from the path, the server works out the place', async () => {
  const line = new Line(demoLine), on = line.at(30);
  const send = (who, body) => addReport({ trail_id: 'trail-f001', id: 'report-s001', kind: 'closed', what: 'construction', at_m: 30, fixes: at(on), ...body }, deps(who));
  expect((await send('rider2', { what: 'Flat 402' })).status).toBe(400);
  expect((await send('rider2', { at_m: 99999 })).status).toBe(400);
  expect((await send('rider2', { fixes: at(north(on, 500)) })).body.error).toMatch(/only from the path/);
  expect((await send('rider2', { fixes: at(on, { mock: true }) })).status).toBe(403);
  expect((await send('rider2', { fixes: at(on, { age: 3600 }) })).status).toBe(403);
  expect((await send('rider2', { trail_id: 'nope-nope' })).status).toBe(404);
  const r = await send('rider2', { pos: { lat: 0, lng: 0 } });                 // a position sent by the phone is ignored
  expect(r.status).toBe(200);
  expect((await as('rider3', "select pos, by from reports where id = 'report-s001'"))[0]).toEqual({ pos: { lat: on.lat, lng: on.lng }, by: U.rider2 });
  expect((await send('rider2')).status).toBe(409);
});

test('report-answer: only someone else, near the place now, by their recent GPS', async () => {
  const pos = (await as('server', "select pos from reports where id = 'report-s001'"))[0].pos;
  const answer = (who, body) => answerReport({ report_id: 'report-s001', yes: true, fixes: at(north(pos, 8)), ...body }, deps(who));
  expect((await answer('rider2')).status).toBe(403);                            // their own report
  expect((await answer('maker', { fixes: at(north(pos, 60)) })).body.error).toMatch(/within 25 m/);
  expect((await answer('maker', { fixes: at(north(pos, 8), { age: 600 }) })).status).toBe(403);
  expect((await answer('maker', { fixes: at(north(pos, 8), { mock: true }) })).status).toBe(403);
  expect((await answer('maker', { yes: 'maybe' })).status).toBe(400);
  expect((await answer('maker')).status).toBe(200);
  expect((await answer('maker', { yes: false })).status).toBe(200);             // changing your answer replaces it
  expect(await as('server', "select by, yes, dist_m from report_answers where report_id = 'report-s001'")).toEqual([{ by: U.maker, yes: false, dist_m: 8 }]);
  expect((await answer('rider3')).body.error).toMatch(/ended/);                 // marked gone, so it has ended
  await as('server', "update reports set created_at = now() - interval '30 hours' where id = 'report-s001'");
  await as('server', "delete from report_answers where report_id = 'report-s001'");
  expect((await answer('rider3')).body.error).toMatch(/ended/);                 // a closed path report ends after 24 hours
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

test('assign-checker: a check that ran out of time does not keep the trail waiting', async () => {
  await shareTrail('trail-late', { line: moved(0.2) });
  expect((await assign({ trail_id: 'trail-late' }, deps('maker'))).body.assigned).toBe(true);
  const first = (await openAssignment('trail-late')).checker;
  await as('server', "update check_assignments set expires_at = now() - interval '1 minute' where trail_id = 'trail-late'");
  const r = await assign({ trail_id: 'trail-late' }, deps('maker')), next = await openAssignment('trail-late');
  expect(r.body.reason ?? '').not.toMatch(/already waiting/); expect(next?.checker ?? 'nobody free').not.toBe(first);
});

// --- A walker verifies a trail without being picked. Each test has its own trail shape elsewhere, so points are not held back as a copy.
const PHONE = 'a'.repeat(16), OTHER = 'b'.repeat(16); let place = 0;
const newTrail = async (id, { phone = PHONE, owner = 'maker' } = {}) => { const path = moved(0.05 * ++place); await as(owner, 'insert into trails (id, place, gate, tower, line, maker_phone, source_tag) values ($1, $2, $3, $4, $5, $6, $7)', [id, 'Walk Park', 'Gate 1', 'Tower A', JSON.stringify(path), phone, 'rider']); return path; };
const onPath = (path, seed = 5) => { const raw = fakeWalk(path, { seed, t0: Date.now() - 300e3 }); return { raw, steps: Math.round(raw.length * 1.8), phone: OTHER }; };
const pointsOf = async (who, trail) => (await as('server', 'select coalesce(sum(amount), 0)::int as n from points_ledger where user_id = $1 and trail_id = $2 and state = $3', [U[who], trail, 'released']))[0].n;
const ageAll = async () => { await db.exec("update verifications set at = at - interval '8 days'; update check_assignments set done_at = done_at - interval '8 days' where done_at is not null"); };

test('verify-walk: a second person who walks it marks the trail checked, 10 points for the maker and 5 for the walker', async () => {
  await ageAll(); const path = await newTrail('walk-0001'), r = await verify({ trail_id: 'walk-0001', ...onPath(path) }, deps('rider2'));
  expect(r.body).toMatchObject({ ok: true, points: true }); expect((await store().trail('walk-0001')).status).toBe('checked');
  expect([await pointsOf('maker', 'walk-0001'), await pointsOf('rider2', 'walk-0001')]).toEqual([10, 5]);
  expect((await verify({ trail_id: 'walk-0001', ...onPath(path) }, deps('rider3'))).body.reason).toBe('checked');
});

test('verify-walk: fake GPS, no steps, too few steps, a cut corner, a gap and riding all fail, and nothing is written', async () => {
  await ageAll(); const path = await newTrail('walk-0002'), w = onPath(path), cut = onPath([path[0], path.at(-1)]), bad = {
    mock: { ...w, raw: w.raw.map((f, i) => (i === 9 ? { ...f, mock: true } : f)) }, steps: { ...w, steps: null }, few: { ...w, steps: 5 }, corner: cut,
    gap: { ...w, raw: w.raw.map((f, i) => (i > 60 ? { ...f, t: f.t + 120e3 } : f)) }, riding: { ...w, raw: w.raw.map((f, i) => ({ ...f, t: w.raw[0].t + i * 250 })) } };
  for (const [name, x] of Object.entries(bad)) expect((await verify({ trail_id: 'walk-0002', ...x }, deps('rider2'))).body.ok, name).toBe(false);
  expect((await verify({ trail_id: 'walk-0002', ...w, raw: w.raw.map((f) => ({ ...f, t: f.t - 8 * 864e5 })) }, deps('rider2'))).body.reason).toBe('old');
  expect((await store().trail('walk-0002')).status).toBe('new'); expect(await pointsOf('maker', 'walk-0002')).toBe(0);
});

test("verify-walk: never the maker's account or phone, and an old upload without a phone mark must be asked again", async () => {
  await ageAll(); const path = await newTrail('walk-0003'), w = onPath(path), why = async (who, x = {}) => (await verify({ trail_id: 'walk-0003', ...w, ...x }, deps(who))).body.reason;
  expect(await why('maker')).toBe('own'); expect(await why('rider2', { phone: PHONE })).toBe('same_phone'); expect(await why('rider2', { phone: undefined })).toBe('no_phone'); expect(await why('rider2', { trail_id: 'nope-nope' })).toBe('missing');
  await newTrail('walk-0004', { phone: null }); expect(await why('rider2', { trail_id: 'walk-0004' })).toBe('no_phone');
});

test('verify-walk: the same two people once in 7 days in either direction, and 3 trails a day, also after a trail is deleted', async () => {
  await ageAll(); const go = async (id, who, owner = 'maker') => { const p = await newTrail(id, { owner }); const r = await verify({ trail_id: id, ...onPath(p) }, deps(who)); return r.body.reason ?? r.body.ok; };
  expect(await go('walk-0005', 'rider2')).toBe(true); expect(await go('walk-0006', 'rider2')).toBe('pair_limit'); expect(await go('walk-0007', 'maker', 'rider2')).toBe('pair_limit');
  await as('maker', "delete from trails where id = 'walk-0005'"); expect(await go('walk-0008', 'rider2')).toBe('pair_limit');
  await ageAll(); expect(await go('walk-0009', 'rider2')).toBe(true); expect(await go('walk-0010', 'rider2', 'rider3')).toBe(true);
  await db.exec(`insert into verifications (trail_id, maker, checker) values ('x', '${U.rider2}', '${U.rider2}')`);
  await db.exec(`update verifications set at = now() - interval '2 hours' where at > now() - interval '1 day'; delete from check_assignments where state = 'passed'; update verifications set maker = checker where checker = '${U.rider2}'`);
  expect(await go('walk-0011', 'rider2')).toBe('day_limit');
});

test('verify-walk: a trail the server gave to someone is left to them; the app can ask only for itself', async () => {
  await ageAll(); const p = await newTrail('walk-0012'); await as('server', 'update profiles set can_check = (id = $1)', [U.rider3]); await db.exec("update check_assignments set state = 'expired' where state = 'open'");
  expect((await assign({ trail_id: 'walk-0012' }, deps('maker'))).body.assigned).toBe(true);
  const can = async (who) => (await as(who, 'select can_verify($1, $2) as s', ['walk-0012', OTHER]))[0].s;
  expect(await can('rider2')).toBe('busy'); expect(await can('maker')).toBe('own'); expect((await verify({ trail_id: 'walk-0012', ...onPath(p) }, deps('rider2'))).body.reason).toBe('busy');
  await expect(as('rider2', "select record_verification('walk-0012', $1, $2, true, '{}')", [U.rider2, OTHER])).rejects.toThrow(/permission denied/); await expect(as('rider2', 'select * from verifications')).rejects.toThrow(/permission denied/);
  await expect(as('anon', "select can_verify('walk-0012', 'x')")).rejects.toThrow(/permission denied/);
});

test('verify-walk: a near-copy of a path already checked is marked checked but earns nothing', async () => {
  await ageAll(); const p = await newTrail('walk-0013'); expect((await verify({ trail_id: 'walk-0013', ...onPath(p) }, deps('rider2'))).body.points).toBe(true);
  await ageAll(); await as('maker', 'insert into trails (id, place, gate, tower, line, maker_phone) values ($1, $2, $3, $4, $5, $6)', ['walk-0014', 'Walk Park', 'Gate 1', 'Tower A', JSON.stringify(p), PHONE]);
  expect((await verify({ trail_id: 'walk-0014', ...onPath(p) }, deps('rider2'))).body).toMatchObject({ ok: true, points: false }); expect(await pointsOf('maker', 'walk-0014')).toBe(0);
});
