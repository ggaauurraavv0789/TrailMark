// Runs the real migration in an in-memory Postgres (PGlite) and checks the access rules.
import { expect, test, beforeAll } from 'vitest';
import { startDb, U, line } from './helpers/pg.js';

let as;
const share = (who, id) => as(who, 'insert into trails (id, place, gate, tower, line) values ($1, $2, $3, $4, $5) returning *', [id, 'Green Park', 'Gate 2', 'Tower B', line]);

beforeAll(async () => { ({ as } = await startDb()); }, 60000);

test('a rider shares their own trail, but cannot share as someone else or mark it checked', async () => {
  const [t] = await share('maker', 'trail-0001');
  expect(t.owner).toBe(U.maker); expect(t.status).toBe('new');
  await expect(as('maker', "insert into trails (id, owner, place, gate, tower, line) values ('trail-0002', $1, 'a', 'b', 'c', $2)", [U.rider2, line])).rejects.toThrow(/row-level security/);
  await expect(as('maker', "insert into trails (id, place, gate, tower, line, status) values ('trail-0003', 'a', 'b', 'c', $1, 'checked')", [line])).rejects.toThrow(/row-level security/);
});

test('a rider can rename their trail but not change its path, status or gate result', async () => {
  await as('maker', "update trails set tower = 'Tower B (east door)' where id = 'trail-0001'");
  await expect(as('maker', "update trails set status = 'checked' where id = 'trail-0001'")).rejects.toThrow(/permission denied/);
  await expect(as('maker', "update trails set line = '[]' where id = 'trail-0001'")).rejects.toThrow(/permission denied/);
  await expect(as('maker', "update trails set gate_code_ok = true where id = 'trail-0001'")).rejects.toThrow(/permission denied/);
  expect((await as('rider2', "update trails set tower = 'x' where id = 'trail-0001' returning id")).length).toBe(0);   // not theirs
});

test('only the server can choose a checker or write points', async () => {
  await expect(as('maker', "select pick_checker('trail-0001')")).rejects.toThrow(/permission denied/);
  await expect(as('maker', "select record_check(gen_random_uuid(), true, '{}')")).rejects.toThrow(/permission denied/);
  await expect(as('maker', "insert into points_ledger (user_id, amount, state, reason) values ($1, 100, 'released', 'did_check')", [U.maker])).rejects.toThrow(/row-level security/);
  await expect(as('maker', "insert into check_assignments (trail_id, checker) values ('trail-0001', $1)", [U.rider2])).rejects.toThrow(/row-level security/);
});

test('the server never picks the maker, prefers someone from the same society, and locks the maker\'s points', async () => {
  const [{ pick_checker: who }] = await as('server', "select pick_checker('trail-0001')");
  expect(who).toBe(U.rider2);
  expect((await as('maker', 'select * from my_points'))[0]).toEqual({ released: 0, locked: 10 });
  expect((await as('rider2', "select state from check_assignments where trail_id = 'trail-0001'"))[0].state).toBe('open');
  expect((await as('rider3', "select * from check_assignments where trail_id = 'trail-0001'")).length).toBe(0);   // not their business
  await expect(as('server', "select pick_checker('trail-0001')")).rejects.toThrow(/checking/);
});

test('a passed check releases the maker\'s points and pays the checker', async () => {
  const [{ id }] = await as('server', "select id from check_assignments where trail_id = 'trail-0001' and state = 'open'");
  expect((await as('server', 'select record_check($1, true, $2)', [id, '{"cover":0.95}']))[0].record_check).toBe('passed');
  expect((await as('maker', 'select * from my_points'))[0]).toEqual({ released: 10, locked: 0 });
  expect((await as('rider2', 'select * from my_points'))[0]).toEqual({ released: 5, locked: 0 });
  expect((await as('maker', "select status from trails where id = 'trail-0001'"))[0].status).toBe('checked');
  await expect(as('server', 'select record_check($1, true, $2)', [id, '{}'])).rejects.toThrow(/passed/);   // only once
});

