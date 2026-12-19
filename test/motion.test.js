// Walking direction, wrong way, rejoining ahead, and the polite walking route back to the path.
import { beforeEach, expect, test } from 'vitest';
import { Guide, Line, Track, bearing, metres, turnAngle } from '../src/lib/geo.js';
import { Motion, Gait, StepLog, facingOf } from '../src/lib/motion.js';
import { FootRoute, SERVER, resetAsk } from '../src/lib/footroute.js';
import { fakeWalk, rng } from '../src/lib/sim.js';

const M = (x, y) => ({ lat: 23.03 + y / 111195, lng: 72.52 + x / (111195 * Math.cos(23.03 * Math.PI / 180)) });
const road = [M(0, 0), M(0, 80), M(80, 80), M(80, 200)];
/** Walks like the app does. compass: what it says at each reading. steps: how many in the last 8 seconds at each reading, null when not counted. */
const go = (raw, compass = () => 0, trail = road, steps = () => null) => { const g = new Guide(trail), t = new Track(), m = new Motion(); return raw.map((f, i) => { const n = t.add(f), mo = m.update(f, n, steps(i)); return n && { ...g.update({ ...n, ...mo }), ...mo, i, max: g.max, face: facingOf(mo, compass(i)) }; }).filter(Boolean); };
// Drifting GPS around one place: a noisy walk with the walking taken out.
const still = (p, secs, seed) => fakeWalk([p, { ...p, lat: p.lat + secs * 1.3 / 111195 }], { noise: 6, seed }).slice(0, secs).map((f, i) => ({ ...f, lat: f.lat - i * 1.3 / 111195, speed: 0 }));
const spinning = (i) => (i * 97) % 360;

test('walking: the GPS direction is used, not the compass', () => {
  for (const r of go(fakeWalk([M(0, 0), M(0, 80)], { seed: 5 }), () => 180).slice(10)) { expect(r.moving).toBe(true); expect(Math.abs(turnAngle(0, r.face))).toBeLessThan(45); }
  const raw = fakeWalk([M(0, 0), M(0, 80)], { seed: 5 }).map((f) => ({ ...f, course: 20 }));       // a phone that reports its direction
  expect(go(raw, () => 180).at(-1).face).toBeCloseTo(20, 0);
});

test('standing still: the compass is used, and a spinning compass or GPS drift never says wrong way', () => {
  for (let seed = 1; seed <= 20; seed++) {
    const walk = fakeWalk([M(0, 0), M(0, 80)], { noise: 6, seed }), stop = still(M(0, 80), 300, seed * 3).map((f, i) => ({ ...f, t: walk.at(-1).t + (i + 1) * 1000 }));
    const r = go([...walk, ...stop], spinning).filter((x) => x.i > walk.length + 5);
    expect(r.every((x) => !x.moving && x.face === spinning(x.i))).toBe(true);
    expect(r.some((x) => x.wrong || x.lost), `seed ${seed}`).toBe(false);
  }
});

test('phones that give no speed still know walking from standing', () => {
  const none = (w) => w.map(({ speed, ...f }) => f); // eslint-disable-line no-unused-vars
  expect(go(none(fakeWalk([M(0, 0), M(0, 80)], { seed: 3 }))).at(-1).moving).toBe(true);
  expect(go(none(still(M(0, 0), 60, 4))).at(-1).moving).toBe(false);
});

test('steps decide: none in 8 seconds is standing still, whatever speed the GPS gives', () => {
  const r = rng(7); let warned = 0;
  for (let seed = 1; seed <= 100; seed++) {
    const walk = fakeWalk([M(0, 0), M(0, 80)], { noise: 6, seed }), n = walk.length;
    // Weak GPS for 5 minutes, with a made-up speed up to 1.6 m/s in any direction.
    const stop = still(M(0, 80), 300, seed * 3).map((f, i) => ({ ...f, t: walk.at(-1).t + (i + 1) * 1000, speed: r() * 1.6, course: r() * 360 }));
    warned += go([...walk, ...stop], spinning, road, (i) => (i < n ? 14 : i < n + 8 ? 2 * (n + 8 - i) - 2 : 0)).filter((x) => x.i > n + 8).some((x) => x.wrong || x.lost || x.missed);
  }
  expect(warned).toBe(0);
});

test('no steps but fast is a scooter: still moving. One shuffled foot is not walking', () => {
  const ride = fakeWalk([M(0, 0), M(0, 200)], { seed: 4, speed: 4 }).map((f) => ({ ...f, speed: 4 }));
  expect(go(ride, undefined, [M(0, 0), M(0, 200)], () => 0).at(-1)).toMatchObject({ moving: true, sure: true });
  expect(go(fakeWalk([M(0, 0), M(0, 80)], { seed: 4 }), undefined, road, () => 2).at(-1).moving).toBe(false);
});

