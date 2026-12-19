import { expect, test } from 'vitest';
import { CrashGuard, GUARD, indianMobile, ready, cleanProfile, buildEmergencyPayload } from '../src/lib/crashGuard.js';

const UP = [0, 1, 0], SIDE = [1, 0, 0];
/** A guard on a simple timeline: feed(seconds, { down, speed, steps, spike }). */
function rig(limits) {
  const seen = [], g = new CrashGuard({ limits, on: (s, i) => seen.push(s + (i?.outcome ? `:${i.outcome}` : '')) }); let t = 1e6;
  const feed = (secs, { down = UP, speed = 0, steps = 0, spike = 0, shake = 0, turn = 0 } = {}) => { for (let i = 0; i < secs * 60; i++, t += 1000 / 60) { const k = i === 0 && spike ? spike : 1 + shake * Math.sin(i * 0.3); g.motion(t, down[0] * k, down[1] * k, down[2] * k, turn); if (i % 60 === 0 && speed != null) g.fix(t, { lat: 28.6, lng: 77.2, acc: 5, speed }); if (i % 15 === 0) g.tick(t, steps); } };
  return { g, seen, feed, now: () => t, crash: () => { feed(6, { speed: 9 }); feed(1, { speed: 4, down: SIDE, spike: 6 }); } };
}

test('off: nothing is looked at', () => {
  const { g, seen, crash, feed } = rig(); crash(); feed(40, { down: SIDE });
  expect(seen).toEqual([]); expect(g.state).toBe('IDLE');
});

test('a fall goes through every state, and the countdown ends in help', () => {
  const { g, seen, crash, feed } = rig(); g.arm(); crash(); expect(g.state).toBe('VERIFYING');
  feed(11, { down: SIDE }); expect(g.state).toBe('COUNTDOWN'); feed(15, { down: SIDE }); expect(g.state).toBe('COUNTDOWN');
  feed(8, { down: SIDE }); expect(seen).toEqual(['ARMED', 'VERIFYING', 'COUNTDOWN', 'ESCALATED:sent']);
  feed(120, { down: SIDE }); g.escalate(); g.escalate(); expect(seen.filter((x) => x.startsWith('ESCALATED'))).toHaveLength(1);
});

test('speed, spike and tilt are all needed', () => {
  for (const [speed, spike, down] of [[2, 6, SIDE], [9, 3, SIDE], [9, 6, UP], [9, 6, [0.7, 0.7, 0]]]) { const { g, seen, feed } = rig(); g.arm(); feed(6, { speed }); feed(5, { speed: 0, down, spike }); feed(20, { down }); expect(seen, `${speed} ${spike} ${down}`).toEqual(['ARMED']); }
  const late = rig(); late.g.arm(); late.feed(6, { speed: 9 }); late.feed(6, { speed: 0 }); late.feed(20, { down: SIDE, spike: 8 }); expect(late.seen).toEqual(['ARMED']);   // stopped more than 5 s ago
  const just = rig(); just.g.arm(); just.feed(6, { speed: 9 }); just.feed(3, { speed: 0 }); just.feed(20, { down: SIDE, spike: 8 }); expect(just.seen).toEqual(['ARMED']);   // stopped 3 s ago: dropped, not crashed
  const spun = rig(); spun.g.arm(); spun.feed(6, { speed: 9 }); spun.feed(1, { speed: 3, spike: 8, turn: 400 }); expect(spun.g.state).toBe('VERIFYING');   // tumbled and landed the same way up
});

test('riding on, walking away or picking the phone up cancels', () => {
  const a = rig(); a.g.arm(); a.crash(); a.feed(12, { speed: 6, down: SIDE }); expect(a.seen.at(-1)).toBe('ARMED:riding');
  const b = rig(); b.g.arm(); b.crash(); b.feed(12, { speed: 1.2, steps: 12, down: SIDE, shake: 0.2 }); expect(b.seen.at(-1)).toBe('ARMED:walked');
  const c = rig(); c.g.arm(); c.crash(); c.feed(5, { down: SIDE }); c.feed(5, { down: UP }); expect(c.seen.at(-1)).toBe('ARMED:picked up');
  const d = rig(); d.g.arm(); d.crash(); d.feed(12, { speed: 1.8, down: SIDE }); expect(d.seen.at(-1)).toBe('ARMED:moving');
  for (const x of [a, b, c, d]) { expect(x.seen).not.toContain('COUNTDOWN'); expect(x.g.incident.pos.lat).toBe(28.6); }
});

test('without GPS or a step sensor, a phone lying still is enough, a moving one is not', () => {
  const a = rig(); a.g.arm(); a.crash(); a.feed(12, { speed: null, steps: null, down: SIDE }); expect(a.g.state).toBe('COUNTDOWN');
  const b = rig(); b.g.arm(); b.crash(); b.feed(12, { speed: null, steps: null, down: SIDE, shake: 0.4 }); expect(b.seen.at(-1)).toBe('ARMED:moving');
  const c = rig(); c.g.arm(); c.crash(); for (let i = 1; i < 60; i++) c.g.tick(c.now() + i * 250, null); expect(c.g.state).toBe('COUNTDOWN');   // the sensor stopped too
});

