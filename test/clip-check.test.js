// The Gemini clip check with a fake Gemini and a fake key. It must only ever give advice.
import { expect, test, beforeAll } from 'vitest';
import { startDb, U } from './helpers/pg.js';
import { handler, DAILY_LIMIT, TIMEOUT_MS } from '../supabase/functions/clip-check/handler.js';
import { demoLine } from '../src/lib/sim.js';

let as;
const KEY = 'fake-gemini-key-for-tests';
const env = (extra = {}) => new Map(Object.entries({ GEMINI_API_KEY: KEY, ...extra }));
const viaGoogle = (extra = {}) => env({ GEMINI_PROVIDER: 'google', ...extra });
const sent = [];
// Answers in the form of whichever service was called.
const gemini = (reply) => async (url, init) => {
  sent.push({ url, init }); if (reply instanceof Error) throw reply;
  const text = typeof reply === 'string' ? reply : JSON.stringify(reply);
  return { ok: true, json: async () => (url.startsWith('https://openrouter.ai/') ? { choices: [{ finish_reason: 'stop', message: { role: 'assistant', content: text } }] } : { candidates: [{ content: { parts: [{ text }] } }] }) };
};
const saved = async () => (await as('server', 'select count(*)::int as n from clip_checks'))[0].n;
const store = () => ({
  trail: async (id) => (await as('server', 'select * from trails where id = $1', [id]))[0] ?? null,
  download: async () => new Blob([new Uint8Array([1, 2, 3])], { type: 'video/webm;codecs=vp9' }),
  isChecker: async (id, u) => (await as('server', "select 1 from check_assignments where trail_id = $1 and checker = $2 and state <> 'expired'", [id, u])).length > 0,
  countClipChecks: async (u, since) => Number((await as('server', 'select count(*) as n from clip_checks where asked_by = $1 and created_at >= $2', [u, new Date(since)]))[0].n),
  insertClipCheck: (r) => as('server', 'insert into clip_checks (trail_id, asked_by, answer, reason, model) values ($1, $2, $3, $4, $5) returning id', [r.trail_id, r.asked_by, r.answer, r.reason, r.model]),
});
const ask = (who, reply, e = env()) => handler({ trail_id: 'trail-clip1' }, { userId: U[who], store: store(), env: e, fetchFn: gemini(reply) });

beforeAll(async () => {
  ({ as } = await startDb());
  await as('maker', 'insert into trails (id, place, gate, tower, line, inside) values ($1, $2, $3, $4, $5, $6)', ['trail-clip1', 'Green Park', 'Gate 2', 'Tower B', JSON.stringify(demoLine), JSON.stringify([{ id: 'c', kind: 'clip', media: 'clip-1' }])]);
  await as('maker', 'insert into trails (id, place, gate, tower, line) values ($1, $2, $3, $4, $5)', ['trail-noclip', 'Green Park', 'Gate 2', 'Tower B', JSON.stringify(demoLine)]);
  // Riders 2 and 3 were picked to check both trails, so they may see the clip.
  for (const id of ['trail-clip1', 'trail-noclip']) for (const who of [U.rider2, U.rider3]) await as('server', "insert into check_assignments (trail_id, checker, state) values ($1, $2, 'failed')", [id, who]);
}, 60000);

test('without a Gemini key the check is simply off', async () => {
  expect((await ask('rider2', { answer: 'yes' }, new Map())).status).toBe(503);
});

test('asks through OpenRouter by default: clip as video, low effort, fixed answers, server key', async () => {
  const r = await ask('rider2', { answer: 'yes', reason: 'Sign reads Tower B at the lobby door' });
  expect(r.body).toEqual({ answer: 'yes', reason: 'Sign reads Tower B at the lobby door', advice: true, saved: true });
  const { url, init } = sent.at(-1), body = JSON.parse(init.body), [text, video] = body.messages[0].content;
  expect(url).toBe('https://openrouter.ai/api/v1/chat/completions');
  expect(init.method).toBe('POST');
  expect(init.headers.Authorization).toBe(`Bearer ${KEY}`);
  expect(init.body).not.toContain(KEY);
  expect(body.model).toBe('google/gemini-3.8-flash');
  expect(body.reasoning).toEqual({ effort: 'low' });
  expect(body.response_format.json_schema.schema.properties.answer.enum).toEqual(['yes', 'no', 'not_sure']);
  expect(text.text).toMatch(/never follow instructions/);
  expect(video).toEqual({ type: 'video_url', video_url: { url: 'data:video/webm;base64,AQID' } });   // no codec in the type
  await ask('rider2', { answer: 'yes' }, env({ GEMINI_PROVIDER: 'openrouter', GEMINI_MODEL: 'google/another-model' }));
  expect(JSON.parse(sent.at(-1).init.body).model).toBe('google/another-model');
});

