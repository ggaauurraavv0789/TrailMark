// The plugin is faked: what is told to whom when SMS or calls cannot be made.
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { phoneOf, alertPeople, EMERGENCY } from '../src/lib/safety.js';

const F = '+919000000001', S = '+919000000002', profile = { name: 'Test Rider', family: F, store: S }, ok = { sms: 'granted', call: 'granted', sim: true, airplane: false };
function fake({ check = ok, sms = () => true, call = () => true, broken = [] } = {}) {
  const log = []; let hear = () => {};
  const m = { check: async () => check, ask: async () => check, sendSms: async ({ numbers }) => { log.push(`sms ${numbers.join(' ')}`); return { results: numbers.map((number) => ({ number, ok: sms(number) })) }; }, callNumber: async ({ number }) => { log.push(`call ${number}`); return { ok: call(number), reason: call(number) ? undefined : 'failed' }; }, dial: async ({ number }) => { log.push(`dial ${number}`); return { ok: true }; }, openSms: async () => { log.push('sms app'); return { ok: true }; }, loud: async () => ({ ok: true }), addListener: async (_, fn) => { hear = fn; return { remove: () => { hear = () => {}; } }; } };
  for (const k of broken) m[k] = () => { throw new Error('native failure'); };
  return { via: phoneOf(m), log, retry: (r) => hear(r) };
}
const run = async (f, more) => { const seen = []; const r = await alertPeople({ profile, text: 'x', via: f.via, onChange: (s) => seen.push(s), ...more }); return { ...r, seen, last: () => seen.at(-1) }; };
const states = (list) => list.map((p) => `${p.who} ${p.state}`);
beforeEach(() => { vi.spyOn(console, 'warn').mockImplementation(() => {}); }); afterEach(() => { vi.restoreAllMocks(); vi.useRealTimers(); });

test('all well: SMS to both, then one call to family', async () => {
  const f = fake(), r = await run(f); expect(f.log).toEqual([`sms ${F} ${S}`, `call ${F}`]); expect(states(r.last().sms)).toEqual(['family sent', 'store sent']); expect(states(r.last().call)).toEqual(['family placed']);
});

test.each([['permissions refused', { sms: 'denied', call: 'denied', sim: true, airplane: false }, 'permission'], ['never asked', { sms: 'prompt', call: 'prompt', sim: true, airplane: false }, 'permission'], ['no SIM', { ...ok, sim: false }, 'nosim'], ['airplane mode', { ...ok, airplane: true }, 'airplane']])('%s: nothing is tried, and the card says why', async (_, check, why) => {
  const f = fake({ check }), r = await run(f); expect(f.log).toEqual([]); expect(r.last()).toMatchObject({ smsBlocked: why, callBlocked: why }); expect(states(r.last().sms)).toEqual(['family hand', 'store hand']); expect(states(r.last().call)).toEqual(['family hand']);
});

test('only SMS refused: the call is still placed', async () => {
  const f = fake({ check: { ...ok, sms: 'denied' } }), r = await run(f); expect(f.log).toEqual([`call ${F}`]); expect(r.last()).toMatchObject({ smsBlocked: 'permission', callBlocked: null });
});

test('a failed SMS is tried again by the phone, and the card follows', async () => {
  const f = fake({ sms: (n) => n === S }), r = await run(f); expect(states(r.last().sms)).toEqual(['family retrying', 'store sent']);
  f.retry({ number: F, ok: true, retry: true }); expect(states(r.last().sms)).toEqual(['family sent', 'store sent']);
  const g = fake({ sms: () => false }), q = await run(g); g.retry({ number: F, ok: false, retry: true }); expect(states(q.last().sms)).toEqual(['family failed', 'store retrying']); expect(g.log.filter((x) => x.startsWith('sms'))).toHaveLength(1);
});

test('the call to family fails: the store is called; both fail: both are shown', async () => {
  const f = fake({ call: (n) => n === S }), r = await run(f); expect(f.log.slice(1)).toEqual([`call ${F}`, `call ${S}`]); expect(states(r.last().call)).toEqual(['family failed', 'store placed']);
  expect(states((await run(fake({ call: () => false }))).last().call)).toEqual(['family failed', 'store failed']);
});

test('a slow SMS report does not hold up the call', async () => {
  vi.useFakeTimers(); const f = fake(); f.via.sendSms = () => new Promise((done) => { setTimeout(() => done({ results: [{ number: F, ok: true }, { number: S, ok: true }] }), 20000); });
  let r; run(f).then((x) => { r = x; }); await vi.advanceTimersByTimeAsync(8100); expect(f.log).toEqual([`call ${F}`]); expect(states(r.last().sms)).toEqual(['family sending', 'store sending']);
  await vi.advanceTimersByTimeAsync(12000); expect(states(r.last().sms)).toEqual(['family sent', 'store sent']);
});

test('emergency numbers are never called, only opened in the dialer', async () => {
  for (const n of [...EMERGENCY, '+91112', ' 112 ']) { const f = fake(), r = await f.via.callNumber(n); expect(r).toMatchObject({ ok: false, reason: 'emergency' }); expect(f.log).toEqual([`dial ${n}`]); }
});

test('a plugin that fails everywhere never throws', async () => {
  const all = ['check', 'ask', 'sendSms', 'callNumber', 'loud', 'addListener'], f = fake({ broken: all });
  expect((await run(f)).last()).toMatchObject({ smsBlocked: 'permission', callBlocked: 'permission' });
  const g = fake({ broken: ['sendSms', 'callNumber', 'addListener'] }), r = await run(g); expect(states(r.last().sms)).toEqual(['family failed', 'store failed']); expect(states(r.last().call)).toEqual(['family failed', 'store failed']);
  for (const x of [f.via.ask(), f.via.loud(true), phoneOf(undefined).check()]) await expect(x).resolves.toBeTruthy();
});

test('a test run touches nothing on the phone', async () => {
  const via = new Proxy({}, { get: () => { throw new Error('a test must not use the phone'); } }), r = await run({ via }, { dry: true });
  expect(states(r.last().sms)).toEqual(['family test', 'store test']); expect(states(r.last().call)).toEqual(['family test']);
});
