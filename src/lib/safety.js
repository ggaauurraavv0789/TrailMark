// Impact check-in (prototype): who is told, how, and what is kept on this phone. SafetyPlugin.java sends the SMS and places the call.
import { Capacitor, registerPlugin } from '@capacitor/core';
import { Device } from '@capacitor/device';
import * as db from './db.js';
import { metres } from './geo.js';
import { listTrails } from './trails.js';
import { cleanProfile, ready, buildEmergencyPayload } from './crashGuard.js';

export const EMERGENCY = ['112', '100', '101', '102', '108'];
const native = Capacitor.isNativePlatform(), Safety = registerPlugin('Safety');
const open = (url) => { try { window.location.href = url; return { ok: true }; } catch { return { ok: false, reason: 'failed' }; } };
const telUrl = (n) => `tel:${n}`, smsUrl = (numbers, text) => `sms:${numbers.join(',')}?body=${encodeURIComponent(text)}`;

/** The phone's plugin with every call made safe: it always answers, even when the plugin is missing or fails. A browser can only open tel: and sms: links. */
export function phoneOf(plugin, onPhone = true) {
  const safe = async (fn, other) => { try { return (await fn()) ?? other; } catch (e) { console.warn('safety', e); return other; } };
  const no = { ok: false, reason: 'failed' };
  return {
    check: () => (onPhone ? safe(() => plugin.check(), { sms: 'denied', call: 'denied', sim: false, airplane: false }) : Promise.resolve({ sms: 'none', call: 'none', sim: false, airplane: false })),
    ask: () => (onPhone ? safe(() => plugin.ask(), { sms: 'denied', call: 'denied', sim: false, airplane: false }) : Promise.resolve({ sms: 'none', call: 'none', sim: false, airplane: false })),
    sendSms: (numbers, text) => safe(() => plugin.sendSms({ numbers, text }), { results: [] }),
    onSms: (fn) => { let h = null, gone = false; safe(async () => { h = await plugin.addListener('sms', fn); if (gone) h.remove(); }); return () => { gone = true; h?.remove?.(); }; },
    /** Emergency numbers are never called by the app, only opened in the dialer. */
    callNumber: async (number) => { if (EMERGENCY.includes(String(number).replace(/^\+?91(?=\d{3}$)|\D/g, ''))) return { ...(await (onPhone ? safe(() => plugin.dial({ number }), no) : open(telUrl(number)))), ok: false, reason: 'emergency' }; return safe(() => plugin.callNumber({ number }), no); },
    dial: async (number) => { const r = onPhone ? await safe(() => plugin.dial({ number }), no) : no; return r.ok ? r : open(telUrl(number)); },
    openSms: async (numbers, text) => { const r = onPhone ? await safe(() => plugin.openSms({ numbers, text }), no) : no; return r.ok ? r : open(smsUrl(numbers, text)); },
    loud: (on) => (onPhone ? safe(() => plugin.loud({ on }), no) : Promise.resolve(no)),
  };
}
export const phone = phoneOf(Safety, native);

// Kept on this phone only. Not part of trails, shared files or the server.
export const getSafety = async () => { const s = await db.get('safety', null); return { on: false, profile: cleanProfile({}), ...s }; };
export async function saveSafety(s) { const profile = cleanProfile(s.profile), next = { on: !!s.on && ready(profile), profile }; await db.set('safety', next); return next; }
export const getLog = () => db.get('safetyLog', []);
export async function addLog(i) { const e = { id: i.id, t: Date.now(), lat: i.pos?.lat ?? null, lng: i.pos?.lng ?? null, outcome: i.outcome, test: !!i.test }; await db.set('safetyLog', [e, ...(await getLog()).filter((x) => x.id !== i.id)].slice(0, 50)); }
export const clearLog = () => db.set('safetyLog', []);

