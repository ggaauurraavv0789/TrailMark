// Ride mode: the road route to the gate, rerouting, no internet, arriving. The route server is never called here.
import fs from 'node:fs';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { Track, Guide, Line, metres } from '../src/lib/geo.js';
import { Motion } from '../src/lib/motion.js';
import { resetAsk, FootRoute } from '../src/lib/footroute.js';
import { Ride, Speed, readRide, CAR_SERVER } from '../src/lib/ride.js';
import { rideCue, PHRASES } from '../src/lib/voice.js';
import { rideInstruction } from '../src/lib/instruction.js';
import { setLang } from '../src/lib/i18n.js';
import { LIMITS } from '../src/lib/limits.js';
import { answer, rideFixes } from './helpers/cars.js';

const M = (x, y) => ({ lat: 23.03 + y / 111195, lng: 72.52 + x / (111195 * Math.cos(23.03 * Math.PI / 180)) });
const road = [M(0, 0), M(0, 600), M(500, 600), M(500, 1000)], names = ['Station Road', 'Lake Road', 'Temple Lane'], gate = M(512, 1000);
const tick = async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); }, ok = (d) => ({ ok: true, json: async () => d });
beforeEach(resetAsk); afterEach(() => setLang('en'));

/** Rides like the app does. net(i): is there internet at reading i. Returns the results, the requests with their times, and what was said. */
async function go(fixes, replies, { net = () => true, lang = 'en' } = {}) {
  let t = 0; const asked = [], track = new Track(), pace = new Speed(), mover = new Motion(), said = new Map(), words = [], out = [];
  const ride = new Ride(gate, { now: () => t, fetchFn: async (url) => { asked.push({ url, t }); const r = replies[Math.min(asked.length, replies.length) - 1]; if (r instanceof Error) throw r; return r; } });
  for (const [i, f] of fixes.entries()) {
    t = f.t; const n = track.add(pace.add(f)), m = mover.update(f, n); if (!n) continue;
    ride.update({ ...n, ...m }, net(i)); await tick();
    const r = ride.result({ ...n, ...m }, metres(n, gate), net(i)), c = rideCue(r, { way: 'left', now: t }, said, lang);
    if (c) { said.set(c.key, t); words.push(c.text); } out.push({ ...r, i, p: n, moving: m.moving }); if (r.arrived) break;
  }
  return { out, asked, words };
}

test('reads a real answer from the server: turns, roads, places and time', () => {
  const d = JSON.parse(fs.readFileSync('test/helpers/car-route.json', 'utf8')), r = readRide(d);
  expect(r.line.len).toBeGreaterThan(2050); expect(r.line.len).toBeLessThan(2120); expect(r.secs).toBeCloseTo(254, 0);
  expect(r.steps.map((s) => `${s.side} ${s.road}`.trim())).toEqual(['left', 'left Tilak Gali', 'right Tilak Gali', 'right', 'left Main Bazar Road', 'left Babu Ram Solanki Marg', 'back Chelmsford Road', 'right Radial Road 4', 'left Inner Circle']);
  for (let i = 1; i < r.steps.length; i++) expect(r.steps[i].at).toBeGreaterThan(r.steps[i - 1].at);
  for (const bad of [null, {}, { code: 'NoRoute' }, { code: 'Ok', routes: [] }, { code: 'Ok', routes: [{ geometry: { coordinates: [[1, 2], ['x', 3]] } }] }, { code: 'Ok', routes: [{ geometry: { coordinates: [[1, 2], [1, 2]] } }] }]) expect(() => readRide(bad)).toThrow('no route');
});

test('roundabouts, forks and going straight', () => {
  const d = answer(road), s = d.routes[0].legs[0].steps;
  Object.assign(s[1].maneuver, { type: 'roundabout', exit: 2, modifier: 'left' }); Object.assign(s[2].maneuver, { type: 'fork', modifier: 'right' });
  expect(readRide(d).steps).toMatchObject([{ side: 'round', exit: 2 }, { side: 'keepRight' }]);
  s[1].maneuver.type = 'new name'; s[2].maneuver = { ...s[2].maneuver, type: 'turn', modifier: 'straight' }; expect(readRide(d).steps).toEqual([]);
});

test('on the route: one request, each turn said twice, distance and time go down, and the gate is reached', async () => {
  for (let seed = 1; seed <= 12; seed++) {
    resetAsk(); const { out, asked, words } = await go(rideFixes([...road, gate], { seed }), [ok(answer(road, names))]);
    expect(asked.length).toBe(1); expect(asked[0].url.startsWith(CAR_SERVER)).toBe(true); expect(asked[0].url).toContain('steps=true');
    expect(words.map((w) => w.replace('In 190', 'In 200'))).toEqual(['Follow the yellow route to the gate.', 'In 200 metres, turn right onto Lake Road', 'Turn right now', 'In 200 metres, turn left onto Temple Lane', 'Turn left now']);
    const on = out.filter((r) => r.state === 'route'); expect(on[5].left).toBeGreaterThan(1300); expect(on.at(-1).left).toBeLessThan(80); expect(on.at(-1).secs).toBeLessThan(on[5].secs / 10);
    expect(out.at(-1).arrived).toBe(true); expect(metres(out.at(-1).p, gate)).toBeLessThanOrEqual(LIMITS.rideArrive); expect(out.slice(0, -1).every((r) => metres(r.p, gate) > 15)).toBe(true);
  }
});