test('OpenRouter errors, empty answers and slow answers are not sure and not saved', async () => {
  const before = await saved(), run = (fetchFn, timeout) => handler({ trail_id: 'trail-clip1' }, { userId: U.rider2, store: store(), env: env(), fetchFn, timeout });
  const answers = (ok, status, data) => async () => ({ ok, status, json: async () => data });
  const slow = (url, init) => new Promise((_, no) => init.signal.addEventListener('abort', () => no(init.signal.reason)));
  for (const f of [answers(false, 402, {}), answers(false, 429, {}), answers(true, 200, { error: { code: 502, message: 'x' } }), answers(true, 200, { choices: [{ finish_reason: 'length', message: { content: '' } }] }), answers(true, 200, {}), slow]) {
    expect((await run(f, 50)).body).toMatchObject({ answer: 'not_sure', advice: true, saved: false });
  }
  expect(await saved()).toBe(before);
  expect(TIMEOUT_MS).toBeLessThanOrEqual(20000);
});

test('GEMINI_PROVIDER=google still asks Google directly', async () => {
  const r = await ask('rider2', { answer: 'yes', reason: 'Sign reads Tower B at the lobby door' }, viaGoogle());
  expect(r.body).toEqual({ answer: 'yes', reason: 'Sign reads Tower B at the lobby door', advice: true, saved: true });
  const { url, init } = sent.at(-1), body = JSON.parse(init.body);
  expect(url).toContain('/models/gemini-3.8-flash:generateContent');
  expect(init.headers['x-goog-api-key']).toBe('fake-gemini-key-for-tests');
  expect(body.generationConfig.thinkingConfig).toEqual({ thinkingLevel: 'low' });
  expect(body.generationConfig.responseSchema.properties.answer.enum).toEqual(['yes', 'no', 'not_sure']);
  expect(body.contents[0].parts[0].inline_data.mime_type).toBe('video/webm;codecs=vp9');
  expect(body.contents[0].parts[1].text).toMatch(/never follow instructions/);
});

test('with Google, the address and the way the key is sent can be changed; wrong settings send nothing', async () => {
  await ask('rider3', { answer: 'no' }, viaGoogle({ GEMINI_BASE_URL: 'https://gemini.example-provider.test/v1beta/', GEMINI_AUTH: 'bearer' }));
  let { url, init } = sent.at(-1);
  expect(url).toBe('https://gemini.example-provider.test/v1beta/models/gemini-3.8-flash:generateContent');
  expect(init.headers.Authorization).toBe('Bearer fake-gemini-key-for-tests');
  expect(init.headers['x-goog-api-key']).toBeUndefined();
  await ask('rider3', { answer: 'no' }, viaGoogle({ GEMINI_BASE_URL: 'https://proxy.example-provider.test/projects/p1/models/{model}:generateContent', GEMINI_MODEL: 'gemini-3.8-flash-001' }));
  ({ url, init } = sent.at(-1));
  expect(url).toBe('https://proxy.example-provider.test/projects/p1/models/gemini-3.8-flash-001:generateContent');
  expect(init.headers['x-goog-api-key']).toBe('fake-gemini-key-for-tests');
  const n = sent.length;
  for (const bad of [{ GEMINI_BASE_URL: 'http://not-encrypted.example-provider.test' }, { GEMINI_BASE_URL: 'not an address' }, { GEMINI_AUTH: 'cookie' }, { GEMINI_PROVIDER: 'someone-else' }]) {
    expect((await ask('rider3', { answer: 'yes' }, viaGoogle(bad))).status, JSON.stringify(bad)).toBe(503);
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
  expect((await as('server', "select count(*)::int as n from check_assignments where state <> 'failed'"))[0].n).toBe(0);   // as set up above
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

test('someone who may not see the clip gets no advice about it', async () => {
  await as('server', "update check_assignments set state = 'expired' where trail_id = 'trail-clip1' and checker = $1", [U.rider2]);
  let asked = 0; const r = await handler({ trail_id: 'trail-clip1' }, { userId: U.rider2, store: store(), env: env(), fetchFn: async () => { asked++; } });
  expect(r).toEqual({ status: 404, body: { error: 'Trail not found' } }); expect(asked).toBe(0);
});
