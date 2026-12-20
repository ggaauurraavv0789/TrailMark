// The phone is faked: what is opened after the countdown, in which order, and that nothing is sent or called by the app.
import fs from 'node:fs';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { phoneOf, alertPeople, comeBack } from '../src/lib/safety.js';

const F = '+919000000001', S = '+919000000002', profile = { name: 'Test Rider', family: F, store: S }, tick = () => new Promise((ok) => { setTimeout(ok, 0); });
function fake({ sms = true, dial = true } = {}) {
  const log = []; let home; const away = new Promise((ok) => { home = ok; });
  const via = phoneOf({ openSms: async ({ numbers, text }) => { log.push(`sms ${numbers.join(' ')}: ${text}`); return { ok: sms }; }, dial: async ({ number }) => { log.push(`dial ${number}`); return { ok: dial }; }, loud: async () => ({ ok: true }) });
  return { via, log, home, back: () => away };
}
const run = async (f, more) => { const seen = [], r = await alertPeople({ profile, text: 'help', via: f.via, back: f.back, onChange: (s) => seen.push(s), ...more }); await tick(); return { ...r, seen }; };
beforeEach(() => { vi.spyOn(console, 'warn').mockImplementation(() => {}); vi.stubGlobal('window', { location: {} }); }); afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.useRealTimers(); });

test('the SMS app opens for both, and the dialer with family only when the rider is back', async () => {
  const f = fake(), r = await run(f); expect(f.log).toEqual([`sms ${F} ${S}: help`]); expect(r.seen.at(-1)).toEqual({ sms: 'opened', call: 'waiting' });
  f.home(); await tick(); expect(f.log).toEqual([`sms ${F} ${S}: help`, `dial ${F}`]); expect(r.seen.at(-1)).toEqual({ sms: 'opened', call: 'opened' });
});

test('"I\'m safe" before that: no dialer', async () => { const f = fake(), r = await run(f); r.stop(); f.home(); await tick(); expect(f.log).toHaveLength(1); });

test('a phone that cannot open the SMS app through the plugin gets a link, and then the dialer', async () => {
  const f = fake({ sms: false, dial: false }), r = await run(f); expect(window.location.href).toMatch(/^sms:/); f.home(); await tick(); expect(window.location.href).toBe(`tel:${F}`); expect(r.seen.at(-1)).toEqual({ sms: 'opened', call: 'opened' });
});

test('nothing opens at all: the card says so and nothing throws', async () => {
  vi.stubGlobal('window', { location: { set href(_) { throw new Error('no app'); } } }); const bad = () => { throw new Error('native failure'); };
  const r = await run({ via: phoneOf({ openSms: bad, dial: bad, loud: bad }) }); expect(r.seen.at(-1)).toEqual({ sms: 'failed', call: 'failed' }); await expect(phoneOf(undefined).loud(true)).resolves.toBeTruthy();
});

test('a test run opens nothing', async () => {
  const via = new Proxy({}, { get: () => { throw new Error('a test must not use the phone'); } }), r = await run({ via }, { dry: true }); expect(r.seen.at(-1)).toEqual({ sms: 'test', call: 'test' });
});

test('coming back is noticed, and an app that never came up does not hold up the dialer', async () => {
  vi.useFakeTimers(); const doc = Object.assign(new EventTarget(), { hidden: false }), turn = (hidden) => { doc.hidden = hidden; doc.dispatchEvent(new Event('visibilitychange')); }; let done = 0;
  comeBack(doc).then(() => { done++; }); await vi.advanceTimersByTimeAsync(500); turn(true); await vi.advanceTimersByTimeAsync(60000); expect(done).toBe(0); turn(false); await vi.advanceTimersByTimeAsync(0); expect(done).toBe(1);
  comeBack(doc).then(() => { done++; }); await vi.advanceTimersByTimeAsync(3000); expect(done).toBe(2);
});

test('the app has no permission that Play Protect blocks, and no code that sends or calls by itself', () => {
  const dir = 'android/app/src/main/', xml = fs.readFileSync(`${dir}AndroidManifest.xml`, 'utf8'), java = fs.readFileSync(`${dir}java/in/teamcyprus/trailmark/SafetyPlugin.java`, 'utf8');
  expect([...xml.matchAll(/uses-permission android:name="([^"]+)"/g)].map((m) => m[1]).filter((p) => /SMS|CALL|PHONE|CONTACTS|ACCESSIBILITY|NOTIFICATION_LISTENER|INSTALL|ALERT_WINDOW/.test(p))).toEqual([]);
  expect(java).not.toMatch(/SmsManager|ACTION_CALL|SEND_SMS|CALL_PHONE/);
});