test('a phone that gives no speed still rides well: close to the real place, and reaches the gate', async () => {
  for (let seed = 1; seed <= 8; seed++) {
    resetAsk(); const fixes = rideFixes([...road, gate], { seed }), { out, asked } = await go(fixes.map(({ speed, course, ...f }) => f), [ok(answer(road, names))]); // eslint-disable-line no-unused-vars
    expect(out.at(-1).arrived).toBe(true); expect(asked.length).toBe(1); expect(out.slice(10).every((r) => metres(r.p, fixes[r.i]) < 20)).toBe(true);
  }
});

test('reaching the gate along the trail itself is not walking the wrong way; turning back later is', () => {
  const line = [M(0, 0), M(0, 80), M(80, 80)], run = (pts, coming) => { const g = new Guide(line), t = new Track(), m = new Motion(); g.coming = coming; return rideFixes(pts, { speed: 1.3 }).map((f) => { const n = t.add(f); return g.update({ ...n, ...m.update(f, n) }); }); };
  expect(run([M(3, 28), M(0, 0), M(0, 80), M(80, 80)], true).some((r) => r.wrong || r.lost || r.missed)).toBe(false);
  expect(run([M(3, 28), M(0, 0), M(0, 60), M(0, 20)], true).some((r) => r.wrong)).toBe(true);
  expect(run([M(3, 28), M(0, 60), M(0, 20)], true).some((r) => r.wrong)).toBe(true);
});

test('a missed turn: a new route after leaving by about 40 m, at most one request every 20 seconds', async () => {
  const path = [M(0, 0), M(0, 900), M(500, 900), M(500, 1000)], second = [M(0, 650), M(0, 900), M(500, 900), M(500, 1000)];
  for (let seed = 1; seed <= 12; seed++) {
    resetAsk(); const { out, asked, words } = await go(rideFixes(path, { seed }), [ok(answer(road, names)), ok(answer(second, ['Station Road', 'Hill Road', 'Temple Lane']))]);
    expect(asked.length).toBe(2); const when = out.find((r) => r.trip === 2); expect(when.p.lat).toBeGreaterThan(M(0, 640).lat); expect(when.p.lat).toBeLessThan(M(0, 720).lat);
    expect(words.some((w) => /^In (190|200) metres, turn right onto Hill Road$/.test(w))).toBe(true); expect(out.at(-1).arrived).toBe(true);
  }
  resetAsk(); const lost = await go(rideFixes([M(0, 0), M(-900, 0)]), [ok(answer(road, names))]);      // keeps riding away from every new route
  expect(lost.asked.length).toBeGreaterThan(2); lost.asked.slice(1).forEach((a, i) => expect(a.t - lost.asked[i].t).toBeGreaterThanOrEqual(20000));
  expect(lost.words).toContain('You have left the route. Finding a new one.');
});

test('waiting at a signal in weak GPS never asks for a new route, and takes no steps into account', async () => {
  for (let seed = 1; seed <= 20; seed++) {
    resetAsk(); const a = rideFixes([M(0, 0), M(0, 300)], { seed }), far = rideFixes([M(0, 300), M(0, 3000)], { seed: seed * 7, speed: 1.3, noise: 10 }).slice(0, 180);
    const wait = far.map((f, i) => ({ ...f, lat: f.lat - i * 1.3 / 111195, t: a.at(-1).t + (i + 1) * 1000, speed: 0, course: undefined })), b = rideFixes([M(0, 300), ...road.slice(1), gate], { seed, t0: wait.at(-1).t + 1000 });
    const { out, asked } = await go([...a, ...wait, ...b], [ok(answer(road, names))]);
    expect(asked.length, `seed ${seed}`).toBe(1); expect(out.at(-1).arrived).toBe(true); expect(out.filter((r) => r.i < a.length && r.i > 5).every((r) => r.moving)).toBe(true);
  }
});

test('no internet: an arrow and the distance, never a request; the route comes when the internet does', async () => {
  const { out, asked, words } = await go(rideFixes([...road, gate]), [ok(answer(road, names))], { net: (i) => i >= 40 });
  expect(out[10]).toMatchObject({ state: 'offline', turn: null }); expect(out[10].left).toBeCloseTo(metres(out[10].p, gate), 3); expect(asked[0].t).toBe(1e6 + 40000); expect(out.at(-1).state === 'end' || out.at(-1).arrived).toBe(true);
  expect(words[0]).toMatch(/^There is no route right now\. The gate is on your left, 1\.1 kilometres away\.$/);
  expect(rideInstruction({ r: out[10], gate: 'Gate 2', way: 'left' })).toMatchObject({ say: 'The gate is on your left', tone: 'warn', arrow: true }); expect(rideInstruction({ r: out[10], gate: 'Gate 2', way: 'left' }).detail).toMatch(/Google Maps/);
  resetAsk(); const cut = await go(rideFixes([...road, gate]), [ok(answer(road, names))], { net: (i) => i < 10 }); expect(cut.asked.length).toBe(1); expect(cut.out[60].state).toBe('route');      // once it is here, the route works offline
});