/** The nearest gate of a saved trail, as "Gate 2, Green Park (240 m)". Falls back to the trail being ridden to. */
export async function nearestPlace(pos, trail) {
  const all = (await listTrails().catch(() => [])).filter((t) => !t.demo && t.line?.length), name = (t, m) => `${t.gate}, ${t.place}${m == null ? '' : ` (${m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(1)} km`})`}`;
  if (!Number.isFinite(pos?.lat)) return trail ? name(trail) : null;
  const best = all.map((t) => ({ t, m: metres(pos, t.line[0]) })).sort((a, b) => a.m - b.m)[0];
  return best ? name(best.t, best.m) : trail ? name(trail, metres(pos, trail.line[0])) : null;
}
const battery = async () => { try { const b = await Device.getBatteryInfo(); return b.batteryLevel >= 0 ? b.batteryLevel * 100 : null; } catch { return null; } };
/** The message for an incident, from the last known position. */
export async function messageFor({ pos, profile, trail, lang, test, now = Date.now() }) {
  const place = await nearestPlace(pos, trail).catch(() => null);
  return buildEmergencyPayload({ lat: pos?.lat, lng: pos?.lng, accuracy: pos?.acc, gpsAgeSec: pos ? Math.max(0, (now - pos.seen) / 1000) : null, trailName: place, batteryPct: await battery(), profile, time: new Date(now), lang, test });
}

/** Why SMS or calls cannot be made by the app right now, or null. */
export const blocked = (s, what) => (s.airplane ? 'airplane' : s[what] !== 'granted' ? (s[what] === 'none' ? 'browser' : 'permission') : s.sim === false ? 'nosim' : null);

/**
 * Tells family and store. onChange gets the state for the help card each time something changes:
 * { sms: [{ who, number, state }], call: [{ who, number, state }], smsBlocked, callBlocked }.
 * SMS states: sending, sent, retrying, failed, hand (the rider must use the SMS app). Call states: calling, placed, failed, hand.
 * dry: a test. Nothing is sent or called, and every state is 'test'.
 */
export async function alertPeople({ profile, text, via = phone, dry = false, onChange = () => {}, smsWait = 8000 }) {
  const people = [{ who: 'family', number: profile.family }, { who: 'store', number: profile.store }].filter((p) => p.number);
  let s = { sms: people.map((p) => ({ ...p, state: dry ? 'test' : 'sending' })), call: [], smsBlocked: null, callBlocked: null };
  const tell = (change) => { s = { ...s, ...change }; onChange(s); }, smsState = (number, state, reason) => tell({ sms: s.sms.map((p) => (p.number === number ? { ...p, state, reason } : p)) });
  if (dry) { tell({ call: [{ ...people[0], state: 'test' }] }); return { state: s, stop: () => {} }; }
  tell({});
  const now = await via.check(), smsBlocked = blocked(now, 'sms'), callBlocked = blocked(now, 'call');
  let stop = () => {};
  if (smsBlocked) tell({ smsBlocked, sms: s.sms.map((p) => ({ ...p, state: 'hand' })) });
  else {
    // The plugin tries a failed number again after 30 seconds and tells the result here.
    stop = via.onSms((r) => smsState(r.number, r.ok ? 'sent' : 'failed', r.reason));
    // The phone may take a while to report. The call does not wait longer than this.
    const sending = via.sendSms(people.map((p) => p.number), text).then(({ results = [] } = {}) => {
      for (const p of people) { const r = results.find((x) => x.number === p.number); smsState(p.number, r?.ok ? 'sent' : r ? 'retrying' : 'failed', r?.reason); }
    });
    await Promise.race([sending, new Promise((ok) => { setTimeout(ok, smsWait); })]);
  }
  if (callBlocked) tell({ callBlocked, call: [{ ...people[0], state: 'hand' }] });
  else for (const p of people) {
    tell({ call: [...s.call, { ...p, state: 'calling' }] });
    const r = await via.callNumber(p.number);
    tell({ call: s.call.map((c) => (c.number === p.number ? { ...c, state: r.ok ? 'placed' : 'failed', reason: r.reason } : c)) });
    if (r.ok) break;
  }
  return { state: s, stop };
}
