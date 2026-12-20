// The help card's buttons: each opens one app for one number, and nothing is sent or called by the app.
import fs from 'node:fs';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { phoneOf } from '../src/lib/safety.js';

const F = '+919000000001', bad = () => { throw new Error('native failure'); };
beforeEach(() => { vi.spyOn(console, 'warn').mockImplementation(() => {}); vi.stubGlobal('window', { location: {} }); }); afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

test('an alert opens the SMS app for one number, and a call opens the dialer', async () => {
  const log = [], via = phoneOf({ openSms: async (x) => { log.push(x); return { ok: true }; }, dial: async (x) => { log.push(x); return { ok: true }; } });
  expect((await via.openSms([F], 'help')).ok && (await via.dial('112')).ok).toBe(true); expect(log).toEqual([{ numbers: [F], text: 'help' }, { number: '112' }]);
});

test('without the plugin a link is used, and when nothing opens it says so without throwing', async () => {
  const via = phoneOf({ openSms: bad, dial: bad, loud: bad }); expect((await via.openSms([F], 'a b')).ok).toBe(true); expect(window.location.href).toBe(`sms:${F}?body=a%20b`); await via.dial(F); expect(window.location.href).toBe(`tel:${F}`);
  vi.stubGlobal('window', { location: { set href(_) { throw new Error('no app'); } } }); expect((await via.openSms([F], 'x')).ok || (await via.dial(F)).ok).toBe(false); await expect(phoneOf(undefined).loud(true)).resolves.toBeTruthy();
});

test('the card has one number behind each button and opens nothing by itself', () => {
  const card = fs.readFileSync('src/CrashGuard.jsx', 'utf8'); expect([...card.matchAll(/phone\.(openSms|dial)\(/g)]).toHaveLength(2); expect(card).toMatch(/phone\.openSms\(\[n\]/); expect(card).not.toMatch(/alertPeople/);
});

test('the app has no permission that Play Protect blocks, and no code that sends or calls by itself', () => {
  const dir = 'android/app/src/main/', xml = fs.readFileSync(`${dir}AndroidManifest.xml`, 'utf8'), java = fs.readFileSync(`${dir}java/in/teamcyprus/trailmark/SafetyPlugin.java`, 'utf8');
  expect([...xml.matchAll(/uses-permission android:name="([^"]+)"/g)].map((m) => m[1]).filter((p) => /SMS|CALL|PHONE|CONTACTS|ACCESSIBILITY|NOTIFICATION_LISTENER|INSTALL|ALERT_WINDOW/.test(p))).toEqual([]);
  expect(java).not.toMatch(/SmsManager|ACTION_CALL|SEND_SMS|CALL_PHONE/);
});