test('a busy or slow server: the arrow, and a polite retry', async () => {
  const { out, asked } = await go(rideFixes([...road, gate]), [{ ok: false, status: 429 }, new Error('down'), ok(answer(road, names))]);
  expect(out[5].state).toBe('failed'); expect(asked.length).toBe(3); asked.slice(1).forEach((a, i) => expect(a.t - asked[i].t).toBeGreaterThanOrEqual(20000)); expect(out[60].state).toBe('route');
  // The same 20 seconds hold for the walking route.
  let n = 0; new FootRoute({ now: () => asked.at(-1).t + 5000, fetchFn: async () => { n++; throw new Error('down'); } }).way(M(0, 0), M(0, 60), true); expect(n).toBe(0);
  // Leaving the screen stops the question.
  resetAsk(); let seen; const r = new Ride(gate, { fetchFn: (u, { signal }) => { seen = signal; return new Promise(() => {}); } }); r.update({ ...M(0, 0), moving: true }, true); r.clear(); expect(seen.aborted).toBe(true);
});

test('a road that ends away from the gate: the arrow for the rest, and no new requests', async () => {
  const short = [M(0, 0), M(0, 600), M(400, 600)], { out, asked, words } = await go(rideFixes([...short, gate]), [ok(answer(short, names))]);
  expect(asked.length).toBe(1); expect(out.some((r) => r.state === 'end')).toBe(true); expect(words.some((w) => /^The road ends here/.test(w))).toBe(true); expect(out.at(-1).arrived).toBe(true);
});

test('a route that starts behind the rider says turn around', async () => {
  const { out, words } = await go(rideFixes([M(0, 80), M(0, 30)], { speed: 4 }), [ok(answer([M(0, 60), ...road.slice(1)], names))]);
  expect(out.some((r) => r.behind)).toBe(true); expect(words).toContain('Turn around. The route starts behind you.');
});

test('the card and the voice in both languages', () => {
  const r = { state: 'route', left: 1840, secs: 262, gateFar: 900, trip: 1, off: false, behind: false, turn: { side: 'left', road: 'Lake Road', in: 203, at: 400 } }, card = (x, way) => rideInstruction({ r: { ...r, ...x }, gate: 'Gate 2', way });
  expect(card()).toEqual({ say: 'In 200 m, turn left onto Lake Road', detail: '1.8 km left, about 4 min', tone: '' });
  expect(card({ turn: { ...r.turn, in: 9 } }).say).toBe('Turn left now'); expect(card({ turn: undefined, left: 148, secs: 20 })).toMatchObject({ say: 'Go straight to Gate 2', detail: '150 m left, about 1 min' }); expect(card({ secs: 3900 }).detail).toBe('1.8 km left, about 1 h 5 min');
  expect(card({ state: 'asking' }, 'right')).toMatchObject({ say: 'The gate is on your right', arrow: true, tone: '' }); expect(rideInstruction({ r: null }).say).toBe('Waiting for GPS…');
  const turns = [{ side: 'left', road: 'MG Road' }, { side: 'right', road: '' }, { side: 'keepLeft', road: '' }, { side: 'back', road: 'MG Road' }, { side: 'round', exit: 2, road: '' }].map((t) => ({ ...t, in: 196 }));
  expect(turns.map(PHRASES.en.rideSoon)).toEqual(['In 200 metres, turn left onto MG Road', 'In 200 metres, turn right', 'In 200 metres, keep left', 'In 200 metres, make a U-turn', 'In 200 metres, take exit 2 at the roundabout']);
  expect(turns.map(PHRASES.hi.rideSoon)).toEqual(['200 मीटर बाद MG Road पर बाएँ मुड़ें', '200 मीटर बाद दाएँ मुड़ें', '200 मीटर बाद बाएँ रहें', '200 मीटर बाद यू-टर्न लें', '200 मीटर बाद गोल चक्कर पर दूसरा रास्ता लें']);
  expect(turns.map(PHRASES.en.rideNow)).toEqual(['Turn left now', 'Turn right now', 'Keep left now', 'Make a U-turn now', 'Take exit 2 now']);
  setLang('hi'); expect(card().say).toBe('200 m बाद Lake Road पर बाएँ मुड़ें'); expect(card().detail).toBe('1.8 km बाकी, क़रीब 4 मिनट'); expect(rideCue(r, {}, new Map(), 'off')).toBe(null);
  expect(new Line(road).len).toBeCloseTo(1500, -1);
});
