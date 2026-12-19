// Search: saved trails without internet, places from a pretend Photon, and riding to a plain place.
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { PlaceSearch, SEARCH, addRecent, askPlaces, dropRecent, marks, readPlaces, searchTrails, trailTo } from '../src/lib/search.js';
import { Ride } from '../src/lib/ride.js';
import { resetAsk } from '../src/lib/footroute.js';
import { rideInstruction } from '../src/lib/instruction.js';
import { rideCue } from '../src/lib/voice.js';
import { setLang } from '../src/lib/i18n.js';

const P = (n, e = 0) => ({ lat: 23.03 + n / 111195, lng: 72.52 + e / (111195 * Math.cos(23.03 * Math.PI / 180)) });
const trail = (id, place, gate, tower, from = 0, more = {}) => ({ id, place, gate, tower, line: [P(from), P(from + 300)], stops: [], checks: [], createdBy: 'x', ...more });
const all = [trail('a', 'Green Park', 'Gate 2', 'Tower B', 5000), trail('b', 'Green Park', 'Gate 1', 'Tower A', 100), trail('c', 'Lake View', 'Main Gate', 'Block 4', 0, { stops: [{ note: 'Turn at the green water tank' }] }), trail('d', 'हरा बाग', 'गेट 1', 'टावर बी', 0)];
const feature = (name, n, more = {}) => ({ properties: { osm_type: 'N', osm_id: n, name, street: 'Lake Road', city: 'Ahmedabad', state: 'Gujarat', ...more }, geometry: { coordinates: [P(n).lng, P(n).lat] } });
const reply = (list) => ({ ok: true, json: async () => ({ features: list }) });

beforeEach(() => { vi.useFakeTimers(); resetAsk(); }); afterEach(() => { vi.useRealTimers(); setLang('en'); });
/** A search box with a pretend service. Returns what the screen was told. */
function box(fetchFn, net = { on: true }) { const told = [], asked = []; const s = new PlaceSearch({ on: (x) => told.push(x), online: () => net.on, fetchFn: async (u, o) => { asked.push(u); return fetchFn(u, o); } }); return { s, told, asked, last: () => told.at(-1) }; }

test('trails match by society, tower, gate and stop notes: names first, then the nearest', () => {
  expect(searchTrails(all, 'green', P(0)).map((x) => x.trail.id)).toEqual(['b', 'a', 'c']);
  expect(searchTrails(all, 'park tower b', P(0)).map((x) => x.trail.id)).toEqual(['a']);
  expect(searchTrails(all, 'टावर').map((x) => x.trail.id)).toEqual(['d']);
  expect(searchTrails(all, 'zzz')).toEqual([]); expect(searchTrails(all, '  ')).toEqual([]);
  expect(searchTrails(all, 'green')[0].far).toBe(null);
  expect(searchTrails([...all, ...all, ...all], 'green')).toHaveLength(SEARCH.trails);
});

test('the typed letters are marked, with odd characters and in Hindi', () => {
  expect(marks('Green Park', 'gr pa')).toEqual([{ t: 'Gr', hit: true }, { t: 'een ', hit: false }, { t: 'Pa', hit: true }, { t: 'rk', hit: false }]);
  expect(marks('A (B) C', '(b')).toEqual([{ t: 'A ', hit: false }, { t: '(B', hit: true }, { t: ') C', hit: false }]);
  expect(marks('टावर बी', 'टावर ब').filter((x) => x.hit).map((x) => x.t)).toEqual(['टावर', 'बी']);
  expect(marks('Park', '')).toEqual([{ t: 'Park', hit: false }]);
});

test("Photon's answer is read safely: double, nameless and broken entries are left out", () => {
  const list = readPlaces({ features: [feature('City Mall', 1), feature('City Mall', 2), { properties: {} }, null, { properties: { name: 'X' }, geometry: { coordinates: ['a', 1] } }, feature('', 3, { housenumber: '12' })] });
  expect(list.map((x) => x.name)).toEqual(['City Mall', '12 Lake Road']); expect(list[0].address).toBe('Lake Road, Ahmedabad, Gujarat');
  expect(() => readPlaces({})).toThrow();
  expect(readPlaces({ features: Array.from({ length: 12 }, (_, i) => feature(`Mall ${i}`, i)) })).toHaveLength(SEARCH.places);
});

test('only a rounded position is sent, and Hindi letters arrive whole', async () => {
  let url; await askPlaces('लाल किला', { near: { lat: 23.034567, lng: 72.529876 }, lang: 'hi', fetchFn: async (u) => { url = new URL(u); return reply([]); } });
  expect(url.host).toBe('photon.komoot.io'); expect(url.searchParams.get('q')).toBe('लाल किला'); expect(url.searchParams.get('lat')).toBe('23.03'); expect(url.searchParams.get('lon')).toBe('72.53'); expect(url.searchParams.get('lang')).toBe(null);
});