test('a failed check cancels the locked points and lets the server pick a different person', async () => {
  await share('maker', 'trail-0010');
  const [{ pick_checker: first }] = await as('server', "select pick_checker('trail-0010')");
  const [{ id }] = await as('server', "select id from check_assignments where trail_id = 'trail-0010' and state = 'open'");
  await as('server', 'select record_check($1, false, $2)', [id, '{"cover":0.3}']);
  expect((await as('maker', "select state from points_ledger where trail_id = 'trail-0010'"))[0].state).toBe('cancelled');
  const [{ pick_checker: second }] = await as('server', "select pick_checker('trail-0010')");
  expect(second).not.toBe(first); expect(second).not.toBe(U.maker);
});

test('when nobody else can check, no one is picked', async () => {
  await as('server', 'update profiles set can_check = false where id <> $1', [U.maker]);
  await share('maker', 'trail-0020');
  expect((await as('server', "select pick_checker('trail-0020')"))[0].pick_checker).toBe(null);
  await as('server', 'update profiles set can_check = true');
});

test('late checks expire and give the points back to nobody', async () => {
  await share('maker', 'trail-0030');
  await as('server', "select pick_checker('trail-0030')");
  await as('server', "update check_assignments set expires_at = now() - interval '1 minute' where trail_id = 'trail-0030'");
  expect((await as('server', 'select expire_checks()'))[0].expire_checks).toBe(1);
  expect((await as('maker', "select status from trails where id = 'trail-0030'"))[0].status).toBe('new');
});

test('once a trail is being checked or is checked, the maker cannot change it', async () => {
  for (const [id, status] of [['trail-0001', 'checked'], ['trail-0030', 'new']]) expect((await as('maker', 'select status from trails where id = $1', [id]))[0].status).toBe(status);
  await share('maker', 'trail-0040');
  await as('server', "select pick_checker('trail-0040')");   // now checking
  for (const id of ['trail-0001', 'trail-0040']) {
    for (const set of ["place = 'Other Park'", "gate = 'Gate 9'", "tower = 'Tower Z'", `stops = '[{"id":"s9","at":3}]'`, `inside = '[{"id":"c9","kind":"clip"}]'`]) {
      expect((await as('maker', `update trails set ${set} where id = $1 returning id`, [id])).length, `${id}: ${set}`).toBe(0);
    }
  }
  expect((await as('maker', "select tower, stops from trails where id = 'trail-0040'"))[0]).toEqual({ tower: 'Tower B', stops: [] });
  expect((await as('maker', "update trails set tower = 'Tower B east' where id = 'trail-0030' returning id")).length).toBe(1);   // still new: allowed
});

test('gate secrets cannot be read by riders', async () => {
  await as('server', "insert into gates (owner, place, gate, secret) values ($1, 'Green Park', 'Gate 2', 'JBSWY3DPEHPK3PXP')", [U.maker]);
  expect((await as('rider2', 'select place, gate from gates')).length).toBe(1);
  await expect(as('rider2', 'select secret from gates')).rejects.toThrow(/permission denied/);
  await expect(as('maker', 'select * from gates')).rejects.toThrow(/permission denied/);
});

test('reports: fixed choices only, and only server functions write reports and answers', async () => {
  const pos = '{"lat":23.03,"lng":72.52}';
  await expect(as('server', "insert into reports (id, trail_id, kind, what, at_m, pos, by) values ('report-0001', 'trail-0001', 'hazard', 'Flat 402 man', 5, $1, $2)", [pos, U.rider2])).rejects.toThrow(/check constraint/);
  await as('server', "insert into reports (id, trail_id, kind, what, at_m, pos, by) values ('report-0002', 'trail-0001', 'hazard', 'dog', 5, $1, $2)", [pos, U.rider2]);
  expect((await as('rider3', "select what from reports where id = 'report-0002'"))[0].what).toBe('dog');   // everyone signed in can read
  await expect(as('rider2', "insert into reports (id, trail_id, kind, what, at_m, pos) values ('report-0003', 'trail-0001', 'hazard', 'dog', 5, $1)", [pos])).rejects.toThrow(/permission denied/);
  await expect(as('rider3', "insert into report_answers (report_id, yes) values ('report-0002', true)")).rejects.toThrow(/permission denied/);
  await expect(as('rider2', "delete from reports where id = 'report-0002'")).rejects.toThrow(/permission denied/);
});