test('"I\'m safe" starts a 2-minute rest, then the guard works again', () => {
  const { g, seen, crash, feed, now } = rig(); g.arm(); crash(); feed(11, { down: SIDE }); g.safe(now()); expect(seen.at(-1)).toBe('ARMED:safe');
  crash(); feed(40, { down: SIDE }); expect(g.state).toBe('ARMED');
  feed(75); crash(); feed(11, { down: SIDE }); expect(g.state).toBe('COUNTDOWN'); expect(g.incident.outcome).toBe(null);
});

test('"Need help now" escalates at once and only from the countdown; the card can be closed', () => {
  const { g, seen, crash, feed, now } = rig(); g.arm(); g.escalate(); g.safe(now()); expect(g.state).toBe('ARMED');
  crash(); feed(11, { down: SIDE }); g.escalate(); expect(g.state).toBe('ESCALATED'); g.safe(now()); expect(seen.at(-1)).toBe('ARMED:sent'); expect(g.quietUntil).toBeGreaterThan(now() + 100000);
});

test('switching off in the middle of anything stops it', () => {
  for (const wait of [0, 11, 40]) { const { g, seen, crash, feed } = rig(); g.arm(); crash(); feed(wait, { down: SIDE }); g.disarm(); const n = seen.length; crash(); feed(60, { down: SIDE }); expect(seen.slice(n - 1)).toEqual(['IDLE']); }
});

test('seconds left count down from 20, also after the app was paused', () => {
  const { g, crash, feed, now } = rig(); g.arm(); crash(); feed(10.2, { down: SIDE }); expect(g.state).toBe('COUNTDOWN');
  expect(g.secondsLeft(g.until - GUARD.countdown * 1000)).toBe(20); expect(g.secondsLeft(g.until - 100)).toBe(1); g.tick(now() + 60000); expect(g.state).toBe('ESCALATED');
});

test('Indian mobile numbers', () => {
  for (const n of ['9000000001', '+91 90000 00001', '090000-00001', '919000000001']) expect(indianMobile(n)).toBe('+919000000001');
  for (const n of ['', '112', '12345', '5000000001', '90000000011', '+1 9000000001', 'abc', null]) expect(indianMobile(n)).toBe(null);
  const p = cleanProfile({ name: '  Test   Rider ', family: '9000000001', store: '112', blood: 'Z', extra: 1 });
  expect(p).toEqual({ name: 'Test Rider', family: '+919000000001', store: '', blood: '', mine: '' }); expect(ready(p)).toBe(false); expect(ready({ ...p, store: '9000000002' })).toBe(true);
});

test('the SMS in English and Hindi', () => {
  const all = { lat: 28.61291, lng: 77.22951, accuracy: 8.4, gpsAgeSec: 2, trailName: 'Gate 2, Green Park (240 m)', batteryPct: 43.4, profile: { name: 'Test Rider', blood: 'B+' }, time: new Date(2026, 11, 20, 14, 5) };
  expect(buildEmergencyPayload(all)).toEqual({ mapsUrl: 'https://maps.google.com/?q=28.61291,77.22951', text: 'Test Rider: possible crash. Please call now.\nhttps://maps.google.com/?q=28.61291,77.22951\n±8 m, time 14:05, battery 43%\nNear: Gate 2, Green Park (240 m)\nBlood group: B+\nSent automatically by the TRAILMARK app' });
  const hi = buildEmergencyPayload({ ...all, lang: 'hi' }).text;
  for (const x of ['Test Rider', 'possible crash', 'https://maps.google.com/?q=28.61291,77.22951', '±8 m', '14:05', '43%', 'Gate 2, Green Park', 'B+', 'ब्लड ग्रुप']) expect(hi).toContain(x);
  expect(buildEmergencyPayload({ ...all, gpsAgeSec: 200 }).text).toContain('position 3 min old'); expect(buildEmergencyPayload({ ...all, gpsAgeSec: 40, lang: 'hi' }).text).toContain('40 सेकंड पुरानी जगह');
  const bare = buildEmergencyPayload({ profile: { name: 'Test Rider' }, time: all.time }); expect(bare.mapsUrl).toBe(null); expect(bare.text).toBe('Test Rider: possible crash. Please call now.\nLocation not known\ntime 14:05\nSent automatically by the TRAILMARK app');
  expect(buildEmergencyPayload({ ...all, test: true }).text).toMatch(/^TEST, not real\. /); expect(buildEmergencyPayload({ ...all, test: true, lang: 'hi' }).text).toMatch(/^टेस्ट, असली नहीं/);
  for (const t of [hi, bare.text]) expect(t).not.toMatch(/undefined|null|NaN/);
});
