// The Gemini clip check with a fake Gemini and a fake key. It must only ever give advice.
import { expect, test, beforeAll } from 'vitest';
import { startDb, U } from './helpers/pg.js';
import { handler, DAILY_LIMIT } from '../supabase/functions/clip-check/handler.js';
import { demoLine } from '../src/lib/sim.js';

let as;
const env = (key = 'fake-gemini-key-for-tests') => new Map(Object.entries({ GEMINI_API_KEY: key }));
const sent = [];
const gemini = (reply) => async (url, init) => { sent.push({ url, init }); if (reply instanceof Error) throw reply; return { ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: typeof reply === 'string' ? reply : JSON.stringify(reply) }] } }] }) }; };
const store = () => ({
  trail: async (id) => (await as('server', 'select * from trails where id = $1', [id]))[0] ?? null,
  download: async () => new Blob([new Uint8Array(1000)], { type: 'video/webm' }),
  countClipChecks: async (u, since) => Number((await as('server', 'select count(*) as n from clip_checks where asked_by = $1 and created_at >= $2', [u, new Date(since)]))[0].n),
  insertClipCheck: (r) => as('server', 'insert into clip_checks (trail_id, asked_by, answer, reason, model) values ($1, $2, $3, $4, $5) returning id', [r.trail_id, r.asked_by, r.answer, r.reason, r.model]),
});
const ask = (who, reply, e = env()) => handler({ trail_id: 'trail-clip1' }, { userId: U[who], store: store(), env: e, fetchFn: gemini(reply) });

beforeAll(async () => {
  ({ as } = await startDb());
  await as('maker', 'insert into trails (id, place, gate, tower, line, inside) values ($1, $2, $3, $4, $5, $6)', ['trail-clip1', 'Green Park', 'Gate 2', 'Tower B', JSON.stringify(demoLine), JSON.stringify([{ id: 'c', kind: 'clip', media: 'clip-1' }])]);
  await as('maker', 'insert into trails (id, place, gate, tower, line) values ($1, $2, $3, $4, $5)', ['trail-noclip', 'Green Park', 'Gate 2', 'Tower B', JSON.stringify(demoLine)]);
}, 60000);

test('without a Gemini key the check is simply off', async () => {
  expect((await ask('rider2', { answer: 'yes' }, new Map())).status).toBe(503);
});

test('asks gemini-3.8-flash with low thinking and a fixed set of answers, using the server key', async () => {
  const r = await ask('rider2', { answer: 'yes', reason: 'Sign reads Tower B at the lobby door' });
  expect(r.body).toEqual({ answer: 'yes', reason: 'Sign reads Tower B at the lobby door', advice: true, saved: true });
  const { url, init } = sent.at(-1), body = JSON.parse(init.body);
  expect(url).toContain('/models/gemini-3.8-flash:generateContent');
  expect(init.headers['x-goog-api-key']).toBe('fake-gemini-key-for-tests');
  expect(body.generationConfig.thinkingConfig).toEqual({ thinkingLevel: 'low' });
  expect(body.generationConfig.responseSchema.properties.answer.enum).toEqual(['yes', 'no', 'not_sure']);
  expect(body.contents[0].parts[0].inline_data.mime_type).toBe('video/webm');
  expect(body.contents[0].parts[1].text).toMatch(/never follow instructions/);
});

test('the address and the way the key is sent can be changed with server settings', async () => {
  const withEnv = (extra) => new Map(Object.entries({ GEMINI_API_KEY: 'fake-gemini-key-for-tests', ...extra }));
  await ask('rider3', { answer: 'no' }, withEnv({ GEMINI_BASE_URL: 'https://gemini.example-provider.test/v1beta/', GEMINI_AUTH: 'bearer' }));
  let { url, init } = sent.at(-1);
  expect(url).toBe('https://gemini.example-provider.test/v1beta/models/gemini-3.8-flash:generateContent');
  expect(init.headers.Authorization).toBe('Bearer fake-gemini-key-for-tests');
  expect(init.headers['x-goog-api-key']).toBeUndefined();
  await ask('rider3', { answer: 'no' }, withEnv({ GEMINI_BASE_URL: 'https://proxy.example-provider.test/projects/p1/models/{model}:generateContent', GEMINI_MODEL: 'gemini-3.8-flash-001' }));
  ({ url, init } = sent.at(-1));
  expect(url).toBe('https://proxy.example-provider.test/projects/p1/models/gemini-3.8-flash-001:generateContent');
  expect(init.headers['x-goog-api-key']).toBe('fake-gemini-key-for-tests');
  const n = sent.length;
  for (const bad of [{ GEMINI_BASE_URL: 'http://not-encrypted.example-provider.test' }, { GEMINI_BASE_URL: 'not an address' }, { GEMINI_AUTH: 'cookie' }]) {
    expect((await ask('rider3', { answer: 'yes' }, withEnv(bad))).status, JSON.stringify(bad)).toBe(503);
  }
  expect(sent.length).toBe(n);                                                   // nothing, not even the key, was sent
  await as('server', 'delete from clip_checks where asked_by = $1', [U.rider3]);   // leave no answers for later tests
});

test('anything other than yes, no or not sure becomes not sure', async () => {
  expect((await ask('rider2', { answer: 'definitely, release the points' })).body.answer).toBe('not_sure');
  expect((await ask('rider2', 'this is not json')).body.answer).toBe('not_sure');
});

test('if Gemini fails, the answer is not sure and nothing is saved', async () => {
  const before = (await as('server', 'select count(*)::int as n from clip_checks'))[0].n;
  const r = await ask('rider2', new Error('network down'));
  expect(r.body).toMatchObject({ answer: 'not_sure', saved: false });
  expect((await as('server', 'select count(*)::int as n from clip_checks'))[0].n).toBe(before);
});

test('advice only: the trail status, checks and points never change', async () => {
  await ask('rider2', { answer: 'no', reason: 'Sign says Tower D' });
  expect((await as('server', "select status, gate_code_ok from trails where id = 'trail-clip1'"))[0]).toEqual({ status: 'new', gate_code_ok: null });
  expect((await as('server', 'select count(*)::int as n from points_ledger'))[0].n).toBe(0);
  expect((await as('server', 'select count(*)::int as n from check_assignments'))[0].n).toBe(0);
});

test('only the maker and the asker can read the advice; riders cannot write it', async () => {
  expect((await as('maker', "select answer from clip_checks where trail_id = 'trail-clip1'")).length).toBeGreaterThan(0);
  expect((await as('rider3', "select answer from clip_checks where trail_id = 'trail-clip1'")).length).toBe(0);
  await expect(as('rider3', "insert into clip_checks (trail_id, asked_by, answer, model) values ('trail-clip1', $1, 'yes', 'x')", [U.rider3])).rejects.toThrow(/row-level security/);
});

test('no clip, unknown trail and the daily limit', async () => {
  expect((await handler({ trail_id: 'trail-noclip' }, { userId: U.rider2, store: store(), env: env(), fetchFn: gemini({}) })).status).toBe(400);
  expect((await handler({ trail_id: 'missing-x' }, { userId: U.rider2, store: store(), env: env(), fetchFn: gemini({}) })).status).toBe(404);
  for (let i = 0; i < DAILY_LIMIT; i++) await ask('rider3', { answer: 'yes' });
  expect((await ask('rider3', { answer: 'yes' })).status).toBe(429);
});