test('typing asks once after a pause, from 3 letters, and never twice for the same words', async () => {
  const b = box(async () => reply([feature('City Mall', 1)]));
  b.s.type('ci'); expect(b.last().state).toBe('idle');
  for (const q of ['cit', 'city', 'city m']) { b.s.type(q); await vi.advanceTimersByTimeAsync(100); }
  expect(b.asked).toHaveLength(0); expect(b.last().state).toBe('loading');
  await vi.advanceTimersByTimeAsync(SEARCH.pause); expect(b.asked).toHaveLength(1); expect(b.last()).toMatchObject({ state: 'ok', q: 'city m' });
  b.s.type('city'); await vi.advanceTimersByTimeAsync(400); b.s.type('City M '); await vi.advanceTimersByTimeAsync(400); expect(b.asked).toHaveLength(2); expect(b.last().state).toBe('ok');
});

test('a late answer to older letters is never shown', async () => {
  const wait = {}; const b = box((u) => new Promise((ok) => { wait[new URL(u).searchParams.get('q')] = ok; }));
  b.s.type('lake'); await vi.advanceTimersByTimeAsync(300); b.s.type('mall'); await vi.advanceTimersByTimeAsync(300);
  wait.mall(reply([feature('Mall', 1)])); await vi.advanceTimersByTimeAsync(0); wait.lake(reply([feature('Lake', 2)])); await vi.advanceTimersByTimeAsync(0);
  expect(b.last().list.map((x) => x.name)).toEqual(['Mall']);
});

test('offline, slow, failing and empty searches each say so, and Try again works', async () => {
  const net = { on: false }; let answer = async () => reply([]); const b = box((...a) => answer(...a), net);
  b.s.type('mall'); expect(b.last().state).toBe('offline'); expect(b.asked).toHaveLength(0);
  net.on = true; b.s.again(); await vi.advanceTimersByTimeAsync(0); expect(b.last().state).toBe('empty');
  answer = async () => ({ ok: false, status: 429 }); b.s.type('park'); await vi.advanceTimersByTimeAsync(300); expect(b.last().state).toBe('error');
  answer = () => new Promise(() => {}); b.s.again(); await vi.advanceTimersByTimeAsync(SEARCH.wait - 1); expect(b.last().state).toBe('loading'); await vi.advanceTimersByTimeAsync(2); expect(b.last().state).toBe('error');
  answer = async () => reply([feature('Park', 1)]); b.s.again(); await vi.advanceTimersByTimeAsync(0); expect(b.last().state).toBe('ok');
  const n = b.told.length; b.s.type('lake'); b.s.stop(); await vi.advanceTimersByTimeAsync(9000); expect(b.told).toHaveLength(n + 1);
});

test('recent picks: newest first, no doubles, at most 8', () => {
  let r = []; for (let i = 0; i < 10; i++) r = addRecent(r, { kind: 'place', id: `p${i}` });
  r = addRecent(r, { kind: 'place', id: 'p5' }); expect(r).toHaveLength(8); expect(r[0].id).toBe('p5'); expect(r.filter((x) => x.id === 'p5')).toHaveLength(1);
  expect(dropRecent(r, { kind: 'place', id: 'p5' })).toHaveLength(7);
});

test('a place finds the trail that ends within 150 m of it, checked ones first, and never the sample', () => {
  expect(trailTo(P(400), all)?.id).toBe('b'); expect(trailTo(P(2000), all)).toBe(null);
  const good = trail('e', 'Green Park', 'Gate 3', 'Tower A', 130, { serverStatus: 'checked' });
  expect(trailTo(P(400), [...all, good]).id).toBe('e');
  expect(trailTo(P(300), [{ ...all[2], demo: true }])).toBe(null);
});

test('a ride to a plain place is routed there, speaks of the place and not a gate, and arrives', async () => {
  vi.useRealTimers(); let t = 0; const asked = [], to = P(900), pts = [P(0), P(900)];
  const osrm = { code: 'Ok', routes: [{ duration: 100, geometry: { coordinates: pts.map((p) => [p.lng, p.lat]) }, legs: [{ steps: [{ distance: 900, duration: 100, name: 'Lake Road', maneuver: { type: 'depart', location: [pts[0].lng, pts[0].lat] } }] }] }] };
  const ride = new Ride(to, { now: () => t, fetchFn: async (u) => { asked.push(u); return { ok: true, json: async () => osrm }; } });
  let r = ride.update(P(0), true); expect(r.state).toBe('asking'); for (let i = 0; i < 12; i++) await Promise.resolve();
  expect(asked[0]).toContain(`${to.lng.toFixed(5).slice(0, 7)}`);
  r = ride.update(P(10), true); expect(r.state).toBe('route'); expect(rideInstruction({ r, gate: 'City Mall', place: true }).say).toBe('Go straight to City Mall');
  expect(rideCue(r, { place: true }, new Map()).text).toBe('Follow the yellow route to the place.'); expect(rideCue(r, {}, new Map()).text).toBe('Follow the yellow route to the gate.');
  for (let y = 20; y <= 900 && !r.arrived; y += 10) { t += 1000; r = ride.update(P(y), true); } expect(r.arrived).toBe(true);
  const off = new Ride(to, {}).update(P(0), false); expect(rideInstruction({ r: off, gate: 'City Mall', way: 'left', place: true }).say).toBe('The place is on your left');
  expect(rideCue(off, { way: 'left', place: true }, new Map()).text).not.toMatch(/gate/); expect(rideCue(off, { way: 'left', place: true }, new Map(), 'hi').text).not.toMatch(/गेट/);
});
