// Impact check-in (prototype): who is told, how, and what is kept on this phone. SafetyPlugin.java opens the SMS app and the dialer. The app never sends or calls by itself.
import { Capacitor, registerPlugin } from '@capacitor/core';
import { Device } from '@capacitor/device';
import * as db from './db.js';
import { metres } from './geo.js';
import { listTrails } from './trails.js';
import { cleanProfile, ready, buildEmergencyPayload } from './crashGuard.js';

const native = Capacitor.isNativePlatform(), Safety = registerPlugin('Safety');
const open = (url) => { try { window.location.href = url; return { ok: true }; } catch { return { ok: false, reason: 'failed' }; } };
const telUrl = (n) => `tel:${n}`, smsUrl = (numbers, text) => `sms:${numbers.join(',')}?body=${encodeURIComponent(text)}`;

/** The phone's plugin with every call made safe: it always answers, even when the plugin is missing or fails. A browser can only open tel: and sms: links. */
export function phoneOf(plugin, onPhone = true) {
  const safe = async (fn, other) => { try { return (await fn()) ?? other; } catch (e) { console.warn('safety', e); return other; } };
  const no = { ok: false, reason: 'failed' };
  return {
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