test('the step log: unknown until a real step, then steps of the last 8 seconds, from the counter or the step detector', () => {
  const a = new StepLog(); expect(a.recent(0)).toBe(null); a.count(0, 0); expect(a.recent(1000)).toBe(null);
  a.count(6, 2000); expect(a.recent(3000)).toBe(6); a.count(6, 5000); expect(a.recent(9000)).toBe(6); expect(a.recent(10000)).toBe(0);
  const b = new StepLog(); for (let i = 0; i < 5; i++) b.step(i * 500); b.count(0, 0); b.count(3, 2000); expect(b.recent(2500)).toBe(5); expect(b.recent(60000)).toBe(0);
});

test('a missed turn is said within 20 m on average, once, and clears after going back', () => {
  const late = [];
  for (let s = 1; s <= 60; s++) {
    const r = go(fakeWalk([M(0, 0), M(0, 130)], { seed: s * 17 })), hit = r.find((x) => x.missed); expect(hit, `seed ${s}`).toBeTruthy(); late.push(hit.i * 1.3 - 80);
    expect(hit.missed).toBe(1); expect(hit.lost).toBe(false);
  }
  expect(late.reduce((a, b) => a + b, 0) / late.length).toBeLessThan(20); expect(Math.min(...late)).toBeGreaterThan(0);
  const back = go(fakeWalk([M(0, 0), M(0, 105), M(0, 80), M(80, 80), M(80, 200)], { seed: 3 }));
  expect(back.some((x) => x.missed)).toBe(true); expect(back.at(-1)).toMatchObject({ missed: 0, arrived: true });
});

test('good walks, also 8 m to the side, are never told they missed a turn', () => {
  for (const d of [0, 8, -8]) for (let s = 1; s <= 25; s++) expect(go(fakeWalk([M(d, 0), M(d, 80 - d), M(80 + d, 80 - d), M(80 + d, 200)], { seed: s * 11 })).some((x) => x.missed), `${d} m, seed ${s}`).toBe(false);
});

test('weak GPS 15 m beside the path: rarely "left the path"; really leaving is still noticed', () => {
  const long = [M(0, 0), M(0, 260)], weak = (pts, seed) => go(fakeWalk(pts, { noise: 6, seed }), undefined, long); let wrongly = 0; const late = [];
  for (let s = 1; s <= 60; s++) { wrongly += weak([M(15, 0), M(15, 260)], s * 19).some((x) => x.lost); const r = weak([M(0, 0), M(0, 120), M(150, 120)], s * 19).find((x) => x.lost); expect(r).toBeTruthy(); late.push(r.i * 1.3 - 120); }
  expect(wrongly).toBeLessThanOrEqual(6); expect(late.reduce((a, b) => a + b, 0) / late.length).toBeLessThan(40);
});

test('wrong way is said within 30 m of turning back, typically under 20 m', () => {
  const late = [];
  for (let s = 1; s <= 40; s++) { const r = go(fakeWalk([M(0, 0), M(0, 80), M(60, 80), M(0, 80), M(0, 0)], { seed: s * 13 })).find((x) => x.wrong); late.push(r.i * 1.3 - 140); }
  late.sort((a, b) => a - b); expect(late[0]).toBeGreaterThan(0); expect(late[20]).toBeLessThan(20); expect(late.at(-1)).toBeLessThan(30);
});

test('a detour round a block: always sent to a place ahead, and carries on when back on the path', () => {
  for (let s = 1; s <= 20; s++) {
    const r = go(fakeWalk([M(0, 0), M(0, 40), M(-50, 40), M(-50, 140), M(80, 140), M(80, 200)], { seed: s * 7 })), l = new Line(road), lost = r.filter((x) => x.lost);
    expect(lost.length).toBeGreaterThan(20);
    for (const x of lost) { const at = l.near(x.back).at; expect(at).toBeGreaterThanOrEqual(x.max - 0.5); expect(at).toBeGreaterThan(20); }
    expect(r.at(-1)).toMatchObject({ lost: false, arrived: true, wrong: 0 });
  }
});

test('after arriving, walking away never brings back directions; starting again at the gate does', () => {
  const g = new Guide(road), at = (p) => g.update({ ...p, acc: 5, moving: true, course: 0 }); let r;
  for (let y = 0; y <= 80; y += 2) at(M(0, y)); for (let x = 0; x <= 80; x += 2) at(M(x, 80)); for (let y = 80; y <= 200; y += 2) r = at(M(80, y));
  expect(r.arrived).toBe(true);
  for (let y = 200; y <= 400; y += 5) { r = at(M(80, y)); expect(r).toMatchObject({ arrived: true, lost: false, wrong: 0 }); }
  for (let i = 0; i < 4; i++) r = at(M(0, 0)); expect(r).toMatchObject({ arrived: false, lost: false });
});

// The person on the map. parts: [speed, seconds]; noise: how much the phone's speed jumps about.
const people = (parts, { noise = 0.3, seed = 3, g = new Gait() } = {}) => { const r = rng(seed); let t = 0; return parts.flatMap(([v, secs]) => Array.from({ length: secs }, () => { t += 1000; return g.update({ moving: v > 0, speed: Math.max(0, v + (r() * 2 - 1) * noise) }, t); })); };
const story = (a) => a.filter((x, i) => x !== a[i - 1]).join(' ');