test('only the owner of a trail can upload its photos', async () => {
  await as('maker', "insert into storage.objects (bucket_id, name) values ('trail-media', 'trail-0030/photo-1')");
  await expect(as('rider2', "insert into storage.objects (bucket_id, name) values ('trail-media', 'trail-0030/fake')")).rejects.toThrow(/row-level security/);
});

test('the owner can replace files only while the trail is new', async () => {
  const replace = (who, name) => as(who, "update storage.objects set owner = auth.uid() where bucket_id = 'trail-media' and name = $1 returning id", [name]);
  expect((await replace('maker', 'trail-0030/photo-1')).length).toBe(1);        // new: allowed (an upload with upsert)
  expect((await replace('rider2', 'trail-0030/photo-1')).length).toBe(0);       // not theirs
  await as('server', "insert into storage.objects (bucket_id, name) values ('trail-media', 'trail-0001/photo-1')");
  expect((await as('maker', "select status from trails where id = 'trail-0001'"))[0].status).toBe('checked');
  expect((await replace('maker', 'trail-0001/photo-1')).length).toBe(0);        // checked: frozen
  await expect(as('maker', "insert into storage.objects (bucket_id, name) values ('trail-media', 'trail-0001/photo-2')")).rejects.toThrow(/row-level security/);
  expect((await as('maker', "delete from storage.objects where name = 'trail-0001/photo-1' returning id")).length).toBe(0);
  expect((await as('maker', "delete from storage.objects where name = 'trail-0030/photo-1' returning id")).length).toBe(1);
});

test('rules travel with a trail, and only its maker can change them', async () => {
  await as('maker', "insert into trails (id, place, gate, tower, line, rules) values ('trail-rules', 'Rule Park', 'Gate 2', 'Tower B', $1, $2)", [line, JSON.stringify({ liftRule: 'Stairs Only', curfewHour: 22 })]);
  expect((await as('maker', "select rules from trails where id = 'trail-rules'"))[0].rules).toEqual({ liftRule: 'Stairs Only', curfewHour: 22 });
  expect((await as('rider2', "update trails set rules = '{}' where id = 'trail-rules' returning id")).length).toBe(0);
  expect((await as('maker', "update trails set rules = '{\"curfewHour\": 23}' where id = 'trail-rules' returning id")).length).toBe(1);
  await expect(as('maker', "update trails set rules = '[1]' where id = 'trail-rules'")).rejects.toThrow(/check constraint/);
  await expect(as('maker', "update trails set rules = $1 where id = 'trail-rules'", [JSON.stringify({ rawNote: 'x'.repeat(3000) })])).rejects.toThrow(/check constraint/);
});

test('a trail and its files can be read only by its maker and its checkers', async () => {
  const sees = async (who, id) => [(await as(who, 'select id from trails where id = $1', [id])).length, (await as(who, "select id from storage.objects where name like $1", [id + '/%'])).length];
  await share('maker', 'trail-priv'); await as('maker', "insert into storage.objects (bucket_id, name) values ('trail-media', 'trail-priv/clip')");
  expect(await sees('maker', 'trail-priv')).toEqual([1, 1]);
  for (const who of ['rider2', 'rider3', 'anon']) expect(await sees(who, 'trail-priv'), who).toEqual([0, 0]);
  await as('server', "insert into check_assignments (trail_id, checker) values ('trail-priv', $1)", [U.rider2]);
  expect(await sees('rider2', 'trail-priv')).toEqual([1, 1]);
  for (const who of ['rider3', 'anon']) expect(await sees(who, 'trail-priv'), who).toEqual([0, 0]);
  for (const [state, n] of [['passed', 1], ['failed', 1], ['expired', 0]]) {
    await as('server', "update check_assignments set state = $1 where trail_id = 'trail-priv'", [state]);
    expect(await sees('rider2', 'trail-priv'), state).toEqual([n, n]);
  }
  expect((await as('rider2', "update trails set tower = 'x' where id = 'trail-priv' returning id")).length).toBe(0);
  await expect(as('anon', "select is_checker_of('trail-priv')")).rejects.toThrow(/permission denied/);
});