test('the person on the map: stands, walks, runs after a few seconds, walks again, stands', () => {
  for (let seed = 1; seed <= 30; seed++) {
    const a = people([[0, 10], [1.3, 30], [3.2, 30], [1.3, 30], [0, 10]], { seed }); expect(story(a)).toBe('stand walk run walk stand');
    const run = a.indexOf('run'); expect(run).toBeGreaterThanOrEqual(43); expect(run).toBeLessThanOrEqual(48); expect(a.indexOf('walk', run)).toBeLessThanOrEqual(79); expect(a.lastIndexOf('walk')).toBeLessThanOrEqual(102);
  }
});

test('no flicker around the running speed, and one bad reading changes nothing', () => {
  for (let seed = 1; seed <= 30; seed++) for (const v of [1.9, 2.25, 2.6]) expect(story(people([[v, 300]], { seed })).split(' ').length, `${v} m/s, seed ${seed}`).toBeLessThanOrEqual(3);      // stand, walk and at most one run
  const g = new Gait(), a = [...Array(40)].map((_, i) => g.update({ moving: i !== 20, speed: i === 30 || i === 31 ? 9 : 1.3 }, i * 1000)); expect(story(a)).toBe('stand walk');
  // Between the two limits it stays what it was.
  expect(story(people([[1.3, 20], [2.25, 60]], { noise: 0.2 }))).toBe('stand walk'); expect(story(people([[3, 20], [2.25, 60]], { noise: 0.2 }))).toBe('stand run');
  expect(people([[3, 20], [0, 5]]).slice(22)).toEqual(['stand', 'stand', 'stand']);      // stopping shows at once
});

test('in weak GPS with steps: a walker walks, someone standing stands', () => {
  const who = (raw, steps) => { const t = new Track(), m = new Motion(), g = new Gait(); return raw.map((f) => { const n = t.add(f), mo = m.update(f, n, steps); return n && g.update(mo, n.t); }).filter(Boolean).slice(5); }, r = rng(5);
  for (let seed = 1; seed <= 20; seed++) { expect(new Set(who(fakeWalk([M(0, 0), M(0, 150)], { noise: 6, seed }), 14))).toEqual(new Set(['walk'])); expect(new Set(who(still(M(0, 0), 300, seed).map((f) => ({ ...f, speed: r() * 1.6 })), 0))).toEqual(new Set(['stand'])); }
});

// The shared routing server. Never called for real here.
beforeEach(resetAsk);
const me = M(-60, 40), to = M(0, 60), later = () => new Promise((r) => setTimeout(r, 0));
const answer = (pts) => async () => ({ ok: true, json: async () => ({ code: 'Ok', routes: [{ geometry: { coordinates: pts.map((p) => [p.lng, p.lat]) } }] }) });

test('off the path: a straight line first, then the walking route, trimmed as you go', async () => {
  let drawn = 0; const urls = [], f = new FootRoute({ fetchFn: (u) => { urls.push(u); return answer([M(-60, 60), M(-30, 60)])(); }, onRoute: () => drawn++ });
  expect(f.way(me, to, true)).toEqual({ streets: false, points: [me, to] }); await later(); await later();
  expect(drawn).toBe(1); expect(urls[0].startsWith(SERVER)).toBe(true); expect(urls[0]).toContain('/routed-foot/');
  const w = f.way(me, to, true); expect(w.streets).toBe(true); expect(w.points.length).toBe(4); expect(metres(w.points.at(-1), to)).toBeLessThan(0.1);
  expect(f.way(M(-40, 60), to, true).points.length).toBe(3);
  f.clear(); expect(f.way(me, to, false).streets).toBe(false);
});

test('asks at most once every 20 seconds for the whole app, and never when offline', async () => {
  let n = 0, t = 1e6; const opt = { now: () => t, fetchFn: async () => { n++; throw new Error('down'); } }, a = new FootRoute(opt), b = new FootRoute(opt);
  a.way(me, to, false); expect(n).toBe(0);
  for (const s of [0, 5, 10, 19.9]) { t = 1e6 + s * 1000; a.way(me, to, true); b.way(me, to, true); await later(); } expect(n).toBe(1);
  t = 1e6 + 20001; b.way(me, to, true); await later(); expect(n).toBe(2);
  expect(a.way(me, to, true)).toEqual({ streets: false, points: [me, to] });      // failed: the straight line stays
});

test('a bad answer, a huge way round or rejoining keeps the straight line', async () => {
  for (const fetchFn of [async () => ({ ok: false, status: 429 }), async () => ({ ok: true, json: async () => ({ code: 'NoRoute' }) }), async () => ({ ok: true, json: async () => ({ code: 'Ok', routes: [{ geometry: { coordinates: [[1], ['x', 2]] } }] }) }), answer([M(-60, 900), M(0, 900)])]) {
    resetAsk(); const f = new FootRoute({ fetchFn }); f.way(me, to, true); await later(); await later(); expect(f.way(me, to, false).streets).toBe(false);
  }
  resetAsk(); let seen; const f = new FootRoute({ fetchFn: (u, { signal }) => { seen = signal; return new Promise(() => {}); } }); f.way(me, to, true); f.clear(); expect(seen.aborted).toBe(true);
});
